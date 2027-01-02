#version 300 es
precision highp float;
// 구장 배경. 단위 피트. x 오른쪽, y 위, z 투수 쪽(홈플레이트 끝이 0)
uniform vec2 res;uniform float sm,night,k,ap,focus;uniform vec3 cam,tone;uniform vec2 org;uniform float F,tilt,pano;out vec4 o;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h2(vec2 p){return vec2(h1(p),h1(p+17.7));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
float fence(float a){float d=abs(a)*57.3;return d<45.?398.-68.*(d/45.)*(d/45.):max(75.,330.-(d-45.)*4.6);}
float box(vec2 p,vec2 a,vec2 b,float e){vec2 q=smoothstep(a-e,a+e,p)*(1.-smoothstep(b-e,b+e,p));return q.x*q.y;}
vec3 sky(vec3 d){float e=max(d.y,0.);
 if(night>.5){vec3 c=mix(vec3(.012,.021,.044),vec3(.0022,.0038,.010),smoothstep(0.,.30,e));return c+vec3(.020,.028,.046)*exp(-e*16.);}
 vec3 c=mix(vec3(.62,.76,.90),vec3(.13,.33,.66),smoothstep(-.02,.30,e));float n=fbm(vec2(d.x*7.+3.,e*20.+1.));float m=smoothstep(.50,.80,n)*smoothstep(.0,.10,e);return mix(c,vec3(.95,.97,1.),m*.75);}
vec3 lamps(float th,float y,float dist){ // 조명탑
 vec3 c=vec3(0);for(int i=0;i<8;i++){float a=(float(i)-3.5)*.155+.03;float x=(th-a)*dist;vec2 q=vec2(x,y-104.);if(abs(q.x)<17.&&abs(q.y)<10.){vec2 g=vec2(8.4,6.6),u=fract(q/g+.5)-.5;c+=night>.5?vec3(1.,.95,.86)*46.*smoothstep(1.05,.8,length(u*g)):vec3(.0);c+=.001;}
  if(night>.5)c+=vec3(.75,.85,1.)*.085*exp(-length(q*vec2(1.,1.15))/22.);}return c;}
vec3 crowd(float s,float r,float th){ // s: 좌석 따라 옆으로, r: 뒤로
 float row=floor(r/2.7);vec2 id=vec2(floor(s/1.9+h1(vec2(row,3.))*3.),row);float ais=smoothstep(.9,1.4,abs(mod(s+900.,38.)-19.)-0.);float occ=step(h1(id),night>.5?.86:.78);
 vec3 seat=night>.5?vec3(.012,.022,.045):vec3(.05,.10,.17);float q=h1(id+7.);vec3 sh=q<.30?vec3(.55,.56,.60):q<.48?tone:q<.62?vec3(.05,.07,.13):q<.74?vec3(.42,.12,.10):q<.86?vec3(.16,.20,.30):vec3(.50,.40,.28);
 vec2 f=vec2(fract(s/1.9+h1(vec2(row,3.))*3.)-.5,fract(r/2.7));float body=smoothstep(.48,.36,abs(f.x))*smoothstep(.0,.08,f.y)*smoothstep(.98,.7,f.y);vec3 c=mix(seat,mix(sh,vec3(.45,.27,.18),smoothstep(.55,.65,f.y)*.8),occ*body);c=mix(vec3(.10,.11,.13),c,ais);return c*(night>.5?.115:.62)*(.72+.5*h1(id+3.));}
vec3 ground(vec3 p){float r=length(p.xz),th=atan(p.x,p.z);
 vec3 L=night>.5?vec3(.62,.64,.70):vec3(1.36,1.30,1.20);
 float n=fbm(p.xz*1.3),n2=fbm(p.xz*9.),g=vn(p.xz*46.);
 vec3 dirt=mix(vec3(.190,.103,.064),vec3(.300,.176,.114),n*.75+n2*.35);dirt*=.80+.34*g;dirt*=.93+.10*sin(p.z*7.+n*9.+p.x*.6);
 float st=step(.5,fract((p.x*.7071+p.z*.7071)/36.)),st2=step(.5,fract((p.x*.7071-p.z*.7071)/36.));float inf=step(.5,fract(p.x/11.+.25));
 vec3 grass=mix(vec3(.030,.082,.030),vec3(.046,.118,.042),r>150.?abs(st-st2):inf);grass*=.80+.42*fbm(p.xz*2.7);grass*=.80+.4*vn(p.xz*vec2(38.,11.));
 float e=.10+.004*r,hc=smoothstep(13.+e,13.-e,length(p.xz-vec2(0,.7))+.22*(n2-.5));
 vec2 q=vec2(abs(p.x),p.z);float ld=max(p.z-q.x,0.);float arc=length(p.xz-vec2(0,60.5));
 float ins=smoothstep(-e,e,(p.z-q.x)*.7071-3.)*smoothstep(e,-e,q.x+abs(p.z-63.6)-61.); // 내야 잔디
 float skin=smoothstep(95.+e,95.-e,arc)*step(q.x-4.,p.z);float mound=smoothstep(9.+e,9.-e,length(p.xz-vec2(0,59.)));
 float foul=smoothstep(3.+e,3.-e,abs(p.z-q.x)*.7071)*step(0.,p.z);float trk=smoothstep(-e,e,r-fence(th)+15.);
 vec3 c=grass;c=mix(c,dirt,skin);c=mix(c,grass,ins);c=mix(c,dirt,max(max(hc,mound),max(foul,trk)));
 // 분필 줄
 float w=.17,cn=.72+.5*n2,ez=.018+.0007*r;float ch=0.;for(int i=0;i<2;i++){float x0=1.21,x1=5.21;vec2 a=vec2(q.x,p.z-.71);float s=box(a,vec2(x0,-3.),vec2(x0+w*2.,3.),ez)+box(a,vec2(x1-w*2.,-3.),vec2(x1,3.),ez)+box(a,vec2(x0,3.-w*2.),vec2(x1,3.),ez)+box(a,vec2(x0,-3.),vec2(x1,-3.+w*2.),ez);ch=max(ch,min(s,1.));}
 float fl=smoothstep(.17+ez,.17-ez,abs(p.z-q.x)*.7071)*step(4.6,p.z);ch=max(ch,fl);c=mix(c,vec3(.80,.79,.76)*(.85+.2*n),clamp(ch*cn*1.25,0.,1.)*(.78+.22*smoothstep(.25,.6,n2)));
 // 홈플레이트
 vec2 z=p.xz;float pl=max(max(abs(z.x)-.71,z.y-1.42),(-z.y+abs(z.x))*.7071);float rim=smoothstep(.10,.0,pl);c*=mix(1.,.55,rim);c=mix(c,vec3(.90,.90,.89)*(.90+.10*n2)*(1.-.10*smoothstep(-.09,-.03,pl)),smoothstep(.012,-.012,pl));
 float ru=box(p.xz,vec2(-1.,60.2),vec2(1.,60.75),.03);c=mix(c,vec3(.85),ru);
 return c*L*(night>.5?mix(1.,.62,smoothstep(60.,390.,r)):1.);}
// 담장에서 k0 뒤, 높이 y0부터 기울기 sl로 올라가는 면과 만나는 곳
float hitW(vec3 ro,vec3 rd,float off,float t){float hz=length(rd.xz);for(int i=0;i<14;i++){vec3 p=ro+rd*t;t+=(fence(atan(p.x,p.z))+off-length(p.xz))/hz*.8;}return t;}
float hitS(vec3 ro,vec3 rd,float sl,float y0,float k0,float t){float hz=length(rd.xz);for(int i=0;i<18;i++){vec3 p=ro+rd*t;float e=p.y-(y0+sl*(length(p.xz)-fence(atan(p.x,p.z))-k0));t-=e/(rd.y-sl*hz)*.8;}return t;}
vec3 scene(vec3 ro,vec3 rd){float th=atan(rd.x,rd.z);
 float tg=rd.y<0.?-ro.y/rd.y:1e9;vec3 col=sky(rd);
 float hz=length(rd.xz);float tr=hitW(ro,rd,0.,(fence(th)-dot(ro.xz,rd.xz)/hz)/hz);
 // 높은 카메라(타구 화면)에서만: 베이스를 그리고, 잔디를 조금 밝게, 먼 외야를 조금 어둡게 한다
 bool high=cam.y>14.;vec3 pg=ro+rd*tg;if(tg<1e8){float ag=atan(pg.x,pg.z),rg=length(pg.xz)-fence(ag);if(rg<0.){vec3 g=ground(pg);vec3 g0=mix(g,night>.5?vec3(.016,.026,.05):vec3(.5,.6,.7),1.-exp(-tg*(night>.5?.00022:.00030)));if(!high)return g0;
   for(int i=0;i<3;i++){vec2 b=i==0?vec2(63.6,63.6):i==1?vec2(0,127.3):vec2(-63.6,63.6);vec2 q=abs(pg.xz-b);g=mix(g,vec3(night>.5?.75:.95),smoothstep(2.9,2.5,q.x+q.y));}
   g*=1.12-.45*smoothstep(150.,420.,length(pg.xz-vec2(0,130.)));return mix(g0,g*(night>.5?1.25:.92),.45);}
  if(high&&pg.z<150.){if(rg<5.)return night>.5?vec3(.010,.022,.028):vec3(.030,.085,.072);return crowd(ag*300.,rg,ag)*(1.-.5*smoothstep(0.,120.,rg));}}
 if(high&&abs(th)>.985)return col; // 외야 관중석 양 끝 바깥. 담장이 홈 쪽으로 꺾여 아래 식이 맞지 않는다
 vec3 pw=ro+rd*tr;th=atan(pw.x,pw.z);
 float y=ro.y+rd.y*tr;float s=th*398.;vec3 c;
 float eye=smoothstep(.105,.103,abs(th));
 if(y<12.&&y>-1.&&(!high||rd.y<0.)){c=night>.5?vec3(.007,.017,.022):vec3(.030,.085,.072);c*=.8+.3*vn(vec2(s*.05,y*.2));c*=1.-.35*smoothstep(.96,1.,fract(s/24.));c=mix(c,(night>.5?vec3(.16,.12,.02):vec3(.62,.46,.06)),smoothstep(11.3,11.5,y));if(night>.5)c*=1.2;return c;}
 // 좌석: 담장 위에서 뒤로 비스듬히
 float t=tr;float sl=.50,k0=6.;float den=rd.y-sl*hz;float A=12.+sl*(0.);float ts=(A-ro.y+rd.y*0.+ -sl*(tr*hz+k0)+0.);
 float tb=(12.-sl*(tr*hz+k0)-ro.y)/(rd.y-sl*hz);tb=hitS(ro,rd,sl,12.,k0,max(tb,tr));vec3 pb=ro+rd*tb;float yy=pb.y,tb2=atan(pb.x,pb.z),back=length(pb.xz)-fence(tb2)-k0;s=tb2*398.;
 float top=50.;if(eye>.5&&y<46.){float v=smoothstep(12.,46.,y);return (night>.5?vec3(.0028,.0075,.0085):vec3(.016,.045,.036))*(1.1-.4*v);}
 if(tb>tr&&yy>12.&&yy<top&&(!high||rd.y<0.)){c=crowd(s,back,th);c*=mix(1.15,.55,smoothstep(12.,top,yy));return mix(c,night>.5?vec3(.016,.026,.05):vec3(.55,.66,.78),night>.5?.10:.16);}
 float tw=hitW(ro,rd,84.,tr),yw=ro.y+rd.y*tw;
 if(yw<top+7.5&&yw>top-3.){float led=smoothstep(top+.6,top+1.,yw)*smoothstep(top+5.,top+4.6,yw);vec3 b=night>.5?vec3(.012,.018,.032):vec3(.30,.36,.42);vec3 m=mix(tone*1.4,vec3(1.),step(.62,vn(vec2(floor(s/3.),2.)))*.55);return mix(b,m*(night>.5?.42:.5),led*(night>.5?.75:.6));}
 // 조명탑 기둥
 for(int i=0;i<8;i++){float a=(float(i)-3.5)*.155+.03,x=(th-a)*500.;if(abs(x)<17.&&abs(yw-104.)<10.&&night<.5){vec2 g=vec2(5.4,5.),u=fract(vec2(x,yw-104.)/g+.5)-.5;col=mix(vec3(.30,.36,.42),vec3(.80,.86,.90),smoothstep(1.9,1.6,length(u*g)));}if(abs(x)<1.1&&yw<95.)col=night>.5?vec3(.010,.014,.026):vec3(.34,.40,.46);}
 return col+lamps(th,yw,500.);}
void main(){vec2 fc=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);vec2 j=fract(h2(fc*.013+vec2(3.1,7.7))+sm*vec2(.7548777,.5698403));vec2 jj=fract(h2(fc*.021+vec2(9.1,1.7))+sm*vec2(.8191725,.6710436));
 vec2 p=(fc+j-.5)/k-org;vec3 rd=vec3(p.x/F,-p.y/F,1.);float ct=cos(tilt),st=sin(tilt);rd=vec3(rd.x,rd.y*ct-rd.z*st,rd.y*st+rd.z*ct);
 // 파노라마: 가로는 좌우 각도, 세로는 기울기(높이 ÷ 수평 거리). 화면이 고개와 줌에 맞춰 잘라 편다
 if(pano>.5)rd=vec3(sin(p.x/F),-p.y/F,cos(p.x/F));
 float a=6.2831*jj.x,r=sqrt(jj.y)*ap*.5;vec3 off=vec3(cos(a)*r,sin(a)*r,0.);vec3 ro=cam+off;ro.y=max(ro.y,.4);rd=normalize(cam+rd*focus-ro);
 vec3 c=scene(ro,rd);o=vec4(min(c,vec3(40.)),1.);}
