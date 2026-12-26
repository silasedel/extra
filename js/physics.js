import {clamp,lerp,sat,sstep,wrap,Q,V,D2R,TAU,damp,noise} from './math.js';
const PB=2.0,PK=1.35;// pump boost and pop strength, m/s
export const BK={wb:.62,R:.36,hc:.95,trav:.185,mb:19,mr:76,wx:0};const M=BK.mb+BK.mr,G=9.81,SUB=1/240;
const PH=[-.95,-.5,-.18,.12,.45,.85],SI=PH.map(Math.sin),CO=PH.map(Math.cos);
export function qGround(h,th,ph){return Q.mul(Q.mul(Q.ax(0,1,0,-h),Q.ax(1,0,0,th)),Q.ax(0,0,1,-ph))}
export function qAir(h,t,f){return Q.mul(Q.mul(Q.ax(0,1,0,-h),Q.ax(0,0,1,-t)),Q.ax(1,0,0,f))}
const near=(a,m)=>Math.round(a/m)*m;
// how far out the trough wall reaches on one side; past the end of the trough that is just the trail
const wallTop=(t,s,sg)=>{const w=t.at(t.w,s);if(t.at(t.tr,s)<.35)return w;t.cross(s,sg*3,w);return t._wo-.28};
export class Bike{
 constructor(track,obst){this.t=track;this.obst=obst||null;this.ev=[];this.reset(track.start,0,0)}
 reset(s,u=0,v=0){const t=this.t;const[x,z]=t.pos(s,u),h=t.at(t.h,s);const o=t.surf(x,z,{},s);
  Object.assign(this,{state:'ground',h,th:Math.asin(clamp(-(o.nx*Math.sin(h)-o.nz*Math.cos(h)),-.9,.9)),ph:0,wh:0,wt:0,wp:0,rv:0,rvd:1,rvT:0,H:0,T:0,F:0,wH:0,wT:0,wF:0,hr:0,vr:0,pre:0,popT:9,popQ:0,chg:0,steer:0,brk:0,skid:0,ped:0,crank:0,air:0,airT:0,tOff:0,time:0,s,u,
   xf:.05,xr:.05,pxf:.05,pxr:.05,Nf:0,Nr:0,wheelF:0,wheelR:0,gs:0,lat:0,hard:0,gF:1,Rc:[o.nx,o.ny,o.nz],n:[o.nx,o.ny,o.nz],mat:o.m,off:false,lastLand:null,peak:0,spinDir:0,cf:null,crashed:false,wob:0,man:0,manT:0,nmT:9,sgF:s,sgR:s,lipT:9,gS:1,acc:0,clr:9,brk:0,tuck:false,brakeF:0});
  this.air=0;this.q=qGround(this.h,this.th,0);const f=Q.rot(this.q,[0,0,-1]);this.p=V.add([x,o.y,z],Q.rot(this.q,[0,BK.hc-.05,0]));this.v=V.mul(f,v);this.of=o;this.oc={};this.of2={};this.or2={};this.ev.length=0;this.a=[0,0,0]}
 speed(){return V.len(this.v)}
 contact(W,f,u,sg){// returns compression along bike up, with contact normal
  let best=-1e9,bn=null,bo=null;const o=sg==='F'?this.of2:this.or2;for(let i=0;i<PH.length;i++){const px=W[0]+BK.R*(SI[i]*f[0]-CO[i]*u[0]),py=W[1]+BK.R*(SI[i]*f[1]-CO[i]*u[1]),pz=W[2]+BK.R*(SI[i]*f[2]-CO[i]*u[2]);
   this.t.surf(px,pz,o,this['sg'+sg]);const d=(o.y-py)*o.ny/Math.max(.42,o.nx*u[0]+o.ny*u[1]+o.nz*u[2]);if(d>best){best=d;bn=[o.nx,o.ny,o.nz];bo=[px,py,pz];this['m'+sg]=o.m;this['of'+sg]=o.off;this['ci'+sg]=i;this['si'+sg]=o.si}}
  this['sg'+sg]=o.s;if(best>.5)best=.5;return[best,bn,bo]}
 update(dt,inp,trk){this.acc=(this.acc||0)+Math.min(dt,.05);let n=0;while(this.acc>=SUB){this.step(SUB,inp,trk);this.acc-=SUB;if(++n>14){this.acc=0;break}}}
 step(dt,inp,trk){if(this.crashed)return;this.time+=dt;
  // ---- rider preload / pop
  if(inp.pop){this.chg=Math.min(1,this.chg+dt/.32);this.pre=damp(this.pre,1,9,dt)}else{if(this.chg>0){if(this.state==='ground'){this.popT=0;this.popQ=this.chg;this.wallPop();this.pump()}else if(this.tOff<.16&&this.lateQ){// late release still gives a little
      this.v[1]+=.9*this.chg*(1-this.tOff/.16);this.lateQ=0;this.ev.push({t:'pop',q:.4})}this.chg=0}this.pre=damp(this.pre,0,14,dt)}
  this.popT+=dt;
  if(this.state==='ground')this.ground(dt,inp,trk);else this.airStep(dt,inp,trk);
  const o=this.t.locate(this.p[0],this.p[2],this.oc,this.s);this.s=o.s;this.u=o.u;
  // wheels
  const vf=this.v[0]*Math.sin(this.h)-this.v[2]*Math.cos(this.h),vv=this.state==='ground'?(Math.abs(this.rv)>1.57?-vf:vf):null;if(vv!==null){const vt=Math.hypot(vv,this.v[1])*Math.sign(vv);if(this.Nf>0)this.wheelF=damp(this.wheelF,vt/BK.R,60,dt);if(this.Nr>0)this.wheelR=damp(this.wheelR,vt*(this.skid>.5?.12:1)/BK.R,60,dt)}else{const br=inp.brake?6:0;this.wheelR-=this.wheelR*dt*(.05+br);this.wheelF-=this.wheelF*dt*.05}
  this.obstacles(dt)}
 rider(dt,au,gu){// rider mass spring along bike up; returns force on bike
  const tgt=this.state==='air'?(this.pre>.05&&this.tuck?-.22:this.vyAnt?.10:.02):-.30*this.pre;let k=7600,c=880;let F=k*(tgt-this.hr)-c*this.vr+BK.mr*Math.max(0,this.state==='air'?0:G*.97);
  if(this.popT<.2&&this.state==='ground')F+=1700*this.popQ*(1-this.popT/.2);
  if(this.hr<-.40)F+=42000*(-.40-this.hr)-600*Math.min(0,this.vr);if(this.hr>.22)F-=26000*(this.hr-.22);
  if(this.state==='ground')F=Math.max(F,-300);
  return F}
 // a wheel that meets the flank of a side kicker rubs along it instead of climbing it
 rub(W,W2,n){const t=this.t,o=t.locate(W[0],W[2],this.oW||(this.oW={}),this.s),K=t.sideAt(o.s,o.u),was=this[n];if(!K||was===K||K.c*(o.s-K.s0)**2<.09){this[n]=K&&(was===K||K.c*(o.s-K.s0)**2<.09)?K:null;return}
  const g=o.u<K.u?-1:1,h=t.at(t.h,o.s),r=[Math.cos(h),0,Math.sin(h)],d=K.u+g*(K.w+.03)-o.u;for(let i=0;i<3;i+=2){this.p[i]+=r[i]*d;W[i]+=r[i]*d;W2[i]+=r[i]*d}
  const vl=V.dot(this.v,r);if(vl*g<0){for(let i=0;i<3;i+=2)this.v[i]-=r[i]*vl*1.2;this.v[0]*=.985;this.v[2]*=.985;if(Math.abs(vl)>.5)this.ev.push({t:'skim',vn:1.5+Math.min(2,Math.abs(vl)),q:.5})}const e=Math.atan2(Math.sin(h-this.h),Math.cos(h-this.h));if(e*g>0)this.h+=e*.45}
 ground(dt,inp,trk){const q=this.q=qGround(this.h,this.th,this.ph),f=Q.rot(q,[0,0,-1]),u=Q.rot(q,[0,1,0]),p=this.p,v=this.v,t=this.t;
  const Wf=V.mad(V.mad(p,u,BK.R-BK.hc),f,BK.wb),Wr=V.mad(V.mad(p,u,BK.R-BK.hc),f,-BK.wb);if(t.sides.length){this.rub(Wf,Wr,'kF');this.rub(Wr,Wf,'kR')}
  const[xf,nf,cf]=this.contact(Wf,f,u,'F'),[xr,nr]=this.contact(Wr,f,u,'R');
  const spring=(x,px)=>{if(x<=0)return 0;const xd=clamp((x-Math.max(px,0))/dt,-6,14);let F=8200*x*(1+2.4*(x/.18)**2)+(xd>0?470*xd/(1+xd*.42):560*xd/(1-xd*.55));if(x>BK.trav)F+=(xd>0?60000:9000)*(x-BK.trav);return Math.max(0,F)};
  let Nf=spring(xf,this.pxf),Nr=spring(xr,this.pxr);this.pxf=xf;this.pxr=xr;this.xf=xf;this.xr=xr;
  // hitting a wall-like face with the front wheel
  const vn=-(v[0]*nf[0]+v[1]*nf[1]+v[2]*nf[2]);if(xf>.02&&this.ciF>=4&&xf>.30&&vn>4.5){return this.crash('case',v)}
  if((xf>.34&&vn>9)||(xr>.40&&-(V.dot(v,nr))>10))return this.crash('slam',v);
  // bottomed out: the ground wins, no energy comes back
  const xm=Math.max(xf,xr);if(xm>.235){const nb=xf>xr?nf:nr,vb=V.dot(v,nb);const lift=Math.min(xm-.235,.05);for(let i=0;i<3;i++)p[i]+=nb[i]*lift;if(vb<0){const k=Math.min(1,.5);for(let i=0;i<3;i++)v[i]-=nb[i]*vb*k;this.hard=Math.max(this.hard,sat(-vb/7));this.vr+=vb*k*.8}}
  if(Nf<=0&&Nr<=0){this.air+=dt;if(this.air>.1||(this.air>.012&&(Math.max(xf,xr)<-.05||this.lipT<.25)))return this.takeoff(inp,trk)}else this.air=0;
  const N=Nf+Nr;this.Nf=Nf;this.Nr=Nr;const w=N>1?Nf/N:.5;let n=V.norm(V.mad(V.mul(nf,w),nr,1-w));if(N<=0)n=this.n;this.n=n;this.mat=w>.5?this.mF:this.mR;this.off=this.ofF&&this.ofR;
  const sh=Math.sin(this.h),ch=Math.cos(this.h);const ft=V.norm([sh,-(n[0]*sh-n[2]*ch)/Math.max(.2,n[1]),-ch]),rt=V.cross(ft,n);const vf=V.dot(v,ft),vl=V.dot(v,rt),sp=Math.abs(vf);
  // ---- longitudinal
  const mat=this.mat,off=this.off;const mu=(mat===2?1.05:mat===1?.8:mat===4?.95:.92)*(off?.8:1);const cr=(mat===2?.016:mat===1?.018:.031)*(off?2.2:1)*(1);
  const s0_=this.siF>=0?t.secs[this.siF]:null,onRamp0=s0_&&s0_.kind==='ramp';let al=0;const W=inp.pedal&&!inp.brake;this.ped=damp(this.ped,W&&sp<13?1:0,8,dt);if(W&&vf<11.5&&Nr>0)al+=Math.min(2.4,24/(Math.max(0,vf)+2))*(1-Math.max(0,vf)/11.5)*(vf<2?1.4:1);
  this.brk=damp(this.brk,inp.brake?1:0,9,dt);const vs=Math.sign(vf)||1;const vd=t.at(t.v,this.s);let dl=99;for(const j of t.jumps)if(j.sl>this.s){dl=j.sl-this.s;break}const nlip=dl<42;const noM=dl<4||onRamp0||this.brk>.3,mh=inp.man&&!noM&&Nr>0&&vf>3.2;if(mh&&!this.man){this.man=1;this.manT=0;this.manD=this.gs;this.nthP=null;this.manL=1}if(W&&(!onRamp0||nlip)&&vf>1&&vf<vd*1.01&&!off)al+=clamp((vd*1.03-vf)*(nlip?3.4:1.25),0,nlip?7.5:3.6);if(!onRamp0&&vf>vd*1.05)al-=clamp((vf-vd*1.05)*1.1,0,2.6);al-=vs*Math.min(sp/dt*.5,cr*G*(N/(M*G)))+.0042*vf*Math.abs(vf)*(W&&sp>11.5?.84:1);
  const sIn=inp.steer||0;this.steer=damp(this.steer,sIn,sIn?7.5:10,dt);
  const wantSkid=inp.brake&&sp>4&&Math.abs(sIn)>.3;this.skid=damp(this.skid,wantSkid?1:(inp.brake&&this.brk>.93&&sp>3?.45:0),wantSkid?16:9,dt);
  // angle between where the bike points and where it is going
  const beta=sp>1.5?wrap(this.h-Math.atan2(v[0],-v[2])):0;this.beta=beta;
  if(this.brk>.02){const b=this.brk*mu*G*.62*(1-.35*this.skid-.42*this.skid*Math.abs(this.steer))*(N/(M*G));al-=vs*Math.min(b,sp/dt*.5)}
  // ---- lateral
  const geff=clamp(N/M,2,30);this.gF=damp(this.gF,geff/G,14,dt);this.gS=damp(this.gS||1,clamp(geff/G,.6,2.2),3.5,dt);const aMax=mu*G*Math.max(.6,this.gF);
  const kt=t.at(t.k,this.s),hd=t.at(t.h,this.s);const L=t.o;const he=wrap(hd-this.h);const sec=this.siF>=0?t.secs[this.siF]:null;const onRamp=sec&&sec.kind==='ramp';this.lipT=onRamp?0:(this.lipT??9)+dt;
  const kmax=Math.min(.34,(mu*G*this.gS*.86)/Math.max(4,vf*vf));let kap=this.steer*kmax;
  const as=(L.assist??1);if(sp>1.5&&!off){const free=1-.75*Math.abs(this.steer);kap+=kt*lerp(.55,.95,free)*as*clamp(vf/6)+he*free*.10*as;if(onRamp||t.at(t.tr,this.s)>.5)kap+=clamp(-this.u*.010+he*.12,-.05,.05)*free*as;
   // the closer to the edge, the more the rider looks back at the trail
   const wt=t.at(t.w,this.s),eo=sat((Math.abs(this.u)-wt*.6)/(wt*1.1));if(eo>0&&this.steer*this.u<=.05)kap-=Math.sign(this.u)*eo*.032*as*clamp(vf/8)}
  // trough walls: climb as high as you like, then carve along just under the lip instead of being thrown over it
  if(t.at(t.tr,this.s)>.5&&sp>2){const sg=Math.sign(this.u)||1;let top=wallTop(t,this.s,sg);for(const T of[.35,.7,1.1,1.6])top=Math.min(top,wallTop(t,this.s+sp*T,sg)+T*1.35);const rx=Math.cos(hd),rz=Math.sin(hd);const tl=-(n[0]*rx+n[2]*rz)*sg;this.wlT=N>0?Math.max(0,tl):0;
   if(tl>.12){const cs=Math.max(.3,n[1]),dl=(top-Math.abs(this.u)-.56*tl)/cs,vm=clamp((dl-.75)*2.5,-3.2,14),psi=-he*sg,pm=clamp(vm*cs/Math.max(5,sp),-.25,1);if(psi>pm)kap-=sg*Math.min(.9,(psi-pm)*2.2);
    const wx=[rx*sg,0,rz*sg],k=V.dot(wx,n),w=V.norm(V.mad(wx,n,-k)),vu=V.dot(v,w);if(vu>vm&&dl<2.6){const q=(vu-vm)*(1-Math.exp(-dt*(dl<.6?26:13)));for(let i=0;i<3;i++)v[i]-=w[i]*q}
    if(this.time-(this.wlP??-9)>.5){const q=11*sat(tl*2)*dt;for(let i=0;i<3;i++)v[i]-=n[i]*q}}
   if(tl>.42&&sp>5){this.wlD=(this.wlD||0)+sp*dt;this.wlG=0;this.wlM=Math.max(this.wlM||0,tl)}else if(this.wlD&&(this.wlG=(this.wlG||0)+dt)>.28)this.endWall()}
  else{this.wlT=0;if(this.wlD)this.endWall()}
  const skT=this.skid*Math.abs(this.steer);let wd=vf*kap;
  // back end steps out and hangs there; let the brake go and the tyres bite again
  if(skT>.05){const tb=this.steer*1.02*sat(sp/6)*sat(this.gF*2-.3);wd=lerp(wd,clamp((tb-beta)*6.5,-4.4,4.4)+this.lastAy/Math.max(4,V.len(v)),Math.min(1,skT*1.5))}
  else if(Math.abs(beta)>.12&&sp>3)wd-=clamp(beta*5.5,-3.4,3.4)*(1-this.skid);
  if(skT>.3&&Math.abs(beta)>.34&&sp>4){this.cuT=(this.cuT||0)+dt;this.cuA=Math.max(this.cuA||0,Math.abs(beta));this.cuV=Math.max(this.cuV||0,V.len(v));this.cuG=0}
  else if(this.cuT&&(this.cuG=(this.cuG||0)+dt)>.16)this.endCut();this.wh=N>0?damp(this.wh,wd,13,dt):Math.abs(beta)>.15?damp(this.wh,-clamp(beta*3,-2.5,2.5),10,dt):this.wh;
  const Klat=(mat===2?17:14)*lerp(1,.22,this.skid);const lim=aMax*lerp(1,.62,this.skid);let ay=N>0?clamp(-vl*Klat,-lim,lim)*sat(N/(.25*M*G)):0;this.lat=vl;this.lastAy=ay*Math.cos(beta);
  // heading turns about surface normal
  const c=Math.cos(this.wh*dt),s=Math.sin(this.wh*dt);const f2=[ft[0]*c+rt[0]*s,ft[1]*c+rt[1]*s,ft[2]*c+rt[2]*s];const nh=Math.atan2(f2[0],-f2[2]);const dh=wrap(nh-this.h);this.h=nh;
  // ---- rider spring and normal dynamics along bike up
  const gu=-G*u[1];const Fr=this.rider(dt,0,gu);const Fn=V.add(V.mul(nf,Nf),V.mul(nr,Nr));const Fu=V.dot(Fn,u);const ab=(Fu-Fr)/BK.mb+gu,ar=Fr/BK.mr+gu;this.vr+=(ar-ab)*dt;this.hr+=this.vr*dt;if(this.hr<-.52){this.hr=-.52;this.vr=Math.max(0,this.vr)}if(this.hr>.34){this.hr=.34;this.vr=Math.min(0,this.vr)}
  const Ft=V.mad(Fn,u,-Fu);
  const a=[Ft[0]/M+u[0]*(ab-gu)+ft[0]*al*sat(N/200)+rt[0]*ay,Ft[1]/M+u[1]*(ab-gu)+ft[1]*al*sat(N/200)+rt[1]*ay-G,Ft[2]/M+u[2]*(ab-gu)+ft[2]*al*sat(N/200)+rt[2]*ay];
  // aero drag when unloaded
  const am=V.len(a);if(am>400)for(let i=0;i<3;i++)a[i]*=400/am;this.a=a;for(let i=0;i<3;i++){v[i]+=a[i]*dt;p[i]+=v[i]*dt}
  // ---- pitch from wheel loads
  const tr_=clamp(al*-.35*M*.5,-140,140);let tau=BK.wb*(Nf*V.dot(nf,u)-Nr*V.dot(nr,u))-tr_*.6;if(this.lipT<.2&&Nf<=0)tau*=.1;const nth=Math.atan2(-V.dot(n,[Math.sin(this.h),0,-Math.cos(this.h)]),n[1]);
  // manual: rear wheel only, balance point just past half a radian; hold to pull back, let go to drop, brake drops fast
  if(this.man){const a=this.th-nth;if(this.manL){this.manL=0;this.wt=Math.min(Math.max(this.wt,2.1*sat(1-a/.55)),2.6*sat(1.25-a))}this.manT+=dt;const jt=this.nthP===null?0:clamp(nth-this.nthP,-.02,.02);this.nthP=nth;let ac=5.0*(a-.58)+(mh?3.7:-3.5)-this.brk*13+noise(this.time*1.4,this.manD)*1.5;if(noM)ac=-16;this.wt+=ac*dt;this.wt-=this.wt*dt*1.1;this.th+=this.wt*dt+jt;if(a>1.14)return this.crash('loop',v);if(this.manT>.22&&(xf>.025||a<.03))this.endMan()}
  else{this.wt+=(tau/9.5)*dt;this.wt-=this.wt*dt*(N>0?7:1.2);this.th+=this.wt*dt}
  this.wtP=Math.max(this.wt,damp(this.wtP||0,0,6,dt));const pe=this.th-nth;if(N>0&&(pe<-1.1||pe>1.25))return this.crash(pe<0?'endo':'loop',v);
  // ---- lean aligned to the felt force
  if(N>60){const R=[n[0]*N/M+rt[0]*ay,n[1]*N/M+rt[1]*ay,n[2]*N/M+rt[2]*ay];for(let i=0;i<3;i++)this.Rc[i]=damp(this.Rc[i],R[i],11,dt)}
  const r0=[Math.cos(this.h),0,Math.sin(this.h)],u0=V.cross(r0,[Math.sin(this.h)*Math.cos(this.th),Math.sin(this.th),-Math.cos(this.h)*Math.cos(this.th)]);
  const lt=clamp(Math.atan2(V.dot(this.Rc,r0),V.dot(this.Rc,u0)),-1.35,1.35)+this.wob*Math.sin(this.time*17)*.12;this.wob=damp(this.wob,0,2.6,dt);this.wp+=((lt-this.ph)*120-this.wp*19)*dt;this.ph+=this.wp*dt;
  // fakie revert / sideways settle
  if(this.rv){this.rvT+=dt;const big=Math.abs(this.rv)>1.6;if(!big)this.rv=damp(this.rv,0,7,dt);else if(this.rvT>.22){const w=sstep(.22,.42,this.rvT)*7.2;this.rv+=this.rvd*w*dt;if(this.rvd>0&&this.rv>TAU)this.rv=0;if(this.rvd<0&&this.rv<-TAU)this.rv=0;const k=Math.abs(this.rv);if(k>TAU-.02)this.rv=0}if(Math.abs(this.rv)<.004)this.rv=0}
  if(this.rv){this.q=Q.mul(qGround(this.h,Math.abs(this.rv)>1.57&&Math.abs(this.rv)<4.71?-this.th*0+this.th:this.th,this.ph),Q.ax(0,1,0,-this.rv))}
  this.crank+=(this.ped*Math.min(9.5,2.2+sp*.75)+(this.ped<.1?0:0))*dt;this.hard=damp(this.hard,0,3,dt);
  this.gs+=sp*dt;if(this.p[1]<this.t.at(this.t.G,this.s)-(t.o.killY??60))this.crash('fall',v)}
 // pushing out of a dip at the moment the bike is heaviest drives it forward
 pump(){if(this.man||(this.wtP||0)<.22||this.gF<1.2||this.chg<.18||this.time-(this.pmT??-9)<.34||this.speed()<4)return;const t=this.t;if(Math.abs(t.at(t.k,this.s))>.014)return;for(const j of t.jumps)if(j.sl>this.s-1&&j.sl-this.s<16)return;for(const j of t.sides)if(j.sl>this.s-1&&j.sl-this.s<7&&Math.abs(this.u-j.u)<1.4)return;
  this.pmN=this.time-(this.pmT??-9)<2.4?(this.pmN||0)+1:1;this.pmT=this.time;this.popQ*=.4;const q=sat((this.gF-1.12)/.80)*Math.min(1,.25+this.chg*1.6),sp=this.speed();for(let i=0;i<3;i++)this.v[i]*=1+PB*q*(1+.12*Math.min(4,this.pmN-1))/Math.max(4,sp);this.ev.push({t:'pump',q,n:this.pmN})}
 endCut(){const T=this.cuT||0,a=this.cuA||0,sp=this.cuV||0;this.cuT=this.cuA=this.cuV=this.cuG=0;if(T>.18&&a>.55&&sp>5)this.ev.push({t:'cutty',T,a,sp})}
 endWall(){const d=this.wlD;this.wlD=0;this.wlG=0;const m=this.wlM;this.wlM=0;if(d>4)this.ev.push({t:'wall',d,m})}
 // springing off a trough wall: out over the floor, high enough for a trick
 wallPop(){const t=this.t,v=this.v,p=this.p;if(!(this.wlT>.42)||this.chg<.2||this.speed()<5)return;const k=this.chg,sg=Math.sign(this.u)||1,V=Math.max(6,Math.hypot(v[0],v[2]));const roof=t.marks.tun0!==undefined&&this.s>t.marks.tun0-14&&this.s<t.marks.tun1;const vy=Math.min(roof?Math.sqrt(Math.max(1,2*G*(t.ext(t.G,this.s)+3.25-p[1]))):5.7,Math.max(v[1]+1.6*k,1.9+2.3*k));
  // where the floor will be when gravity brings the bike back
  let T=1,s1=this.s;for(let i=0;i<4;i++){s1=Math.min(t.len-2,this.s+V*T*.99);const y=t.P(s1,t.secAt(s1))+.1;const h=p[1]-y;T=clamp((vy+Math.sqrt(Math.max(0,vy*vy+2*G*h)))/G,.35,2.2)}
  const[x,z]=t.pos(s1,sg*.35);let dx=x-p[0],dz=z-p[2];const L=Math.hypot(dx,dz)||1;v[0]=dx/L*V;v[2]=dz/L*V;v[1]=vy;this.popQ=0;this.wlP=this.time;this.wlA=1;this.wh=wrap(t.at(t.h,s1)-this.h)/T*1.6;this.ev.push({t:'pop',q:.5+k})}
 endMan(){if(!this.man)return;this.man=0;const d=this.gs-this.manD;this.ev.push({t:'manual',d,T:this.manT})}
 takeoff(inp,trk){if(this.wlD)this.endWall();this.slO=this.skid>.25&&Math.abs(this.beta||0)>.25;if(this.cuT)this.endCut();this.state='air';this.tOff=0;this.cased=0;this.csT=0;this.lateQ=1;this.Nf=this.Nr=0;const m=this.q;
  // convert to yaw*tilt*flip
  const X=Q.rot(m,[1,0,0]),Y=Q.rot(m,[0,1,0]),Z=Q.rot(m,[0,0,1]);const c=Math.asin(clamp(X[1],-1,1)),a=Math.atan2(-X[2],X[0]);this.F=Math.atan2(-Z[1],Y[1]);this.T=-c;this.H=-a;this.H0=this.H;this.F0=this.F;this.wF=clamp(this.wt*.55,-1.6,1.2);this.wH=this.wh*.5;this.wT=0;this.rv=0;
  this.vy0=this.v[1];const pq=this.popT<.3?this.popQ*sat(1-Math.abs(this.popT-.07)/.23):0;if(pq>0){const n=this.n;const k=PK*pq;for(let i=0;i<3;i++)this.v[i]+=n[i]*k*(i===1?1:.5);this.ev.push({t:'pop',q:pq})}this.popQual=pq;
  // rotation thrown off the lip
  const imp=.42+.38*pq;if(inp.flip)this.wF+=inp.flip*5.0*imp;if(inp.spin)this.wH+=inp.spin*4.8*imp;
  this.vyAnt=0;this.y0=this.p[1];this.s0=this.s;this.peak=this.p[1];this.tiltAcc=0;this.tiltT=0;this.sPrev=0;this.ev.push({t:'takeoff',v:this.speed(),pq,vx:Math.hypot(this.v[0],this.v[2]),vy:this.v[1],y:this.p[1],s:this.s});if(trk)trk.begin(this)}
 airStep(dt,inp,trk){const v=this.v,p=this.p;this.tOff+=dt;const V0=V.len(v);const dr=.0032*V0*dt;v[0]-=v[0]*dr;v[1]-=v[1]*dr+G*dt;v[2]-=v[2]*dr;if(this.gust)for(let i=0;i<3;i++)v[i]+=this.gust[i]*dt;for(let i=0;i<3;i++)p[i]+=v[i]*dt;this.peak=Math.max(this.peak,p[1]);this.a=[0,0,0];
  // rider mass returns to neutral, legs reach for the ground before touchdown
  const Fr=this.rider(dt,0,0);const ab=-Fr/BK.mb*.25,ar=Fr/BK.mr;this.vr+=(ar-ab)*dt;this.vr-=this.vr*dt*7;this.hr=clamp(this.hr+this.vr*dt,-.5,.3);this.xf=damp(this.xf,0,14,dt);this.xr=damp(this.xr,0,14,dt);this.pxf=this.pxr=0;this.ped=damp(this.ped,0,8,dt);
  this.tuck=!!inp.pop;const tk=this.tuck?1:0;const hv=Math.hypot(v[0],v[2]);const hvd=Math.atan2(v[0],-v[2]);
  // ---- flip
  const pit=Math.atan2(v[1],Math.max(4,hv));let want;const fw=lerp(5.5,7.7,tk);const lv=near(this.F-pit*.8,TAU)+pit*.8+.03;// level target aligned with the path
  const bodyOK=!trk||!trk.lock;
  if(inp.flip){want=inp.flip*fw;const same=Math.sign(this.wF)===Math.sign(want);this.wF+=clamp(want-this.wF,-1,1)*(same?13:19)*dt*Math.min(1,Math.abs(want-this.wF)*1.2+.05)}
  else{const e=lv-this.F;const w=Math.abs(this.wF);const rng=w>2.2?.62:1.15;if(Math.abs(e)<rng&&(w<2.5||Math.sign(e)===Math.sign(this.wF)||Math.abs(e)<.35)){const wt=clamp(e*5.2,-3.2,3.2);this.wF=damp(this.wF,wt,7.5,dt)}else{const tg=Math.sign(this.wF)*Math.min(w,2.9);this.wF=damp(this.wF,tg,3.2,dt)}}
  // ---- spin
  const sw=lerp(5.3,7.2,tk);const S=this.H-hvd;const ls=near(S,Math.PI)+hvd;
  if(inp.spin){want=inp.spin*sw;const same=Math.sign(this.wH)===Math.sign(want);this.wH+=clamp(want-this.wH,-1,1)*(same?12:18)*dt*Math.min(1,Math.abs(want-this.wH)*1.2+.05)}
  else{const e=ls-this.H,w=Math.abs(this.wH);const rng=w>2?.6:1.2;if(Math.abs(e)<rng&&(w<2.4||Math.sign(e)===Math.sign(this.wH)||Math.abs(e)<.35)){this.wH=damp(this.wH,clamp(e*5,-3,3),7,dt)}else this.wH=damp(this.wH,Math.sign(this.wH)*Math.min(w,2.7),3,dt)}
  // ---- tilt (off-axis)
  const tt=(inp.tilt||0)*1.18;const kT=inp.tilt?30:26;this.wT+=((tt-this.T)*kT-this.wT*(inp.tilt?8.5:9))*dt;
  this.F+=this.wF*dt;this.H+=this.wH*dt;this.T+=this.wT*dt;if(Math.abs(this.wF)+Math.abs(this.wH)>2){this.tiltAcc+=Math.abs(this.T)*dt;this.tiltT+=dt}
  this.h=this.H;this.q=qAir(this.H,this.T,this.F);
  this.steer=damp(this.steer,(inp.steer||0)*.25,6,dt);
  if(trk)trk.update(dt,inp,this);
  // ---- touchdown?
  const f=Q.rot(this.q,[0,0,-1]),u=Q.rot(this.q,[0,1,0]);const Wf=V.mad(V.mad(p,u,BK.R-BK.hc),f,BK.wb),Wr=V.mad(V.mad(p,u,BK.R-BK.hc),f,-BK.wb);const o=this.oc2||(this.oc2={});
  this.t.surf(p[0],p[2],o,this.s);const clr=p[1]-o.y;this.clr=clr;this.vyAnt=clr<3&&v[1]<0?1:0;
  if(this.csT>0)this.csT-=dt;else if(clr<2.6){const hd=V.mad(p,u,.78),bh=V.mad(V.mad(p,u,.12),f,.35);for(const P of[hd,bh]){this.t.surf(P[0],P[2],o,this.s);if(P[1]<o.y+.12){if(this.short(u,trk))return;return this.land(o,trk,true)}}
   const A=[Wf,Wr];for(let i=0;i<2;i++){const w=A[i];this.t.surf(w[0],w[2],o,this.s);const X_=V.cross(f,u),nX=o.nx*X_[0]+o.ny*X_[1]+o.nz*X_[2];const dd=V.norm([X_[0]*nX-o.nx,X_[1]*nX-o.ny,X_[2]*nX-o.nz]);const cx=w[0]+dd[0]*BK.R,cy=w[1]+dd[1]*BK.R,cz=w[2]+dd[2]*BK.R;this.t.surf(cx,cz,o,this.s);let pen=(o.y-cy)*o.ny;if(pen>0){if(this.tOff<.14&&(pen<.05||v[0]*o.nx+v[1]*o.ny+v[2]*o.nz>-.3)&&pen<.3)continue;if((o.ny<.6||pen>.3)&&this.short(u,trk))return;return this.land(o,trk,false,i)}
    // forward lower edge for steep faces
    const vx=V.norm(v);this.t.surf(w[0]+vx[0]*.3,w[2]+vx[2]*.3,o,this.s);if(this.tOff>.14&&o.y>w[1]+.02&&o.y-w[1]<3){if(o.y-w[1]>.30&&this.short(u,trk))return;return this.land(o,trk,o.y-w[1]>.30?2:false,i)}}}
  if(this.tOff>7||p[1]<this.t.at(this.t.G,this.s)-70)this.crash('fall',v)}
 // came up a little short: the wheels slam the edge of the landing and the bike gets bucked over it
 short(u,trk){if(this.cased||this.tOff<.3)return false;const v=this.v,p=this.p,hv=Math.hypot(v[0],v[2]);if(hv<5||u[1]<.62)return false;const r=trk?trk.risk():{hands:0,feet:0,whip:0};if(r.hands>.55||r.feet>.6||r.whip>.5)return false;
  const yw=wrap(this.H-Math.atan2(v[0],-v[2]));if(Math.min(Math.abs(yw),Math.PI-Math.abs(yw))>.7)return false;const dx=v[0]/hv,dz=v[2]/hv,o=this.oc3||(this.oc3={});let d=-.4,y=null,py=null;
  for(;d<2.4;d+=.2){this.t.surf(p[0]+dx*d,p[2]+dz*d,o,this.s+d);if(py!==null&&d>.1&&o.ny>.78&&Math.abs(o.y-py)<.16){y=o.y;break}py=o.y}if(y===null)return false;
  const dy=y+BK.hc+.12-p[1];if(dy<.1||dy>1.45)return false;this.cased=1;this.csT=.2;const hit=clamp(dy/1.2,.3,1);const vn=Math.max(3,hv*.35);v[1]=dy/.2+1.1;v[0]*=1-.38*hit;v[2]*=1-.38*hit;this.wF=-.5-1.1*hit;this.wT+=noise(this.s*3.1,2.3)*2*hit;this.hard=1;this.ev.push({t:'case',vn,hit,mat:o.m});return true}
 land(o,trk,body,wi){const v=this.v,n=[o.nx,o.ny,o.nz];const vn=-V.dot(v,n);const hvd=Math.hypot(v[0],v[2])<2.6&&this.tOff<1?this.H:Math.atan2(v[0],-v[2]);
  const f=Q.rot(this.q,[0,0,-1]),u=Q.rot(this.q,[0,1,0]);
  const S=wrap(this.H-hvd);const fak=Math.abs(S)>Math.PI/2;const ye=fak?wrap(S-Math.PI):S;
  // pitch of the bike relative to the surface along travel
  const ft=V.norm(V.mad([Math.sin(hvd),0,-Math.cos(hvd)],n,-V.dot([Math.sin(hvd),0,-Math.cos(hvd)],n)));const fd=fak?V.mul(f,-1):f;
  const upn=V.dot(u,n),pe=Math.atan2(V.dot(fd,n),V.dot(fd,ft));const rt=V.cross(ft,n);const re=Math.atan2(V.dot(u,rt),V.dot(u,n));
  const risk=trk?trk.risk():{hands:0,feet:0,whip:0,bar:0};const R={vn,ye,pe,re,fak,risk,air:this.tOff,upn,flip:(this.F-this.F0),spin:this.H-this.H0,tilt:this.tiltT>.1?this.tiltAcc/this.tiltT:0,height:this.peak-Math.min(this.y0,this.p[1]),dist:Math.hypot(this.p[0]-this.t.ext(this.t.x,this.s0),this.p[2]-this.t.ext(this.t.z,this.s0)),mat:o.m,si:o.si};
  this.sgF=this.sgR=this.s;this.n=n;let bad=null;const a=Math.abs;
  // skimming over bumps: just keep riding, lean and line intact
  const sl=this.slO&&this.tOff<.6;if((this.tOff<.34||sl)&&!body&&!fak&&a(ye)<(sl?1.4:.6)&&a(pe)<.6&&vn<(sl?6.5:4.5)&&risk.hands+risk.feet<.5&&risk.whip<.3){this.state='ground';this.air=0;const q=this.q,Z=Q.rot(q,[0,0,1]),X=Q.rot(q,[1,0,0]),Y=u;this.h=Math.atan2(-Z[0],Z[2]);this.th=Math.asin(clamp(-Z[1],-.98,.98));this.ph=-Math.atan2(X[1],Y[1]);this.wt=clamp(this.wF*.5,-1.5,1.5);this.wh=this.wH;this.wp=0;this.rv=0;this.pxf=this.pxr=0;this.ev.push({t:'skim',vn,air:this.tOff});this.hard=Math.max(this.hard,sat(vn/9)*.6);return}
  if(body===2&&upn>.2)bad='case';else if(body||upn<.12)bad='upside';else if(pe<-.92)bad='nose';else if(pe>1.08)bad='tail';else if(a(ye)>.86)bad='yaw';else if(a(re)>.80)bad='roll';else if(vn>11.8)bad='slam';else if(risk.whip>.75||risk.flipB>.7||risk.dec>.75)bad='whip';else if(risk.bar>1.0)bad='bar';else if(risk.hands>.62&&vn>1)bad='hands';else if(risk.feet>.66&&vn>1.5)bad='feet';
  if(bad){this.lastLand={...R,q:0,bad};this.ev.push({t:'land',wall:this.time-(this.wlP??-9)<4&&!!this.wlA,...this.lastLand});return this.crash(bad,v,R)}
  // cleanliness: 0 (sketchy) .. 1 (perfect)
  let c=1;c-=sat((a(pe-.02)-.16)/.62)*.75;c-=sat((a(ye)-.12)/.6)*.8;c-=sat((a(re)-.14)/.55)*.7;c-=sat((vn-5.2)/5.5)*.8;c-=sat((risk.hands+risk.feet)/.9)*.6;c-=sat(risk.bar)*.3+sat(risk.whip)*.4;c=clamp(c,0,1);
  if(this.tOff<.28)c=Math.max(c,.6);if(this.cased)c=Math.min(c,.2);if(this.man)this.endMan();
  this.state='ground';this.air=0;this.h=hvd;if(this.tOff<.14)R.tiny=1;const sc=c<.42;
  // ground pose
  const y0=Math.sin(Math.asin(clamp(fd[1],-1,1)));this.th=Math.asin(clamp(y0,-.98,.98));this.wt=clamp((fak?-1:1)*this.wF*.35,-2.2,2.2);this.wh=0;
  const r0=[Math.cos(hvd),0,Math.sin(hvd)],u0=V.cross(r0,[Math.sin(hvd)*Math.cos(this.th),Math.sin(this.th),-Math.cos(hvd)*Math.cos(this.th)]);this.ph=Math.atan2(V.dot(u,r0),V.dot(u,u0));this.wp=0;this.Rc=V.mul(n,G);
  this.rv=wrap(this.H-hvd);this.rvT=0;this.rvd=this.wH>=0?1:-1;if(Math.abs(this.rv)<1.6)this.rvd=0;else if(this.rv<0&&this.rvd>0)this.rv+=0;if(this.rvd>0&&this.rv<0)this.rv+=TAU;if(this.rvd<0&&this.rv>0)this.rv-=TAU;
  this.pxf=this.pxr=0;const loss=(sc?.86:lerp(.93,1,c))*(1-a(ye)*.12);for(let i=0;i<3;i++)v[i]*=loss;if(sc)this.wob=Math.min(1.3,.5+a(re)+a(ye));this.hard=sat(vn/9);
  this.lastLand={...R,q:c,sk:sc,bad:null};this.ev.push({t:'land',wall:this.time-(this.wlP??-9)<4&&!!this.wlA,...this.lastLand})}
 crash(why,v,R){if(this.crashed)return;this.crashed=true;this.why=why;this.ev.push({t:'crash',why,v:v.slice(),q:this.q.slice(),R})}
 obstacles(dt){this.nmT+=dt;const O=this.obst;if(!O||this.noObst)return;const p=this.p,u=Q.rot(this.q,[0,1,0]);const L=O.near(p[0],p[2]);for(const o of L){const dx=p[0]-o.x,dz=p[2]-o.z,r=o.r+.24;const d2=dx*dx+dz*dz;if(this.nmT>1.2&&o!==this.nmO&&d2<(r+.42)*(r+.42)&&o.r>.06&&p[1]-.7<o.y1&&p[1]+.5>o.y0&&V.dot(this.v,this.v)>90){const g=(this.v[0]*dx+this.v[2]*dz);if(g>0){this.nmT=0;this.nmO=o;this.ev.push({t:'close',d:Math.sqrt(d2)-r})}}if(d2<r*r){const y0=p[1]-.9,y1=p[1]+.7;if(y0>o.y1||y1<o.y0)continue;const d=Math.sqrt(d2)||1e-3,nx=dx/d,nz=dz/d;const vn=-(this.v[0]*nx+this.v[2]*nz);if(vn>3.4)return this.crash('tree',this.v);if(vn>0){this.v[0]+=nx*vn*1.2;this.v[2]+=nz*vn*1.2;this.wob=.6}p[0]+=nx*(r-d);p[2]+=nz*(r-d)}}
  // things that move on their own
  if(O.mov)for(const o of O.mov){if(!o.on)continue;const dx=p[0]-o.x,dz=p[2]-o.z,r=o.r+.24,d2=dx*dx+dz*dz;if(d2>=r*r)continue;const y0=p[1]-.9,y1=p[1]+.7;if(y0>o.y1||y1<o.y0)continue;const d=Math.sqrt(d2)||1e-3,nx=dx/d,nz=dz/d,vn=-((this.v[0]-o.vx)*nx+(this.v[2]-o.vz)*nz);if(vn>3){const k=Math.min(9,vn);this.v[0]+=nx*k*.5+o.vx*.25;this.v[2]+=nz*k*.5+o.vz*.25;return this.crash('tree',this.v)}if(vn>0){this.v[0]+=nx*vn*1.2;this.v[2]+=nz*vn*1.2;this.wob=.8}p[0]+=nx*(r-d);p[2]+=nz*(r-d)}}
 // chassis origin on the ground line
 origin(){const u=Q.rot(this.q,[0,1,0]);return V.mad(this.p,u,-BK.hc)}
}
