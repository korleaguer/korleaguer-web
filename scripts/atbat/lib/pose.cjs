// 좌타 스윙 자세. 뼈 길이는 고정이고 각도와 손발 위치만 움직인다(2관절 IK). 단위 피트, 키 6.0
// 방향 각도 θ: 0 = 홈플레이트를 봄(-x), 90 = 투수를 봄(+z)
(function(){
const D=Math.PI/180,add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(a[0],a[1],a[2]),nrm=a=>mul(a,1/(len(a)||1)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const UP=[0,1,0],fwd=t=>[-Math.cos(t*D),0,Math.sin(t*D)],rgt=t=>[Math.sin(t*D),0,Math.cos(t*D)],comb=(...p)=>{let o=[0,0,0];for(let i=0;i<p.length;i+=2)o=add(o,mul(p[i],p[i+1]));return o},ortho=(v,n)=>nrm(sub(v,mul(n,dot(v,n))));
const TH=1.45,SH=1.40,UA=.98,FA=.86,HIP=.30,SHW=.62,SP=1.72,NK=.80,BAT=2.8,KNOB=.30,SWEET=1.9;
function ik(A,T,l1,l2,pole,name,warn){const v=sub(T,A),dir=nrm(v);let d=len(v);if(d>l1+l2-.012){if(warn&&d>l1+l2+.04)warn.push(name+' '+(d-l1-l2).toFixed(2)+' 모자람');d=l1+l2-.012}d=Math.max(d,Math.abs(l1-l2)+.05);const a=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-a*a)),J=comb(A,1,dir,a,ortho(pole,dir),h);return[J,comb(J,1,nrm(sub(comb(A,1,dir,d),J)),l2)]}
// pel 골반 가운데 · py 골반 방향 · cy 가슴 방향 · bw 홈 쪽 숙임 · bn 투수 쪽 기움 · hy/hp 고개
// L/R 발: [앞꿈치 x, z, 방향, 뒤꿈치 들림, 높이] · g 가슴 기준 손 [오른쪽, 위, 앞] · bat [방위, 올림] · eL/eR 팔꿈치가 향하는 쪽(가슴 기준)
const KEYS=[
 {t:0,   pel:[2.88,2.89,.14], py:8,  cy:6,  bw:9, bn:0,  hy:85,hp:-3,  L:[2.35,-.85,5,0,0],   R:[2.40,1.30,10,0,0],    g:[-.58,-.06,.98],bat:[-125,50],eL:[-.72,-.68,-.10],eR:[.25,-.9,.3]},
 {t:.45, pel:[2.96,2.85,-.02],py:2,  cy:-8, bw:13,bn:-2, hy:82,hp:-4,  L:[2.35,-.85,5,0,0],   R:[2.42,1.70,14,14,.30], g:[-.88,.02,.86], bat:[-146,48],eL:[-.72,-.62,-.25],eR:[.2,-.9,.35]},
 {t:.72, pel:[2.94,2.76,.60], py:30, cy:6,  bw:17,bn:2,  hy:78,hp:-8,  L:[2.35,-.85,12,10,0], R:[2.45,2.25,30,0,0],    g:[-.88,-.02,.84],bat:[-156,40],eL:[-.65,-.72,-.20],eR:[.2,-.9,.35]},
 {t:.88, pel:[2.90,2.72,.68], py:68, cy:42, bw:21,bn:-4, hy:68,hp:-16, L:[2.42,-.70,50,40,0], R:[2.45,2.25,30,0,0],    g:[-.30,-.62,.80],bat:[-92,4],  eL:[-.5,-.8,-.3], eR:[.3,-.8,.5]},
 {t:1,   pel:[2.88,2.72,.78], py:88, cy:70, bw:23,bn:-8, hy:56,hp:-30, L:[2.45,-.55,75,55,0], R:[2.45,2.25,30,0,0],    g:null,           bat:[8,null], eL:[-.4,-.85,-.3],eR:[.5,-.6,.6]},
 {t:1.12,pel:[2.86,2.74,.86], py:95, cy:98, bw:19,bn:-7, hy:60,hp:-28, L:[2.50,-.42,84,64,0], R:[2.45,2.25,32,0,0],    g:[.10,-.72,1.5], bat:[62,2],   eL:[-.3,-.9,.2],  eR:[.4,-.8,.4]},
 {t:1.35,pel:[2.85,2.78,.96], py:100,cy:126,bw:13,bn:-3, hy:82,hp:-10, L:[2.52,-.34,90,68,0], R:[2.45,2.25,36,0,0],    g:[.55,-.10,.80], bat:[158,24], eL:[-.2,-.8,.5],  eR:[.9,-.4,-.1]},
 {t:1.8, pel:[2.85,2.80,1.02], py:100,cy:136,bw:8, bn:0,  hy:88,hp:-4,  L:[2.52,-.30,90,70,0], R:[2.45,2.25,36,0,0],    g:[.78,.05,.38],  bat:[232,8],  eL:[-.1,-.7,.6],  eR:[.9,-.5,-.3]}];
const frame=k=>{const us=nrm([-Math.tan(k.bw*D),1,Math.tan(k.bn*D)]),rc=ortho(rgt(k.cy),us),fc=cross(rc,us),C=comb(k.pel,1,us,SP);return{us,rc,fc,C}};
function keys(yb){return KEYS.map(k=>{k={...k,bat:[...k.bat]};if(!k.g){const ep=-28+23.5*(yb-2.2),ph=k.bat[0];k.bat[1]=ep;const d=[-Math.cos(ep*D)*Math.cos(ph*D),Math.sin(ep*D),Math.cos(ep*D)*Math.sin(ph*D)],G=comb([0,yb,1.8],1,d,-SWEET),F=frame(k),v=sub(G,F.C);k.g=[dot(v,F.rc),dot(v,F.us),dot(v,F.fc)]}return k})}
// 열쇠 자세 사이는 속도가 이어지게(Catmull-Rom) 잇는다
function lerpK(K,t){t=Math.min(K.at(-1).t,Math.max(0,t));let i=0;while(i<K.length-2&&t>K[i+1].t)i++;const a=K[i],b=K[i+1],h=b.t-a.t,u=(t-a.t)/h,p=K[i-1],n=K[i+2],o={};
 const f=(va,vb,vp,vn)=>{const m0=p?(vb-vp)/(b.t-p.t):0,m1=n?(vn-va)/(n.t-a.t):0,u2=u*u,u3=u2*u;return(2*u3-3*u2+1)*va+(u3-2*u2+u)*h*m0+(-2*u3+3*u2)*vb+(u3-u2)*h*m1};
 for(const key in a){if(key=='t')continue;o[key]=Array.isArray(a[key])?a[key].map((v,j)=>f(v,b[key][j],p&&p[key][j],n&&n[key][j])):f(a[key],b[key],p&&p[key],n&&n[key])}
 for(const s of'LR'){o[s][3]=Math.max(0,o[s][3]);o[s][4]=Math.max(0,o[s][4])}return o}
function solve(k,warn){const{us,rc,fc,C}=frame(k),P=k.pel,up2=nrm(comb(UP,.55,us,.45)),rp=ortho(rgt(k.py),up2),fp=cross(rp,up2);
 const lS=comb(C,1,rc,-SHW),rS=comb(C,1,rc,SHW),lH=comb(P,1,rp,-HIP),rH=comb(P,1,rp,HIP),un=nrm(comb(us,.45,UP,.55)),hd=comb(C,1,un,NK),hf=nrm(comb(fwd(k.hy),Math.cos(k.hp*D),UP,Math.sin(k.hp*D)));
 const foot=F=>{const[x,z,yaw,lift,h]=F,f=fwd(yaw),c=Math.cos(lift*D),s=Math.sin(lift*D),d=comb(f,c,UP,-s),n=comb(UP,c,f,s);return{d,f,ank:comb([x,h+.03,z],1,d,-.42,n,.21)}},L=foot(k.L),R=foot(k.R);
 const leg=(H,ft,side,nm)=>ik(H,ft.ank,TH,SH,nrm(comb(ft.f,.6,fp,.4,UP,.1,rp,side*.1)),nm,warn),[lK,lF]=leg(lH,L,-1,'왼다리'),[rK,rF]=leg(rH,R,1,'오른다리');
 const[ph,ep]=k.bat,d=[-Math.cos(ep*D)*Math.cos(ph*D),Math.sin(ep*D),Math.cos(ep*D)*Math.sin(ph*D)],G=comb(C,1,rc,k.g[0],us,k.g[1],fc,k.g[2]),Hb=comb(G,1,d,-.07),Ht=comb(G,1,d,.25);
 const arm=(S,H,pole,nm)=>{const W=comb(H,1,ortho(sub(S,H),d),.2);return ik(S,W,UA,FA,nrm(comb(rc,pole[0],us,pole[1],fc,pole[2])),nm,warn)},[lE,lW]=arm(lS,Ht,k.eL,'왼팔'),[rE,rW]=arm(rS,Hb,k.eR,'오른팔');
 return{hd,lS,rS,lE,rE,lW,rW,lH,rH,lK,rK,lF,rF,a:G,b:comb(G,1,d,BAT-KNOB),fl:L.d,fr:R.d,hf,pf:fp,cf:fc,us,hb:Hb,ht:Ht}}
const cache={};const pose=(t,yb=2.6,warn)=>solve(lerpK(cache[yb]||(cache[yb]=keys(yb)),t),warn);
const ORDER=['hd','lS','rS','lE','rE','lW','rW','lH','rH','lK','rK','lF','rF','a','b','fl','fr','hf','pf','cf','us'];
const api={pose,ORDER,J:(t,yb)=>{const p=pose(t,yb);return ORDER.map(k=>p[k])},KT:KEYS.map(k=>k.t)};
if(typeof module!='undefined')module.exports=api;else Object.assign(window,{P5:api});})();
