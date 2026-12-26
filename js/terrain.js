import * as THREE from 'three';import {G,patch,loadImg,pixels} from './gfx.js';import {clamp,lerp,sat,sstep,noise,fbm,ridge,hash2,rng} from './math.js';
export const tick=()=>new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=()=>r();c.port2.postMessage(0)});
const texCache={};
// packs colour+height and normal+rough+ao into two texture arrays
export async function layerSet(name,n,aniso=8){if(texCache[name])return texCache[name];const S=1024,A=new Uint8Array(S*S*4*n),B=new Uint8Array(S*S*4*n);
 await Promise.all([...Array(n).keys()].map(async i=>{const[c,nn,m]=await Promise.all(['c','n','m'].map(k=>loadImg(`assets/tex/${name}_${i}${k}.webp`)));const o=S*S*4*i;let p=pixels(c),q=pixels(m);for(let k=0;k<S*S*4;k+=4){A[o+k]=p[k];A[o+k+1]=p[k+1];A[o+k+2]=p[k+2];A[o+k+3]=q[k];B[o+k+2]=q[k+1];B[o+k+3]=q[k+2]}p=pixels(nn);for(let k=0;k<S*S*4;k+=4){B[o+k]=p[k];B[o+k+1]=p[k+1]}c.close();nn.close();m.close()}));
 const mk=(d,cs)=>{const t=new THREE.DataArrayTexture(d,S,S,n);t.format=THREE.RGBAFormat;t.type=THREE.UnsignedByteType;t.colorSpace=cs;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=aniso;t.needsUpdate=true;return t};
 return texCache[name]={a:mk(A,THREE.SRGBColorSpace),b:mk(B,THREE.NoColorSpace),n}}
export function dropLayers(name){const t=texCache[name];if(t){t.a.dispose();t.b.dispose();delete texCache[name]}}
const LAYER_GLSL=/*glsl*/`
precision highp sampler2DArray;uniform sampler2DArray tA,tB;
struct Lay{vec3 c;float h;vec3 n;float r;float ao;};
vec2 rot2(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}`;
export const LEVTEX={// tile size in metres, tint, roughness add, normal strength
 l1:{sc:[2.3,1.7,4.2,2.2,1.9],tint:[[.80,.785,.745],[1.22,.93,2.2],[1.0,.98,.94],[1.75,1.85,2.0],[.98,.64,2.5]],nk:[1.25,1.0,1.5,1.3,1.0],sp:[.7,.12,.8,.6,.12],far:1},
 l2:{sc:[2.2,2.0,2.8,2.2,2.4],tint:[[.82,.80,.78],[1.0,.86,.72],[.84,.82,.62],[1.05,.88,.70],[.8,.8,.8]],nk:[1.2,1.2,1.4,1.2,1],sp:[.6,.35,.8,.35,1],far:0},
 l3:{sc:[2.6,2.6,7.5,2.4,3.4],tint:[[1.10,.92,.82],[1.12,.90,.80],[1.08,.92,.84],[1.08,.94,.86],[.92,.74,.66]],nk:[1.3,1.3,1.7,1.0,1.4],sp:[.5,.5,.7,.35,.6],far:0}};
export function terrainMaterial(set,tex,o={}){const L=LEVTEX[set];const m=new THREE.MeshStandardMaterial({roughness:1,metalness:0});
 return patch(m,{key:'terrain_'+set,uniforms:{tA:{value:tex.a},tB:{value:tex.b},uTint:{value:L.tint.map(c=>new THREE.Color(...c))},uSc:{value:L.sc.map(x=>1/x)},uNk:{value:L.nk},uSp:{value:L.sp},uFar:{value:L.far},uDes:{value:set==='l3'?1:0},uGrass:{value:o.grass||0},tCov:o.cov||(o.cov={value:null}),uCov:o.covB||(o.covB={value:new THREE.Vector4(0,0,0,0)})},
  vHead:'attribute vec4 aW;attribute vec4 aT;varying vec4 vW,vT;varying vec3 vWP,vWN;',
  v:[['#include <worldpos_vertex>','#include <worldpos_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;vWN=normal;vW=aW;vT=aT;']],
  fHead:`varying vec4 vW,vT;varying vec3 vWP,vWN;uniform vec3 uTint[5];uniform float uSc[5];uniform float uNk[5];uniform float uSp[5];uniform float uFar;uniform float uWet;uniform float uDes;uniform vec3 uBike;uniform sampler2D tCov;uniform vec4 uCov;\n#ifndef USE_FOG\nuniform float uT;\n#endif\nuniform vec4 uWind;vec3 bigN(vec2 p);`+LAYER_GLSL+/*glsl*/`
vec3 gN;float gR,gA,gS,gVD;
void layS(int i,vec2 uv,vec2 dx,vec2 dy,out vec4 a,out vec4 b){a=textureGrad(tA,vec3(uv,float(i)),dx,dy);b=textureGrad(tB,vec3(uv,float(i)),dx,dy);}
void layer(int i,vec3 P,vec3 N,vec3 dX,vec3 dY,float ks,vec4 nz,inout vec3 C,inout vec3 Nn,inout float R,inout float A,inout float W,float w,float sel){
 float s=uSc[i];vec4 a=vec4(0.),b=vec4(0.);vec3 n=vec3(0.);float nk=uNk[i];
 if(ks<.99){vec2 u=P.xz*s;vec2 dx=dX.xz*s,dy=dY.xz*s;vec4 a1,b1;layS(i,u,dx,dy,a1,b1);
  float dt=smoothstep(12.,30.,gVD);if(dt>.01){// from a distance the picture repeats: hop between shifted copies of it
   float kk=bigN(P.xz*s*.031+float(i)*.17).x*17.,k0=floor(kk),kf=kk-k0;vec2 o0=fract(sin(vec2(12.98,78.23)*(k0+1.))*437.5),o1=fract(sin(vec2(12.98,78.23)*(k0+2.))*437.5);vec4 t0=textureGrad(tA,vec3(u+o0,float(i)),dx,dy),t1=textureGrad(tA,vec3(u+o1,float(i)),dx,dy);
   a1=mix(a1,mix(t0,t1,smoothstep(.2,.8,kf-.25*(t0.a-t1.a))),dt);}
  vec2 u2=rot2(P.xz,1.1)*s*.29+.37;vec4 a2=textureGrad(tA,vec3(u2,float(i)),dx*.29,dy*.29);vec3 mn=textureLod(tA,vec3(u,float(i)),9.).rgb;float l2=dot(a2.rgb,vec3(.33)),l1=dot(mn,vec3(.33));float vd=gVD,fr=smoothstep(.6,3.2,vd*s*.028);a1.rgb=mix(a1.rgb,mn,fr);b1.xy=mix(b1.xy,vec2(.5),fr);float f2=smoothstep(.8,4.,vd*s*.010);float v2=dot(bigN(rot2(P.xz,.7)*s*.013),vec3(.5,.3,.2));a1.rgb*=mix(1.,mix(clamp(l2/max(l1,.01),.45,1.9),mix(.62,1.38,v2),f2),.55);
  vec2 q=b1.xy*2.-1.;a+=a1*(1.-ks);b+=b1*(1.-ks);n+=vec3(q.x,0.,-q.y)*(1.-ks);}
 if(ks>.01){bool ax=abs(N.x)>abs(N.z);vec2 u=(ax?P.zy:P.xy)*vec2(1.,-1.)*s,dx=(ax?dX.zy:dX.xy)*vec2(1.,-1.)*s,dy=(ax?dY.zy:dY.xy)*vec2(1.,-1.)*s;vec4 a1,b1;layS(i,u,dx,dy,a1,b1);vec4 a2=textureGrad(tA,vec3(u*.23+.2,float(i)),dx*.23,dy*.23);vec3 mn=textureLod(tA,vec3(u,float(i)),9.).rgb;float l2=dot(a2.rgb,vec3(.33)),l1=dot(mn,vec3(.33));float fr=smoothstep(1.2,5.,gVD*s*.028)*.6;a1.rgb=mix(a1.rgb,mn,fr);a1.rgb*=mix(1.,clamp(l2/max(l1,.01),.45,1.9),.8);
  vec2 q=b1.xy*2.-1.;a+=a1*ks;b+=b1*ks;n+=(ax?vec3(0.,q.y,q.x):vec3(q.x,q.y,0.))*ks;}
 float hw=max(0.,w-sel+(a.a-.5)*.7*smoothstep(0.,.25,w)*smoothstep(1.2,.6,w));hw=w>.985?1.:max(hw*w,w*.004);C+=a.rgb*uTint[i]*hw;Nn+=n*nk*hw;R+=b.z*hw;A+=b.w*hw;W+=hw;}
`,
  f:[['void main() {','vec3 bigN(vec2 p){return texture2D(uNoise,p).rgb;}\nvoid main() {'],['#include <map_fragment>',/*glsl*/`
{vec3 P=vWP,N=normalize(vWN),dX=dFdx(P),dY=dFdy(P);gVD=length(vFW);vec4 nz=texture2D(uNoise,P.xz*.0113),n2=texture2D(uNoise,P.xz*.093+.3),n3=texture2D(uNoise,P.xz*.0021+.7);float ks=smoothstep(.72,.45,N.y);
 vec4 w=clamp(vW,0.,1.);float br=(n2.r-.5)*.9;for(int i=0;i<4;i++){float e=w[i];w[i]=clamp(e+br*4.*e*(1.-e)*(i==1?1.:(i==3?-1.:.6)),0.,1.);}float w0=clamp(1.-dot(w,vec4(1.)),0.,1.);float S=w0+dot(w,vec4(1.));w/=S;w0/=S;float mx=max(w0,max(max(w.x,w.y),max(w.z,w.w)));float sel=mx-.28;
 gS=(w0*uSp[0]+w.x*uSp[1]+w.y*uSp[2]+w.z*uSp[3]+w.w*uSp[4]);vec3 C=vec3(0.),Nn=vec3(0.);float R=0.,A=0.,W=1e-4;
 if(w0>.02)layer(0,P,N,dX,dY,ks,nz,C,Nn,R,A,W,w0,sel);if(w.x>.02)layer(1,P,N,dX,dY,ks,nz,C,Nn,R,A,W,w.x,sel);if(w.y>.02)layer(2,P,N,dX,dY,ks,nz,C,Nn,R,A,W,w.y,sel);if(w.z>.02)layer(3,P,N,dX,dY,ks,nz,C,Nn,R,A,W,w.z,sel);if(w.w>.02)layer(4,P,N,dX,dY,ks,nz,C,Nn,R,A,W,w.w,sel);
 C/=W;Nn/=W;R/=W;A/=W;
 C*=mix(.80,1.24,nz.r)*mix(.88,1.12,n3.r);C=mix(C,C*vec3(1.06,.99,.90),n3.g*0.+smoothstep(.4,.65,nz.r)*.5);
 // worn riding line and tyre tracks
 float tr=vT.w;if(tr>.01){float u=vT.x,wd=vT.y,s=vT.z;float worn=smoothstep(1.05,.35,abs(u)/wd+(n2.r-.5)*.7)*tr;C*=mix(1.,.84,worn*.75);Nn*=mix(1.,.72,worn);
  float dist=length(vFW),nearK=exp(-dist*.045);
  // loose crumbs pushed out of the line, packed and polished inside it
  float edgeL=smoothstep(.35,.8,abs(u)/wd+(nz.r-.5)*.9)*smoothstep(1.35,.9,abs(u)/wd);C*=mix(1.,1.13,edgeL*tr*.8);R=mix(R,R*.86,worn*.6);
  float dk=smoothstep(.50,.66,texture2D(uNoise,vec2(s*.013,.7+u*.02)).r*.75+nz.g*.28+n2.g*.07);C*=mix(1.,.68,dk*worn);R=mix(R,R*.82,dk*worn);
  // dry dust blown over the packed dirt, in streaks along the trail
  float ds=smoothstep(.50,.72,texture2D(uNoise,vec2(s*.019+.2,u*.16+.5)).g*.7+nz.b*.4);C=mix(C,mix(vec3(dot(C,vec3(.33))),C,.72)*1.42,ds*(1.-dk)*.55*tr);
  if(uDes>.5){// seams of buff and mauve soil crossing the ridge, a powdered pale line where everybody rides
   float q=texture2D(uNoise,vec2(s*.0052+.13,.37+u*.007)).r+(n2.r-.5)*.10,q2=texture2D(uNoise,vec2(s*.0131+.61,.81+u*.011)).r+(nz.r-.5)*.12;float lu=dot(C,vec3(.33));
   C=mix(C,lu*vec3(1.72,1.14,.66),smoothstep(.49,.60,q)*.72*tr);C=mix(C,lu*vec3(1.30,.80,.66),smoothstep(.45,.36,q)*.65*tr);C*=mix(1.,1.28,smoothstep(.52,.62,q2)*tr);lu=dot(C,vec3(.33));
   float c0=sin(s*.047)*.22*wd+(texture2D(uNoise,vec2(s*.007,.55)).r-.5)*wd*.9;float a=(u-c0)/(.34*wd);float ln=exp(-a*a)*(.45+.9*n2.r);C=mix(C,lu*vec3(2.02,1.48,1.02),clamp(ln,0.,1.)*.62*tr);
   float gv=smoothstep(.60,.78,texture2D(uNoise,P.xz*.31).r+(1.-ln)*.10+smoothstep(.5,.9,abs(u)/wd)*.12);C*=mix(1.,.80,gv*tr*.6);}
  for(int k=0;k<3;k++){float fk=float(k);float c=(sin(s*.061*(1.+fk*.31)+fk*2.9)*.30+sin(s*.023+fk*1.7)*.26)*wd+(texture2D(uNoise,vec2(s*.009,fk*.31)).r-.5)*wd*1.3;float d=u-c;
   float on=smoothstep(.50,.66,texture2D(uNoise,vec2(s*.021+fk*.37,fk*.17+.4)).r+(n2.b-.5)*.35);float brk=smoothstep(.25,.6,texture2D(uNoise,vWP.xz*.9+fk*.3).r);float e=exp(-d*d/(.0011))*on*tr*brk*nearK;
   if(e>.01){float kn=smoothstep(-.3,.6,sin(s*62.+step(0.,d)*1.57)*cos(d*95.))*(1.-smoothstep(.5,1.4,fwidth(s*62.)));C*=1.-.20*e*(.5+.5*kn);Nn.x+=clamp(d*22.,-1.,1.)*e*.45;Nn.z+=(kn-.4)*.7*e;}}}
 float wet=uWet*smoothstep(.62,.35,nz.r)*smoothstep(.8,.97,N.y);C*=1.-.45*wet;R=mix(R,.18,wet*.85);
 if(uCov.z>0.){// heath, bracken and long grass: the same map the plants were sown from
  vec2 cu=(P.xz-uCov.xy)*uCov.z;float ib=step(0.,cu.x)*step(cu.x,1.)*step(0.,cu.y)*step(cu.y,1.);vec4 cv=texture2D(tCov,cu)*ib;float gk=clamp(w.x+w.w,0.,1.);float nn=n2.r+.35*(texture2D(uNoise,P.xz*.61).r-.5);
  float hk=smoothstep(.32,.62,cv.r+(nn-.5)*.5)*gk,bk=smoothstep(.32,.62,cv.g+(nn-.5)*.5)*gk,lk=smoothstep(.25,.75,cv.b+(nn-.5)*.6)*gk;
  C=mix(C,mix(vec3(.046,.044,.022),vec3(.128,.072,.082),smoothstep(.36,.62,texture2D(uNoise,P.xz*.37).r)),hk*.9);C=mix(C,mix(vec3(.050,.062,.018),vec3(.105,.118,.030),smoothstep(.36,.62,texture2D(uNoise,P.xz*.23+.4).r)),bk*.85);C=mix(C,vec3(.215,.180,.078)*mix(.75,1.2,nn),lk*.62);
  // paths trodden along the slope by generations of sheep
  float hy=P.y*1.05+(nz.r-.5)*1.7+(n2.r-.5)*.22;float ln=smoothstep(.13,.02,abs(fract(hy)-.5))*smoothstep(.995,.965,N.y)*smoothstep(.76,.86,N.y)*smoothstep(.44,.58,texture2D(uNoise,P.xz*.0071+.63).r)*gk*(1.-hk*.6);C=mix(C,vec3(.165,.112,.066)*mix(.8,1.2,nn),ln*.8);
  float gw=smoothstep(.35,1.,sin(dot(P.xz,vec2(.043,.031))-uT*.9+sin(uT*.37)*1.5))*smoothstep(.38,.62,texture2D(uNoise,P.xz*.013-uWind.xz*uT*.012).r);C*=1.+.14*gw*gk*(1.-hk);}
 if(uFar>.5){// scrub and gorse on hills too far away for real plants
  float fd=smoothstep(110.,420.,length(vFW))*(1.-w.y);float a=texture2D(uNoise,P.xz*.0037+.11).r,b=texture2D(uNoise,P.xz*.021).r,c=texture2D(uNoise,P.xz*.083).g;float m=smoothstep(.50,.60,a*.55+b*.35+c*.18);float gy=smoothstep(.55,.66,texture2D(uNoise,P.xz*.0061+.5).g*.6+c*.42);C=mix(C,mix(vec3(.040,.058,.022),vec3(.16,.12,.018),gy),m*fd*.85);float fz=smoothstep(330.,700.,length(vFW))*smoothstep(.86,.95,N.y)*smoothstep(16.,26.,P.y)*(1.-w.y);if(fz>.01){// pasture, hay and plough divided by hedgebanks
   vec2 q=vec2(P.x*.92+P.z*.39,P.z*.92-P.x*.39)*vec2(.0074,.0098)+vec2(a,texture2D(uNoise,P.zx*.0031+.7).r)*1.35;vec2 id=floor(q),fr=fract(q);q.x+=.37*mod(id.y,2.);id=floor(q);fr=fract(q);float h1=fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5),h2=fract(h1*77.7);
   vec3 fc=mix(vec3(.075,.125,.030),vec3(.135,.185,.050),h2);fc=mix(fc,vec3(.30,.255,.115),step(.70,h1));fc=mix(fc,vec3(.155,.090,.055),step(.92,h1));fc*=mix(.86,1.1,b);vec2 e=min(fr,1.-fr)/vec2(.0074,.0098);float fw=max(3.,length(vFW)*.0016);float hd=smoothstep(4.+fw,2.+fw*.4,min(e.x,e.y));fc=mix(fc,vec3(.022,.036,.014),hd*.92);C=mix(C,fc,fz*.86*(1.-smoothstep(.56,.66,texture2D(uNoise,P.xz*.0017+.3).r)*.8));}}
 {float fd=smoothstep(120.,520.,length(vFW));float lc=dot(C,vec3(.3,.59,.11));vec4 fz=texture2D(uNoise,P.xz*.0006+.2);C=mix(C,mix(C,mix(vec3(lc),C,.75)*mix(.72,1.12,fz.r),.8),fd);}
 diffuseColor.rgb=C;vec3 g=N+Nn*mix(1.,.9,ks);if(ks>.5)g=normalize(N)+Nn;gN=normalize(g);gR=clamp(R,.12,1.);if(uWet<.01&&uDes<.5)gR=max(gR,.80);gA=A;}`],
  ['#include <roughnessmap_fragment>','float roughnessFactor=gR;'],['#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(gN,0.)).xyz);'],
  ['#include <aomap_fragment>','reflectedLight.indirectDiffuse*=mix(1.,gA,.8);reflectedLight.indirectSpecular*=gA*gS;reflectedLight.directSpecular*=gS;']]})}
// ---------------------------------------------------------------- per level ground cover rules -> weights for layers 1..4
export const SPLAT=[
 (x,z,y,ny,u,w,t,o)=>{// headland: 0 trail,1 sparse grass,2 rock,3 stony,4 lush grass
  const a=Math.abs(u);const rk=sat((.80-ny)*4.6+fbm(x/9,z/9,2)*.35*sat((.93-ny)*8))+(y<4?sat((5-y)/4):0);const path=u===99?0:sstep(w*1.28,w*.92,a+noise(x*.9,z*.9)*.25);const edge=u===99?0:sstep(w*2.3,w*1.1,a+noise(x*.6,z*.6)*.6)*(1-path);
  const g=sat(.5+fbm(x/17,z/17,3)*1.1);const r=sat(rk)*(1-path);const e=edge*.75*(1-r);const rest=1-path-r-e;o[0]=rest*(1-g);o[1]=r;o[2]=e+path*(.18*sat(noise(x/3,z/3)*2)+.62*sat(fbm(x/7+40,z/7,2)*2.6-.25)*sat(.35+a/w*.8));o[3]=rest*g},
 (x,z,y,ny,u,w,t,o)=>{// forest: 0 loam,1 leaves,2 mossy rock,3 leaves b,4 concrete rubble
  const a=Math.abs(u);const path=u===99?0:sstep(w*1.35,w*.8,a+noise(x*.9,z*.9)*.3);const r=sat((.78-ny)*4+fbm(x/7,z/7,2)*.3*sat((.9-ny)*8))*(1-path*.7);const g=sat(.5+fbm(x/9,z/9,3)*1.3);const rest=Math.max(0,1-path*.86-r);o[0]=rest*g*.9;o[1]=r;o[2]=rest*(1-g)*.9;o[3]=0},
 (x,z,y,ny,u,w,t,o)=>{// desert: 0 laterite trail,1 dry ground rocks,2 cliff,3 red sand,4 sandstone
  const a=Math.abs(u);const path=u===99?0:sstep(w*1.35,w*.85,a+noise(x*.9,z*.9)*.3);const c=sat((.74-ny)*4.2)*(1-path*.8);const ss=sat((.90-ny)*5+fbm(x/13,z/13,3)*.9-.05)*(1-c)*(1-path);const g=sat(.42+fbm(x/15,z/15,3)*1.4);const rest=Math.max(0,1-path-c-ss*.8);o[0]=rest*g;o[1]=c;o[2]=rest*(1-g);o[3]=ss*.8}];
// cliff and cut-bank faces. y above the foot, H height of the face
const FACE=[
 (u,y,H,o,w)=>{const n=fbm(u*.55,y*.9,3),g=sat((Math.abs(u)-w-.7)*.9+n*1.6);o[1]=sat(n*3+.15)*(1-g*.7);o[2]=(1-o[1])*(1-g)*.9;o[0]=0;o[3]=(1-o[1])*g},
 (u,y,H,o,w)=>{const n=fbm(u*.6,y*.9,3);o[1]=sat(n*3-.35)*.8;o[0]=(1-o[1])*sat(.45+noise(u*.9,y*1.3)*1.4);o[2]=(1-o[1]-o[0])*.45;o[3]=0},
 (u,y,H,o,w)=>{const n=fbm(u*.3,y*.8,3),b=noise(3.1,y*.42+u*.03);o[3]=sat(b*3-.5)*.75;o[1]=(1-o[3])*sat(1.05+n);o[2]=(1-o[3]-o[1])*.9;o[0]=0}];
const COL=[0,.22,.45,.7,.95,1.2,1.5,1.8,2.1,2.45,2.85,3.3,3.9,4.7,5.7,7,8.6,10.4,12.2,14];
export class Terrain{
 constructor(track,li,mat){this.t=track;this.li=li;this.mat=mat;this.group=new THREE.Group();this.chunks=[];const n=track.n;
  // ribbon half widths, limited on the inside of bends
  const lim=[new Float32Array(n),new Float32Array(n)];for(let i=0;i<n;i++){const k=track.k[i];lim[1][i]=k>0?Math.min(14,.78/k):14;lim[0][i]=k<0?Math.min(14,-.78/k):14}
  this.lim=lim.map(a=>{const b=new Float32Array(n),r=60;let m;for(let i=0;i<n;i++){m=14;for(let j=Math.max(0,i-r);j<=Math.min(n-1,i+r);j+=2)m=Math.min(m,a[j]);b[i]=m}const c=new Float32Array(n);for(let i=0;i<n;i++){let s=0,q=0;for(let j=Math.max(0,i-30);j<=Math.min(n-1,i+30);j+=3){s+=b[j];q++}c[i]=Math.min(s/q,b[i]+.5)}return c});
  this._o={};this._w=[0,0,0,0];this.stp=track.jumps.flatMap(j=>[j.sl,j.sk])}
 half(s,u){return this.t.at(this.lim[u>0?1:0],s)}
 // height of the coarse grid; sinks below the ribbon
 H(x,z){const t=this.t,o=t.locate(x,z,this._o);if(Math.abs(o.u)>42||o.s<-34||o.s>t.len+34)return t.land(x,z);let y=t.y(o.s,o.u,x,z,t.secAt(o.s),1);const h=this.half(o.s,o.u);if(Math.abs(o.u)<h+1.5&&this.stp.some(b=>Math.abs(b-o.s)<2.6)){const s=o.s;for(const d of[-1.7,-.9,.9,1.7])y=Math.min(y,t.y(s+d,o.u,x,z,t.secAt(s+d),1))}const k=sstep(h-2.1,h-4.1,Math.abs(o.u))*sstep(-30,-24,o.s)*sstep(t.len+30,t.len+24,o.s);return y-k*(1.1+.0*o.u)}
 async build(prog){await this.ribbon(prog);await this.grid(prog)}
 async ribbon(prog){const t=this.t,STEP=.34;const rows=[];const bs=t.secs.flatMap(S=>[S.s0,S.s1]).filter((v,i,a)=>a.findIndex(q=>Math.abs(q-v)<.02)===i).sort((a,b)=>a-b);let s=-32,bi=0;const end=t.len+32;
  while(s<end){if(bi<bs.length&&bs[bi]<=s+STEP*.6){const b=bs[bi++];const a=t.P(b-.004,t.secAt(b-.004)),c=t.P(b+.004,t.secAt(b+.004));const wd=t.secs.find(S=>S.wood&&Math.abs(S.s1-b)<.02);const H=wd?0:Math.abs(c-a);
    rows.push([b-.004,0]);if(H>.45){const K=clamp(Math.ceil(H/.55),5,26);const jj=t.jumps.find(j=>Math.abs(j.sk-b)<.1);const wh=jj&&c>a?jj.wallH||0:0;for(let i=0;i<=K;i++)rows.push([b,i===0?1:i===K?2:3,i/K,c>a?1:-1,wh])}else{rows.push([b-.004,1]);rows.push([b+.004,2])}rows.push([b+.004,0]);s=b+STEP;continue}rows.push([s,0]);s+=STEP}
  const NC=COL.length*2-1,nr=rows.length;const X=new Float32Array(nr*NC*3),N=new Float32Array(nr*NC*3),W=new Float32Array(nr*NC*4),T=new Float32Array(nr*NC*4);const w4=this._w;
  const yTop=new Float32Array(NC),yBot=new Float32Array(NC);const fh=(u,y)=>.62*noise(u*.33+7,y*.5)+.34*noise(u*.9,y*1.15+3)+.13*noise(u*2.6,y*2.9);
  for(let r=0;r<nr;r++){const fr=rows[r][2]!==undefined?rows[r]:null;const s=fr?rows[r][0]-.004*fr[3]:rows[r][0],si=t.secAt(s),h=t.at(t.h,s),ch=Math.cos(h),sh=Math.sin(h),bx=t.ext(t.x,s),bz=t.ext(t.z,s),w=t.at(t.w,s),kl=this.half(s,-1)/14,kr=this.half(s,1)/14;const bm=t.at(t.m,s)|0;const tr=t.at(t.tr,s);
   for(let c=0;c<NC;c++){const q=c-COL.length+1,a=COL[Math.abs(q)],u=q<0?-a*(a>3?lerp(1,kl,sat((a-3)/11)):1):a*(a>3?lerp(1,kr,sat((a-3)/11)):1);const x=bx+ch*u,z=bz+sh*u;let y=t.y(s,u,x,z,si,1)+t.bump(x,z,s)*(1-sat((Math.abs(u)-6)/4));if(Math.abs(q)===COL.length-1)y-=.9;else if(Math.abs(q)===COL.length-2)y-=.10;let X0=x,Z0=z;if(fr){/* low side (y) up to high side, pushed out of the plane */const s2=fr[0]+.004*fr[3];const yh=t.y(s2,u,x,z,t.secAt(s2),1);const lo=y,Hc=Math.max(0,yh-lo),e=fr[3]>0?fr[2]:1-fr[2];const lw=sat((Hc-.4)/1.2);const yy=lo-.5*lw*(1-e)+(Hc+.5*lw*(1-e)*0)*e;const up=Hc*(1-e);const below=sat((up-fr[4]+.15)/.5);const lean=Math.min(4.5,Math.max(0,up-fr[4])*.24);const bul=(fh(u,yy)+.55)*Math.min(1.5,.25+Hc*.13)*Math.min(1,up/.35)*below;const d=(lean+bul)*lw*(fr[4]>0||Math.abs(u)>w+.3?1:.6);y=yy;X0=x-sh*d*fr[3];Z0=z+ch*d*fr[3];yBot[c]=lo;yTop[c]=yh}const k=(r*NC+c);X[k*3]=X0;X[k*3+1]=y;X[k*3+2]=Z0;T[k*4]=u;T[k*4+1]=Math.max(.8,w);T[k*4+2]=s;T[k*4+3]=(tr>.3||fr?0:1)*(si>=0&&t.secs[si].deep>1.9?0:1)*sstep(-30,-10,s)}
   if((r&255)===0){prog&&prog(r/nr*.35);await tick()}}
  const pr=r=>r>0&&rows[r][1]===0&&rows[r-1][1]===0,P=(r,c,o)=>{const k=(r*NC+c)*3;o[0]=X[k];o[1]=X[k+1];o[2]=X[k+2]};const a=[0,0,0],b=[0,0,0],c0=[0,0,0],d=[0,0,0];
  for(let r=0;r<nr;r++){const f=rows[r][1];for(let c=0;c<NC;c++){let r0=r,r1=r;if(f===0){if(pr(r))r0=r-1;if(r+1<nr&&rows[r+1][1]===0)r1=r+1;}else if(f===1)r1=r+1;else if(f===3){r0=r-1;r1=r+1}else r0=r-1;const cl=Math.max(0,c-1),cr=Math.min(NC-1,c+1);P(r0,c,a);P(r1,c,b);P(r,cl,c0);P(r,cr,d);let fx=b[0]-a[0],fy=b[1]-a[1],fz=b[2]-a[2];const rx=d[0]-c0[0],ry=d[1]-c0[1],rz=d[2]-c0[2];let nx=ry*fz-rz*fy,ny=rz*fx-rx*fz,nz=rx*fy-ry*fx;let l=Math.hypot(nx,ny,nz)||1;if(ny<0&&f===0){l=-l}const k=(r*NC+c);if(f&&Math.abs(fy)<.03){nx=0;ny=1;nz=0;l=1}N[k*3]=nx/l;N[k*3+1]=ny/l;N[k*3+2]=nz/l;
    const s=rows[r][0];SPLAT[this.li](X[k*3],X[k*3+2],X[k*3+1],f?1:Math.abs(N[k*3+1]),T[k*4],T[k*4+1],t,w4);const tr=t.at(t.tr,s);if(rows[r][2]!==undefined){FACE[this.li](T[k*4],X[k*3+1],1,w4,T[k*4+1])}else{const S=t.secs[t.secAt(s)];if(S&&S.deep>1.9){FACE[this.li](T[k*4]+s*.7,s*.8+T[k*4]*.3,1,w4,.4)}}if(tr>.3&&this.li===1){w4[0]=Math.min(1,w4[0]+.5)}W.set(w4,k*4)}}
  // slice into chunks
  const CH=150;for(let r0=0;r0<nr-1;r0+=CH){const r1=Math.min(nr-1,r0+CH),n=(r1-r0+1)*NC;const g=new THREE.BufferGeometry();const sl=(A,k)=>new THREE.BufferAttribute(A.slice(r0*NC*k,(r1+1)*NC*k),k);g.setAttribute('position',sl(X,3));g.setAttribute('normal',sl(N,3));g.setAttribute('aW',sl(W,4));g.setAttribute('aT',sl(T,4));const I=[];for(let r=0;r<r1-r0;r++){const f=rows[r0+r][1],f2=rows[r0+r+1][1];if((f===0&&f2===1)||(f===2&&f2===0))continue;for(let c=0;c<NC-1;c++){const i=r*NC+c;I.push(i,i+1,i+NC,i+1,i+NC+1,i+NC)}}
   g.setIndex(n>65535?new THREE.Uint32BufferAttribute(I,1):new THREE.Uint16BufferAttribute(I,1));this.add(g,true)}
  this.ribbonRows=nr}
 add(g,cast){g.computeBoundingSphere();const m=new THREE.Mesh(g,this.mat);m.receiveShadow=true;m.castShadow=!!cast;m.matrixAutoUpdate=false;this.group.add(m);this.chunks.push(m);return m}
 async grid(prog){const t=this.t;let x0=1e9,x1=-1e9;for(let i=0;i<t.n;i+=40){x0=Math.min(x0,t.x[i]);x1=Math.max(x1,t.x[i])}const z0=t.z[t.n-1]-40,z1=40;
  // quadtree over an 8 km square: split while close to the trail
  const S=8192,cx=(x0+x1)/2,cz=(z0+z1)/2;this.cx=cx;this.cz=cz;const pts=[];for(let i=0;i<t.n;i+=16)pts.push([t.x[i],t.z[i]]);pts.push([0,40],[t.x[t.n-1],t.z[t.n-1]-40]);
  const dist=(x,z,h)=>{let m=1e9;for(const p of pts){const dx=Math.max(0,Math.abs(p[0]-x)-h),dz=Math.max(0,Math.abs(p[1]-z)-h);const d=dx*dx+dz*dz;if(d<m)m=d}return Math.sqrt(m)};
  const leaves=[];const rec=(x,z,s)=>{const h=s/2,d=dist(x,z,h);const want=d<26?64:d<110?64:d<230?128:d<520?256:d<1200?512:1024;if(s>want){const q=s/4;rec(x-q,z-q,h);rec(x+q,z-q,h);rec(x-q,z+q,h);rec(x+q,z+q,h);return}leaves.push([x,z,s,d])};rec(cx,cz,S);
  let vs=0;const w4=this._w;let k=0;this.lf=new Map();this.big=[];for(const[x,z,s,d]of leaves){const N=d<26?56:d<60?40:d<110?28:32;const n=N+1,st=s/N;const hh=new Float32Array((n+2)*(n+2));let mn=1e9;for(let j=-1;j<=n;j++)for(let i=-1;i<=n;i++){const y=this.H(x-s/2+i*st,z-s/2+j*st);hh[(j+1)*(n+2)+i+1]=y;if(y<mn)mn=y}
   {const L={x0:x-s/2,z0:z-s/2,s,st,n,hh};if(s<=256){for(let a=0;a<s/64;a++)for(let b=0;b<s/64;b++)this.lf.set(Math.round((L.x0-cx)/64+a)+','+Math.round((L.z0-cz)/64+b),L)}else this.big.push(L)}
   k++;if((k&7)===0){prog&&prog(.35+k/leaves.length*.65);await tick()}
   if(this.li===0&&mn<-19.9){let mxh=-1e9;for(const y of hh)mxh=Math.max(mxh,y);if(mxh<-3)continue}
   const V=n*n+4*n;const X=new Float32Array(V*3),Nn=new Float32Array(V*3),W=new Float32Array(V*4),T=new Float32Array(V*4);let v=0;const at=(i,j)=>hh[(j+1)*(n+2)+i+1];const sk=Math.max(1.2,st*.9);
   const put=(i,j,dn)=>{const px=x-s/2+i*st,pz=z-s/2+j*st,y=at(i,j);let nx=(at(i-1,j)-at(i+1,j))/(2*st),nz=(at(i,j-1)-at(i,j+1))/(2*st);if(dn)dn+=Math.max(Math.abs(at(i-1,j)-y),Math.abs(at(i+1,j)-y),Math.abs(at(i,j-1)-y),Math.abs(at(i,j+1)-y))*1.2;X[v*3]=px;X[v*3+1]=y-dn;X[v*3+2]=pz;const l=1/Math.hypot(nx,1,nz);Nn[v*3]=nx*l;Nn[v*3+1]=l;Nn[v*3+2]=nz*l;SPLAT[this.li](px,pz,y,l,99,1,t,w4);W.set(w4,v*4);T[v*4]=99;T[v*4+1]=1;v++};
   for(let j=0;j<n;j++)for(let i=0;i<n;i++)put(i,j,0);const e=v;for(let i=0;i<n;i++)put(i,0,sk);for(let i=0;i<n;i++)put(i,n-1,sk);for(let j=0;j<n;j++)put(0,j,sk);for(let j=0;j<n;j++)put(n-1,j,sk);
   const I=[];for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=j*n+i;I.push(a,a+n,a+1,a+1,a+n,a+n+1)}const Q=(a,b,c,d)=>I.push(a,b,c,b,d,c,a,c,b,b,c,d);for(let i=0;i<N;i++){Q(i,i+1,e+i,e+i+1,0);Q((n-1)*n+i,(n-1)*n+i+1,e+n+i,e+n+i+1,1);Q(i*n,(i+1)*n,e+2*n+i,e+2*n+i+1,1);Q(i*n+n-1,(i+1)*n+n-1,e+3*n+i,e+3*n+i+1,0)}
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(X,3));g.setAttribute('normal',new THREE.BufferAttribute(Nn,3));g.setAttribute('aW',new THREE.BufferAttribute(W,4));g.setAttribute('aT',new THREE.BufferAttribute(T,4));g.setIndex(new THREE.Uint16BufferAttribute(I,1));this.add(g,s<=128);vs+=V}
  this.stats={leaves:leaves.length,verts:vs}}
 // height of the drawn surface, so nothing floats or sinks
 meshH(x,z){let L=this.lf.get(Math.floor((x-this.cx)/64)+','+Math.floor((z-this.cz)/64));if(!L){for(const b of this.big)if(x>=b.x0&&x<b.x0+b.s&&z>=b.z0&&z<b.z0+b.s){L=b;break}if(!L)return this.t.land(x,z)}
  const fx=(x-L.x0)/L.st,fz=(z-L.z0)/L.st,i=Math.min(L.n-2,fx|0),j=Math.min(L.n-2,fz|0),a=fx-i,b=fz-j,w=L.n+2,k=(j+1)*w+i+1,h=L.hh;const h00=h[k],h10=h[k+1],h01=h[k+w],h11=h[k+w+1];return a+b<1?h00+(h10-h00)*a+(h01-h00)*b:h11+(h01-h11)*(1-a)+(h10-h11)*(1-b)}
 ground(x,z,o=this._o){const t=this.t;t.locate(x,z,o);if(o.s>-30&&o.s<t.len+30&&Math.abs(o.u)<14){const h=this.half(o.s,o.u);if(Math.abs(o.u)<h-1.6)return t.y(o.s,o.u,x,z,t.secAt(o.s),1)}return this.meshH(x,z)}
 dispose(){for(const c of this.chunks)c.geometry.dispose()}
}
