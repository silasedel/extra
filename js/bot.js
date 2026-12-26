import {clamp,wrap,sat,TAU,Q} from './math.js';
// Autopilot used for automated ride tests. plan(jumpIndex,jump)-> {flip,spin,tilt,tricks:[ids],hold,pop}
export class Bot{
 constructor(track,o={}){this.t=track;this.o=o;this.plan=o.plan||(()=>({}));this.last=-1;this.cur=null}
 nextJump(s){let r=null;for(const j of this.t.jumps)if(j.sl>s-1){r=j;break}if(this.o.sides)for(const j of this.t.sides)if(j.sl>s-1&&(!r||j.sl<r.sl)&&(j.id!=='s3'||j.u>0||this.o.sides===2))return{...j,T:j.T};return r}
 think(b){const t=this.t,i={steer:0,pedal:true,brake:false,pop:false,flip:0,spin:0,tilt:0,tricks:{}};if(b.crashed)return i;const s=b.s;const v=b.speed();
  const la=4+v*.62;const u0=clamp(-(b.u||0)*.0,-1,1);let ln=this.o.line||0;if(this.o.sides)for(const j of this.t.sides)if(s>j.s0-24&&s<j.sl+3)ln=j.u;const[x,z]=t.pos(Math.min(s+la,t.len-1),ln);const want=Math.atan2(x-b.p[0],-(z-b.p[2]));const hv=v>3?Math.atan2(b.v[0],-b.v[2]):b.h;const e=wrap(want-(hv*.6+b.h*.4));const kap=2*Math.sin(e)/la,mu=.92*9.81*(b.gS||1),km=Math.min(.34,mu*.86/Math.max(4,v*v));
  const ka=t.at(t.k,s);i.steer=clamp((kap-ka*.8-(b.wh-v*ka)*.35/Math.max(6,v))/km,-1,1);if(Math.abs(i.steer)<.04)i.steer=0;
  // brake for corners the tyres can't hold
  let vm=99;for(let d=2;d<v*1.6;d+=2){const k=Math.abs(t.at(t.k,s+d)),bk=Math.abs(t.at(t.b,s+d));if(k>.01){const lim=Math.sqrt(9.81*Math.tan(Math.min(1.25,Math.atan(.85)+bk*.9))/k);vm=Math.min(vm,Math.sqrt(lim*lim+2*4.5*d))}}
  if(this.o.v)vm=Math.min(vm,this.o.v);const j=this.nextJump(s);
  if(j&&this.o.vj&&s<j.s0+1){const tv=j.v*this.o.vj;const d=Math.max(1,j.s0-s);if(v>Math.sqrt(tv*tv+2*3*d))vm=Math.min(vm,v-1)}
  if(v>vm){i.pedal=false;i.brake=v>vm+.6;}
  if(this.o.coast&&v>5)i.pedal=false;
  if(b.state==='ground'){if(j){const dt=(j.sl-s)/Math.max(3,v);const P=this.plan(j.id,j)||{};this.cur=P;this.jid=j;if(P.pop!==0&&dt<.55&&dt>.035+(P.late||0)&&s>j.s0-14)i.pop=true;if(dt<.12){i.flip=P.flip||0;i.spin=P.spin||0;i.tilt=P.tilt||0}}
   this.air=0}
  else{const P=(this.jid&&Math.abs((b.s0??0)-this.jid.sl)<8&&this.cur)||{};this.air=b.tOff;const F=b.F-b.F0,S=b.H-b.H0;const nf=(P.nf??Math.abs(P.flip||0)),ns=(P.ns??0);
   // remaining time estimate to touchdown
   const jl=this.jid;let left=9;if(b.clr!==undefined&&jl){const T=jl.T;left=T-b.tOff}this.left=left;
   if(P.flip){const goal=nf*TAU*P.flip-(b.F0-0)+(jl?Math.atan(jl.tl):0);const rem=(goal-F)*P.flip;const stop=b.wF*b.wF/(2*13);if(rem>stop*.55+.18)i.flip=P.flip;if(rem<-.3)i.flip=-P.flip;i.pop=P.tuck!==undefined?P.tuck&&rem>1.2:rem/7.5>left-.45&&rem>1.2}
   if(P.spin){const goal=ns*Math.PI;const rem=goal-S*P.spin;const stop=b.wH*b.wH/(2*12);if(rem>stop*.55+.16)i.spin=P.spin;if(rem<-.3)i.spin=-P.spin;if(rem/6.8>left-.45&&rem>1)i.pop=true}
   if(P.tilt&&b.tOff<jl.T*.55)i.tilt=P.tilt;
   if(P.tricks&&jl&&Math.abs((b.s0??0)-jl.sl)<8){const st=P.at??.06;P.tricks.forEach((k,n)=>{const a=st+(P.gap||0)*n,h=P.hold??Math.max(.12,Math.min(jl.T*.5,jl.T-.62));if(b.tOff>a&&b.tOff<a+h)i.tricks[k]=true})}}
  if(this.o.pump&&Math.abs(t.at(t.k,s))<.014&&b.state==='ground'&&(!j||j.sl-s>44)){const hv=b.gF>1.55&&(b.wtP||0)>.3;i.pop=this.pm?!hv:b.gF<1.1;this.pm=i.pop}
  if(this.o.wall&&t.at(t.tr,s)>.5){// up the outside wall, along under the lip, spring off with a trick
   const nx=this.nextJump(s);if(b.state==='ground'){if(!nx||nx.sl-s>46){const bk=t.at(t.b,s+8),sg=Math.sign(bk)||1;if(this.wp){i.pop=--this.wp>1;i.steer=0}else if(Math.abs(bk)>.12&&t.at(t.tr,s+22)>.5){i.steer=-sg;if(b.wlT>.55&&b.wlD>9&&(!nx||nx.sl-s>70)&&this.o.wall>1){this.wp=18;this.wa=(this.wa||0)+1}}}}
   else if(b.time-(b.wlP??-9)<2&&b.tOff>.08&&b.tOff<.3&&(!nx||nx.sl-b.s0>40))i.tricks[['bar','nohand','whip','onehand'][this.wa%4]]=true}
  if(this.o.cut&&b.state==='ground'&&t.at(t.tr,s)<.3){// flick the back end round bends that have room
   const kk=t.at(t.k,s+7),nx=this.nextJump(s);if(!this.ct&&Math.abs(kk)>.014&&(!nx||nx.sl-s>44)&&v>7.5&&b.time-(this.cl??-9)>2.6){this.ct=b.time;this.cs=Math.sign(kk)}
   if(this.ct){if(b.time-this.ct<this.o.cut){i.steer=this.cs;i.brake=true;i.pedal=i.pop=false}else{this.cl=b.time;this.ct=0}}}
  if(this.o.man&&b.state==='ground'){const a=this.o.man;const nx=this.nextJump(s);const go=(!nx||nx.sl-s>16)&&v>6;if(go){const pe=b.man?b.th-(b.nthP??0):0;i.man=b.man?(pe+b.wt*.22<.56):true}}
  return i}
}
