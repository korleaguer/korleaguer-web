// 셰이더 그림을 여러 번 겹쳐 뽑는 틀. 조각(tile)으로 나눠 GPU가 멈추지 않게 한다.
window.shoot=(frag,w,h,spp,uni,{tile=256,type='image/webp',q=.86,tex,per}={})=>{
 const c=window.__c||(window.__c=document.createElement('canvas'));c.width=w;c.height=h;
 const gl=window.__gl||(window.__gl=c.getContext('webgl2',{alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true,antialias:false}));gl.getExtension('EXT_color_buffer_float');gl.getExtension('EXT_float_blend');
 const vs=`#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0,1);}`,mk=(f)=>{const P=window.__P||(window.__P={});if(P[f])return P[f];const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,f]]){const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));gl.attachShader(p,o)}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return P[f]=p};
 const p=mk(frag),fin=mk(`#version 300 es
precision highp float;uniform sampler2D t;uniform float n;out vec4 o;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec4 c=texelFetch(t,ivec2(gl_FragCoord.xy),0)/n;vec3 k=c.a>0.?c.rgb/c.a:vec3(0);k=pow(aces(k),vec3(1./2.2));o=vec4(k*c.a,c.a);}`);
 const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,w,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
 const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.disable(gl.SCISSOR_TEST);gl.clear(gl.COLOR_BUFFER_BIT);
 gl.useProgram(p);const L=n=>gl.getUniformLocation(p,n);gl.uniform2f(L('res'),w,h);
 if(tex){const d=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,d);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,1);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,0);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.uniform1i(L('tx'),1)}
 for(const k in uni){const v=uni[k],l=L(k);if(typeof v=='number')gl.uniform1f(l,v);else if(Array.isArray(v[0]))gl.uniform3fv(l,v.flat());else gl['uniform'+v.length+'fv'](l,v)}
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.enable(gl.SCISSOR_TEST);const px=new Float32Array(4);
 for(let y=0;y<h;y+=tile)for(let x=0;x<w;x+=tile){gl.scissor(x,y,tile,tile);for(let s=0;s<spp;s++){gl.uniform1f(L('sm'),s);if(per)gl.uniform3fv(L('J'),per[s].flat());gl.drawArrays(gl.TRIANGLES,0,3)}gl.readPixels(x,y,1,1,gl.RGBA,gl.FLOAT,px)}
 gl.disable(gl.SCISSOR_TEST);gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.useProgram(fin);gl.uniform1i(gl.getUniformLocation(fin,'t'),0);gl.uniform1f(gl.getUniformLocation(fin,'n'),spp);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.drawArrays(gl.TRIANGLES,0,3);const u=c.toDataURL(type,q);gl.deleteTexture(t);gl.deleteFramebuffer(fb);return u};
