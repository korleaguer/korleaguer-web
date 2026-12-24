#version 300 es
precision highp float;
// 타자. pose.cjs가 준 관절과 방향으로 몸을 만들고 조명·그림자를 계산한다. 단위 피트
uniform vec2 res,org;uniform float sm,k,F,night,sh,flap;uniform vec3 cam,J[21],cTop,cPant,cCap,cSock,cGl,cSkin,cPipe,cBat,cShoe;uniform sampler2D tx;out vec4 o;
#define HD J[0]
#define LS J[1]
#define RS J[2]
#define LE J[3]
#define RE J[4]
#define LW J[5]
#define RW J[6]
#define LH J[7]
#define RH J[8]
#define LK J[9]
#define RK J[10]
#define LF J[11]
#define RF J[12]
#define BA J[13]
#define BB J[14]
#define FL J[15]
#define FR J[16]
#define HF J[17]
#define PF J[18]
#define CF J[19]
const vec3 UP=vec3(0,1,0);const float TB=.27;
vec3 PC,SC,sy,xp,xc,yp,zp,hfw,hr,hu,bd;float SL;
void setup(){PC=(LH+RH)*.5;SC=(LS+RS)*.5;sy=SC-PC;SL=length(sy);sy/=SL;xp=normalize(RH-LH);xc=normalize(RS-LS);zp=normalize(PF);yp=normalize(cross(zp,xp));hfw=normalize(HF);hr=normalize(cross(UP,hfw));hu=cross(hfw,hr);bd=normalize(BB-BA);}
float h1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0,1);return mix(mix(mix(h1(i),h1(i+e.yxx),f.x),mix(h1(i+e.xyx),h1(i+e.yyx),f.x),f.y),mix(mix(h1(i+e.xxy),h1(i+e.yxy),f.x),mix(h1(i+e.xyy),h1(i+e.yyy),f.x),f.y),f.z);}
float fbm(vec3 p){return .5*vn(p)+.25*vn(p*2.1+3.)+.125*vn(p*4.3+7.)+.0625*vn(p*8.7);}
// 천 주름: 둥근 골이 이어지는 무늬(0~1)
float fold(vec3 p){float n=vn(p),m=vn(p*1.9+vec3(5.3,1.7,9.1));float a=1.-abs(2.*n-1.),b=1.-abs(2.*m-1.);return a*a*.68+b*b*.32;}
float smin(float a,float b,float s){float h=max(s-abs(a-b),0.)/s;return min(a,b)-h*h*s*.25;}
float limb(vec3 p,vec3 a,vec3 b,float r0,float r1,float bul,float at){vec3 d=b-a;float t=clamp(dot(p-a,d)/dot(d,d),0.,1.);float r=mix(r0,r1,t)+bul*exp(-pow((t-at)/.24,2.));return (length(p-a-d*t)-r)*.93;}
float ell(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a*(a-1.)/b;}
// 신발 갑피(발 좌표: 옆, 위, 앞)
float shoe(vec3 s){return smin(smin(ell(s-vec3(0,-.050,-.05),vec3(.138,.180,.195)),ell(s-vec3(0,-.090,.24),vec3(.152,.132,.34)),.12),ell(s-vec3(0,-.122,.47),vec3(.152,.098,.20)),.10);}
float ring(vec3 p,vec3 c,vec3 u,float R,float r){vec3 q=p-c;float h=dot(q,u);return length(vec2(length(q-u*h)-R,h))-r;}
struct Hit{float d;float m;vec3 q;};
void u(inout Hit h,float d,float m,vec3 q){if(d<h.d){h.d=d;h.m=m;h.q=q;}}
// 몸통: 골반에서 어깨까지. q = (오른쪽, 척추 따라, 앞), t = 척추 위 위치(0 골반 ~ 1 어깨)
float torso(vec3 p,out vec3 q,out float t){vec3 d=p-PC;t=dot(d,sy)/SL;float tc=clamp(t,-.05,1.01);vec3 x=normalize(mix(xp,xc,smoothstep(.10,.88,tc)));x=normalize(x-sy*dot(x,sy));vec3 z=cross(x,sy),e=p-(PC+sy*tc*SL);q=vec3(dot(e,x),dot(e,sy),dot(e,z));
 float w=mix(.505,.480,smoothstep(0.,.25,tc));w=mix(w,.585,smoothstep(.27,.62,tc));w=mix(w,.650,smoothstep(.60,.86,tc));w=mix(w,.52,smoothstep(.90,1.01,tc));
 float dd=mix(.362,.350,smoothstep(0.,.25,tc));dd=mix(dd,.430,smoothstep(.30,.72,tc));dd=mix(dd,.335,smoothstep(.84,1.01,tc));
 float zc=.035*smoothstep(.40,.74,tc)-.045*smoothstep(.72,1.,tc);vec3 v=vec3(q.x/w,(q.z-zc)/dd,q.y/.26);v=abs(v);float r=pow(pow(v.x,2.5)+pow(v.y,2.5)+pow(v.z,2.5),.4);return (r-1.)*min(w,dd)*.82;}
Hit map(vec3 p){Hit h=Hit(1e3,0.,vec3(0));float bnd=length(p-(PC+vec3(0,.7,0)))-5.6;if(bnd>1.2){h.d=bnd;return h;}
 vec3 q;float t;float tor=torso(p,q,t);
 if(tor<.35){float up=smoothstep(TB+.030,TB+.055,t),an=atan(q.x,q.z);float f1=fold(vec3(an*1.9+t*1.3,t*2.6,2.)),f2=fold(vec3(q.x*3.+t*4.,t*5.-q.x*2.,q.z*3.));float bl=exp(-pow((t-TB-.105)/.075,2.));
  tor-=up*(.016+.034*bl+(f1-.45)*.030*(1.-.55*smoothstep(.5,.95,t))+(f2-.45)*.009)+(1.-up)*smoothstep(TB-.040,TB-.032,t)*.014;}
 // 어깨·소매·목깃은 저지와 한 덩어리. 어깨 관절은 목 밑동보다 낮고, 그 사이를 승모근이 비스듬히 잇는다
 float skin=1e3;
 for(int i=0;i<2;i++){vec3 S=i==0?LS:RS,E=i==0?LE:RE,W=i==0?LW:RW,ad=normalize(E-S),ce=mix(S,E,.86);
  float sl=limb(p,S,ce,.244,.222,0.,.5);sl-=.022*(fold(p*vec3(3.4,2.4,3.4)+float(i)*4.)-.45);sl=max(sl,dot(p-ce,ad)-.015*vn(p*9.));
  tor=smin(tor,sl,.15);tor=smin(tor,length(p-S+sy*.045)-.228,.20);
  skin=min(skin,min(limb(p,S,E,.200,.158,.030,.42),limb(p,E,W,.158,.108,.032,.26)));skin=min(skin,length(p-E)-.150);}
 {vec3 e=p-(SC+sy*.07);vec3 z=cross(xc,sy);tor=smin(tor,ell(vec3(dot(e,xc),dot(e,sy)-.03,dot(e,z)+.03),vec3(.52,.190,.275)),.17);}
 // 골반·엉덩이·다리(바지)
 vec3 e=p-PC,pq=vec3(dot(e,xp),dot(e,yp),dot(e,zp));float glu=min(ell(pq-vec3(-.178,-.10,-.090),vec3(.225,.245,.172)),ell(pq-vec3(.178,-.10,-.090),vec3(.225,.245,.172)));
 float body=smin(tor,glu,.17),legs=1e3;vec3 lq=vec3(0);
 for(int i=0;i<2;i++){vec3 H=(i==0?LH:RH)-yp*.03,K=i==0?LK:RK,A=i==0?LF:RF,f=normalize(i==0?FL:FR),sd=normalize(A-K),cu=mix(K,A,.60);
  float l=smin(limb(p,H,K,.325,.250,.028,.30),limb(p,K,cu,.256,.200,.042,.40),.09);
  if(l<.3){float kn=exp(-pow(length(p-K)/.38,2.)),cr=exp(-pow(length(p-H)/.55,2.));float ii=float(i)*7.;float lg=fold(vec3((p.x+p.z)*1.5+p.y*.8,p.y*1.0-p.z*.4,(p.x-p.z)*1.5)+ii),hz=fold(vec3(p.x*1.2+p.y*1.1,p.y*4.2+p.z*1.3,p.z*1.2)+ii+3.);l-=(lg-.45)*.030*(1.-.5*kn)+(hz-.3)*(.040*kn+.030*cr);}
  l=max(l,dot(p-cu,sd)-.010*vn(p*8.));l=min(l,ring(p,cu-sd*.025,sd,.196,.026));
  if(l<legs){legs=l;lq=vec3(float(i),dot(p-K,sd),0.);}
  u(h,limb(p,mix(K,A,.5),A+sd*.02,.182,.122,.036,.24),5.,vec3(0));
  vec3 fx=normalize(cross(UP,f)),fy=cross(f,fx),s=vec3(dot(p-A,fx),dot(p-A,fy),dot(p-A,f));
  // 밑창은 갑피를 자른 단면과 같은 윤곽이다(더 넓으면 신발 밑에 판을 댄 것처럼 보인다)
  u(h,max(shoe(s),-(s.y+.150))*.9,6.,s);
  u(h,max(abs(s.y+.193)-.043,shoe(vec3(s.x,-.150,s.z))-.012)*.85,7.,s);}
 if(legs<body)u(h,smin(body,legs,.17)*.80,2.,lq);else u(h,smin(body,legs,.17)*.80,1.,vec3(q.x,t,q.z));
 u(h,skin,4.,vec3(0));
 // 장갑 낀 손과 방망이
 for(int i=0;i<2;i++){vec3 c=BA+bd*(i==0?.25:-.07),W=i==0?LW:RW;vec3 a=p-c;float s=clamp(dot(a,bd),-.105,.105);float g=length(a-bd*s)-.112;g=smin(g,limb(p,W,c+normalize(W-c)*.06,.104,.112,0.,.5),.07);g+=.006*sin(dot(a,bd)*62.+1.)*smoothstep(.06,.11,length(a-bd*dot(a,bd)));u(h,g*.9,9.,vec3(float(i),length(p-W),0.));}
 {vec3 K=BA-bd*.30;float s=dot(p-K,bd),L=2.80;float r=mix(.041,.050,smoothstep(.1,.9,s));r=mix(r,.108,smoothstep(.95,2.05,s));r=mix(r,.098,smoothstep(2.5,2.8,s));float x=length(p-K-bd*clamp(s,0.,L));float b=max(x-r,max(-s,s-L));b=min(b,length(vec2(max(x-.064,0.),s-.02))-.022);u(h,b*.85,10.,vec3(s,x,0));}
 // 목·머리·헬멧
 vec3 hq=p-HD,z=vec3(dot(hq,hr),dot(hq,hu),dot(hq,hfw));
 float hs=ell(z-vec3(0,.03,-.03),vec3(.262,.325,.312));hs=smin(hs,ell(z-vec3(0,-.185,.095),vec3(.195,.165,.200)),.11);hs=smin(hs,limb(p,SC+sy*.10,HD-hu*.22-hfw*.03,.212,.182,0.,.5),.09);hs=smin(hs,ell(z-vec3(0,-.04,.31),vec3(.036,.07,.05)),.05);hs=min(hs,ell(vec3(abs(z.x)-.262,z.y+.045,z.z+.025),vec3(.030,.086,.054)));u(h,hs,4.,z+vec3(0,0,20.));
 float cut=-.005-.115*smoothstep(.05,-.28,z.z);cut=mix(cut,-.315,smoothstep(.10,.20,z.x*flap)*smoothstep(.25,.15,abs(z.z+.03)));
 float hel=max(ell(z-vec3(0,.085,-.02),vec3(.338,.356,.398)),-ell(z-vec3(0,.08,-.02),vec3(.306,.326,.366)));hel=max(hel,cut-z.y);float br=max(ell(z-vec3(0,.040,.385),vec3(.255,.028,.265)),.19-z.z);hel=smin(hel,br,.03);u(h,hel*.85,11.,z);
 return h;}
vec3 nrm(vec3 p){vec2 e=vec2(.0030,-.0030);return normalize(e.xyy*map(p+e.xyy).d+e.yyx*map(p+e.yyx).d+e.yxy*map(p+e.yxy).d+e.xxx*map(p+e.xxx).d);}
float shd(vec3 p,vec3 l,float kk){float r=1.,t=.03;for(int i=0;i<36;i++){float d=map(p+l*t).d;r=min(r,kk*d/t);t+=clamp(d,.02,.35);if(r<.01||t>6.)break;}return clamp(r,0.,1.);}
float occ(vec3 p,vec3 n){float a=0.,s=1.;for(int i=1;i<6;i++){float hh=.06*float(i)*float(i)*.55;a+=(hh-map(p+n*hh).d)*s;s*=.62;}return clamp(1.-1.5*a,0.,1.);}
float ggx(vec3 n,vec3 v,vec3 l,float r){vec3 hv=normalize(v+l);float a=r*r,nh=max(dot(n,hv),0.),d=nh*nh*(a*a-1.)+1.;float Dd=a*a/(3.1416*d*d);float nl=max(dot(n,l),0.),nv=max(dot(n,v),.001),kk=(r+1.)*(r+1.)/8.;float G=nl/(nl*(1.-kk)+kk)/(nv*(1.-kk)+kk);float fr=.04+.96*pow(1.-max(dot(hv,v),0.),5.);return Dd*G*fr*.25;}
vec3 env(vec3 d){if(night>.5){vec3 c=mix(vec3(.030,.040,.030),vec3(.020,.032,.065),smoothstep(-.1,.1,d.y));for(int i=0;i<6;i++){float a=float(i)*1.05+.35;vec3 l=normalize(vec3(sin(a),.42,cos(a)));c+=vec3(1.,.96,.9)*9.*smoothstep(.985,.995,dot(d,l));}return c;}
 return mix(vec3(.22,.16,.10),mix(vec3(.65,.76,.88),vec3(.20,.38,.68),smoothstep(0.,.7,d.y)),smoothstep(-.08,.05,d.y))+vec3(1.,.95,.85)*12.*smoothstep(.99,.997,dot(d,normalize(vec3(-.55,.62,.28))));}
void main(){setup();vec2 fc=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);vec2 j=fract(vec2(.5)+sm*vec2(.7548777,.5698403));vec2 s=(fc+j-.5)/k-org;vec3 ro=cam,rd=normalize(vec3(s.x/F,-s.y/F,1.));
 float t=10.;Hit h;bool ok=false;for(int i=0;i<160;i++){h=map(ro+rd*t);if(h.d<.00016*t){ok=true;break;}t+=h.d*.9;if(t>27.)break;}
 vec3 L0=normalize(vec3(-.50,.70,-.42)),L1=normalize(vec3(.75,.50,.55)),L2=normalize(vec3(-.80,.42,.70));vec3 C0=vec3(1.75,1.78,1.85),C1=vec3(3.1,3.15,3.4),C2=vec3(2.3,2.35,2.6);
 if(night<.5){L0=normalize(vec3(-.55,.62,-.30));C0=vec3(3.5,3.25,2.8);C1=vec3(1.0,1.15,1.4);C2=vec3(.8,.95,1.2);}
 if(!ok){float a=0.;if(rd.y<0.){float tg=-ro.y/rd.y;vec3 g=ro+rd*tg;vec3 c=(LF+RF)*.5;vec2 zz=(g.xz-c.xz-vec2(.35,0.))/vec2(2.3,2.9);float w=exp(-dot(zz,zz));if(w>.02){float s0=1.-shd(g+vec3(0,.02,0),L0,5.),s1=1.-shd(g+vec3(0,.02,0),L1,6.),s2=1.-shd(g+vec3(0,.02,0),L2,6.);float ao=1.-occ(g,UP);a=(night>.5?clamp(s0*.30+s1*.30+s2*.24+ao*.45,0.,.85):clamp(s0*.58+ao*.5,0.,.85))*w;}}o=vec4(0,0,0,a*sh);return;}
 vec3 p=ro+rd*t,n=nrm(p),v=-rd;int m=int(h.m+.5);vec3 q=h.q;vec3 c=vec3(.5);float r=.8,wrap=0.;
 if(m==1&&q.y<TB+.034){if(q.y>TB-.036){c=vec3(.016);r=.34;}else m=2;}
 if(m==1&&q.y>=TB+.034){c=cTop;r=.80;n=normalize(n+(vec3(vn(p*70.),vn(p*70.+9.),vn(p*70.+19.))-.5)*.09);
  if(q.z<0.){vec2 uv=vec2(q.x/1.20+.5,(q.y-.28)/.72);if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){vec4 T=texture(tx,uv);c=mix(c,T.rgb,T.a);}}}
 else if(m==2){c=cPant;r=.86;n=normalize(n+(vec3(vn(p*70.),vn(p*70.+9.),vn(p*70.+19.))-.5)*.08);
  if(h.m>1.5){int i=int(q.x+.5);vec3 H=i==0?LH:RH,K=i==0?LK:RK,A=i==0?LF:RF;vec3 hx=xp*(i==0?-1.:1.),ax=q.y<0.?normalize(H-K):normalize(K-A),dv=p-K;dv-=ax*dot(dv,ax);vec3 fw=normalize(cross(hx,ax));c=mix(c,cPipe,smoothstep(.030,.020,abs(dot(dv,fw)))*step(0.,dot(dv,hx)));}}
 else if(m==4){c=cSkin;r=.52;wrap=.25;c*=.93+.14*fbm(p*9.);if(q.z>10.){vec3 z=q-vec3(0,0,20.);float hair=smoothstep(.03,-.04,z.z+.5*max(0.,-z.y-.17))*smoothstep(-.31,-.24,z.y);c=mix(c,vec3(.016,.013,.011),hair);if(hair>.5){r=.6;n=normalize(n+(vn(p*vec3(120.,20.,120.))-.5)*.5);}}}
 else if(m==5){c=cSock;r=.85;c*=.9+.15*sin(p.x*160.+p.z*160.);}
 else if(m==6){c=cShoe;r=.36;float w=smoothstep(.02,.0,abs(q.y+.10-.10*sin(q.z*5.))-.016)*step(.02,q.z);c=mix(c,vec3(.72),w*.8);}
 else if(m==7){c=cShoe*1.6+.012;r=.6;}
 else if(m==9){c=mix(vec3(.030),cGl,smoothstep(.18,.20,q.y));if(q.y>.275)c=vec3(.03);r=.46;n=normalize(n+(vn(p*60.)-.5)*.10);}
 else if(m==10){float gr=vn(vec3(q.x*2.,p.x*60.,p.z*60.));c=cBat*(.82+.36*gr);r=.24;if(q.x<.95)c=mix(c,vec3(.10,.08,.06),.5);if(abs(q.x-1.72)<.014)c*=.25;}
 else if(m==11){c=cCap;r=.17;}
 float ao=occ(p,n);vec3 col=vec3(0);
 for(int i=0;i<3;i++){vec3 l=i==0?L0:i==1?L1:L2,lc=i==0?C0:i==1?C1:C2;float nl=dot(n,l),df=clamp((nl+wrap)/(1.+wrap),0.,1.);if(df>0.){float s0=shd(p+n*.012,l,9.);vec3 k0=c*df;if(wrap>0.)k0+=c*vec3(.30,.06,.02)*df*(1.-df);col+=(k0+ggx(n,v,l,r)*3.1416*max(nl,0.))*lc*s0;}}
 vec3 amb=night>.5?mix(vec3(.10,.085,.065),vec3(.115,.135,.190),n.y*.5+.5):mix(vec3(.38,.29,.20),vec3(.44,.56,.76),n.y*.5+.5);col+=c*amb*ao*1.15;
 float fr0=.04+.96*pow(1.-max(dot(n,v),0.),5.);vec3 rf=reflect(rd,n);if(r<.4)col+=env(rf)*fr0*ao*(1.-r)*1.6;else col+=amb*pow(1.-max(dot(n,v),0.),4.)*.55*ao;
 o=vec4(col,1.);}
