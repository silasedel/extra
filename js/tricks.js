import {clamp,sat,TAU,damp} from './math.js';
// id: [name, points, key, kind, joinWord]
export const T={
 bar:{n:'Barspin',p:260,k:'KeyJ',spin:1,rate:12.6},whip:{n:'Tailwhip',p:420,k:'KeyK',spin:1,rate:9.6},decade:{n:'Decade',p:620,k:'KeyF',spin:1,rate:8.6},bflip:{n:'Bikeflip',p:900,k:'KeyB',spin:1,rate:9.0},
 nohand:{n:'No-Hander',p:240,k:'KeyL'},onehand:{n:'One-Hander',p:110,k:'KeyY'},nofoot:{n:'No-Footer',p:170,k:'KeyO'},cancan:{n:'Can-Can',p:210,k:'KeyI'},nac:{n:'Nac-Nac',p:240,k:'KeyN'},superman:{n:'Superman',p:380,k:'KeyU'},
 indian:{n:'Indian Air',p:330,k:'KeyP'},table:{n:'Tabletop',p:230,k:'KeyH'},xup:{n:'X-Up',p:190,k:'KeyM'},turndown:{n:'Turndown',p:280,k:'KeyT'},lookback:{n:'Lookback',p:260,k:'Period'},heel:{n:'Heel Clicker',p:310,k:'Comma'},
 cliff:{n:'Cliffhanger',p:520,k:'Semicolon'},toboggan:{n:'Toboggan',p:270,k:'KeyG'},tuckno:{n:'Tire Grab',p:300,k:'Slash'}};
export const KEYS={};for(const i in T)KEYS[T[i].k]=i;
const ORDER=['superman','cliff','heel','indian','table','lookback','turndown','toboggan','tuckno','cancan','nac','nohand','onehand','nofoot','xup','bar','whip','decade','bflip'];
// held together -> its own trick
const COMBO=[[['superman','nohand'],'Rock Solid',820],[['superman','onehand'],'Superman Seat Grab',640],[['superman','toboggan'],'Superman Seat Grab',640],[['superman','indian'],'Superman Indian Air',760],[['superman','bar'],'Superman Barspin',900],
 [['nohand','nofoot'],'Nothing',620],[['cancan','nohand'],'No-Hand Can-Can',560],[['cancan','onehand'],'One-Hand Can-Can',380],[['cancan','nofoot'],'No-Foot Can-Can',440],[['nac','nohand'],'No-Hand Nac',600],[['nac','onehand'],'One-Hand Nac',420],[['nac','nofoot'],'No-Foot Nac',460],
 [['table','nofoot'],'No-Foot Table',480],[['table','onehand'],'One-Hand Table',420],[['table','nohand'],'Dead Table',640],[['xup','nofoot'],'No-Foot X-Up',430],[['xup','onehand'],'One-Hand X-Up',360],[['onehand','nofoot'],'One-Hand No-Foot',340],[['heel','nohand'],'No-Hand Heel Clicker',700],
 [['indian','nohand'],'No-Hand Indian Air',680],[['toboggan','nofoot'],'No-Foot Toboggan',500],[['turndown','nofoot'],'No-Foot Turndown',520],[['lookback','onehand'],'One-Hand Lookback',450],[['bar','whip'],'Barwhip',980],[['bar','nofoot'],'No-Foot Barspin',560],[['cliff','nohand'],'Dead Man',900],[['tuckno','nofoot'],'No-Foot Tire Grab',560]];
const MULT=['','','Double ','Triple ','Quad ','Quint '];
export class Tricks{
 constructor(){this.w={};this.a={};for(const i in T){this.w[i]=0;this.a[i]=0}this.keys={};this.reset()}
 reset(){for(const i in T){this.w[i]=0;this.a[i]=0}this.done=[];this.live={};this.rot={bar:{on:0,n:0},whip:{on:0,n:0},decade:{on:0,n:0},bflip:{on:0,n:0}};this.max={};this.comboT={};this.buf={};this.active=0;this.lock=false}
 begin(){this.done=[];this.live={};this.max={};this.comboT={};for(const i in this.rot)this.rot[i]={on:0,n:0};for(const i in T)if(T[i].spin)this.a[i]=0;this.active=1}
 update(dt,inp){const K=inp.tricks||{};const g=inp.near?0:1;
  for(const i in T){const d=T[i];if(d.spin){const r=this.rot[i];const want=K[i];if(want&&!r.on){if(i==='whip'&&(this.rot.decade.on||this.rot.bflip.on))continue;if(i==='bflip'&&(this.rot.whip.on||this.rot.decade.on))continue;if(i==='decade'&&(this.rot.whip.on||this.rot.bflip.on))continue;r.on=1;r.a=0;r.w=0}
    if(r.on){// ease in, constant rate, catch at each full turn when released
     r.w=damp(r.w,d.rate,11,dt);const prev=r.a;r.a+=r.w*dt;const turn=Math.floor(prev/TAU+1e-6),left=(turn+1)*TAU-prev;if(!want&&left<1.1)r.a=prev+Math.min(r.w*dt,Math.max(left*7*dt,.0006));
     if(!want&&(turn+1)*TAU-r.a<.03||Math.floor(r.a/TAU)>turn){if(Math.floor((r.a+.031)/TAU)>r.n){r.n++;this.catch=i}if(!want){r.on=0;r.a=0;this.done.push([i,r.n]);r.n=0}}
     this.a[i]=r.a;this.w[i]=sat(Math.min(r.a,TAU*Math.ceil(r.a/TAU+1e-6)-r.a)/.8)}else{this.a[i]=0;this.w[i]=damp(this.w[i],0,14,dt)}}
   else{const on=K[i]?1:0;const slow=i==='superman'||i==='cliff'?.8:1;let w=this.w[i];const v=(on-w);w+=clamp(v*(on?7.5:9.5)*slow,-6.5,5.2)*dt;if(!on&&w<.012)w=0;this.w[i]=w;if(on||w>0)this.max[i]=Math.max(this.max[i]||0,w);if(on&&w>.5)this.live[i]=(this.live[i]||0)+dt}}
  for(let c=0;c<COMBO.length;c++){const[s]=COMBO[c];if(s.every(i=>T[i].spin?this.rot[i].on&&this.rot[i].a>.6:this.w[i]>.6))this.comboT[c]=(this.comboT[c]||0)+dt}}
 // ground: everything returns to the bike
 settle(dt){for(const i in T){this.w[i]=damp(this.w[i],0,14,dt);if(T[i].spin){const r=this.rot[i];if(r.on){r.a+=dt*9;if(r.a%TAU<.2||r.a>TAU*(r.n+1)){r.on=0;r.a=0;r.n=0}this.a[i]=r.a}else this.a[i]=0}}}
 risk(){const w=this.w,tw=i=>{const r=this.rot[i];if(!r.on)return 0;const m=r.a%TAU;return Math.min(m,TAU-m)};
  return{hands:Math.max(w.nohand,w.cliff*.9,w.bar*.0),feet:Math.max(w.nofoot,w.superman,w.indian,w.heel,w.cliff,w.cancan*.8,w.nac*.8,tw('decade')>.5?1:0),whip:tw('whip'),bar:Math.max(tw('bar'),w.xup*1.2,w.turndown*.8),flipB:tw('bflip'),dec:tw('decade')}}
 // turn what happened into names + points
 result(L){const f=L.flip,s=L.spin;const nf=Math.round(f/TAU),ns=Math.round(Math.abs(s)/Math.PI);const parts=[];let pts=0,k=0;
  for(const i in this.rot){const r=this.rot[i];if(r.n>0&&!r.done){this.done.push([i,r.n]);r.done=1}}
  const cork=L.tilt>.42;let rn='';const af=Math.abs(nf);
  if(af){const back=nf>0,m=MULT[Math.min(5,af)];
   if(ns===0)rn=cork?(back?m+'Off-Axis Backflip':m+'Off-Axis Frontflip'):m+(back?'Backflip':'Frontflip');
   else if(ns===1)rn=back?m+'Flair':m+'Front Flair';
   else if(ns===2)rn=back?(cork?m+'Cork 720':m+'Cash Roll'):(cork?m+'Misty 720':m+'Frontflip 360');
   else rn=(back?(cork?'Cork ':'Backflip '):(cork?'Misty ':'Frontflip '))+(cork?(ns+2*af)*180:ns*180);
   pts+=(back?620:720)*af*(1+.55*(af-1))+ns*230*(ns>2?1.25:1)+(cork?260:0);k+=af+(ns?1:0)}
  else if(ns){rn=(cork?'Cork ':'')+ns*180;pts+=[0,190,460,820,1250,1750,2300,2900][Math.min(7,ns)]+(cork?240:0);k+=1}
  // bike tricks
  const used={};const bt=[];const cs=Object.keys(this.comboT).map(c=>[+c,this.comboT[c]]).filter(c=>c[1]>.08).sort((a,b)=>COMBO[b[0]][2]-COMBO[a[0]][2]);
  for(const[c]of cs){const[set,n,p]=COMBO[c];if(set.some(i=>used[i]))continue;set.forEach(i=>used[i]=1);bt.push([n,p,1])}
  const cnt={};for(const[i,n]of this.done){cnt[i]=(cnt[i]||0)+n}
  for(const i of ORDER){if(T[i].spin){if(!cnt[i])continue;const n=cnt[i]-(used[i]?1:0);if(n>0)bt.push([MULT[Math.min(5,n)]+T[i].n,T[i].p*n*(1+.35*(n-1)),n])}
   else if((this.max[i]||0)>.72&&!used[i]){const h=this.live[i]||0;bt.push([T[i].n,T[i].p*(1+Math.min(.8,h*.8)),1])}}
  if(!rn&&!bt.length&&L.tilt>.55&&L.air>.5){rn='Whip';pts+=140+L.tilt*120;k++}
  for(const b of bt){pts+=b[1];k+=b[2]}
  // fused names
  let name='';const bn=bt.map(b=>b[0]);
  if(rn&&bn.length){const b0=bn[0];if(rn==='360'&&b0==='Barspin')bn[0]='Truckdriver',rn='';else if(rn==='Frontflip'&&b0==='Tailwhip')bn[0]='Frontwhip',rn='';else if(rn==='Flair'&&b0==='Tailwhip')bn[0]='Flairwhip',rn='';else if(rn==='Backflip'&&b0==='Superman')bn[0]='Superflip',rn=''}
  name=[rn,...bn].filter(Boolean).join(' ');
  if(!name)return null;
  if(bn.length+(rn?1:0)>4)name=[rn,...bn].filter(Boolean).slice(0,4).join(' ')+' +';
  const n=bn.length+(rn?1:0);const mix=1+.45*(n-1)+.08*Math.max(0,k-n);
  return{name,base:Math.round(pts),mix,n,k}}
}
export class Score{
 constructor(){this.reset()}
 reset(){this.total=0;this.flow=1;this.chain=0;this.hist={};this.list=[];this.bestT=0;this.maxFlow=1}
 land(res,L){const q=L.q;const lab=q>.86?'Perfect':q>.42?'':'Sketchy';const mq=q>.86?1.3:q>.42?1:.55;
  if(L.wall)res=res?{...res,name:'Wall '+res.name,mix:res.mix*1.3}:{name:'Wall Air',base:L.air*110,mix:1};
  if(!res){if(L.air>.55&&q>.42){this.chain+=.34;this.flow=Math.min(4,1+this.chain*.15)}const p=L.air>.7?Math.round(L.air*60*mq*this.flow/10)*10:0;this.total+=p;return{pts:p,label:lab,name:''}}
  const h=this.hist[res.name]||0;this.hist[res.name]=h+1;const st=Math.max(.35,Math.pow(.72,h));const amp=1+clamp((L.air-.8)*.28,0,.7);const p=Math.max(10,Math.round(res.base*res.mix*mq*st*amp*this.flow/10)*10);
  if(q>.42)this.chain+=q>.86?1.4:1;else this.chain=Math.max(0,this.chain-1);const fl=this.flow;this.flow=Math.min(4,1+this.chain*.15);this.maxFlow=Math.max(this.maxFlow,this.flow);this.total+=p;this.bestT=Math.max(this.bestT,p);this.list.push([res.name,p]);return{pts:p,name:res.name,label:lab,flow:fl,stale:h}}
 // small stuff between the jumps keeps the multiplier growing
 small(name,p,ch){p=Math.round(p*this.flow/10)*10;if(p<10)return null;this.chain+=ch;this.flow=Math.min(4,1+this.chain*.15);this.maxFlow=Math.max(this.maxFlow,this.flow);this.total+=p;this.list.push([name,p]);return{pts:p,name,label:''}}
 crash(){this.chain=0;this.flow=1}
}
