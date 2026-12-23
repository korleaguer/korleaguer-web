// 타석 다시 보기의 무대(AtBatReplay가 쓴다). 캔버스 두 장에 그리고 시간을 돌린다: 타자 뒤에서 본 투구 화면과 위에서 본 타구 화면.
// 구장과 타자는 미리 만든 그림(public/atbat/v1, scripts/atbat/render.mjs)이고 스트라이크존·공·궤적·번호만 그때그때 그린다.
// React 없이 돌고, 글자 판(점수·볼카운트·판정)에 필요한 상태만 onChange로 알린다
import {
  HIGH_BALL_FEET,
  SWING_TIMES,
  batterUrl,
  carryOf,
  fenceAt,
  hitPath,
  hitSeconds,
  parkUrl,
  pitchPath,
  type Light,
  type PitchKind,
  type ReplayAtBat,
  type Vec3,
} from "@/lib/atbat";

/** 무대 높이(px). 그림 크기에 맞춘 값이라 글자 크기 설정을 따라 커지지 않는다 */
export const STAGE_HEIGHT = 340;

/** 번호 원 색과 그 위 글자색. 글자와 대비 4.5:1을 넘긴다(글자 판·공 목록의 번호 원도 같은 색) */
export const KIND_COLOR: Record<PitchKind, string> = { ball: "#0e8743", strike: "#f5b301", reach: "#1f6be6", out: "#d63a40" };
export const KIND_INK: Record<PitchKind, string> = { ball: "#ffffff", strike: "#221900", reach: "#ffffff", out: "#ffffff" };
/** 궤적 띠 색. 어두운 구장 위에 반투명으로 얹어 번호 원보다 밝게 쓴다 */
const TRAIL_COLOR: Record<PitchKind, string> = { ball: "#13a455", strike: "#f5b301", reach: "#2f7bff", out: "#e5484d" };

/** 투구 화면 카메라: 홈플레이트 뒤 16피트, 높이 2.7피트. scripts/atbat/render.mjs의 CAMERA·FOCAL과 같아야 그림과 공이 맞는다 */
const ZONE_CAMERA = { height: 2.7, back: 16, focal: 864 };
/** 타구 화면 카메라: 홈 뒤 위에서 내려다본다 */
const FIELD_CAMERA = { height: 230, back: 260, focal: 360 };
const ZONE_SCALE = 0.895;
const FIELD_SCALE = 0.98;
/** 배경 그림 크기와, 그림 안에서 홈플레이트 끝이 놓인 자리 */
const ZONE_ART = { width: 780, height: 380, x: 390, y: 212 };
const FIELD_ART = { width: 700, height: 380, x: 350, y: 24 };
/** 타자 그림 한 장이 덮는 상자(홈플레이트 끝이 원점, [왼쪽, 위, 오른쪽, 아래]). render.mjs의 BOX와 같다 */
const SPRITE_BOX = [-60, -251, 330, 171] as const;
/** 스트라이크존 가로 절반(피트): 홈플레이트 17인치 + 공 지름 */
const ZONE_HALF_WIDTH = 0.83;
const PLATE_FRONT = 17 / 12;
/** 존 높이를 모를 때(궤적이 없는 타석) */
const DEFAULT_ZONE = { top: 3.4, bottom: 1.6 };
/** 공이 날아오는 시간을 실제의 2.7배로 늘려 보인다(약 0.4초 → 1.1초) */
const SLOW = 2.7;
/** 궤적이 없는 공은 날아오는 장면 없이 판정만 보인다 */
const NO_FLIGHT_SECONDS = 0.12;
/** 맞은 뒤 타구 화면으로 넘어가기까지(초) */
const HIT_DELAY = 0.5;
const FONT = '"Pretendard Variable", Pretendard, -apple-system, system-ui, sans-serif';

export type StageView = "zone" | "field";

/** 글자 판과 공 목록이 따라가는 상태 */
export type StageState = {
  /** 지금 공 번호(0부터). 공이 없는 타석은 -1 */
  pitch: number;
  /** 그 공이 홈플레이트에 닿았는지(판정을 보인다) */
  arrived: boolean;
  /** 첫 공부터 이어 보는 중인지(아직 안 던진 공은 목록에서 가린다) */
  chain: boolean;
  /** 타석 결과 글자를 보일지 */
  call: boolean;
  /** 다 보고 멈췄는지 */
  stopped: boolean;
  /** 멈춘 뒤 보이는 화면 */
  view: StageView;
};

export const INITIAL_STAGE: StageState = { pitch: 0, arrived: false, chain: true, call: false, stopped: false, view: "zone" };

export type Stage = {
  /** 그 공부터 다시 던진다. chain이면 마지막 공(과 타구)까지 이어 보인다 */
  play: (pitch: number, chain: boolean) => void;
  /** 다 본 뒤 투구 화면·타구 화면을 골라 본다 */
  show: (view: StageView) => void;
  /** 무대 폭이 바뀌었을 때 */
  resize: () => void;
  /** 늦게 받은 그림을 멈춘 화면에 다시 그린다 */
  redraw: () => void;
  /** 영상이 무대를 덮는 동안 멈춘다 */
  pause: () => void;
  resume: () => void;
  destroy: () => void;
};

type Options = {
  zone: HTMLCanvasElement;
  field: HTMLCanvasElement;
  /** 타구 화면을 감싼 층. 투명도로 투구 화면과 바꾼다 */
  fieldLayer: HTMLElement;
  atBat: ReplayAtBat;
  bats: "L" | "R";
  uniform: string;
  light: Light;
  /** 홈런을 축하 연출(금색 타구 길 · 큰 착지 고리 · 관중석 불빛)로 그릴지. 투수가 맞은 홈런은 꾸미지 않는다(UX-DIRECTION §3 분위기) */
  celebrate: boolean;
  /** 동작 줄이기: 움직임 없이 결과 장면만 그린다 */
  calm: boolean;
  onChange: (state: StageState) => void;
};

/** 화면 x, y와 그 거리의 배율(1피트가 몇 px인지) */
type Point = [number, number, number];
type Project = (x: number, height: number, depth: number) => Point;
type Layer = { width: number; scale: number; cx: number; hy: number; flip: boolean };

type Scene = {
  /** 지금 공(없으면 -1) */
  i: number;
  now: number;
  /** 공이 온 만큼(0 = 손, 1 = 홈플레이트) */
  u: number;
  /** 홈플레이트에 닿은 뒤 지난 시간(초). 닿기 전은 음수 */
  after: number;
  /** 스윙 장면 시각(SWING_TIMES) */
  swing: number;
  /** 다 본 뒤 지난 공 궤적을 밝히는 정도 */
  fan: number;
  /** 타구가 간 만큼(0~1)과 떨어진 뒤 지난 시간(초) */
  hit: number;
  landed: number;
};

const clamp = (t: number, low = 0, high = 1) => Math.min(high, Math.max(low, t));
const ease = (t: number) => {
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const rgba = (hex: string, alpha: number) =>
  `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${alpha})`;
/** 같은 씨앗이면 같은 수가 나오는 난수(관중석 불빛 자리) */
function seeded(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function nearest(values: number[], target: number): number {
  let best = 0;
  values.forEach((value, j) => {
    if (Math.abs(value - target) < Math.abs(values[best] - target)) best = j;
  });
  return best;
}

const images = new Map<string, HTMLImageElement>();
function image(src: string): HTMLImageElement {
  let img = images.get(src);
  if (!img) {
    img = new Image();
    img.decoding = "async";
    img.src = src;
    images.set(src, img);
  }
  return img;
}
const loaded = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;

/**
 * 그림들을 미리 받는다. 한 장 받을 때마다 onEach를 부르고, 모두 끝나면(못 받은 것은 건너뛴다) 끝난다.
 * 전에 못 받은 그림은 여기서만 다시 받는다(망이 잠깐 끊겼던 경우). 그리는 쪽(image)은 받아 둔 것만 보므로, 계속 못 받는
 * 동안에도 프레임마다 다시 요청하지 않는다
 */
export function preload(urls: string[], onEach: () => void): Promise<void> {
  return Promise.all(
    urls.map((url) => {
      const before = images.get(url);
      if (before?.complete && before.naturalWidth === 0) images.delete(url);
      const img = image(url);
      return loaded(img) ? undefined : img.decode().then(onEach, () => undefined);
    }),
  ).then(() => undefined);
}

const zoneProject =
  (b: Layer): Project =>
  (x, height, depth) => {
    const f = ZONE_CAMERA.focal * b.scale;
    const d = depth + ZONE_CAMERA.back;
    return [b.cx + (x * f) / d, b.hy + ((ZONE_CAMERA.height - height) * f) / d, f / d];
  };
const fieldProject =
  (b: Layer): Project =>
  (x, height, depth) => {
    const f = FIELD_CAMERA.focal * b.scale;
    const d = depth + FIELD_CAMERA.back;
    return [b.cx + (x * f) / d, b.hy + ((FIELD_CAMERA.height - height) * f) / d, f / d];
  };

/** 우타자면 좌우로 뒤집어 그린다(구장·타자 그림만. 공과 존은 실제 자리 그대로) */
function mirrored(x: CanvasRenderingContext2D, b: Layer, draw: () => void) {
  x.save();
  if (b.flip) {
    x.translate(b.cx, 0);
    x.scale(-1, 1);
    x.translate(-b.cx, 0);
  }
  draw();
  x.restore();
}

/** 글자 판이 얹히는 위쪽을 어둡게 */
function shade(x: CanvasRenderingContext2D, width: number) {
  const gradient = x.createLinearGradient(0, 0, 0, 84);
  gradient.addColorStop(0, "rgba(6,10,18,.5)");
  gradient.addColorStop(1, "rgba(6,10,18,0)");
  x.fillStyle = gradient;
  x.fillRect(0, 0, width, 84);
}

/** 멀리서 가늘게 와서 가까울수록 굵어지는 반투명 띠 */
function ribbon(x: CanvasRenderingContext2D, points: Point[], from: number, to: number, color: string, alpha: number) {
  const n = points.length;
  for (let j = 1; j < n; j++) {
    const p = points[j - 1];
    const q = points[j];
    const k = j / (n - 1);
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    const a = mix(from, to, ((j - 1) / (n - 1)) ** 1.6);
    const b = mix(from, to, k ** 1.6);
    x.fillStyle = rgba(color, alpha * (0.5 + 0.5 * k));
    x.beginPath();
    x.moveTo(p[0] + nx * a, p[1] + ny * a);
    x.lineTo(q[0] + nx * b + (dx / length) * 0.5, q[1] + ny * b + (dy / length) * 0.5);
    x.lineTo(q[0] - nx * b + (dx / length) * 0.5, q[1] - ny * b + (dy / length) * 0.5);
    x.lineTo(p[0] - nx * a, p[1] - ny * a);
    x.fill();
  }
}

function drawBall(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, spin: number) {
  const gradient = x.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  gradient.addColorStop(0, "#fff");
  gradient.addColorStop(1, "#cfd5de");
  x.fillStyle = "rgba(0,0,0,.28)";
  x.beginPath();
  x.arc(cx, cy + r * 0.25, r * 1.12, 0, 7);
  x.fill();
  x.fillStyle = gradient;
  x.beginPath();
  x.arc(cx, cy, r, 0, 7);
  x.fill();
  if (r <= 4) return;
  // 가까이 오면 실밥이 보인다
  x.save();
  x.beginPath();
  x.arc(cx, cy, r, 0, 7);
  x.clip();
  x.translate(cx, cy);
  x.rotate(spin);
  x.strokeStyle = "#c8323b";
  x.lineWidth = Math.max(0.8, r * 0.13);
  for (const side of [-1, 1]) {
    x.beginPath();
    x.arc(side * r * 1.25, 0, r * 0.92, 0, 7);
    x.stroke();
  }
  x.restore();
}

/** 번호 원: 공이 홈플레이트를 지난 자리 */
function drawMarker(x: CanvasRenderingContext2D, cx: number, cy: number, number: number, kind: PitchKind, r: number) {
  x.fillStyle = "rgba(0,0,0,.3)";
  x.beginPath();
  x.arc(cx, cy + 1.5, r + 1.5, 0, 7);
  x.fill();
  x.fillStyle = "#fff";
  x.beginPath();
  x.arc(cx, cy, r + 1.5, 0, 7);
  x.fill();
  x.fillStyle = KIND_COLOR[kind];
  x.beginPath();
  x.arc(cx, cy, r, 0, 7);
  x.fill();
  x.fillStyle = KIND_INK[kind];
  x.font = `700 ${r * 1.2}px ${FONT}`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(String(number), cx, cy + r * 0.07);
}

/** 캔버스를 못 쓰는 브라우저: 그림 없이 글자 판과 공 목록만 남는다 */
const NO_STAGE: Stage = { play() {}, show() {}, resize() {}, redraw() {}, pause() {}, resume() {}, destroy() {} };

export function createStage(o: Options): Stage {
  const { atBat } = o;
  const pitches = atBat.pitches;
  const lastIndex = pitches.length - 1;
  const zoneCtx = o.zone.getContext("2d");
  const fieldCtx = o.field.getContext("2d");
  if (!zoneCtx || !fieldCtx) {
    o.onChange({ pitch: lastIndex, arrived: true, chain: false, call: false, stopped: true, view: "zone" });
    return NO_STAGE;
  }

  const paths = pitches.map((pitch) => (pitch.flight ? pitchPath(pitch.flight) : null));
  /** 공마다 홈플레이트를 지난 자리 */
  const ends: (Vec3 | null)[] = paths.map((path) => (path ? path(1) : null));
  const hit = hitPath(atBat);
  const hitTime = hitSeconds(atBat);
  const anyFlight = pitches.find((pitch) => pitch.flight)?.flight ?? null;
  const lastKind: PitchKind | null = lastIndex >= 0 ? pitches[lastIndex].kind : null;
  const distance = hit ? carryOf(atBat.play) : null;
  const runners = atBat.track ? [atBat.track.onFirst, atBat.track.onSecond, atBat.track.onThird] : [false, false, false];
  const clock = () => performance.now() / 1000;

  let ratio = 1;
  let zone: Layer = { width: 0, scale: ZONE_SCALE, cx: 0, hy: 0, flip: false };
  let field: Layer = { width: 0, scale: FIELD_SCALE, cx: 0, hy: 0, flip: false };
  let i = lastIndex < 0 ? -1 : 0;
  let chain = false;
  let t0 = 0;
  /** 판정을 알린 공 */
  let said = -1;
  let rest: StageView = "zone";
  let raf = 0;
  /** 다 보여 주지 않은 움직임이 남았는지 */
  let running = false;
  let pausedAt: number | null = null;
  let state: StageState = { ...INITIAL_STAGE, pitch: i };
  let lastScene: Scene = { i, now: 0, u: 0, after: -1, swing: 0, fan: 0, hit: 0, landed: 0 };
  let lastFieldOpacity = 0;
  /** 화면에서 지워진 뒤(늦게 온 그림·크기 알림이 와도 그리지 않는다) */
  let dead = false;

  const emit = (patch: Partial<StageState>) => {
    const next = { ...state, ...patch };
    if (
      next.pitch === state.pitch &&
      next.arrived === state.arrived &&
      next.chain === state.chain &&
      next.call === state.call &&
      next.stopped === state.stopped &&
      next.view === state.view
    )
      return;
    state = next;
    o.onChange(next);
  };

  function layout() {
    const width = o.zone.clientWidth;
    ratio = Math.min(3, window.devicePixelRatio || 1);
    for (const canvas of [o.zone, o.field]) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(STAGE_HEIGHT * ratio);
    }
    // 좌타자는 홈플레이트 오른쪽(1루 쪽)에 선다. 타자 자리만큼 존을 반대쪽으로 민다
    const left = o.bats === "L";
    zone = { width, scale: ZONE_SCALE, cx: width / 2 + (left ? -40 : 40), hy: ZONE_ART.y * ZONE_SCALE, flip: !left };
    field = { width, scale: FIELD_SCALE, cx: width / 2, hy: FIELD_ART.y * FIELD_SCALE - 32, flip: false };
  }

  /** 번호 원이 무대 밖으로 나가지 않게 */
  const keep = (q: Point): [number, number] => [clamp(q[0], 14, zone.width - 14), clamp(q[1], 14, STAGE_HEIGHT - 14)];

  function drawStrikeZone(x: CanvasRenderingContext2D, project: Project, index: number) {
    const flight = (index >= 0 ? pitches[index].flight : null) ?? anyFlight;
    const top = flight?.zoneTop ?? DEFAULT_ZONE.top;
    const bottom = flight?.zoneBottom ?? DEFAULT_ZONE.bottom;
    const a = project(-ZONE_HALF_WIDTH, top, PLATE_FRONT);
    const b = project(ZONE_HALF_WIDTH, bottom, PLATE_FRONT);
    const w = b[0] - a[0];
    const h = b[1] - a[1];
    x.fillStyle = "rgba(255,255,255,.09)";
    x.fillRect(a[0], a[1], w, h);
    x.strokeStyle = "rgba(255,255,255,.5)";
    x.lineWidth = 1;
    x.beginPath();
    for (const j of [1, 2]) {
      x.moveTo(a[0] + (w * j) / 3, a[1]);
      x.lineTo(a[0] + (w * j) / 3, b[1]);
      x.moveTo(a[0], a[1] + (h * j) / 3);
      x.lineTo(b[0], a[1] + (h * j) / 3);
    }
    x.stroke();
    x.strokeStyle = "rgba(255,255,255,.95)";
    x.lineWidth = 1.5;
    x.strokeRect(a[0], a[1], w, h);
  }

  function drawZone(s: Scene) {
    const x = zoneCtx!;
    const b = zone;
    const project = zoneProject(b);
    x.setTransform(ratio, 0, 0, ratio, 0, 0);
    x.clearRect(0, 0, b.width, STAGE_HEIGHT);
    mirrored(x, b, () => {
      // 그릴 때마다 찾는다. 만들 때 잡아 두면, 못 받았던 배경을 preload가 다시 받아도 옛 그림만 보게 된다
      const zoneBg = image(parkUrl("zone", o.light));
      if (loaded(zoneBg))
        x.drawImage(zoneBg, b.cx - ZONE_ART.x * b.scale, b.hy - ZONE_ART.y * b.scale, ZONE_ART.width * b.scale, ZONE_ART.height * b.scale);
    });
    shade(x, b.width);
    drawStrikeZone(x, project, s.i);

    const trail = (j: number, alpha: number, until: number, color: string, width = 9) => {
      const path = paths[j];
      if (!path) return;
      const points: Point[] = [];
      for (let n = 0; n <= 30; n++) points.push(project(...path((n / 30) * until)));
      ribbon(x, points, 0.8, width, color, alpha);
    };
    for (let j = 0; j < s.i; j++) trail(j, mix(0.3, 0.44, s.fan), 1, TRAIL_COLOR[pitches[j].kind]);
    const path = s.i >= 0 ? paths[s.i] : null;
    const end = s.i >= 0 ? ends[s.i] : null;
    if (path && s.u > 0) {
      if (s.after < 0) {
        // 날아오는 동안은 흰 띠와 공, 닿은 뒤에는 판정 색 띠
        trail(s.i, 0.5, s.u, "#ffffff", 6);
        const q = project(...path(s.u));
        drawBall(x, q[0], q[1], Math.max(2.2, 0.15 * q[2]), s.u * 24);
      } else {
        trail(s.i, mix(0.7, 0.46, clamp(s.after / 0.7)), 1, TRAIL_COLOR[pitches[s.i].kind]);
      }
    }

    const sprite = image(batterUrl(o.uniform, o.light, end != null && end[1] > HIGH_BALL_FEET, nearest(SWING_TIMES, s.swing)));
    mirrored(x, b, () => {
      if (loaded(sprite))
        x.drawImage(
          sprite,
          b.cx + SPRITE_BOX[0] * b.scale,
          b.hy + SPRITE_BOX[1] * b.scale,
          (SPRITE_BOX[2] - SPRITE_BOX[0]) * b.scale,
          (SPRITE_BOX[3] - SPRITE_BOX[1]) * b.scale,
        );
    });

    for (let j = 0; j < s.i; j++) {
      const at = ends[j];
      if (!at) continue;
      const q = keep(project(...at));
      drawMarker(x, q[0], q[1], j + 1, pitches[j].kind, 10.5);
    }
    if (end && s.after >= 0) {
      const pitch = pitches[s.i];
      const q = keep(project(...end));
      if (pitch.swing === "hit" && s.after < 0.16 && !o.calm) {
        // 맞는 순간 빛
        const glow = x.createRadialGradient(q[0], q[1], 0, q[0], q[1], 70);
        glow.addColorStop(0, `rgba(255,255,255,${0.85 * (1 - s.after / 0.16)})`);
        glow.addColorStop(1, "rgba(255,255,255,0)");
        x.fillStyle = glow;
        x.fillRect(q[0] - 70, q[1] - 70, 140, 140);
      }
      if (s.after < 0.5 && !o.calm) {
        const z = ease(s.after / 0.5);
        x.strokeStyle = rgba(pitch.swing === "hit" ? "#ffffff" : TRAIL_COLOR[pitch.kind], 0.9 * (1 - z));
        x.lineWidth = 2;
        x.beginPath();
        x.arc(q[0], q[1], mix(12, 34, z), 0, 7);
        x.stroke();
      }
      drawMarker(x, q[0], q[1], s.i + 1, pitch.kind, 11.5 * (s.after < 0.18 && !o.calm ? 1 + 0.45 * (1 - ease(s.after / 0.18)) : 1));
    }
  }

  function drawField(s: Scene) {
    const x = fieldCtx!;
    const b = field;
    const project = fieldProject(b);
    x.setTransform(ratio, 0, 0, ratio, 0, 0);
    x.clearRect(0, 0, b.width, STAGE_HEIGHT);
    const fieldBg = image(parkUrl("field", o.light));
    if (loaded(fieldBg))
      x.drawImage(fieldBg, b.cx - FIELD_ART.x * b.scale, b.hy - FIELD_ART.y * b.scale, FIELD_ART.width * b.scale, FIELD_ART.height * b.scale);
    shade(x, b.width);
    // 타석을 시작할 때 주자(1·2·3루)
    const bases: [number, number][] = [
      [63.6, 63.6],
      [0, 127.3],
      [-63.6, 63.6],
    ];
    bases.forEach(([side, depth], j) => {
      if (!runners[j]) return;
      const q = project(side, 0, depth);
      x.fillStyle = "rgba(0,0,0,.35)";
      x.beginPath();
      x.arc(q[0], q[1] - 3, 8, 0, 7);
      x.fill();
      x.fillStyle = "#fff";
      x.beginPath();
      x.arc(q[0], q[1] - 4, 6.5, 0, 7);
      x.fill();
      x.fillStyle = "#f5b301";
      x.beginPath();
      x.arc(q[0], q[1] - 4, 4.6, 0, 7);
      x.fill();
    });
    if (!hit || s.hit <= 0) return;

    const u = clamp(s.hit);
    const color = o.celebrate ? "#ffd23f" : lastKind === "reach" ? "#6db3ff" : "#ff8377";
    const points: Point[] = [];
    const ground: Point[] = [];
    for (let n = 0; n <= 48; n++) {
      const q = hit.at((n / 48) * u);
      points.push(project(...q));
      ground.push(project(q[0], 0, q[2]));
    }
    const trace = (line: Point[]) => {
      x.beginPath();
      line.forEach((q, j) => (j ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])));
    };
    // 땅에 진 그림자(점선), 타구 선
    x.lineCap = "round";
    x.lineJoin = "round";
    x.strokeStyle = "rgba(0,0,0,.32)";
    x.lineWidth = 2.4;
    x.setLineDash([2, 5]);
    trace(ground);
    x.stroke();
    x.setLineDash([]);
    x.strokeStyle = rgba(color, 0.28);
    x.lineWidth = 9;
    trace(points);
    x.stroke();
    const head = points[points.length - 1];
    const gradient = x.createLinearGradient(points[0][0], points[0][1], head[0], head[1]);
    gradient.addColorStop(0, "rgba(255,255,255,.55)");
    gradient.addColorStop(1, color);
    x.strokeStyle = gradient;
    x.lineWidth = 3;
    trace(points);
    x.stroke();

    // 고리와 비거리는 공이 처음 땅에 닿은(또는 뜬 채 잡힌) 자리에 붙인다. 떨어진 뒤 굴러간 타구는 그 자리가 끝점(야수가 잡은 자리)보다 앞이고,
    // 땅볼과 떨어진 자리에서 잡힌 타구는 끝점이 그 자리다
    const landing = hit.landing;
    const rolledOn = landing != null && landing.u < 1;
    const mark = rolledOn ? project(...landing.spot) : project(...hit.at(1));
    const markAt = rolledOn ? landing.u : 1;
    /** 그 자리에 닿은 뒤 지난 시간(초). 아직이면 음수 */
    const since = u < markAt ? -1 : (u - markAt) * hitTime + s.landed;
    const dot = (q: Point, outer: number, inner: number) => {
      x.fillStyle = "#fff";
      x.beginPath();
      x.arc(q[0], q[1], outer, 0, 7);
      x.fill();
      x.fillStyle = color;
      x.beginPath();
      x.arc(q[0], q[1], inner, 0, 7);
      x.fill();
    };
    if (u < 1) drawBall(x, head[0], head[1], 5.4, s.hit * 30);
    else if (rolledOn) dot(head, 6.5, 4.4);
    if (since >= 0) {
      const z = ease(since / 0.6);
      if (since < 0.6 && !o.calm) {
        x.strokeStyle = rgba(color, 1 - z);
        x.lineWidth = 2;
        x.beginPath();
        x.arc(mark[0], mark[1], mix(8, o.celebrate ? 46 : 30, z), 0, 7);
        x.stroke();
      }
      if (rolledOn) dot(mark, 4.8, 3.1);
      else dot(mark, 6.5, 4.4);
      if (distance) {
        x.globalAlpha = clamp(since / 0.25);
        const text = `${distance}m`;
        x.font = `700 14px ${FONT}`;
        const w = x.measureText(text).width + 16;
        // 굴러간 타구는 길이 떨어진 자리를 지나 이어지므로 이름표를 옆(바깥쪽)에 두고, 끝점이면 위에 둔다
        const side = mark[0] >= b.width / 2 ? 1 : -1;
        const cx = clamp(rolledOn ? mark[0] + side * (w / 2 + 12) : mark[0], w / 2 + 6, b.width - w / 2 - 6);
        const cy = rolledOn ? mark[1] : mark[1] + (mark[1] < 70 ? 24 : -22);
        x.fillStyle = "rgba(10,14,22,.82)";
        x.beginPath();
        x.arc(cx - w / 2 + 12, cy, 12, Math.PI / 2, (Math.PI * 3) / 2);
        x.arc(cx + w / 2 - 12, cy, 12, (Math.PI * 3) / 2, Math.PI / 2);
        x.fill();
        x.fillStyle = "#fff";
        x.textAlign = "center";
        x.textBaseline = "middle";
        x.fillText(text, cx, cy + 1);
        x.globalAlpha = 1;
      }
    }
    // 타자의 홈런이면 관중석에서 카메라 불빛이 터진다
    if (o.celebrate && s.hit > 0.7 && !o.calm) {
      const random = seeded(Math.floor(s.now * 11) * 7 + 3);
      for (let j = 0; j < 12; j++) {
        const angle = (random() - 0.5) * 1.5;
        const far = fenceAt(angle) + 20 + random() * 70;
        const q = project(Math.sin(angle) * far, 14 + random() * 34, Math.cos(angle) * far);
        const w = 1 + random() * 1.6;
        x.fillStyle = "rgba(255,255,255,.95)";
        x.beginPath();
        x.arc(q[0], q[1], w, 0, 7);
        x.fill();
        x.fillStyle = "rgba(255,255,255,.22)";
        x.beginPath();
        x.arc(q[0], q[1], w * 3.2, 0, 7);
        x.fill();
      }
    }
  }

  function paint(scene: Scene, fieldOpacity: number) {
    lastScene = scene;
    lastFieldOpacity = fieldOpacity;
    drawZone(scene);
    if (fieldOpacity > 0) drawField(scene);
    o.fieldLayer.style.opacity = String(fieldOpacity);
  }

  function frame() {
    raf = 0;
    const now = clock();
    const t = now - t0;
    const pitch = pitches[i];
    const last = i === lastIndex;
    // 던지기 전 뜸. 이어 보는 둘째 공부터는 짧게
    const wind = i > 0 && chain ? 0.55 : 0.8;
    const travel = pitch.flight ? pitch.flight.plateTime * SLOW : NO_FLIGHT_SECONDS;
    const progress = clamp((t - wind) / travel);
    const after = t - wind - travel;
    if (after >= 0 && said !== i) {
      said = i;
      emit({ arrived: true });
    }
    // 끝으로 갈수록 빨라지게(가까이 올수록 빨라 보인다)
    const u = t < wind ? 0 : progress * (1.34 - 0.34 * progress);
    // 이어 보기의 마지막 공이 인플레이면 타구 화면으로 넘어간다
    const flying = last && chain && hit ? hitTime : 0;
    const finish = flying ? HIT_DELAY + flying + (atBat.homeRun ? 2.6 : 1.6) : 0.9;
    const swing =
      t < wind
        ? 0
        : pitch.swing
          ? after < 0
            ? ease((u - 0.42) / 0.58)
            : 1 + Math.min(0.8, after * 2.2)
          : // 안 친 공: 살짝 움찔했다 돌아온다
            0.45 * ease(u * 1.7) * (1 - ease(after * 2));
    const scene: Scene = {
      i,
      now,
      u,
      after,
      swing,
      fan: last && chain && after > finish ? ease((after - finish) / 0.9) : last && !chain && after > 30 ? 1 : 0,
      hit: flying ? clamp((after - HIT_DELAY) / flying) : 0,
      landed: flying ? Math.max(0, after - HIT_DELAY - flying) : 0,
    };
    let fieldOpacity = 0;
    if (flying && after > HIT_DELAY - 0.1 && after < finish)
      fieldOpacity = Math.min(ease((after - HIT_DELAY + 0.1) / 0.25), ease((finish - after) / 0.35));
    if (rest === "field" && hit && last && after > finish) {
      fieldOpacity = 1;
      scene.hit = 1;
      scene.landed = 9;
    }
    paint(scene, fieldOpacity);

    if (said === i && last) {
      // 타석 결과 글자: 닿자마자 잠깐. 홈런은 타구가 담장을 넘을 때
      const show = atBat.homeRun ? after > HIT_DELAY + flying - 0.15 && after < finish + 0.2 : after > 0.05 && after < (flying ? finish : 1.7);
      emit({ call: show || (!chain && after < 1.7) });
    }
    if (!last && chain && after > 0.95) {
      i += 1;
      t0 = now;
      said = -1;
      emit({ pitch: i, arrived: false, call: false });
      // 공 하나만 다시 볼 때 마지막 공이면 결과 글자가 꺼진 뒤(1.7초)에 멈춘다. 먼저 멈추면 글자가 켜진 채 남는다
    } else if (after > (chain && last ? finish + 1.1 : last ? 1.8 : 1.3)) {
      running = false;
      emit({ stopped: true });
      return;
    }
    if (pausedAt === null) raf = requestAnimationFrame(frame);
  }

  const wake = () => {
    if (!raf && pausedAt === null) raf = requestAnimationFrame(frame);
  };
  const halt = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  layout();
  paint(lastScene, 0);

  return {
    play(k, c) {
      halt();
      rest = "zone";
      if (pausedAt !== null) pausedAt = clock();
      if (lastIndex < 0) {
        // 공이 없는 타석(고의4구 등): 타자가 선 장면과 결과만
        paint({ i: -1, now: 0, u: 0, after: -1, swing: 0, fan: 0, hit: 0, landed: 0 }, 0);
        emit({ pitch: -1, arrived: true, chain: false, call: true, stopped: true, view: "zone" });
        return;
      }
      i = clamp(k, 0, lastIndex);
      chain = c;
      said = -1;
      t0 = clock();
      if (o.calm) {
        // 움직임 없이 결과 장면으로
        if (c) i = lastIndex;
        chain = false;
        said = i;
        t0 -= 60;
      }
      running = true;
      emit({ pitch: i, arrived: o.calm, chain, call: false, stopped: false, view: "zone" });
      wake();
    },
    show(view) {
      if (lastIndex < 0) return;
      halt();
      rest = view;
      i = lastIndex;
      chain = true;
      said = lastIndex;
      t0 = clock() - 90;
      if (pausedAt !== null) pausedAt = clock();
      running = true;
      emit({ pitch: i, arrived: true, chain: true, call: false, view });
      wake();
    },
    resize() {
      if (dead || o.zone.clientWidth === zone.width) return;
      layout();
      if (!raf) paint(lastScene, lastFieldOpacity);
    },
    redraw() {
      if (!dead && !raf) paint(lastScene, lastFieldOpacity);
    },
    pause() {
      if (pausedAt !== null) return;
      pausedAt = clock();
      halt();
    },
    resume() {
      if (pausedAt === null) return;
      t0 += clock() - pausedAt;
      pausedAt = null;
      if (running) wake();
    },
    destroy() {
      dead = true;
      halt();
      pausedAt = clock();
    },
  };
}
