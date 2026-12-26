import {Builder} from './track.js';import {CAL} from './cal.js';
import {clamp,lerp,sat,sstep,noise,fbm,ridge,smin,smax} from './math.js';
// ------------------------------------------------------------------ 1. HEADLAND : coastal flow trail
const SEA=0;
// [seaward end x,z, inland end x,z, half width]
const FARLAND=[[-1050,-1900,300,-2350,300],[-2100,-2650,-500,-3300,430],[-3300,-3300,-1500,-4300,560],[-820,-640,-900,-760,105],[-1500,-1250,-1640,-1330,70],[-2700,-700,-2950,-900,190]];
export function coastEdge(z){return -46-20*noise(z/210+3.3,.5)-9*noise(z/63,7.1)-3.5*noise(z/21,1.7)}
function baseCoast(x,z,G,lat,s,t){const far=Math.max(0,-z-(t?t.nz:900));const e=coastEdge(z)+far*.28;
 let y=G;if(lat>0){const q=Math.max(0,lat-5);y+=24*(1-Math.exp(-q/85))+q*.05-Math.max(0,q-150)*.03}else{const q=Math.max(0,-lat-5);y-=q*.13+q*q*.0010}
 const r=sat((Math.abs(lat)-6)/16);y+=r*(fbm(x/46,z/46,3)*3.2+fbm(x/11,z/11,3)*.42);y-=far*.10;y+=sat((Math.abs(lat)-90)/200)*fbm(x/260,z/260,4)*34;
 // sea cliff
 const c=lat-e;if(c<8){const rk=ridge(x/17,z/17,3);const top=Math.max(y,SEA+3);const w=9+rk*7;const k=sat((8-c)/w);const cl=top+(SEA-7-top)*Math.pow(k,.55+.5*rk);const st=noise(x/9,z/9+y*.02)*1.6*k*(1-k)*4;const beach=SEA-5+rk*5.5*Math.exp(-Math.max(0,-c-w)/26)+Math.min(0,(c+w))*.10;y=c<8-w?Math.max(beach,SEA-26):Math.max(cl+st,Math.min(y,beach))}
 // offshore headlands and islets
 if(c<-260||far>120){// headland behind headland along the coast, a few islands, open ocean between them
  let d=-1e9;const wob=fbm(x/330+5,z/330+2,5)*210+fbm(x/95,z/95,3)*46;for(const[ax,az,bx,bz,r]of FARLAND){const vx=bx-ax,vz=bz-az,k=sat(((x-ax)*vx+(z-az)*vz)/(vx*vx+vz*vz));d=Math.max(d,r*(1-.45*(1-k))-Math.hypot(x-ax-vx*k,z-az-vz*k))}d+=wob;
  let isl=-20;if(d>0){const cl=16+22*sat(.5+fbm(x/210,z/210+7,2)*1.6);isl=SEA-3+cl*(1-Math.exp(-d/(9+7*ridge(x/60,z/60,2))))+Math.min(150,d*.20)*(.62+.9*fbm(x/420+8,z/420,4));isl=Math.max(isl,SEA+Math.min(d*.5,6))}else isl=SEA-3+Math.max(-17,d*.35);y=Math.max(Math.min(y,c<-200?-20:y),isl)}
 if(lat>260)y+=Math.min(60,(lat-260)*.10)*(.6+.6*fbm(x/300,z/300,3));return y}
function trackCoast(cal){const b=new Builder({grade:-.10,y0:138,width:1.45,cal,v0:3,heading:4});
 b.go(20,{ease:12}).side({u:[1.7],ang:17,run:20,cut:26}).rollers(3,8.5,.42,{grade:-.09}).go(12);
 b.jump({T:.68,ang:19,lip:.85,name:'warmup'}).go(12).go(30,{turn:-48}).go(10);
 b.jump({T:.72,ang:19,lip:.95}).go(9).side({u:[1.75],ang:16}).go(34,{turn:62,grade:-.095}).go(8).rollers(2,8,.5).go(8);
 b.jump({T:.8,ang:22,lip:1.15,kind:'gap',name:'wall',depth:.5,w:2.1}).go(14).go(36,{turn:-58,grade:-.12}).go(30,{turn:46}).go(10);
 b.jump({T:.82,ang:22,lip:1.15,b:.3}).go(11).jump({T:.88,ang:23,lip:1.25,b:.3}).go(11).jump({T:.94,ang:25,lip:1.4,kind:'gap',b:.34,depth:.8}).go(12).side({u:[-1.75],ang:18});
 b.go(48,{turn:52,grade:-.13}).go(44,{turn:-66}).go(12);
 b.jump({T:1.0,ang:24,lip:1.5,kind:'gap',wood:1,w:1.5,lw:2.8,name:'kicker',depth:.6}).go(14).side({u:[-1.8,1.8],ang:19}).go(36,{turn:44,grade:-.11}).rollers(3,8,.5).go(9);
 b.jump({T:1.3,ang:28,lip:1.9,kind:'gap',name:'stepdown',depth:2,w:2,lw:3}).go(16).go(42,{turn:-50,grade:-.13}).go(12);
 b.jump({T:1.42,ang:33,lip:2.5,w:2.3,lw:3.4,name:'bigtable'}).go(18).side({u:[1.8],ang:20,l:4.8,run:32}).go(40,{turn:42}).side({u:[-1.8],ang:20,run:26,grade:-.13}).go(36,{grade:-.2});
 b.jump({T:2.15,ang:36,lip:3.2,w:2.5,lw:4.4,kind:'gap',name:'last',depth:3.4,b:.55});
 b.mark('fin').go(110,{grade:-.02,w:2.6,ease:30});return b.build({base:baseCoast,blend:6,bump:.016,assist:1.0,finish:b.marks.fin+42,limit:15,killY:30})}
// ------------------------------------------------------------------ 2. THE OLD RUN : abandoned bobsled track in fog
function baseForest(x,z,G,lat,s,t){const r=sat((Math.abs(lat)-7)/14);let y=G+(lat>0?1:.8)*lat*.20*sat(Math.abs(lat)/12);y+=r*(fbm(x/38,z/38,4)*4.2+fbm(x/8,z/8,3)*.5);const q=Math.max(0,Math.abs(lat)-60);y+=lat>0?q*.16:-q*.10;y+=Math.min(q,160)*.16*fbm(x/120,z/120,3);
 if(t&&t.rail){const R=t.rail,dx=x-R.x,dz=z-R.z,a=Math.abs(dx*R.fx+dz*R.fz),c=dx*R.rx+dz*R.rz;if(a<70&&c<R.end+1&&c>-420){const n=fbm(x/9,z/9,3);const e=Math.max(0,a-4.6);y=Math.min(y,Math.max(R.y-.3,lerp(R.y-.3+e*(1.15+n*.45),y,sat((c-R.end)*1))));y=Math.max(y,R.y-.3-Math.max(0,a-4.2)*.72+n*.4*sat(e))}}
 return y}
function trackRun(cal){const b=new Builder({grade:-.13,y0:240,width:1.9,mat:2,cal,v0:3,tr:1});b.tr=1;
 b.go(52,{ease:14,w:2.0}).go(46,{turn:-46,grade:-.15}).go(18).go(50,{turn:70}).go(18);
 b.go(6,{tr:0,trFast:1});b.jump({T:.95,ang:17,lip:1.05,kind:'gap',name:'break1',depth:1.6,w:2.2,lw:2.7,wOut:2.0,landMat:2}).go(6).go(8,{tr:1,trFast:0});
 b.go(60,{turn:-84,grade:-.14,wl:.8}).go(14);
 b.go(9,{tr:0,mat:3,w:1.8,rough:1.1}).go(12,{grade:-.12}).side({u:[1.8],ang:17,run:28}).go(8);
 b.jump({T:1.05,ang:25,lip:1.5,kind:'gap',depth:1,name:'loam1'}).go(13).jump({T:1.1,ang:26,lip:1.6,kind:'gap',depth:1,name:'loam2',b:.32}).go(14).side({u:[-1.8],ang:19,run:30}).go(36,{turn:48,grade:-.13}).go(14);
 b.jump({T:1.15,ang:20,lip:1.4,kind:'gap',wood:1,w:1.8,lw:2.8,landMat:2,depth:1.4,name:'reentry',wOut:2.0}).go(6,{mat:2,w:2}).go(8,{tr:1});
 b.mark('tun0').go(58,{turn:-40,grade:-.13}).mark('tun1').go(12).go(56,{turn:78,wl:1.0,grade:-.14}).go(26,{grade:-.21});
 b.go(6,{tr:0,trFast:1});b.jump({T:1.75,ang:27,lip:2.1,kind:'gap',name:'tower',depth:5,w:2.3,lw:3.6,landMat:2,wOut:2,b:.45}).go(6).go(8,{tr:1});
 b.go(40,{turn:-56,wl:.5}).go(36,{turn:52,wl:.5}).go(44,{turn:-36,wl:.5}).go(14);
 b.go(6,{tr:0,trFast:1});b.jump({T:.95,ang:18,lip:1.1,kind:'gap',depth:1.4,w:2.3,lw:2.7,landMat:2,b:.26,name:'t1'}).go(9).jump({T:1.05,ang:20,lip:1.3,kind:'gap',depth:1.4,w:2.3,lw:2.7,landMat:2,b:.26,name:'t2'}).go(9).jump({T:1.25,ang:24,lip:1.7,kind:'gap',depth:1.6,w:2.3,lw:3,landMat:2,name:'t3',wOut:2}).go(6).go(8,{tr:1});
 b.go(60,{turn:-48,wl:1.5,grade:-.15}).go(36,{grade:-.25});
 b.go(8,{tr:0,trFast:1});b.jump({T:2.6,ang:32,lip:3.2,kind:'gap',depth:9,w:2.5,lw:4.8,landMat:3,name:'out',b:.55});
 b.mark('fin').go(124,{grade:-.02,w:3,mat:3,ease:30});const t=b.build({base:baseForest,blend:6,bump:.014,assist:.9,finish:b.marks.fin+44,limit:14,offMat:3,killY:40});
 // the railway runs dead straight under the last gap: a cutting on the hill side, a bank on the valley side
 const j=t.jumps.find(j=>j.name==='out'),m=(j.sl+j.sk)/2,h=t.at(t.h,m),[cx,cz]=t.pos(m,0);const y=j.ly-5.5,S=t.secs[t.secAt(m)],f0=S.f;
 // the pit floor levels out for the track bed
 S.f=s=>{const e=Math.max(0,Math.abs(s-m)-3.5);return Math.max(Math.min(f0(s),y-.3+e*1.25),y-.3-e*.75)};S.deep=1.6;
 t.rail={s:m,x:cx,z:cz,rx:Math.cos(h),rz:Math.sin(h),fx:Math.sin(h),fz:-Math.cos(h),y,end:85};return t}
// ------------------------------------------------------------------ 3. RED FIN : exposed desert ridge line
const terr=(h,st,k)=>{const q=h/st,i=Math.floor(q),f=q-i;return(i+Math.pow(f,k))*st};
function baseDesert(x,z,G,lat,s,t){const n1=fbm(x/34,z/34,3),n2=ridge(x/19,z/26,3);const al=Math.abs(lat);const half=8.5+5*noise(z/46,lat>0?3.1:9.4)+2*n1;
 let y=G;const q=al-half;if(q>-3){const e=Math.max(0,q);let d=e*.9*(.7+n2*.7)+Math.max(0,e-3)*1.25;const cap=62+22*noise(x/210,z/210);d=cap*(1-Math.exp(-d/cap*1.15));d=terr(d+n1*3.0,11.5,2.6)-n1*2.0;y-=Math.max(0,d)*sat((q+1)/3);y+=sat(e/10)*fbm(x/9,z/9,3)*1.1}
 y+=sat((al-5)/8)*n1*1.1;
 // the butte the old mine runs through
 if(t&&t.mine){const a=Math.min(s-t.mine[0],t.mine[1]-s)+1.6*noise(lat/5,3.3);const k=sat(a/3.2+.25);if(k>0&&al<60)y+=(Math.pow(k,.6)*(13+4*n1+3*noise(x/11,z/11))*sstep(34,7,al)+sat(k*2)*n2*2.2)*sat((60-al)/8)}
 // canyon under the big gap cuts the whole ridge
 if(t&&t.cany)for(const c of t.cany){const a=s-c[0]+2.2*noise(lat/7,c[0]),b=c[1]-s+2.2*noise(lat/6+4,c[1]);const m=Math.min(a,b);if(m>-1){const k=Math.pow(sat((m+.6)/5.5),.55);y=Math.min(y,lerp(y,G-c[2]+al*.05+n2*4,k))}}
 // far country: benches, mesas, buttes
 const L=t?t.len:1500;const f=Math.max(sat((al-90)/160),sat((s-L-30)/90),sat((-s-40)/110));if(f>0){const fl=G-84+fbm(x/300,z/300,4)*16;let m=fbm(x/520+2.2,z/520+8.1,4);let mh=0;if(m>.08){mh=terr(sat((m-.08)/.16)*150,38,3.2)*(.8+.3*noise(x/700,z/700))}y=lerp(y,fl+mh+ridge(x/60,z/60,3)*6*sat(mh/20),f)}return y}
function trackDesert(cal){const b=new Builder({grade:-.14,y0:420,width:1.6,mat:0,cal,v0:3,rough:1.25});
 b.go(38,{ease:12}).go(10,{grade:-.18});
 b.jump({T:1.25,ang:6,lip:.35,kind:'gap',name:'drop1',depth:2.5,w:1.8,lw:3,hard:.2}).go(16).go(38,{turn:-46,grade:-.2}).side({u:[1.9],ang:11,l:4.6,run:32,wide:3,w:.9,cut:26}).go(6);
 b.jump({T:2.0,ang:31,lip:2.6,kind:'gap',wood:1,name:'kick1',depth:5,w:1.9,lw:3.6}).go(18).side({u:[1.9],ang:11,l:4.6,run:44,wide:3,w:.9}).go(44,{turn:58,grade:-.2}).go(24);
 b.jump({T:1.35,ang:4,lip:.3,kind:'gap',name:'drop2',depth:3,w:1.7,lw:2.8,hard:.3,b:.34}).go(15).go(34,{turn:-40,rough:1.6}).go(38,{rough:1.2,grade:-.32,ease:12});
 b.jump({T:3.2,ang:33,lip:3.7,kind:'gap',wood:1,name:'canyon',depth:46,w:1.9,lw:5,b:.55,a:.17}).go(24).go(48,{turn:52,grade:-.19}).side({u:[-1.9],ang:9,l:4.6,run:36,wide:3,w:.95,cut:24}).go(8);
 b.jump({T:1.5,ang:28,lip:2,kind:'gap',name:'hip',depth:3,w:2,lw:3.8,turn:14}).go(14).side({u:[-1.9],ang:12,l:4.6,run:44,wide:3,w:.9}).go(36,{turn:-50,grade:-.21,rough:1.55}).go(30,{rough:1.2,grade:-.24});
 b.jump({T:2.3,ang:26,lip:2.5,kind:'gap',name:'fin',depth:12,w:1.6,lw:3.2,hard:.2}).go(10).mark('st0').go(12).go(42,{turn:44,grade:-.2}).rollers(3,9,.62,{grade:-.2}).go(14,{grade:-.26});
 b.jump({T:1.5,ang:27,lip:1.9,kind:'gap',depth:3,w:1.9,lw:3,name:'dbl1',b:.34}).go(15).jump({T:2.0,ang:32,lip:2.6,kind:'gap',depth:3.4,w:1.9,lw:3.6,name:'dbl2'}).go(18).go(44,{turn:-46,grade:-.24}).go(14,{w:3.9}).mark('min0').go(68,{grade:-.34,ease:14,w:4}).mark('min1').go(9,{w:4}).go(21,{w:2.2});
 b.jump({T:3.7,ang:35,lip:4.3,kind:'gap',wood:1,name:'last',depth:14,w:2.2,lw:6.2,b:.6,a:.17});
 b.mark('fin').go(150,{grade:-.02,w:3.6,ease:40});const t=b.build({base:baseDesert,blend:4.5,bump:.02,assist:.7,finish:b.marks.fin+56,limit:16,killY:75});
 t.cany=t.jumps.filter(j=>j.name==='canyon'||j.name==='fin').map(j=>[j.sl+1.5,j.sk-1,j.name==='canyon'?46:14]);t.mine=[t.marks.min0,t.marks.min1];return t}
export const LEVELS=[
 {id:'headland',name:'Headland',make:trackCoast,tex:'l1',sky:'coast',veg:'coast'},
 {id:'oldrun',name:'The Old Run',make:trackRun,tex:'l2',sky:'forest',veg:'forest'},
 {id:'redfin',name:'Red Fin',make:trackDesert,tex:'l3',sky:'desert',veg:'desert'}];
export function makeTrack(i,cal){const L=LEVELS[i];return L.make(cal===undefined?CAL[i]:cal)}
