// rider + bike: one skinned body for both cameras, procedural poses, two bone IK, ragdoll
import * as THREE from 'three';import {glb} from './world.js';import {patch} from './gfx.js';import {makeBikeSuspension} from './susp.js';import {clamp,lerp,sat,sstep,damp,TAU,noise,Q as QQ} from './math.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),QN=()=>new THREE.Quaternion();const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
const m4=new THREE.Matrix4(),m5=new THREE.Matrix4(),q1=QN(),q2=QN(),q3=QN(),a1=V(),a2=V(),a3=V(),a4=V(),a5=V(),a6=V(),ONE=V(1,1,1);const eu=new THREE.Euler();
const E=(x,y,z,o='YXZ')=>QN().setFromEuler(new THREE.Euler(x,y,z,o));const D=Math.PI/180;
const basis=(q,x,y)=>{a5.copy(y).normalize();a6.copy(x).addScaledVector(a5,-x.dot(a5)).normalize();const z=a4.crossVectors(a6,a5);m4.makeBasis(a6,a5,z);return q.setFromRotationMatrix(m4)};
// free hand poses, right hand in body space (x mirrored for the left): position, glove euler, morphs
const HP={out:{p:V(.70,1.60,-.27),e:E(.5,-.35,.45),flat:1},hover:{p:V(.27,1.30,-.20),e:E(.75,.1,.1),flat:.45},wide:{p:V(.72,1.50,-.22),e:E(.4,-.3,.35),flat:.8},up:{p:V(.46,2.42,-.18),e:E(1.2,-.2,.5),flat:1},seat:{p:V(.02,.86,.42),e:E(-.2,1.2,-.2),fist:.8},tire:{p:V(.05,.76,-.66),e:E(-.55,0,-.2),fist:.75},flip:{p:V(.33,1.42,-.24),e:E(.5,0,.2),flat:.6}};
// free foot poses, right foot in body space: ankle position, foot euler (identity = flat, toe forward)
const FP={dab:{p:V(.46,.27,-.52),e:E(.16,-.42,-.05)},out:{p:V(.56,.92,-.38),e:E(.55,-.5,.1)},can:{p:V(-.42,1.02,-.40),e:E(.5,.35,-.2)},nac:{p:V(-.52,.92,.84),e:E(-.9,.9,.2)},sup:{p:V(.13,1.50,1.42),e:E(-1.25,0,0)},ind:{p:V(-.20,1.44,1.38),e:E(-1.2,.5,0)},heel:{p:V(.055,1.40,-.66),e:E(1.05,.25,0)},cliff:{p:V(.17,1.00,-.22),e:E(.25,0,0)},tuck:{p:V(.20,.86,.10),e:E(.15,-.15,0)},high:{p:V(.22,1.05,.16),e:E(.1,-.1,0)}};
export class Rider{
 constructor(scene){this.scene=scene;this.root=new THREE.Group();scene.add(this.root);this.st=0;this.cr=Math.PI/2;this.eye=V(0,1.55,.2);this.look=V();this.sway=V();this.vsw=V();this.b={};this.t=0;this.rag=null;this.hb=[1,1];this.fb=[1,1];this.lean=0;this.crouch=0;this.fp=true;this.hm=[{},{}]}
 async load(){const[bk,rd]=await Promise.all([glb('bike'),glb('rider')]);if(!bk||!rd)throw new Error('rider models missing');
  const B=this.bike=bk.scene;const pm=(m,k)=>{const c=m.clone();c.side=m.side;patch(c,{key:'rb'+k+(m.userData.k||''),mask:k});return c};const cache={};
  const setm=(o,k)=>{const f=m=>cache[m.uuid+k]||(cache[m.uuid+k]=pm(m,k));o.material=Array.isArray(o.material)?o.material.map(f):f(o.material);for(const m of[].concat(o.material))for(const t of['map','normalMap','roughnessMap'])if(m[t])m[t].anisotropy=8;o.castShadow=o.receiveShadow=true;o.frustumCulled=false};
  B.traverse(o=>{if(!o.isMesh)return;let k=2,p=o;while(p){if(p.name==='wheel_front')k=3;if(p.name==='wheel_rear')k=4;p=p.parent}setm(o,k)});
  this.root.add(B);const n=this.n={};B.traverse(o=>{if(o.name&&!n[o.name])n[o.name]=o});this.susp=makeBikeSuspension(B);B.updateMatrixWorld(true);
  n.rest={};for(const k of['steer','crank','pedal_r','pedal_l','wheel_front','wheel_rear','lever_l','lever_r'])if(n[k])n.rest[k]={q:n[k].quaternion.clone(),p:n[k].position.clone()};
  this.sp=V().setFromMatrixPosition(n.steer.matrixWorld);this.sa=V(0,1,0).applyQuaternion(n.steer.getWorldQuaternion(QN())).normalize();
  const S=this.rd=rd.scene;this.root.add(S);S.updateMatrixWorld(true);S.traverse(o=>{if(o.isBone)this.b[o.name]=o;if(o.isMesh)setm(o,2);if(o.name&&!this.b[o.name])this.b[o.name]=o});const b=this.b;
  this.names=['hips','spine','chest','neck','head','shoulder_r','upperarm_r','forearm_r','forearm_twist_r','hand_r','shoulder_l','upperarm_l','forearm_l','forearm_twist_l','hand_l','thigh_r','shin_r','foot_r','thigh_l','shin_l','foot_l'].filter(k=>b[k]);
  this.r={};for(const k of this.names){const o=b[k];this.r[k]={q:o.quaternion.clone(),p:o.position.clone(),wq:o.getWorldQuaternion(QN()),wp:o.getWorldPosition(V())}}
  const d=(a,c)=>this.r[a].wp.distanceTo(this.r[c].wp);this.len={ua:d('upperarm_r','forearm_r'),fa:d('forearm_r','hand_r'),th:d('thigh_r','shin_r'),sh:d('shin_r','foot_r')};
  this.head=null;S.traverse(o=>{if(o.isMesh&&/^head|helmet/i.test(o.name))this.head=o});if(!this.head){const h=b.head_mesh||S.getObjectByName('helmet');this.head=h}
  this.gl=['r','l'].map(k=>{const g=S.getObjectByName('glove_'+k),w=S.getObjectByName('glove_'+k+'_wrist');this.root.add(g);const ms=[];g.traverse(o=>{if(o.isMesh)ms.push(o)});const wo=V();w.updateWorldMatrix(true,false);g.updateWorldMatrix(true,false);wo.setFromMatrixPosition(w.matrixWorld).applyMatrix4(m4.copy(g.matrixWorld).invert());return{g,w,ms,wo,p:V(),q:QN()}});
  this.wq={};for(const k of this.names)this.wq[k]=QN();this.body=null;S.traverse(o=>{if(o.isSkinnedMesh&&/body/.test(o.name))this.body=o});if(this.body){// the collar and upper chest sit right under the helmet camera: skipped in first person, shadows keep them
   const U=this.uFP={value:0},ny=this.r.neck.wp.y.toFixed(3);const f=m=>{const c=m.clone();c.side=THREE.DoubleSide;c.shadowSide=THREE.FrontSide;patch(c,{key:'rbody',mask:2,uniforms:{uFP:U},vHead:'varying vec3 vBind;varying vec3 vVw;',v:[['#include <project_vertex>','#include <project_vertex>\nvBind=position;vVw=mvPosition.xyz;']],fHead:'uniform float uFP;varying vec3 vBind;varying vec3 vVw;',f:[['#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
if(uFP>.5){float bx=abs(vBind.x);float cl=max(uFP-1.,0.);if((vBind.y>${ny}-.045-cl*.4&&bx<.125+cl*.05)||length(vVw)<.085)discard;}`]]});return c};this.body.material=Array.isArray(this.body.material)?this.body.material.map(f):f(this.body.material)}
  return this}
 setFP(v){this.fp=v;const f=m=>{m.colorWrite=!v;m.depthWrite=!v};if(this.head)this.head.traverse(o=>{if(o.isMesh)[].concat(o.material).forEach(f)});if(this.uFP)this.uFP.value=v?1:0}
 setEnv(env,k){this.mats=new Set();this.root.traverse(o=>{if(o.isMesh)for(const m of[].concat(o.material)){m.envMap=env;m.envMapIntensity=k;this.mats.add(m)}})}
 envI(k){if(Math.abs((this.ek||0)-k)<.004)return;this.ek=k;for(const m of this.mats)m.envMapIntensity=k}
 // root-local bone orientation; parents first
 setW(k,q){this.wq[k].copy(q);const o=this.b[k],p=o.parent;const pq=p&&this.wq[p.name]?this.wq[p.name]:this.baseQ;o.quaternion.copy(q1.copy(pq).invert()).multiply(q)}
 fk(k,out){// root-local position of a bone after its parents were set
  this.b[k].updateWorldMatrix(true,false);return out.setFromMatrixPosition(this.b[k].matrixWorld).applyMatrix4(this.inv)}
 limb(k1,k2,A,T,pole,l1,l2,mx,k3){// returns the mid joint
  a1.subVectors(T,A);let d=a1.length();const L=l1+l2;let st=1;if(d>L*.996){st=Math.min(mx,d/(L*.996));if(d>L*mx*.996)d=L*mx*.996}const s1=l1*st,s2=l2*st;const dir=a1.normalize();d=Math.max(d,Math.abs(s1-s2)+.02);const c=clamp((s1*s1+d*d-s2*s2)/(2*s1*d),-1,1),s=Math.sqrt(1-c*c);const pl=a2.copy(pole).addScaledVector(dir,-pole.dot(dir)).normalize();
  const U=a3.copy(dir).multiplyScalar(c).addScaledVector(pl,s);const mid=V().copy(A).addScaledVector(U,s1);const Tg=V().copy(A).addScaledVector(dir,d);const Lo=V().subVectors(Tg,mid).normalize();const hx=V().crossVectors(dir,pl).negate().normalize();
  this.setW(k1,basis(q2,hx,U));this.setW(k2,basis(q2,hx,Lo));this.b[k2].position.copy(this.r[k2].p).multiplyScalar(st);if(k3&&this.b[k3])this.b[k3].position.copy(this.r[k3].p).multiplyScalar(st);return{mid,end:Tg,lo:Lo,hx}}
 // pose for this frame. bike: physics body, tk: tricks, org/q: render transform
 update(dt,bike,tk,org,q){this.t+=dt;const w=tk.w,a=tk.a,air=bike.state==='air',n=this.n;const root=this.root;
  if(this.rag){this.ragStep(dt,bike);return}
  root.position.set(...org);root.quaternion.set(...q);root.updateMatrixWorld(true);this.inv=m5.copy(root.matrixWorld).invert().clone();
  const pre=bike.pre*(air?0:1),hr=bike.hr,fl=air?clamp(bike.wF/6.5,-1,1):0,sp=air?clamp(bike.wH/6.5,-1,1):0,tuck=air&&bike.tuck?1:0;
  this.tk=damp(this.tk||0,tuck,9,dt);this.fl=damp(this.fl||0,fl,8,dt);this.sn=damp(this.sn||0,sp,8,dt);const T=this.tk;
  const spinW=w.whip,barW=w.bar,decW=w.decade,bfW=w.bflip;
  // ---------------- the bike
  let steer=(air?1:.9)*bike.steer*(air?.35:lerp(.36,.10,sat(bike.speed()/13)))*-1;// + = left
  steer+=(-a.bar)+w.xup*2.75+w.turndown*1.75-w.lookback*1.5+w.table*.95+w.toboggan*.85;
  const roll=w.table*1.32+w.turndown*.62-w.lookback*.85+w.nac*-.38+w.cancan*.20+w.toboggan*.42,yaw=-w.turndown*.55+w.lookback*.75+w.nac*.55-w.cancan*.18+w.table*.15,pit=-w.superman*.16-w.indian*.10+w.toboggan*.25+w.cliff*.35-w.tuckno*.20+w.heel*.08+w.nofoot*.05+w.nohand*.06;
  const bp=a1.set(-w.table*.10+w.nac*.10,w.table*.12+w.tuckno*.18+w.turndown*.10+w.lookback*.08-w.superman*.10-w.cliff*.18-bfW*.40,-w.superman*.16-bfW*.16);
  const Bm=new THREE.Matrix4();const piv=V(0,.72,-.05);const Rq=QN().setFromEuler(eu.set(pit-a.bflip,yaw,roll,'YXZ'));Bm.compose(V().copy(bp).add(piv).sub(a2.copy(piv).applyQuaternion(Rq)),Rq,ONE);
  let decM=null;const ax=(ang)=>{const r=QN().setFromAxisAngle(this.sa,ang);return new THREE.Matrix4().compose(V().copy(this.sp).sub(a2.copy(this.sp).applyQuaternion(r)),r,ONE)};
  const steerWorld=steer;if(a.whip){Bm.multiply(ax(a.whip));steer-=a.whip}if(a.decade){decM=ax(a.decade);steer+=a.decade}
  Bm.decompose(this.bike.position,this.bike.quaternion,this.bike.scale);
  n.steer.quaternion.copy(n.rest.steer.q).multiply(q1.setFromAxisAngle(Y,steer));
  this.susp.setFork(clamp(bike.xf,0,.18));this.susp.setRear(clamp(bike.xr/.185,0,1));
  this.whF=(this.whF||0)+bike.wheelF*dt;this.whR=(this.whR||0)+bike.wheelR*dt;n.wheel_front.quaternion.copy(n.rest.wheel_front.q).multiply(q1.setFromAxisAngle(X,-this.whF%TAU));n.wheel_rear.quaternion.copy(n.rest.wheel_rear.q).multiply(q1.setFromAxisAngle(X,-this.whR%TAU));
  if(bike.ped>.15&&!air){this.cr+=bike.ped*Math.min(9.5,2.6+bike.speed()*.75)*dt}else{const g=Math.round((this.cr-Math.PI/2)/Math.PI)*Math.PI+Math.PI/2;this.cr=damp(this.cr,g+(air?0:0),7,dt)}
  const ca=this.cr-Math.PI/2;n.crank.quaternion.copy(n.rest.crank.q).multiply(q1.setFromAxisAngle(X,-ca));
  for(const k of['pedal_r','pedal_l'])n[k].quaternion.copy(n.rest[k].q).premultiply(q1.setFromAxisAngle(X,ca+.10));
  const lv=bike.brk;for(const[k,s]of[['lever_r',1],['lever_l',-1]])if(n[k])n[k].quaternion.copy(n.rest[k].q).multiply(q1.setFromAxisAngle(Y,s*lv*.22));
  this.bike.updateMatrixWorld(true);
  // ---------------- body
  const spd=bike.speed();const mn=this.mn=damp(this.mn||0,bike.man&&!air?1:0,8,dt);const th=(air?0:clamp(bike.th,-.7,.6))*(1-mn);const br=bike.brk*(air?0:1);
  // upper body lags behind the bike a little
  const la=bike.a||[0,0,0];const ql=QQ.rot(QQ.conj(q),la);const F=this.vsw;F.x+=((-clamp(ql[0]*.0035,-.09,.09)-this.sway.x)*170-F.x*19)*dt;F.z+=((-clamp(ql[2]*.0045,-.10,.10)-this.sway.z)*170-F.z*19)*dt;this.sway.addScaledVector(F,dt);
  const pel=V(this.sway.x*.4,.985+(hr<-.3?-.3-.42*(1-Math.exp((hr+.3)/.42))*.45:hr)*.86,.43+pre*.10-th*.30+br*.09),nk=V(this.sway.x,1.445+hr*.98-pre*.05,.075+pre*.06-th*.34+br*.05+this.sway.z);
  if(air){pel.y+=.02;}
  pel.z+=.21*mn;pel.y-=.075*mn;nk.z+=.13*mn;nk.y-=.03*mn;
  pel.z+=-.10*T+.05*this.fl;pel.y+=-.10*T;nk.y+=-.10*T;nk.z+=.07*Math.max(0,this.fl)-.05*Math.max(0,-this.fl);
  if(this.fp){nk.z+=.075;nk.y-=.045;pel.z+=.05}
  // counter lean in the turns, hips to the outside
  const ph=air?0:clamp(bike.ph,-1,1);this.lean=damp(this.lean,ph,9,dt);const cl=this.lean;pel.x+=cl*-.10;nk.x+=cl*-.17;let bodyRoll=cl*.42,bodyYaw=-steer*.18*(air?0:1)+cl*.16,chestPitch=0;
  if(bike.ped>.1&&!air){const c=Math.sin(ca)*bike.ped;pel.x+=c*.035;pel.y+=.03*bike.ped;nk.x+=-c*.02;bodyRoll+=c*.05}
  // tricks move the body
  const add=(v,W,x,y,z)=>{v.x+=x*W;v.y+=y*W;v.z+=z*W};
  add(pel,w.superman,0,.42,.40);add(nk,w.superman,0,.02,.22);add(pel,w.indian,0,.34,.34);add(nk,w.indian,0,.03,.18);
  add(pel,w.nohand,0,-.05,-.14);add(nk,w.nohand,0,.11,.06);add(pel,w.nofoot,0,.0,-.06);add(nk,w.nofoot,0,.03,.03);
  add(pel,w.heel,0,.10,-.04);add(nk,w.heel,0,.04,.12);add(pel,w.cliff,0,.86,-.38);add(nk,w.cliff,0,.86,.06);
  add(pel,w.cancan,.10,.06,.0);add(nk,w.cancan,.10,.03,0);add(pel,w.nac,-.02,.16,.02);add(nk,w.nac,.12,.05,.02);
  add(pel,w.table,.10,.12,-.04);add(nk,w.table,.05,.06,.02);add(pel,w.turndown,.10,.08,-.05);add(pel,w.lookback,-.12,.10,-.02);add(nk,w.toboggan,-.08,.04,.10);add(nk,w.tuckno,0,-.12,-.08);
  add(pel,spinW,0,.24,-.02);add(nk,spinW,0,.10,.02);add(pel,decW,0,.26,.10);add(nk,decW,0,.10,.05);add(pel,bfW,0,.34,.06);add(nk,bfW,0,.26,.06);add(pel,barW,0,-.02,-.06);add(nk,barW,0,.05,.05);
  const nk_=this.fp?.35:1;bodyRoll+=w.table*-.10+w.nac*.22*nk_-w.lookback*.16+w.toboggan*.20;bodyYaw+=w.table*.22-w.turndown*.35+w.lookback*.62+w.nac*.40*nk_-w.cancan*.18+w.toboggan*.30+this.sn*-.30;
  const td=a1.subVectors(nk,pel);let ang=Math.atan2(-td.z,td.y);const wag=noise(this.t*.7,3.1)*.02;
  const Hq=E(-ang*.62+wag,bodyYaw*.35,bodyRoll*.35),Cq=E(-ang*1.10+chestPitch,bodyYaw,bodyRoll),Mq=QN().slerpQuaternions(Hq,Cq,.55);
  this.baseQ=q3.identity().clone();if(this.b.hips.parent&&this.b.hips.parent!==this.root){this.b.hips.parent.updateWorldMatrix(true,false);this.b.hips.parent.getWorldQuaternion(this.baseQ);this.baseQ.premultiply(q1.copy(root.quaternion).invert())}
  // hands that hold on pull the body along, so arms never come up short
  {const fr=[Math.max(w.nohand,w.cliff,w.tuckno,barW,bfW),Math.max(w.nohand,w.onehand,w.cliff,w.toboggan,barW,bfW)];const D=V();for(let it=0;it<3;it++)for(let i=0;i<2;i++){const s=i?-1:1,gw=1-sat(fr[i]*1.6);if(gw<=0)continue;const gn=n['grip_'+(i?'l':'r')];gn.updateWorldMatrix(true,false);D.setFromMatrixPosition(gn.matrixWorld).applyMatrix4(this.inv);if(decM)D.applyMatrix4(m4.copy(decM).invert());a4.set(s*.192,-.015,0).applyQuaternion(Cq).add(nk);D.sub(a4);const l=D.length(),mx=(this.len.ua+this.len.fa)*.955+.035;if(l>mx){D.multiplyScalar((l-mx)/l*gw*.85);nk.add(D);pel.addScaledVector(D,.75)}}}
  if(decM){const dq=QN().setFromRotationMatrix(decM);Hq.premultiply(dq);Cq.premultiply(dq);Mq.premultiply(dq);pel.applyMatrix4(decM);nk.applyMatrix4(decM)}
  this.setHips(pel);const W=(k,Q)=>this.setW(k,q2.copy(Q).multiply(this.r[k].wq));W('hips',Hq);W('spine',Mq);W('chest',Cq);
  // the head looks where the ride goes
  const lk=air?-.10-this.fl*-.35:-.22;const Nq=QN().slerpQuaternions(Cq,E(lk*.5,this.sn*-.4+bodyYaw*.3,cl*-.3),.55),Kq=E(lk-w.tuckno*.4,this.sn*-.7-steerWorld*.12*(air?0:1)+w.lookback*.7,cl*-.55);if(decM){const dq=QN().setFromRotationMatrix(decM);Kq.premultiply(dq)}W('neck',Nq);W('head',Kq);
  // ---------------- hands
  const free=[[],[]];const h=(s,W,p)=>{if(W>.001)free[s].push([W,HP[p]])};h(0,w.nohand,'out');h(1,w.nohand,'out');h(1,w.onehand,'wide');h(0,w.cliff,'up');h(1,w.cliff,'up');h(1,w.toboggan,'seat');h(0,w.tuckno,'tire');
  const bw=sat(barW*1.15);h(0,bw,'hover');h(1,bw,'hover');h(0,bfW,'flip');h(1,bfW,'flip');
  this.wr=[];for(let i=0;i<2;i++){const s=i?-1:1,sd=i?'l':'r',g=this.gl[i],gn=n['grip_'+sd];gn.updateWorldMatrix(true,false);m4.multiplyMatrices(this.inv,gn.matrixWorld);const gp=V(),gq=QN();m4.decompose(gp,gq,a2);
   const sh=this.fk('upperarm_'+sd,V());// wrist follows the forearm around the bar
   const wv=a2.copy(g.wo).applyQuaternion(gq),to=a3.subVectors(sh,gp);const bx=V(1,0,0).applyQuaternion(gq);const pr=v=>v.addScaledVector(bx,-v.dot(bx)).normalize();pr(wv);pr(to);let an=Math.atan2(a4.crossVectors(wv,to).dot(bx),wv.dot(to));an=clamp(an,-1.4,1.4)*.42;g.an=damp(g.an||0,clamp(an,-.5,.75),12,dt);gq.premultiply(q1.setFromAxisAngle(bx,g.an));
   let fr=0,fl_=0,fs=0;for(const[W_,P]of free[i]){const k=sstep(0,1,sat(W_));const fp=a1.copy(P.p);fp.x*=s;fp.y+=(hr*.8);const fq=q2.copy(P.e);if(s<0){fq.y*=-1;fq.z*=-1}if(P===HP.out||P===HP.wide){fp.y+=Math.sin(this.t*5+i)*.012;fp.z+=.0}if(P===HP.seat){fp.applyMatrix4(Bm)}else if(P===HP.tire){n.wheel_front.getWorldPosition(fp).applyMatrix4(this.inv);fp.add(a4.set(.0,.37,-.10).applyQuaternion(this.bike.quaternion))}else{fp.x+=nk.x*.8;fp.z+=nk.z-.075;if(decM)fp.applyMatrix4(decM)}
    // swing out in an arc instead of a straight line
    gp.lerp(fp,k);gp.y+=Math.sin(k*Math.PI)*.07;gq.slerp(fq,k);fr=Math.max(fr,k);fl_=Math.max(fl_,(P.flat||0)*k);fs=Math.max(fs,(P.fist||0)*k)}
   g.p.copy(gp);g.q.copy(gq);const M={grip:(1-fr),brake:(1-fr)*(.30+.70*lv),fist:fs,flat:fl_};for(const ms of g.ms){const d=ms.morphTargetDictionary;if(d)for(const k in M)if(d[k]!==undefined)ms.morphTargetInfluences[d[k]]=damp(ms.morphTargetInfluences[d[k]],M[k],22,dt)}
   // ---- arm
   const wp=a1.copy(g.wo).applyQuaternion(gq).add(gp).clone();const cW=this.r['shoulder_'+sd].wq;const reach=wp.distanceTo(sh)/(this.len.ua+this.len.fa);const shQ=QN().copy(Cq);const lift=sat(reach-.86)*1.2;shQ.multiply(q1.setFromAxisAngle(Y,s*lift*.9)).multiply(q1.setFromAxisAngle(Z,s*lift*.35));this.setW('shoulder_'+sd,q2.copy(shQ).multiply(cW));
   const A=this.fk('upperarm_'+sd,V());const pole=V(s*.95,.30-T*.2+fr*-.75,.38);pole.applyQuaternion(q1.identity().slerp(Cq,.35));const R=this.limb('upperarm_'+sd,'forearm_'+sd,A,wp,pole,this.len.ua,this.len.fa,1.13,'hand_'+sd);
   // sleeve twists part of the way with the hand, glove always closes the gap
   const hd=V(1,0,0).applyQuaternion(gq);const tb='forearm_twist_'+sd;const hx=V().copy(hd);if(hx.dot(R.hx)<0)hx.negate();const mix=V().copy(R.hx).lerp(hx,.65);if(this.b[tb])this.setW(tb,basis(q2,mix,R.lo));if(this.b['hand_'+sd])this.setW('hand_'+sd,basis(q2,hx,R.lo));
   g.g.position.copy(gp).add(V().subVectors(R.end,wp));g.g.quaternion.copy(gq);this.wr.push(R)}
  // ---------------- feet
  const ff=[[],[]];const f=(s,W_,p)=>{if(W_>.001)ff[s].push([W_,FP[p]])};{const c=air?0:sat((bike.skid||0)*1.3-.25)*sat((Math.abs(bike.beta||0)-.16)*3.2);this.dab=damp(this.dab||0,c,c>(this.dab||0)?11:7,dt);if(c)this.dabS=bike.beta>0?0:1;f(this.dabS||0,this.dab,'dab')}
  f(0,w.nofoot,'out');f(1,w.nofoot,'out');f(0,w.cancan,'can');f(0,w.nac,'nac');f(0,w.superman,'sup');f(1,w.superman,'sup');f(0,w.indian,'ind');f(1,w.indian,'ind');f(0,w.heel,'heel');f(1,w.heel,'heel');f(0,w.cliff,'cliff');f(1,w.cliff,'cliff');
  const wk=sat(spinW*1.3),dk=sat(decW*1.3),bk=sat(bfW*1.3);f(0,wk,'high');f(1,wk,'high');f(0,dk,'tuck');f(1,dk,'tuck');f(0,bk,'high');f(1,bk,'high');
  for(let i=0;i<2;i++){const s=i?-1:1,sd=i?'l':'r';const pd=n['pedal_'+sd];pd.updateWorldMatrix(true,false);const pp=V().setFromMatrixPosition(pd.matrixWorld).applyMatrix4(this.inv);const bq=QN().setFromRotationMatrix(Bm);const fq=QN().copy(bq).multiply(E(-.10+(bike.ped>.1?Math.sin(this.cr+(i?Math.PI:0))*.18*bike.ped:0),-s*.13,0));
   const off=this.fo||(this.fo=V(0,.105,.115));const ap=V().copy(off).applyQuaternion(fq).add(pp);
   for(const[W_,P]of ff[i]){const k=sstep(0,1,sat(W_));const fp=V().copy(P.p);let e=q2.copy(P.e);if(s<0){fp.x*=-1;e.y*=-1;e.z*=-1}if(P===FP.ind&&s<0)fp.y+=.14;if(P===FP.heel)fp.x*=1+.6*Math.max(0,Math.sin(this.t*16))*sat(k*2-1);if(P===FP.cliff)fp.applyMatrix4(Bm);else{fp.x+=pel.x*.6;fp.y+=hr*.5;if(decM&&P!==FP.nac){fp.applyMatrix4(decM);e=e.clone().premultiply(QN().setFromRotationMatrix(decM))}}
    const lift=P===FP.can?.42:P===FP.nac?.34:P===FP.heel?.20:P===FP.out?.10:.06;ap.lerp(fp,k);ap.y+=Math.sin(k*Math.PI)*lift;if(P===FP.heel)ap.x+=s*Math.sin(k*Math.PI)*.42;if(P===FP.can)ap.x+=Math.sin(k*Math.PI)*.12;fq.slerp(e,k)}
   const A=this.fk('thigh_'+sd,V());const pole=V(s*(.34+.35*w.nofoot+.25*T+.5*sat(-hr*2.6-.25)),.25,-1).applyQuaternion(q1.identity().slerp(Hq,.3));this.limb('thigh_'+sd,'shin_'+sd,A,ap,pole,this.len.th,this.len.sh,1.03);this.setW('foot_'+sd,q2.copy(fq).multiply(this.r['foot_'+sd].wq))}
  // ---------------- where the eyes are
  const ck=this.fk('neck',V());this.nk=ck;const ho=w.superman+w.indian*.8;const e=a1.set(0,.195+ho*.02,.065-(this.af=damp(this.af||0,air?1:0,4,dt))*.085-ho*.10-w.cliff*.06-w.decade*.05);if(decM){const dq=QN().setFromRotationMatrix(decM),rel=dq.clone().invert().multiply(Cq);e.applyQuaternion(q1.identity().slerp(rel,.12)).applyQuaternion(dq)}else e.applyQuaternion(q1.identity().slerp(Cq,.12));this.eyeT=V().copy(ck).add(e);
  this.look.set(-(barW*.10+spinW*.20+bfW*.30+decW*.10+w.xup*.10+w.table*.12+w.turndown*.08+w.superman*.44+w.tuckno*.16+w.heel*-.10+w.cancan*.06+w.nofoot*.08+w.toboggan*.10+w.cliff*.40+w.indian*.50+w.nac*.16),w.lookback*.42+w.indian*.48-w.nac*.10+w.toboggan*.10-w.cancan*.05,w.table*-.10+w.nac*.10+w.lookback*-.08);this.decM=decM;this.steerW=steerWorld;if(this.uFP&&this.fp)this.uFP.value=1+w.cliff*.12}
 setHips(p){const o=this.b.hips;o.position.copy(p).applyMatrix4(m4.copy(root_(this,o)));}
 // ---------------------------------------------------------------- crash
 crash(bike,track){const r=this.root;r.updateMatrixWorld(true);const P=[],nm=[];const add=(k,p,rad)=>{nm.push(k);P.push({p:p.clone(),o:p.clone(),r:rad})};const wp=k=>{this.b[k].updateWorldMatrix(true,false);return V().setFromMatrixPosition(this.b[k].matrixWorld)};
  add('pel',wp('hips'),.15);add('nk',wp('neck'),.14);const hq=this.b.head.getWorldQuaternion(QN());const hd=wp('head');add('hd',hd.clone().add(V(0,.12,0).applyQuaternion(QN().copy(hq).multiply(q1.copy(this.r.head.wq).invert()))),.17);
  for(const s of['r','l']){add('s'+s,wp('upperarm_'+s),.09);add('e'+s,wp('forearm_'+s),.06);add('w'+s,wp('hand_'+s),.06);add('h'+s,wp('thigh_'+s),.11);add('k'+s,wp('shin_'+s),.08);add('a'+s,wp('foot_'+s),.08)}
  const I=Object.fromEntries(nm.map((k,i)=>[k,i]));const S=[];const st=(a,b,k=1,mn=0)=>S.push([I[a],I[b],P[I[a]].p.distanceTo(P[I[b]].p),k,mn]);
  st('pel','nk');st('nk','hd');st('pel','hd',.10);for(const s of['r','l']){st('nk','s'+s);st('pel','s'+s);st('s'+s,'e'+s);st('e'+s,'w'+s);st('pel','h'+s);st('nk','h'+s);st('h'+s,'k'+s);st('k'+s,'a'+s);st('hd','s'+s,.3);S.push([I['s'+s],I['w'+s],.22,1,1]);S.push([I['h'+s],I['a'+s],.40,1,1]);S.push([I.pel,I['k'+s],.28,1,1]);S.push([I.hd,I['w'+s],.24,1,1])}st('sr','sl');st('hr','hl');st('sr','hr');st('sl','hl');st('sr','hl');st('sl','hr');S.push([I.kr,I.kl,.16,1,1]);S.push([I.ar,I.al,.16,1,1]);
  const v=V(...bike.v),c=P[0].p.clone().lerp(P[1].p,.5);const fw=v.clone().setY(0).normalize(),side=V(fw.z,0,-fw.x);const om=V();const air=bike.why;const sp=v.length();
  // the bike stops first, the rider keeps going
  const n=bike.n||[0,1,0];const N=V(...n);const vn=v.dot(N);const vb=v.clone();if(vn<0)vb.addScaledVector(N,-vn*(1+.18));om.addScaledVector(side,(air==='tail'||air==='loop'?-1:1)*Math.min(5.5,1.6+sp*.24));om.addScaledVector(V(0,1,0),(Math.random()-.5)*4);om.addScaledVector(fw,(Math.random()-.5)*3+(air==='roll'?bike.ph*3:0));
  const fly=air==='nose'||air==='endo'||air==='case'||air==='tree';if(fly){vb.y+=1.4+sp*.07;if(air==='tree')vb.multiplyScalar(.25)}vb.multiplyScalar(.92);
  const H=1/180;for(const q of P){const u=vb.clone().add(a1.crossVectors(om,a2.subVectors(q.p,c)));u.addScaledVector(V(Math.random()-.5,Math.random()*.4,Math.random()-.5),1.1);q.o.copy(q.p).addScaledVector(u,-H)}
  // bike: five points held rigid
  const L=[[0,.36,-.62,.36],[0,.36,.62,.36],[.39,1.05,-.28,.05],[-.39,1.05,-.28,.05],[0,.80,.30,.06]];const B=L.map(l=>{const p=V(l[0],l[1],l[2]).applyMatrix4(this.bike.matrixWorld);return{p,o:p.clone(),r:l[3]}});const bv=v.clone();if(vn<0)bv.addScaledVector(N,-vn*1.25);bv.multiplyScalar(air==='tree'||air==='case'?.35:.78);const bo=om.clone().multiplyScalar(1.15);const bc=V();B.forEach(b=>bc.addScaledVector(b.p,.2));for(const b of B)b.o.copy(b.p).addScaledVector(bv.clone().add(a1.crossVectors(bo,a2.subVectors(b.p,bc))),-H);
  const BS=[];for(let i=0;i<5;i++)for(let j=i+1;j<5;j++)BS.push([i,j,B[i].p.distanceTo(B[j].p)]);
  this.rag={P,S,I,B,BS,t:0,acc:0,track,s:bike.s,hits:[],o:{},hq:hq.multiply(q1.copy(this.r.head.wq).invert()),imp:0};this.steer0=0;for(const g of this.gl)for(const m of g.ms){const d=m.morphTargetDictionary;if(d)for(const k in d)m.morphTargetInfluences[d[k]]=0}}
 end(){this.rag=null}
 ragStep(dt,bike){const R=this.rag,H=1/180;R.t+=dt;R.acc=Math.min(R.acc+dt,.05);R.imp=0;while(R.acc>=H){R.acc-=H;for(const L of[R.P,R.B]){const bk=L===R.B;for(const q of L){a1.subVectors(q.p,q.o);const sp=a1.length();a1.multiplyScalar(sp>.18?.18/sp:.9992);q.o.copy(q.p);q.p.add(a1);q.p.y-=9.81*H*H}
    const S=bk?R.BS:R.S;for(let it=0;it<(bk?6:9);it++){for(const s of S){const A=L[s[0]].p,B=L[s[1]].p;a1.subVectors(B,A);const d=a1.length()||1e-4;if(s[4]&&d>s[2])continue;a1.multiplyScalar((d-s[2])/d*.5*(s[3]??1));A.add(a1);B.sub(a1)}}
    for(const q of L){const o=R.track.surf(q.p.x,q.p.z,R.o,R.s);const pen=(o.y+q.r*(bk?1:.92)-q.p.y)*o.ny;if(pen>0){a1.subVectors(q.p,q.o);const vn=a1.x*o.nx+a1.y*o.ny+a1.z*o.nz;q.p.x+=o.nx*pen;q.p.y+=o.ny*pen;q.p.z+=o.nz*pen;const f=bk?.10:.085;const tx=a1.x-o.nx*vn,ty=a1.y-o.ny*vn,tz=a1.z-o.nz*vn;const re=bk?-.32:-.12;const nv=vn<0?vn*re:vn;q.o.x=q.p.x-(tx*(1-f)+o.nx*nv);q.o.y=q.p.y-(ty*(1-f)+o.ny*nv);q.o.z=q.p.z-(tz*(1-f)+o.nz*nv);if(vn<-.012){R.imp=Math.max(R.imp,-vn/H);R.hp=[q.p.x,o.y,q.p.z,bk,o.m]}}}}
   R.s=R.o.s??R.s}
  // skeleton from the points, root sits at the pelvis with no rotation
  const P=k=>R.P[R.I[k]].p;const root=this.root;root.position.copy(P('pel'));root.quaternion.identity();root.updateMatrixWorld(true);this.inv=m5.copy(root.matrixWorld).invert().clone();const l=k=>V().subVectors(P(k),root.position);
  this.baseQ=QN();if(this.b.hips.parent!==this.root){this.b.hips.parent.getWorldQuaternion(this.baseQ)}
  const frame=(x,y)=>basis(QN(),x,y);const up=l('nk').sub(l('pel')),hx=V().subVectors(l('hr'),l('hl')),sx=V().subVectors(l('sr'),l('sl'));const Hq=frame(hx,up),Cq=frame(sx,up);this.setHips(V());const W=(k,Q)=>this.setW(k,q2.copy(Q).multiply(this.r[k].wq));W('hips',Hq);W('spine',QN().slerpQuaternions(Hq,Cq,.5));W('chest',Cq);
  const hy=l('hd').sub(l('nk'));const Kt=frame(sx,hy);R.hq.slerp(Kt,1-Math.exp(-dt*14));W('neck',QN().slerpQuaternions(Cq,R.hq,.5));W('head',R.hq);
  for(const[i,s]of[[0,'r'],[1,'l']]){const sg=i?-1:1;this.setW('shoulder_'+s,q2.copy(Cq).multiply(this.r['shoulder_'+s].wq));const A=this.fk('upperarm_'+s,V());const sh=l('w'+s).sub(l('s'+s)).add(A);const pol=l('e'+s).sub(l('s'+s).add(l('w'+s)).multiplyScalar(.5)).addScaledVector(V(sg*.05,-.02,.08).applyQuaternion(Cq),1);const r=this.limb('upperarm_'+s,'forearm_'+s,A,sh,pol,this.len.ua,this.len.fa,1.02,'hand_'+s);if(this.b['forearm_twist_'+s])this.setW('forearm_twist_'+s,this.wq['forearm_'+s].clone());if(this.b['hand_'+s])this.setW('hand_'+s,this.wq['forearm_'+s].clone());
   const g=this.gl[i];const wd=a1.copy(g.wo).normalize();const gq=QN().setFromUnitVectors(wd,V().copy(r.lo).negate());g.g.quaternion.copy(gq);g.g.position.copy(r.end).sub(a1.copy(g.wo).applyQuaternion(gq));
   const T=this.fk('thigh_'+s,V());const an=l('a'+s).sub(l('h'+s)).add(T);const kp=l('k'+s).sub(l('h'+s).add(l('a'+s)).multiplyScalar(.5)).addScaledVector(V(0,0,-.08).applyQuaternion(Hq),1);const k=this.limb('thigh_'+s,'shin_'+s,T,an,kp,this.len.th,this.len.sh,1.02);const fx=V().copy(k.hx).negate();const fq=basis(QN(),fx,V().copy(k.lo).negate());this.setW('foot_'+s,q2.copy(fq).multiply(this.r['foot_'+s].wq))}
  const B=R.B.map(b=>V().subVectors(b.p,root.position));const fz=V().subVectors(B[1],B[0]),bx=V().subVectors(B[2],B[3]);const y=V().crossVectors(fz,bx).normalize();const bq=basis(QN(),bx,y);const c=V().addVectors(B[0],B[1]).multiplyScalar(.5);this.bike.quaternion.copy(bq);this.bike.position.copy(c).sub(a1.set(0,.36,0).applyQuaternion(bq));
  this.whF=(this.whF||0)+bike.wheelF*dt*Math.exp(-R.t*.6);this.n.wheel_front.quaternion.copy(this.n.rest.wheel_front.q).multiply(q1.setFromAxisAngle(X,-this.whF%TAU));this.whR=(this.whR||0)+bike.wheelR*dt*Math.exp(-R.t*.8);this.n.wheel_rear.quaternion.copy(this.n.rest.wheel_rear.q).multiply(q1.setFromAxisAngle(X,-this.whR%TAU));this.susp.setFork(.02);this.susp.setRear(.05);
  this.eyeT=l('hd').addScaledVector(V(0,.02,.02).applyQuaternion(R.hq),1);this.eyeQ=R.hq}
 com(out){return out.copy(this.nk||a1.set(0,1.3,.1)).multiplyScalar(.7).applyMatrix4(this.root.matrixWorld)}}
const mm=new THREE.Matrix4();function root_(R,o){// matrix from root-local into the hips' parent space
 const p=o.parent;p.updateWorldMatrix(true,false);return mm.copy(p.matrixWorld).invert().multiply(R.root.matrixWorld)}
