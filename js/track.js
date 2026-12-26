import {clamp,lerp,sat,sstep,noise,fbm,smax,smin,D2R} from './math.js';
export const DS=.25;const G=9.81;
// same air drag as the bike
export function fly(vx,vy,T){let x=0,y=0;const d=1/120;for(let t=0;t<T-1e-6;t+=d){const k=.0032*Math.hypot(vx,vy)*d;vx-=vx*k;vy-=vy*k+G*d;x+=vx*d;y+=vy*d}return[x,y,vx,vy]}
export const MAT={dirt:0,wood:1,concrete:2,leaf:3,rock:4};
// Trail is a graph over -Z. s = horizontal arc length, u = signed lateral offset (right +).
export class Builder{
 constructor(o={}){this.o=o;this.h=(o.heading||0)*D2R;this.g=o.grade??-.08;this.x=0;this.y=o.y0??0;this.z=0;this.s=0;this.v=o.v0??5;this.w=o.width??1.7;this.mat=o.mat??0;this.tr=0;this.rough=o.rough??1;
  this.A={x:[],z:[],h:[],k:[],G:[],g:[],w:[],b:[],m:[],tr:[],r:[],v:[],wl:[]};this.secs=[];this.jumps=[];this.sides=[];this.ins=[];this.cps=[];this.marks={};this.pedal=o.pedal??1;this.nj=0;this.push()}
 push(k=0,b=0){const A=this.A;A.x.push(this.x);A.z.push(this.z);A.h.push(this.h);A.k.push(k);A.G.push(this.y);A.g.push(this.g);A.w.push(this.w);A.b.push(b);A.m.push(this.mat);A.tr.push(this.tr);A.r.push(this.rough);A.v.push(this.v);A.wl.push(this.wl||0)}
 speed(gr,k=0){const v=this.v;const c=Math.cos(Math.atan(gr));let a=-G*gr*c-(this.mat===2?.16:.30)-.0042*v*v-Math.abs(k)*v*v*.035;if(v<11)a+=this.pedal*Math.min(2.4,24/(v+2))*(1-v/11.5);this.v=Math.sqrt(Math.max(4,v*v+2*a*DS/c))}
 mark(n){this.marks[n]=this.s;return this}
 cp(){this.cps.push(this.s);return this}
 // straight or curving ground-level trail
 go(len,p={}){if(p.turn){const lim=this.mat===2?15:7.6;len=Math.max(len,Math.abs(p.turn)*D2R*(this.v+1)**2/(lim*.72))}const n=Math.max(1,Math.round(len/DS)),g0=this.g,g1=p.grade??g0,w0=this.w,w1=p.w??this.wBack??w0,wn=Math.min(n,Math.round((p.w!==undefined&&this.wBack===undefined?(p.ease??7):11)/DS)),t0=this.tr,t1=p.tr??t0,r0=this.rough,r1=p.rough??r0,wl0=this.wl||0,wl1=p.wl??0;const ez=Math.min(n,Math.round((p.ease??7)/DS));if(p.mat!==undefined)this.mat=p.mat;
  const turn=(p.turn||0)*D2R,e=.28;
  for(let i=0;i<n;i++){const t=(i+.5)/n;const sh=turn?Math.min(sstep(0,e,t),sstep(1,1-e,t))/(1-e):0;const k=turn/(n*DS)*sh;
   const q=sstep(0,ez,i+1);this.g=lerp(g0,g1,q);this.w=lerp(w0,w1,sstep(0,wn,i+1));this.tr=lerp(t0,t1,p.trFast?sat((i+1)*DS/.5):q);this.rough=lerp(r0,r1,q);this.wl=lerp(wl0,wl1,q);
   this.h+=k*DS;this.x+=Math.sin(this.h)*DS;this.z-=Math.cos(this.h)*DS;this.y+=this.g*DS;this.s+=DS;this.speed(this.g,k);
   const b=(p.berm??1)*clamp(Math.atan(this.v*this.v*k/G),-1.2,1.2);this.push(k,b)}
  this.wBack=n>=wn?undefined:w1;return this}
 // wide straight with small kickers off to one side: an optional line
 side(p={}){const w0=this.wBack??this.w,s1=this.s,old=this.s-(this.added||0),l=Math.round((p.l??4.2)/DS)*DS;this.go(9,{w:p.wide??2.7,ease:8,grade:p.grade});this.go(3);for(const u of p.u){const g=this.g,th=Math.tan(p.ang*D2R),c=(th-g)/(2*l);this.sides.push({side:1,id:'s'+this.sides.length,s0:this.s,sl:this.s+l,u,w:p.w??.8,y0:this.y,g,c,ang:p.ang,T:p.T??1.1,tl:g,v:this.v,name:'side'})}this.go(l);this.go(p.run??26);this.go(8,{w:w0});this.added=(this.added||0)+this.s-s1-(p.cut||0);this.ins.push([old,this.added]);return this}
 // additive bumps on the ground line: pumps/rollers
 rollers(n,len,ht,p={}){const s0=this.s,L=n*len;this.go(L,p);const e=this.s;this.secs.push({s0,s1:e,add:1,kind:'roll',f:s=>{const t=(s-s0)/len;return ht*.5*(1-Math.cos(t*2*Math.PI))}});return this}
 // absolute-profile section
 sec(s0,s1,f,o={}){this.secs.push({s0,s1,f,...o});return this}
 /* jump: T nominal airtime, ang lip angle, lip height above ground, kind table|gap|drop|canyon, hard 0..1 flatter landing, g1 runout grade
    pop nominal pop speed, a before-target margin factor, b after-target landing length factor */
 jump(p){const T=p.T,ang=p.ang*D2R,th=Math.tan(ang),kind=p.kind||'table',g0=this.g,lip=p.lip??1,s0=this.s,y0=this.y,wIn=this.w,wKeep=this.wBack??wIn,mat0=this.mat;const lipW=p.w??2,landW=p.lw??Math.max(lipW,2.8),wood=!!p.wood;
  let Lr=p.Lr??Math.max(1.2,2*lip/Math.max(.05,th-g0));if(p.step)Lr=p.step;const c=(th-g0)/(2*Lr);
  const id=this.nj++;const vin=this.v;const cal0=this.o.cal&&this.o.cal[id];if(cal0&&cal0[2])this.v=cal0[2];
  // ramp, ground line continues at g0
  const nr=Math.round(Lr/DS);Lr=nr*DS;for(let i=0;i<nr;i++){const t=(i+1)/nr;this.w=lerp(wIn,lipW,sstep(0,.6,t));this.x+=Math.sin(this.h)*DS;this.z-=Math.cos(this.h)*DS;this.y+=g0*DS;this.s+=DS;const gr=g0+2*c*(i+.5)*DS;this.pedal*=1;this.speed(gr);this.push()}
  const sl=this.s,ly=this.y+c*Lr*Lr;const c2=(ly-this.y)/(Lr*Lr);
  if(p.v){this.v=p.v}const v=this.v;
  this.sec(s0,sl,s=>{const t=s-s0;return y0+g0*t+c2*t*t},{kind:'ramp',id,wood});
  const cal=this.o.cal&&this.o.cal[id];const vx=cal?cal[0]:v*Math.cos(ang),vy=cal?cal[1]:v*Math.sin(ang)+(p.pop??.9),[xT,dyT,vxT,vyT]=fly(vx,vy,T),yT=ly+dyT,sT=vyT/vxT;
  const g1=p.g1??Math.max(-.16,this.g);const a=Math.max(p.amin??2.2,(p.a??.21)*xT);const ro=Math.min((p.ro??.17)*xT,7);
  // landing must sit under the arc: trajectory is concave, so ease the slope until the knuckle clears the wheels
  const tl=Math.min(Math.max(sT*(1-(p.hard??.14)),sT+((p.clear??.38)+G*a*a/(2*vxT*vxT))/a),g1-.02);const ykk=yT-a*tl,xkk=xT-a,cr=.055;const roll=d=>{const e=Math.min(d,Math.max(0,(-tl-.02))/ (2*cr));return -tl*e-cr*e*e};const yk=ykk+roll(ro),xk=xkk-ro;const b=(p.b??.42)*xT+3;const yb=yT+b*tl;
  const Rt=Math.max(9,v*v/(p.gee??1.25)/G),Lt0=Math.max(3,(g1-tl)*Rt);
  const nE=Math.round((sl+xT+b+Lt0)/DS)-Math.round(sl/DS);const Lt=nE*DS-xT-b,ye=yb+tl*Lt+(g1-tl)*Lt/2,xe=xT+b+Lt;const G0=this.y;
  // ground under the air: hermite from lip foot to the end of landing
  const m0=g0*xe,m1=g1*xe;const sag=p.sag??0;
  const ground=t=>{const t2=t*t,t3=t2*t;return G0*(2*t3-3*t2+1)+m0*(t3-2*t2+t)+ye*(3*t2-2*t3)+m1*(t3-t2)-sag*Math.sin(Math.PI*Math.min(1,t*1.25))**2*(t<.8?1:0)};
  const turn=(p.turn||0)*D2R;const n1=Math.round(xk/DS);
  for(let i=0;i<nE;i++){const t=(i+1)/nE;const f=(i+.5)*DS;const k=turn?turn/xe*Math.min(sstep(.35,.55,t),sstep(1,.85,t))/.475:0;this.h+=k*DS;this.w=f<xk*.5?lerp(lipW,landW,sstep(0,.8,f/(xk*.5))):landW;this.x+=Math.sin(this.h)*DS;this.z-=Math.cos(this.h)*DS;const ny=ground(t);this.g=(ny-this.y)/DS;this.y=ny;this.s+=DS;if(p.landMat!==undefined&&f>xk*.6)this.mat=p.landMat;this.push(k,0)}
  this.y=ye;this.g=g1;
  const sk=sl+xk,sT_=sl+xT,sb=sT_+b,se=this.s;const yk_=yk;
  if(kind==='table'){const dy=yk_-ly,sg=p.deckSag??Math.min(.5,xk*.02);this.sec(sl,sk,s=>{const t=(s-sl)/xk;return ly+dy*t-sg*Math.sin(Math.PI*t)-.05*sat(t*40)*sat((1-t)*7)},{kind:'deck',id,soft:1})}
  else{const dep=p.depth??1.2;this.sec(sl,sk,s=>{const t=(s-sl)/xk;const gi=ground(Math.min(1,(s-sl)/xe));return gi-dep*sstep(0,.12,t)*sstep(1,.86,t)},{kind:'pit',id,deep:dep})}
  this.sec(sk,sb,s=>{const d=sl+xkk-s;return d>0?ykk+roll(d):yT+(s-sT_)*tl},{kind:'land',id,wood:p.landWood});this.sec(sb,se,s=>{const t=s-sb;return yb+tl*t+(g1-tl)*t*t/(2*(se-sb))},{kind:'trans',id,wood:p.landWood});
  const vyl=vyT;const V=Math.hypot(vxT,vyl),al=Math.atan(tl),imp=V*Math.sin(al-Math.atan2(vyl,vxT));this.v=V*Math.cos(al-Math.atan2(vyl,vxT))*.985;
  // carry speed through transition
  for(let i=0;i<b/DS;i++)this.speed(tl);
  this.wBack=p.wOut??wKeep;if(p.landMat===undefined)this.mat=mat0;
  this.jumps.push({id,s0,sl,sk,sT:sT_,sb,se,T,ang:p.ang,v,vin,ly,yT,yk,tl,g1,kind,wood,name:p.name,lipW,landW,imp,xT,mat:mat0,lipH:ly-G0,G0});
  this.cps.push(se+(p.cpAfter??1));return this}
 build(o){return new Track(this,o)}
}
const _o={};
export class Track{
 constructor(B,o={}){const A=B.A;this.n=A.x.length;this.len=(this.n-1)*DS;for(const k in A)this[k]=Float32Array.from(A[k]);this.x=Float64Array.from(A.x);this.z=Float64Array.from(A.z);this.G=Float64Array.from(A.G);
  this.secs=B.secs.filter(s=>!s.add).sort((a,b)=>a.s0-b.s0);this.adds=B.secs.filter(s=>s.add);this.jumps=B.jumps;this.sides=B.sides;this.ins=B.ins;this.cps=B.cps.sort((a,b)=>a-b);this.marks=B.marks;this.finish=o.finish??this.len-60;this.start=o.start??6;
  this.base=o.base||((x,z,G)=>G);this.blend=o.blend??6;this.bumpAmp=o.bump??.018;this.o=o;
  {const box=(a,r)=>{const n=a.length,o=new Float32Array(n);let S=0;const g=i=>a[i<0?0:i>=n?n-1:i];for(let i=-r;i<=r;i++)S+=g(i);for(let i=0;i<n;i++){o[i]=S/(2*r+1);S+=g(i+r+1)-g(i-r)}return o};// banks carry on past the end of the bend, where the bike is still leaning and drifting out
   const b0=this.b,n=b0.length,out=new Float32Array(n);let hold=0,pk=0;const ramp=new Uint8Array(n);for(const S of this.secs)if(S.kind==='ramp')for(let i=Math.max(0,Math.round((S.s0-10)/DS));i<Math.min(n,Math.round(S.s1/DS));i++)ramp[i]=1;for(let i=0;i<n;i++){const v=b0[i],a=Math.abs(v);const rel=pk*DS/(ramp[i]?5:15);hold=hold>0?Math.max(0,hold-rel):Math.min(0,hold+rel);if(a>=Math.abs(hold)||v*hold<0&&a>.05){hold=v;pk=Math.max(a,.05)}out[i]=hold}
   this.b=box(box(out,26),18)}// berms build and fade gently
  // section index per cell
  this.si=new Int16Array(this.n+1).fill(-1);this.secs.forEach((S,i)=>{S.i=i;for(let k=Math.floor(S.s0/DS);k<=Math.ceil(S.s1/DS)&&k<=this.n;k++)if(this.si[k]<0||S.s0/DS<=k)this.si[k]=i});
  this.ai=new Int16Array(this.n+1).fill(-1);this.adds.forEach((S,i)=>{for(let k=Math.floor(S.s0/DS);k<=S.s1/DS;k++)this.ai[k]=i});
  // z -> s table, 1 m step
  this.zMin=this.z[this.n-1];this.nz=Math.ceil(-this.zMin)+1;this.zs=new Float32Array(this.nz+1);let j=0;for(let i=0;i<=this.nz;i++){while(j<this.n-1&&-this.z[j]<i)j++;this.zs[i]=j*DS}
  // smoothed ground line and centre for the macro terrain
  const sm=(a,r)=>{const o=new Float64Array(a.length);let S=0;const n=a.length;const g=i=>i<0?a[0]+(a[1]-a[0])*i:i>=n?a[n-1]+(a[n-1]-a[n-2])*(i-n+1):a[i];for(let i=-r;i<=r;i++)S+=g(i);for(let i=0;i<n;i++){o[i]=S/(2*r+1);S+=g(i+r+1)-g(i-r)}return o};
  this.Gs=sm(sm(this.G,60),40);this.xs=sm(sm(this.x,100),60)}
 at(a,s){let f=s/DS;if(f<0)f=0;if(f>this.n-1.001)f=this.n-1.001;const i=f|0,t=f-i;return a[i]+(a[i+1]-a[i])*t}
 ext(a,s){if(s<0)return a[0]+(a[1]-a[0])/DS*s;const L=this.len;if(s>L)return a[this.n-1]+(a[this.n-1]-a[this.n-2])/DS*(s-L);return this.at(a,s)}
 pos(s,u=0){const h=this.at(this.h,s);const x=this.ext(this.x,s)+Math.cos(h)*u,z=this.ext(this.z,s)+Math.sin(h)*u;return[x,z]}
 zToS(z){const q=clamp(-z,0,this.nz-1.001),i=q|0;return lerp(this.zs[i],this.zs[i+1],q-i)+(z>0?-z:0)+(-z>this.nz-1?(-z-this.nz+1):0)}
 locate(x,z,o=_o,guess){let s=guess??this.zToS(z);for(let i=0;i<5;i++){const h=this.at(this.h,s),px=this.ext(this.x,s),pz=this.ext(this.z,s),fx=Math.sin(h),fz=-Math.cos(h),dx=x-px,dz=z-pz;const d=dx*fx+dz*fz,u=dx*Math.cos(h)+dz*Math.sin(h),k=this.at(this.k,s);const q=1-k*u;s+=clamp(d/Math.max(.35,q),-12,12);if(Math.abs(d)<.002&&i>0)break}
  const h=this.at(this.h,s);o.s=s;o.u=(x-this.ext(this.x,s))*Math.cos(h)+(z-this.ext(this.z,s))*Math.sin(h);return o}
 secAt(s){const k=s/DS|0;if(k<0||k>=this.n)return-1;for(let j=k;j<=k+1;j++){const i=this.si[j];if(i>=0){const S=this.secs[i];if(s>=S.s0&&s<S.s1)return i;if(i>0&&s>=this.secs[i-1].s0&&s<this.secs[i-1].s1)return i-1;if(i+1<this.secs.length&&s>=this.secs[i+1].s0&&s<this.secs[i+1].s1)return i+1}}return-1}
 // trail profile elevation at s using section index (or -1 for ground line)
 P(s,si){if(si>=0)return this.secs[si].f(s);let y=this.ext(this.G,s);const k=s/DS|0;if(k>=0&&k<this.n){const a=this.ai[k];if(a>=0)y+=this.adds[a].f(s)}return y}
 // natural land without the trail
 land(x,z){const s=this.zToS(z);const g=this.ext(this.Gs,s),c=this.ext(this.xs,s);return this.base(x,z,g,x-c,s,this)}
 // cross-section offset for banking / trough; returns height offset and sets edge
 cross(s,u,w){const b=this.at(this.b,s),tr=this.at(this.tr,s);let y=0,wo=w;
  if(tr>.01){ // concrete U-run: floor + curved walls, outer wall grows in turns
   const side=Math.sign(b)||1,ab=Math.abs(b),o=-u*side; // o>0 = outside of turn
   const fl=1.5,hOut=1.25+ab*3.6+this.at(this.wl,s),hIn=1.15-ab*.25;const au=o>=0?o:-o,H=o>=0?hOut:Math.max(.55,hIn);const R=o>=0?lerp(2.4,5.2,sat(ab*1.3)):2.4;const t=Math.max(0,au-fl);
   // circular wall limited to 66 degrees
   const m=R*.914;let yy=t<m?R-Math.sqrt(R*R-t*t):R*(1-.4067)+(t-m)*2.246;const cap=Math.min(yy,H);this._top=H;this._t=t;
   const edge=fl+(H<R*.5933?Math.sqrt(R*R-(R-H)*(R-H)):m+(H-R*.5933)/2.246);
   y=tr*cap+ab*.12*o;wo=edge+.28;this._wo=wo;return y}
  if(b!==0){const side=Math.sign(b),o=-u*side,ab=Math.min(Math.abs(b),.95);const q=o+w*.55,tb=Math.tan(ab)*1.08;if(q>0){const q1=w*1.5,m=Math.min(q,w*1.55+1.5*ab+.5);y=m<q1?tb*m*m/(2*q1):tb*(m-q1*.5)}else y=q*.06*ab;wo=o>0?w+1.5*ab+.5:w}
  this._wo=wo;return y}
 // visual=1: ground mesh (wooden ramps and concrete are separate meshes)
 y(s,u,x,z,si,visual=0){const w=this.at(this.w,s),au=u<0?-u:u;const g0=au>w+.4?this.land(x,z):0;const Gc=this.ext(this.G,s);
  const tr=this.at(this.tr,s);
  let P=this.P(s,si);const S=si>=0?this.secs[si]:null;
  if(visual&&S&&S.wood)P=Gc;
  const off=this.cross(s,u,w),wo=this._wo;
  const bl=this.blend+(tr>.01?3:0);const k=sstep(wo+bl,wo+.3,au);
  if(tr>.01){const lipY=P+off;const top=Gc+.62*tr*Math.min(this._top??1,2.6)*sat(1-(au-wo)/(bl*.9));
   if(visual){const gi=au<wo?P-.35:lerp(g0,Math.max(top,Gc-.1),k);return gi}
   if(au<wo)return lipY;return lerp(g0,Math.max(top,Gc-.1),k)}
  const gnd=au>w+.4?lerp(g0,Gc,k):Gc;const d=P-Gc;
  if(d>=-.02){const xo=Math.max(0,au-wo),fk=S&&S.kind!=='roll';const xm=Math.min(xo,2.2);const deck=P+off-xo*(fk?1.14:.95)-(fk?xm*(.5*noise(x*.33,z*.33)+.2*noise(x*1.1+7,z*1.1))-.30*sat(xo-.3)*noise(x*.8+3,z*.8):0);let y=smax(gnd-.02,deck,.22);if(au<w)y=P+off;else y=lerp(P+off-Math.max(0,au-wo)*1.2,y,sat((au-w)/.5));
   // worn tread with pushed-up shoulders
   const q=au/w;const tk=S===null?1:S.kind==='ramp'?Math.max(0,1-(s-S.s0)/2.4)**2:S.kind==='deck'?sat((s-S.s0)/2):1;if(tk>0)y+=tk*(q<1.5?(-.045*(1-Math.min(1,q*q))+.05*Math.exp(-(q-1.12)*(q-1.12)*22)):0);return y}
  const xo=Math.max(0,au-w*.8),dp=sat((S&&S.deep||0)/3);const pit=P+xo*(1.1-.3*dp)+Math.min(xo,2.5)*.4*noise(x*.33,z*.33)+dp*(.5*noise(x*.55+4,z*.55)+.22*noise(x*1.7,z*1.7+2));return smin(gnd,pit,.3)}
 bump(x,z,s){const r=this.at(this.r,s);return this.bumpAmp*r*(noise(x*.9,z*.9)+.45*noise(x*2.7+9,z*2.7)+.22*noise(x*7,z*7+3))}
 // place names given for the first draft of a level, moved along by the kicker straights added since
 at0(s){let a=0;for(const[o,n]of this.ins)if(s>o)a=n;return s+a}
 sideAt(s,u){for(const S of this.sides)if(s>S.s0&&s<S.sl&&u>S.u-S.w&&u<S.u+S.w)return S;return null}
 sideY(S,s){const d=s-S.s0;return S.y0+S.g*d+S.c*d*d}
 // full physics query: height and normal
 surf(x,z,o={},guess){this.locate(x,z,o,guess);const s=o.s,u=o.u,si=this.secAt(s);const e=.06,h=this.at(this.h,s),fx=Math.sin(h),fz=-Math.cos(h),rx=Math.cos(h),rz=Math.sin(h);
  const K=this.sides.length?this.sideAt(s,u):null;const m=K||si>=0&&this.secs[si].wood?1:this.at(this.m,s)|0;const bm=m===1?.15:m===2?.3:1;
  const f=(ds,du)=>{const X=x+fx*ds+rx*du,Z=z+fz*ds+rz*du;const yy=this.y(s+ds,u+du,X,Z,si);return(K?Math.max(yy,this.sideY(K,s+ds)):yy)+bm*this.bump(X,Z,s)};
  const y=f(0,0),ds=(f(e,0)-f(-e,0))/(2*e),du=(f(0,e)-f(0,-e))/(2*e);let nx=-ds*fx-du*rx,nz=-ds*fz-du*rz;const l=1/Math.hypot(nx,1,nz);
  o.y=y;o.nx=nx*l;o.ny=l;o.nz=nz*l;o.si=si;o.m=Math.abs(u)<this.at(this.w,s)+(m===2?4:.9)?m:(this.o.offMat??0);o.off=Math.abs(u)>this.at(this.w,s)+1.2&&m!==2;o.hd=h;return o}
 // plain height for scatter/terrain (no bumps)
 h0(x,z,visual=1,o={}){this.locate(x,z,o);if(Math.abs(o.u)>40||o.s<-60||o.s>this.len+60)return this.land(x,z);const yy=this.y(o.s,o.u,x,z,this.secAt(o.s),visual);if(!visual&&this.sides.length){const K=this.sideAt(o.s,o.u);if(K)return Math.max(yy,this.sideY(K,o.s))}return yy}
}
