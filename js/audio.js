// all sound: looped beds driven by physics, one-shots with variation
import {clamp,lerp,sat,sstep,damp} from './math.js';
const LOOPS=['roll_dirt','roll_gravel','roll_concrete','roll_wood','roll_leaves','freehub','drive','skid','brakerub','wind','amb_coast','amb_forest','amb_desert','heli','train','sled','storm','cart'];const POS=['train','sled','storm','cart'];
const SHOTS=['chain0','chain1','chain2','land_dirt','land_concrete','land_wood','crash_dirt','crash_concrete','grunt0','grunt1','susp0','susp1','catch','cheer','sheep','brake','whoosh','tick','horn','rocks','blow','splash','planks','bats'];
export class Audio{
 constructor(){this.b={};this.l={};this.vol=1;this.on=false;this.raw={}}
 // fetch early, decode after the first click
 fetch(){if(this.fp)return this.fp;return this.fp=Promise.all([...LOOPS,...SHOTS].map(async n=>{try{const r=await fetch('assets/audio/'+n+'.mp3');if(r.ok)this.raw[n]=await r.arrayBuffer()}catch{}}))}
 async start(){if(this.c){this.c.resume();return}const C=this.c=new(window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});C.resume();const m=this.m=C.createGain();m.gain.value=0;const cp=C.createDynamicsCompressor();cp.threshold.value=-13;cp.ratio.value=3.2;cp.attack.value=.004;cp.release.value=.20;m.connect(cp);cp.connect(C.destination);
  this.sfx=C.createGain();this.sfx.connect(m);this.amb=C.createGain();this.amb.connect(m);
  // tunnel / trough reverb
  const rv=this.rv=C.createConvolver();const L=C.sampleRate*1.7|0,ib=C.createBuffer(2,L,C.sampleRate);for(let c=0;c<2;c++){const d=ib.getChannelData(c);let lp=0;for(let i=0;i<L;i++){const t=i/C.sampleRate;const n=(Math.random()*2-1)*Math.exp(-t*3.4)*(t<.012?t/.012:1);lp+=(n-lp)*lerp(.75,.12,sat(t/1.2));d[i]=lp+(i===(C.sampleRate*(.021+c*.006)|0)?.6:0)}}rv.buffer=ib;this.wet=C.createGain();this.wet.gain.value=0;this.sfx.connect(this.wet);this.wet.connect(rv);rv.connect(m);
  await this.fetch();await Promise.all(Object.keys(this.raw).map(async n=>{try{this.b[n]=await C.decodeAudioData(this.raw[n].slice(0))}catch{}}));this.raw={};
  for(const n of LOOPS){const b=this.b[n];if(!b)continue;const s=C.createBufferSource();s.buffer=b;s.loop=true;s.loopStart=.25;s.loopEnd=Math.max(.5,b.duration-.25);const g=C.createGain();g.gain.value=0;const f=C.createBiquadFilter();f.type='lowpass';f.frequency.value=20000;const p=n==='heli'||POS.includes(n)?C.createStereoPanner():null;s.connect(f);f.connect(g);if(p){g.connect(p);p.connect(n==='heli'?this.amb:this.sfx)}else g.connect(n.startsWith('amb')?this.amb:this.sfx);s.start(0,Math.random()*b.duration*.8);this.l[n]={s,g,f,p,v:0}}
  m.gain.setTargetAtTime(this.vol,C.currentTime,.4);this.on=true}
 set(n,v,rate,fq,k=.05){const l=this.l[n];if(!l)return;const t=this.c.currentTime;if(Math.abs(v-l.v)>.002||v===0&&l.v!==0){l.g.gain.setTargetAtTime(v,t,k);l.v=v}if(rate)l.s.playbackRate.setTargetAtTime(rate,t,k);if(fq)l.f.frequency.setTargetAtTime(fq,t,k)}
 play(n,v=1,rate=1,pan=0,delay=0,fq){const b=this.b[n];if(!this.on||!b||v<.01)return;const C=this.c,s=C.createBufferSource();s.buffer=b;s.playbackRate.value=rate*(.95+Math.random()*.1);const g=C.createGain();g.gain.value=v;let o=s;if(fq){const f=C.createBiquadFilter();f.type='lowpass';f.frequency.value=fq;o.connect(f);o=f}o.connect(g);if(pan){const p=C.createStereoPanner();p.pan.value=clamp(pan,-1,1);g.connect(p);p.connect(this.sfx)}else g.connect(this.sfx);s.start(C.currentTime+delay)}
 mute(v){this.vol=v?0:1;if(this.m)this.m.gain.setTargetAtTime(this.vol,this.c.currentTime,.08)}
 duck(v){if(this.on)this.sfx.gain.setTargetAtTime(v,this.c.currentTime,.12)}
 // k bike, li level, o {tunnel,trough,menu,heli:{d,pan}}
 frame(dt,k,li,o={}){if(!this.on)return;const sp=k.speed(),gr=k.state==='ground'&&!k.crashed,v=sat(sp/24);const load=gr?clamp(.55+.45*(k.gF||1),.3,1.7):0;const mu=o.menu?0:1;
  const M=k.mat,off=k.off?1:0;const roll=Math.pow(v,.8)*load*mu;const rt=.62+v*.75;const fq=700+v*v*15000+v*3000;
  this.set('roll_dirt',gr&&(M===0||M===3||M===1)?roll*.62*(1-off*.3):0,rt,fq);this.set('roll_gravel',gr&&(M===0&&li===2||off&&li!==1)?roll*.45:0,rt,fq);this.set('roll_concrete',gr&&M===2?roll*.75:0,rt*1.02,fq);this.set('roll_wood',gr&&M===4?roll*.95:0,rt,fq);this.set('roll_leaves',gr&&li===1&&(M===3||M===2)?roll*(M===3?.6:.28):0,rt,fq);
  const wr=Math.abs(k.wheelR*.36);const coast=k.crashed?0:(k.ped<.25&&wr>1.2?1:0);this.set('freehub',coast*(.10+.16*sat(wr/16))*mu,clamp(wr/11,.18,2.6),9000,.03);this.set('drive',k.ped>.25&&gr?.30*k.ped*mu:0,.7+sat(sp/12)*.7);
  this.set('skid',gr?sat(k.skid*1.1+Math.max(0,Math.abs(k.lat||0)-1.6)*.2)*sat(sp/6)*(M===2?.55:.75)*mu:0,.85+v*.3);this.set('brakerub',gr?k.brk*sat(sp/5)*.22*mu:0,.8+v*.5);
  const w=Math.pow(sat(sp/27),1.7);this.set('wind',(w*.85+(gr?0:(.10+.20*sat((k.clr||0)/6))*v))*mu,.72+v*.62+(gr?0:.05+.16*sat((k.clr||0)/7)),900+v*9000,.09);
  const A=['amb_coast','amb_forest','amb_desert'];for(let i=0;i<3;i++)this.set(A[i],i===li?(o.menu?.55:lerp(.42,.17,v)):0,1,20000,.5);
  if(this.l.heli){const h=o.heli;const g=h?clamp(26/(h.d+8),0,1.1)*.34:0;this.set('heli',g,h?1+(h.dop||0):1,h?clamp(9000*20/(h.d+10),900,16000):0,.12);if(h&&this.l.heli.p)this.l.heli.p.pan.setTargetAtTime(clamp(h.pan,-1,1)*.8,this.c.currentTime,.1)}
  for(const n of POS){const q=o.lp&&o.lp[n];const l=this.l[n];if(!l)continue;if(!q||o.menu){this.set(n,0,0,0,.25);continue}const g=q.v*clamp(q.ref*1.25/((q.d||0)+q.ref*.45),0,1.3);this.set(n,g,q.rate,q.d?clamp(16000*22/(q.d+14),700,18000):18000,.07);if(l.p)l.p.pan.setTargetAtTime(clamp(q.pan||0,-1,1)*.8,this.c.currentTime,.06)}
  this.wet.gain.setTargetAtTime(o.tunnel?.55:o.trough?.10:0,this.c.currentTime,.15)}
 land(vn,mat,q){const p=sat(vn/9);const n=mat===2?'land_concrete':mat===4?'land_wood':'land_dirt';this.play(n,.35+p*.95,1.12-p*.25);this.play('chain'+(Math.random()*3|0),.22+p*.5,1.05-p*.1,.1,.012);if(p>.3)this.play('susp'+(Math.random()*2|0),.25+p*.5,1);if(p>.72)this.play('grunt'+(Math.random()*2|0),.35*p,1)}
 crash(sp,mat){const k=sat(sp/18);this.play(mat===2?'crash_concrete':'crash_dirt',.7+.5*k,1.05-.1*k);this.play('grunt'+(Math.random()*2|0),.6,1,0,.05);this.play('chain1',.5,.9,.3,.1)}}
