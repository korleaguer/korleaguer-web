// 타석 다시 보기의 타구 화면 배경(atBatStage.ts가 쓴다). 홈 뒤 높은 카메라 자리에서 둘러본 구장 그림(파노라마)을 그때그때의 고개와 줌에
// 맞춰 편다. WebGL로 그림 두 장을 붙이기만 해서 가볍다. WebGL을 못 쓰면 캔버스에 세로 띠로 나눠 그린다: 모양은 같지만
// 아이폰(WebKit)에서 한 장에 수백 ms가 걸려(2027-01-03 시뮬레이터) 대신할 때만 쓴다
import { PANORAMAS, PANORAMA_HALF, type LiveCamera } from "@/lib/atbatCamera";

export type PanoramaView = keyof typeof PANORAMAS;
const VIEWS = ["wide", "far"] as const;
/** 그림을 아직 못 받았을 때의 바탕(무대 바탕과 같은 #0b0f17) */
const EMPTY = [11, 15, 23] as const;

export type Park = {
  /** 받은 그림을 GPU에 올려 둔다. 화면이 바뀌는 순간에 올리면 거기서 멈칫한다 */
  load: (view: PanoramaView, image: HTMLImageElement) => void;
  /** 그렸으면 true. 못 그리면(브라우저가 WebGL을 거둬 감) false라 부르는 쪽이 세로 띠로 그린다 */
  draw: (camera: LiveCamera, ratio: number) => boolean;
  destroy: () => void;
};

const VERTEX = "attribute vec2 at;void main(){gl_Position=vec4(at,0.,1.);}";
/**
 * 화면 점마다 보는 방향(좌우 각도, 기울기)을 구해 그 자리의 그림 색을 가져온다. 촘촘한 외야 그림은 줌을 당겼을 때만 쓴다
 * (멀리서 쓰면 그림이 화면보다 촘촘해 자글거린다)
 */
const FRAGMENT = `precision highp float;
uniform vec2 size;uniform float focal,yaw,hy,half_;uniform vec2 wideUp,farUp;uniform float hasWide,sharp;uniform sampler2D wide,far;
void main(){
 float x=(gl_FragCoord.x-size.x*.5)/focal;
 float up=(hy-(size.y-gl_FragCoord.y))/focal/sqrt(1.+x*x);
 float u=(yaw+atan(x)+half_)/(2.*half_);
 vec3 color=mix(vec3(${EMPTY.map((c) => (c / 255).toFixed(4)).join(",")}),texture2D(wide,vec2(u,(wideUp.x-up)/(wideUp.x-wideUp.y))).rgb,hasWide);
 float v=(farUp.x-up)/(farUp.x-farUp.y);
 color=mix(color,texture2D(far,vec2(u,v)).rgb,sharp*smoothstep(0.,.03,v)*smoothstep(1.,.97,v));
 gl_FragColor=vec4(color,1.);
}`;

/** WebGL을 못 쓰는 기기이거나 브라우저가 WebGL을 거둬 간 동안이면 null */
export function createPark(canvas: HTMLCanvasElement): Park | null {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false });
  if (!gl || gl.isContextLost()) return null;
  const program = gl.createProgram();
  const shaders = ([[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const).map(([type, source]) => {
    const shader = gl.createShader(type);
    if (shader) {
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    return shader;
  });
  gl.linkProgram(program);
  for (const shader of shaders) gl.deleteShader(shader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const buffer = gl.createBuffer();
  const textures = new Map<PanoramaView, WebGLTexture>();
  const at = (name: string) => gl.getUniformLocation(program, name);
  return {
    load(view, image) {
      if (textures.has(view) || gl.isContextLost()) return;
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + VIEWS.indexOf(view));
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      textures.set(view, texture);
    },
    draw(camera, ratio) {
      if (gl.isContextLost()) return false;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const corner = gl.getAttribLocation(program, "at");
      gl.enableVertexAttribArray(corner);
      gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
      const focal = camera.focal * ratio;
      gl.uniform2f(at("size"), canvas.width, canvas.height);
      gl.uniform1f(at("focal"), focal);
      gl.uniform1f(at("yaw"), camera.yaw);
      gl.uniform1f(at("hy"), camera.hy * ratio);
      gl.uniform1f(at("half_"), PANORAMA_HALF);
      VIEWS.forEach((view, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, textures.get(view) ?? null);
        gl.uniform1i(at(view), unit);
        gl.uniform2f(at(`${view}Up`), PANORAMAS[view].top, PANORAMAS[view].bottom);
      });
      gl.uniform1f(at("hasWide"), textures.has("wide") ? 1 : 0);
      // 전체 그림의 촘촘함(density)에서 1.4배까지 사이에 서서히 바꾼다
      const { density } = PANORAMAS.wide;
      gl.uniform1f(at("sharp"), textures.has("far") ? Math.min(1, Math.max(0, (focal / density - 1) / 0.4)) : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
    destroy() {
      for (const texture of textures.values()) gl.deleteTexture(texture);
      textures.clear();
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

/**
 * 브라우저가 WebGL을 거둬 갈 때(다른 앱에 오래 다녀온 휴대폰 등)와 되살려 줄 때를 듣는다. 거둬 가면 그려 둔 구장이 지워지고,
 * 되살아나도 올려 둔 그림은 없어져 createPark부터 다시 해야 한다. 돌려준 함수를 부르면 그만 듣는다
 */
export function watchPark(canvas: HTMLCanvasElement, onLost: () => void, onRestored: () => void): () => void {
  const lost = (event: Event) => {
    // 막지 않으면 브라우저가 되살려 주지 않아, 창을 닫을 때까지 느린 세로 띠로만 그리게 된다
    event.preventDefault();
    onLost();
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  return () => {
    canvas.removeEventListener("webglcontextlost", lost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
  };
}

/** 세로 띠의 폭(무대 px). 좁을수록 띠 사이가 매끈하지만 느리다 */
const STRIP = 4;

/** WebGL 없이 같은 그림을 그린다: 띠마다 보는 각도가 하나라고 보고, 그 각도의 그림 한 줄을 세로로 늘인다 */
export function drawStrips(x: CanvasRenderingContext2D, pictures: [PanoramaView, HTMLImageElement][], camera: LiveCamera, ratio: number) {
  const { width, height } = x.canvas;
  x.save();
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.fillStyle = `rgb(${EMPTY.join(",")})`;
  x.fillRect(0, 0, width, height);
  const focal = camera.focal * ratio;
  const strip = Math.round(STRIP * ratio);
  const clamp = (angle: number, low: number, high: number) => Math.min(high, Math.max(low, angle));
  const angle = (px: number) => Math.atan((px - width / 2) / focal);
  for (const [view, picture] of pictures) {
    const { top, bottom, density } = PANORAMAS[view];
    for (let left = 0; left < width; left += strip) {
      const from = clamp(camera.yaw + angle(left), -PANORAMA_HALF, PANORAMA_HALF - 0.01) + PANORAMA_HALF;
      const to = clamp(camera.yaw + angle(left + strip), -PANORAMA_HALF + 0.01, PANORAMA_HALF) + PANORAMA_HALF;
      const tall = focal / Math.cos(angle(left + strip / 2));
      x.drawImage(picture, from * density, 0, (to - from) * density, picture.naturalHeight, left, camera.hy * ratio - top * tall, strip, (top - bottom) * tall);
    }
  }
  x.restore();
}
