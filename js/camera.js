// helmet camera (default) and chase camera
import * as THREE from 'three';import {clamp,lerp,sat,sstep,damp,noise,TAU,wrap,Q as QQ} from './math.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),QN=()=>new THREE.Quaternion();const a=V(),b=V(),c=V(),q1=QN(),q2=QN(),e=new THREE.Euler(),X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
export class Cam{
 constructor(){this.mode=0;this.reset()}
 reset(){this.E=QN();this.last=QN();this.pit=0;this.rol=0;this.yaw=null;this.eye=null;this.ps=0;this.pv=0;this.rs=0;this.rv=0;this.ys=0;this.yv=0;this.st='';this.t=Math.random()*50;this.tp=null;this.lk=V();this.hy=null;this.corner=70;this.tcor=53;this.sg=0;this.rum=0;this.cut=1;this.look=V();this.rgh=0;this.dist=0;this.cy=0}
 kick(p,r=0,y=0){this.pv+=p;this.rv+=r;this.yv+=y}
 // R rider, k physics bike, org/q render transform
 update(dt,cam,R,k,org,q,terr){this.t+=dt;this.sg=damp(this.sg||0,0,3.6,dt);const T=this.t,air=k.state==='air',sp=k.speed();
  // springs shared by both views
  const sub=2;for(let i=0;i<sub;i++){const h=dt/sub;this.pv+=(-this.ps*210-this.pv*17)*h;this.ps+=this.pv*h;this.rv+=(-this.rs*190-this.rv*15)*h;this.rs+=this.rv*h;this.yv+=(-this.ys*200-this.yv*18)*h;this.ys+=this.yv*h}
  const rough=R.rag?0:air?0:([1,.8,.5,.75,1.1][k.mat]||1)*(k.off?1.9:1)*sat(sp/20)*(k.Nf+k.Nr>50?1:.2);this.rgh=damp(this.rgh,rough+(this.rum||0)*2.6,10,dt);
  if(this.mode===0&&!(R.rag&&R.rag.t>2.6))this.fp(dt,cam,R,k,org,q,air,sp,T);else this.chase(dt,cam,R,k,org,q,air,sp,T,terr);}
 fp(dt,cam,R,k,org,q,air,sp,T){this.tp=null;const root=R.root;
  if(R.rag){const w=1-Math.exp(-dt*11);const tq=QN().copy(R.eyeQ).multiply(q1.setFromAxisAngle(X,-.05));if(!this.rg){this.rg=1}cam.quaternion.slerp(tq,w);const p=root.localToWorld(b.copy(R.eyeT));cam.position.lerp(p,1-Math.exp(-dt*26));if(R.rag.imp>1.5){this.kick(-R.rag.imp*.16,(Math.random()-.5)*R.rag.imp*.35)}cam.quaternion.multiply(q1.setFromEuler(e.set(this.ps*.6,0,this.rs*.6)));const o=R.rag.track.surf(cam.position.x,cam.position.z,{},k.s);if(cam.position.y<o.y+.13)cam.position.y=o.y+.13;this.last.copy(cam.quaternion);this.st='rag';this.eye=null;return}
  this.rg=0;
  // eye rides on the chest, small moves are filtered out
  const et=R.eyeT;if(!this.eye)this.eye=et.clone();const ke=1-Math.exp(-dt*15);this.eye.lerp(et,ke);
  // orientation target
  const tq=q2;if(air){tq.set(...q);this.pit=damp(this.pit,0,3,dt)}else{const yaw=k.h+k.rv;this.pit=k.st0!==1?this.pit:this.pit;this.pit=damp(this.pit,k.th,9,dt);this.rol=damp(this.rol,k.ph*.50,9,dt);tq.setFromEuler(e.set(this.pit*.86,-yaw,-this.rol,'YXZ'))}
  if(R.decM){// decade: the whole rider goes round
   tq.multiply(q1.setFromRotationMatrix(R.decM))}
  const st=air?'air':'gnd';if(st!==this.st){if(this.st&&this.st!=='rag'){this.E.copy(tq).invert().multiply(this.last);this.Ew=1;if(st==='gnd'){this.pit=k.th;this.rol=k.ph*.5;tq.setFromEuler(e.set(this.pit*.86,-(k.h+k.rv),-this.rol,'YXZ'));this.E.copy(tq).invert().multiply(this.last)}}else this.E.identity();this.st=st}
  this.E.slerp(q1.identity(),1-Math.exp(-dt*(air?7:11)));tq.multiply(this.E);this.last.copy(tq);
  // look: down at the bike in tricks, into the turn, at the landing
  const L=this.look;const lt=a.copy(R.look);const vy=k.v[1];if(air){const lv=Math.abs(wrap(k.F))<.8&&Math.abs(k.wF)<2?1:0;lt.x+=-.16*sat(-vy/9)*lv-.03;}else{const be=k.skid>.2?(k.beta||0):0;lt.y+=-k.steer*.13*(1-sat(Math.abs(be)))+be*.62;lt.x+=-.02-Math.abs(be)*.07}L.lerp(lt,1-Math.exp(-dt*8));
  const s=this.rgh,n1=noise(T*13.7,1.5),n2=noise(T*17.3,7.5),n3=noise(T*11.1,4.2),w=sat(sp/24)*(air?1:.5);
  const px=-.305+L.x+this.ps+(n1*.0085*s+noise(T*2.1,9)*.005*w+noise(T*.7,2)*.008),py=L.y+this.ys+(n2*.0055*s+noise(T*1.7,3)*.006*w),pz=L.z+this.rs+(n3*.0065*s+noise(T*2.6,6)*.007*w);
  cam.quaternion.copy(tq).multiply(q1.setFromEuler(e.set(px,py,pz,'YXZ')));
  const p=b.copy(this.eye);root.localToWorld(p);// soak up chatter
  const up=c.copy(p);this.cr=damp(this.cr||0,air?0:k.pre||0,k.popT<.2?26:12,dt);p.addScaledVector(Y,-.085*this.cr);if(this.sy===undefined||this.st0!==st)this.sy=0;this.st0=st;p.addScaledVector(Y,noise(T*15,8.8)*.004*s);cam.position.copy(p);
  // when a shoulder would rise into the picture the head moves out over it
  let pu=0;q1.copy(cam.quaternion).invert();for(const n of['upperarm_r','upperarm_l']){const B=R.b[n];if(!B)continue;B.getWorldPosition(a).sub(p).applyQuaternion(q1);pu=Math.max(pu,-a.z-Math.max(.02,(-a.y-.06)/1.25))}this.pu=damp(this.pu||0,Math.min(.17,pu),pu>(this.pu||0)?30:7,dt);if(this.pu>.002)cam.position.addScaledVector(a.set(0,0,-1).applyQuaternion(cam.quaternion),this.pu);
  const f=sat((sp-6)/22);this.corner=damp(this.corner,lerp(69.5,72.6,f)+(air?1.3*sat((k.clr||0)/4):0),3,dt)}
 chase(dt,cam,R,k,org,q,air,sp,T,terr){this.st='';this.eye=null;const com=R.rag?a.copy(R.rag.P[0].p).lerp(R.rag.B[0].p,.15):R.com(a);
  const vh=Math.hypot(k.v[0],k.v[2]);let h=R.rag?this.hy??k.h:vh>1.5?Math.atan2(k.v[0],-k.v[2]):k.h;if(this.hy===null||!this.tp)this.hy=h;this.hy+=wrap(h-this.hy)*(1-Math.exp(-dt*(air?2.6:4.2)));
  const big=air?sat((k.clr||0)/9):0;this.dist=damp(this.dist||3.7,3.45+sp*.026+big*1.15+(R.rag?.8:0),2.6,dt);const rg=R.rag&&terr;const sl=rg?clamp((terr(com.x+Math.sin(this.hy)*2,com.z-Math.cos(this.hy)*2)-terr(com.x-Math.sin(this.hy)*3,com.z+Math.cos(this.hy)*3))/5,-.8,.6):clamp(k.v[1]/Math.max(5,vh),-.8,.6);this.cy=damp(this.cy||0,sl,air?1.6:3.5,dt);
  const f=b.set(Math.sin(this.hy),0,-Math.cos(this.hy));const tgt=V(com.x,com.y+.12,com.z);const want=V().copy(tgt).addScaledVector(f,-this.dist);want.y+=.92+big*.42-this.cy*this.dist*(rg?1:.62);
  // after a crash: drift round to the side of the bike and stay high enough to see the rider over any crest
  if(rg){this.hy+=dt*.30*(this.sd||(this.sd=Math.random()<.5?-1:1));let up=.35;for(let i=1;i<5;i++){const f=i/5;const x=lerp(tgt.x,want.x,f),z=lerp(tgt.z,want.z,f);up=Math.max(up,(terr(x,z)+.35-lerp(tgt.y-.1,want.y,f))/f)}want.y+=Math.min(up,3)}else this.sd=0;
  if(!this.tp){this.tp=want.clone();this.tv=V();this.lk.copy(tgt)}
  // velocity matched spring, so speed never drags the camera behind
  const kv=R.rag?a.set(0,0,0):a.set(k.v[0],k.v[1],k.v[2]);const kk=air?34:58,cc=air?9.5:13;const n=2;for(let i=0;i<n;i++){const d=dt/n;for(const x of['x','y','z']){const vt=R.rag?this.tv[x]*0:kv[x];this.tv[x]+=((want[x]-this.tp[x])*kk-(this.tv[x]-vt)*cc)*d;this.tp[x]+=this.tv[x]*d}}
  if(terr){const g=terr(this.tp.x,this.tp.z);if(this.tp.y<g+.55){this.tp.y=g+.55;this.tv.y=Math.max(this.tv.y,0)}}
  // keep a sane distance
  c.subVectors(this.tp,tgt);const d=c.length();if(d<2.2)this.tp.copy(tgt).addScaledVector(c.normalize(),2.2);if(d>8.5)this.tp.copy(tgt).addScaledVector(c.normalize(),8.5);
  this.lk.lerp(tgt,1-Math.exp(-dt*26));cam.position.copy(this.tp);const s=this.rgh;const look=c.copy(this.lk).addScaledVector(f,.9);look.y+=.10;cam.up.set(0,1,0);const m=new THREE.Matrix4().lookAt(cam.position,look,cam.up);cam.quaternion.setFromRotationMatrix(m);
  this.tr=damp(this.tr||0,R.rag||air?0:k.ph*.16,5,dt);cam.quaternion.multiply(q1.setFromEuler(e.set(this.ps*.28+noise(T*9,1)*.0035*s+noise(T*.8,5)*.006,this.ys*.3+noise(T*8,3)*.0035*s+noise(T*.7,8)*.006,-this.tr+this.rs*.3+noise(T*1.3,2)*.006,'YXZ')));this.tcor=damp(this.tcor,lerp(52,57.5,sat((sp-6)/22)),3,dt)}
 surge(v){this.sg=Math.min(3.2,(this.sg||0)+v)}
 lens(){return(this.mode===0?this.corner:this.tcor)+(this.sg||0)}}
