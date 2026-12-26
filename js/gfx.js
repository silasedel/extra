import * as THREE from 'three';
// ---------------------------------------------------------------- shared lens + light + fog code
export const FA=.42;
export const FISH=/*glsl*/`
#define FA ${FA}
vec4 fishP(vec3 p,mat4 P){float X=1./P[0][0],Y=1./P[1][1],L=sqrt(X*X+Y*Y),gc=tan(FA*atan(L)),d=max(length(p),1e-5),r=length(p.xy),th=atan(r,-p.z);
 vec2 n=(r>1e-7?p.xy/r:vec2(0.))*tan(FA*th)/gc*L/vec2(X,Y);float z=P[3][2]-P[2][2]*d;if(th>1.95)z=P[3][2]>0.?-d*(th-1.95)*4.:d*(1.+(th-1.95)*4.);return vec4(n*d,z,d);}
vec3 fishDir(vec2 ndc,vec2 T){float L=length(T);float gc=tan(FA*atan(L));vec2 q=ndc*T/L*gc;float g=length(q);float th=atan(g)/FA;return vec3(g>1e-7?q/g*sin(th):vec2(0.),-cos(th));}
vec2 fishUV(vec3 p,vec2 T){float L=length(T),gc=tan(FA*atan(L)),r=length(p.xy),th=atan(r,-p.z);return (r>1e-7?p.xy/r:vec2(0.))*tan(FA*th)/gc*L/T*.5+.5;}`;
export const G={ // global uniforms, shared by reference
 uT:{value:0},uSunDir:{value:new THREE.Vector3(0,1,0)},uSunCol:{value:new THREE.Color(1,1,1)},uFog:{value:new THREE.Vector4(.0004,.01,0,.9)},uFogTint:{value:new THREE.Color(1,1,1)},uFogSun:{value:new THREE.Color(1,.8,.5)},
 uHz:{value:null},uHzU:{value:0},uCloud:{value:new THREE.Vector4(0,0,0,0)},uNoise:{value:null},uWind:{value:new THREE.Vector4(1,0,.3,.6)},uCam:{value:new THREE.Vector3()},uWet:{value:0},uTf:{value:0},uTunA:{value:new THREE.Vector4()},uTunB:{value:new THREE.Vector4()},uTunL:{value:new THREE.Vector4(0,1,0,0)},uLampP:{value:new THREE.Vector4()},uLampD:{value:new THREE.Vector3(0,0,-1)},uAmb:{value:1},uBike:{value:new THREE.Vector3()}};
const FOGFN=/*glsl*/`
uniform vec4 uTunA,uTunB,uTunL,uLampP;uniform vec3 uLampD;uniform float uTf;
uniform vec4 uFog;uniform vec3 uFogTint,uFogSun,uSunDir;uniform sampler2D uHz;uniform float uHzU;
vec3 fogColor3(vec3 d){float a=atan(d.x,-d.z)*.15915494+uHzU;vec3 h=texture2D(uHz,vec2(a,.5)).rgb*uFogTint;float s=max(dot(d,uSunDir),0.);return h+uFogSun*(pow(s,6.)*.35+pow(s,40.)*.6);}
float fogAmt(vec3 rel,float cy){float dist=length(rel);float k=uFog.y;float dy=rel.y;float h0=exp(-clamp((cy-uFog.z)*k,-4.,30.));float t=dy*k;float I=abs(t)>1e-3?(1.-exp(-clamp(t,-20.,20.)))/t:1.;return min(1.-exp(-dist*uFog.x*h0*I),uFog.w);}`;
const C=THREE.ShaderChunk;
export function patchChunks(){
 C.common=C.common+'\n#ifndef FISHY\n#define FISHY\n'+FISH+'\n#endif\n';
 C.project_vertex=C.project_vertex.replace('gl_Position = projectionMatrix * mvPosition;','gl_Position = projectionMatrix[2][3]<-.5?fishP(mvPosition.xyz,projectionMatrix):projectionMatrix * mvPosition;');
 C.fog_pars_vertex='#ifdef USE_FOG\nvarying vec3 vFW;\n#endif';C.fog_vertex='#ifdef USE_FOG\nvFW=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;\n#endif';
 C.fog_pars_fragment='#ifdef USE_FOG\nvarying vec3 vFW;\n'+FOGFN+'\n#endif';
 C.fog_fragment='#ifdef USE_FOG\n{vec3 fd=normalize(vFW);gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor3(fd),fogAmt(vFW,cameraPosition.y));}\n#endif\ngl_FragColor.rgb=min(gl_FragColor.rgb,vec3(24.));';
 // cascaded sun: light 0 carries the energy, every directional light carries one shadow cascade
 const L=C.lights_fragment_begin,a=L.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'),b=L.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
 // the first match can be the combined "any light" test, so take the block that follows the sun lights
 const a2=L.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
 C.lights_fragment_begin='float gSun=1.;\n'+L.slice(0,a2)+/*glsl*/`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
 {getDirectionalLightInfo( directionalLights[ 0 ], directLight );
 #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 2
 if(receiveShadow)gSun=csm();
 #endif
 #ifdef USE_FOG
 gSun*=cloudShade(vFW+cameraPosition);
 #endif
 directLight.color*=gSun;RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );}
#endif
`+L.slice(b);
 // the mine: daylight dies away from the mouths, lanterns and a head lamp take over
 C.lights_fragment_end+=/*glsl*/`
#ifdef USE_FOG
if(uTunB.w>.5){vec3 tp=vFW+cameraPosition-uTunA.xyz;float ta=dot(tp,uTunB.xyz);if(ta>-26.&&ta<uTunA.w+26.){vec3 tr=tp-uTunB.xyz*ta;float rr=length(tr);float tin=smoothstep(6.1,5.5,rr)*step(0.,ta)*step(ta,uTunA.w);float dm=max(0.,min(ta,uTunA.w-ta));float day=exp(-dm/3.4)*.9+.006;
 reflectedLight.indirectDiffuse*=mix(1.,day,tin);reflectedLight.indirectSpecular*=mix(1.,day,tin);float dd=mix(1.,smoothstep(15.,3.,dm),tin);reflectedLight.directDiffuse*=dd;reflectedLight.directSpecular*=dd;
 if(rr<7.){vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz);vec3 rt=normalize(cross(uTunB.xyz,vec3(0.,1.,0.)));vec3 al=material.diffuseColor*.3183;float i0=floor((ta-uTunL.x)/uTunL.y);
 for(int k=0;k<2;k++){float i=i0+float(k);float la=uTunL.x+i*uTunL.y;if(la<1.||la>uTunA.w-1.)continue;float sd=mod(i,2.)<.5?-1.:1.;vec3 L=uTunB.xyz*(la-ta)+rt*sd*(uTunL.z-.35)+vec3(0.,uTunL.w-.05,0.)-tr;float d2=dot(L,L);L*=inversesqrt(d2);float fl=.86+.14*sin(uTf*(9.+i)+i*2.3)*sin(uTf*(5.3+i));reflectedLight.directDiffuse+=al*vec3(1.,.58,.34)*(max(dot(wn,L),0.)*.85+.15)*fl*52./(d2+.55);}}}
 if(uLampP.w>0.){vec3 L=uLampP.xyz-(vFW+cameraPosition);float d2=dot(L,L);L*=inversesqrt(d2);vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz);float c=dot(-L,uLampD);float sp=smoothstep(.62,.93,c)*.35+smoothstep(.90,.985,c);reflectedLight.directDiffuse+=material.diffuseColor*.3183*vec3(.92,.97,1.)*sp*max(dot(wn,L),0.)*uLampP.w*smoothstep(.7,3.,d2)*330./(d2+9.);}}
#endif
`;
 C.shadowmap_pars_fragment+=/*glsl*/`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 2
float edgeIn(vec3 c,float m){vec2 q=abs(c.xy-.5);return smoothstep(.5,.5-m,max(q.x,q.y));}
float csm(){vec3 a=vDirectionalShadowCoord[0].xyz,b=vDirectionalShadowCoord[1].xyz,c=vDirectionalShadowCoord[2].xyz;float ka=edgeIn(a,.06),kb=edgeIn(b,.08),kc=edgeIn(c,.1);float s=1.;
 if(kc>0.&&(kb<1.))s=mix(1.,getShadow(directionalShadowMap[2],directionalLightShadows[2].shadowMapSize,1.,directionalLightShadows[2].shadowBias,directionalLightShadows[2].shadowRadius,vDirectionalShadowCoord[2]),kc);
 if(kb>0.&&ka<1.)s=mix(s,getShadow(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,1.,directionalLightShadows[1].shadowBias,directionalLightShadows[1].shadowRadius,vDirectionalShadowCoord[1]),kb);
 if(ka>0.)s=mix(s,getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,1.,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]),ka);return s;}
#endif
uniform vec4 uCloud;uniform sampler2D uNoise;uniform float uT;
float cloudShade(vec3 w){if(uCloud.x<=0.)return 1.;float n=texture2D(uNoise,w.xz*uCloud.y+uT*uCloud.zw).r*.65+texture2D(uNoise,w.xz*uCloud.y*2.7+uT*uCloud.zw*1.6).r*.35;return 1.-uCloud.x*smoothstep(.47,.6,n);}`;
 C.shadowmap_pars_fragment=C.shadowmap_pars_fragment}
// every material goes through here so that it gets the shared uniforms
let vid=0;
export function patch(m,o={}){const id=o.key||('p'+(vid++));m.fog=m.fog!==false;const prev=o.onCompile;m.onBeforeCompile=(s,r)=>{for(const k in G)s.uniforms[k]=G[k];if(o.uniforms)for(const k in o.uniforms)s.uniforms[k]=o.uniforms[k];
  const v=(a,b)=>{if(!s.vertexShader.includes(a))console.warn('vs chunk?',a,id);s.vertexShader=s.vertexShader.replace(a,b)},f=(a,b)=>{if(!s.fragmentShader.includes(a))console.warn('fs chunk?',a,id);s.fragmentShader=s.fragmentShader.replace(a,b)};
  if(o.vHead)v('#include <common>','#include <common>\n'+o.vHead);if(o.fHead)f('#include <common>','#include <common>\n'+o.fHead);
  if(o.v)for(const[a,b]of o.v)v(a,b);if(o.f)for(const[a,b]of o.f)f(a,b);
  if(o.mask!==undefined)f('#include <dithering_fragment>','#include <dithering_fragment>\ngl_FragColor.a='+o.mask.toFixed(3)+';');
  if(prev)prev(s,r)};m.customProgramCacheKey=()=>id;return m}
// ---------------------------------------------------------------- noise textures
export function noiseTex(S=256){// tileable value/fbm noise in r, blue-ish white in g, cells in b
 const d=new Uint8Array(S*S*4);let seed=7;const R=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};const lat=[];for(let o=0;o<7;o++){const n=4<<o;const a=new Float32Array(n*n);for(let i=0;i<n*n;i++)a[i]=R();lat.push([n,a])}
 const cs=[];const CN=18;for(let i=0;i<CN*CN;i++)cs.push([(i%CN+R())/CN,((i/CN|0)+R())/CN]);
 for(let y=0;y<S;y++)for(let x=0;x<S;x++){let v=0,w=0,a=1;for(const[n,L]of lat){const fx=x/S*n,fy=y/S*n,ix=fx|0,iy=fy|0,tx=fx-ix,ty=fy-iy,u=tx*tx*(3-2*tx),q=ty*ty*(3-2*ty);const g=(i,j)=>L[((j+n)%n)*n+(i+n)%n];v+=a*((g(ix,iy)*(1-u)+g(ix+1,iy)*u)*(1-q)+(g(ix,iy+1)*(1-u)+g(ix+1,iy+1)*u)*q);w+=a;a*=.52}
  const px=x/S,py=y/S,cx=px*CN|0,cy=py*CN|0;let m=9;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const I=(cx+i+CN)%CN,J=(cy+j+CN)%CN,c=cs[J*CN+I];let ax=Math.abs(c[0]-px),ay=Math.abs(c[1]-py);ax=Math.min(ax,1-ax);ay=Math.min(ay,1-ay);m=Math.min(m,Math.hypot(ax,ay)*CN)}
  const k=(y*S+x)*4;d[k]=v/w*255;d[k+1]=R()*255;d[k+2]=Math.min(1,m)*255;d[k+3]=255}
 const t=new THREE.DataTexture(d,S,S,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t}
// ---------------------------------------------------------------- sky, image based light, horizon fog strip
const skyV=/*glsl*/`varying vec2 vN;void main(){vN=position.xy;gl_Position=vec4(position.xy,projectionMatrix[3][2]>0.?0.:1.,1.);}`;
const skyF=/*glsl*/`${FISH}
varying vec2 vN;uniform sampler2D sky,uHz;uniform vec2 uTan;uniform mat3 uRot;uniform float uHzU,uSkyU,uSunI,uSkyK,uLow;uniform vec3 uSunDir,uSunC,uFogTint,uFogSun;uniform vec2 uMax;
vec3 S(vec2 u){vec3 c=texture2D(sky,u).rgb;return c*c*c*16.;}
void main(){vec3 d=normalize(uRot*fishDir(vN,uTan));float u=atan(d.x,-d.z)*.15915494+uSkyU;float th=acos(clamp(d.y,-1.,1.))*.31830989;float v=min(th*2048./1056.,.9985);
 vec2 uv=vec2(u,1.-v);vec2 gx=vec2(1./4096.,1./1056.);vec3 c=texture2DGradEXT(sky,uv,vec2(gx.x*1.5,0.),vec2(0.,gx.y*1.5)).rgb;c=c*c*c*16.*uSkyK;
 float s=max(dot(d,uSunDir),0.);c+=uSunC*uSunI*(smoothstep(.99990,.99996,s)*60.+pow(s,900.)*1.6+pow(s,90.)*.12);
 vec3 h=texture2D(uHz,vec2(atan(d.x,-d.z)*.15915494+uHzU,.5)).rgb*uFogTint+uFogSun*(pow(s,6.)*.35+pow(s,40.)*.6);c=mix(c,h,smoothstep(uLow,-.01,d.y));gl_FragColor=vec4(min(c,vec3(60.)),1.);}`;
const SKY={// yaw = azimuth offset of the sky, sun elevation, colours in linear HDR
 coast:{sunU:.5952,el:46,az:118,sun:[1,.93,.82],sunI:7.4,skyK:1.15,env:1.0,fog:[.00020,.006,0,.93],tint:[1,1.02,1.06],fogSun:[.10,.085,.06],low:.05,disc:1,cloud:[.62,.0011,.0016,.0007],exp:1.12},
 forest:{sunU:.6132,el:38,az:-40,sun:[1,.93,.82],sunI:1.5,skyK:.62,env:.95,fog:[.0105,.012,95,.985],tint:[.60,.655,.68],fogSun:[.20,.17,.11],low:.55,disc:.0,cloud:[0,0,0,0],exp:1.25},
 desert:{sunU:.6095,el:15,az:-62,sun:[1,.60,.31],sunI:8.2,skyK:1.0,env:.9,fog:[.00032,.004,250,.9],tint:[1.0,.86,.78],fogSun:[.75,.40,.16],low:.06,disc:0,cloud:[0,0,0,0],exp:1.08}};
export async function loadImg(url){const r=await fetch(url);if(!r.ok)throw new Error(url+' '+r.status);const b=await r.blob();return createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'})}
export function pixels(img,w=img.width,h=img.height){const c=new OffscreenCanvas(w,h),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,w,h);return x.getImageData(0,0,w,h).data}
export async function makeSky(gfx,id,ground){const K=SKY[id],img=await loadImg('assets/sky/'+id+'.jpg');const t=new THREE.Texture(img);t.colorSpace=THREE.NoColorSpace;t.flipY=true;t.wrapS=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;
 // ImageBitmaps ignore flipY, so flip by hand
 const bm=await createImageBitmap(img,{imageOrientation:'flipY'});t.image=bm;t.flipY=false;
 const az=K.az*Math.PI/180,el=K.el*Math.PI/180;G.uSunDir.value.set(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el));
 const skyU=K.sunU-az/(2*Math.PI);// texture u of the sun must land on its azimuth
 const W=512,H=256,px=pixels(img,W,Math.round(W*1056/4096)),ph=Math.round(W*1056/4096);const env=new Float32Array(W*H*4);let mx=[0,0,0];
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const k=((H-1-y)*W+x)*4;// stored bottom-up, u aligned with three's equirect convention
   const u3=(x+.5)/W;// three: u = atan(dir.z,dir.x)/2pi+.5
   const a=(u3-.5)*2*Math.PI,dx=Math.cos(a),dz=Math.sin(a);let u=Math.atan2(dx,-dz)/(2*Math.PI)+skyU;u-=Math.floor(u);const v=(y+.5)/H;let r,g,b;
   if(v<.508){const yy=Math.min(ph-1,v*2048/1056*ph|0),i=(yy*W+(u*W|0))*4;const d=q=>Math.min(6,(px[i+q]/255)**3*16)*K.skyK;r=d(0);g=d(1);b=d(2)}else{const f=1-Math.min(1,(v-.508)*5);r=ground[0]*(1+f);g=ground[1]*(1+f);b=ground[2]*(1+f)}
   env[k]=r;env[k+1]=g;env[k+2]=b;env[k+3]=1}
 const et=new THREE.DataTexture(env,W,H,THREE.RGBAFormat,THREE.FloatType);et.mapping=THREE.EquirectangularReflectionMapping;et.minFilter=et.magFilter=THREE.LinearFilter;et.needsUpdate=true;
 const pm=new THREE.PMREMGenerator(gfx.r);const rt=pm.fromEquirectangular(et);et.dispose();pm.dispose();
 // horizon strip
 const N=64,hz=new Float32Array(N*4);const y0=ph*.86|0,y1=ph*.955|0;for(let i=0;i<N;i++){let s=[0,0,0],n=0;for(let j=-5;j<=5;j++)for(let y=y0;y<y1;y++){const x=(((i+j)/N*W|0)+W)%W,k=(y*W+x)*4;for(let q=0;q<3;q++)s[q]+=Math.min(6,(px[k+q]/255)**3*16);n++}for(let q=0;q<3;q++)hz[i*4+q]=s[q]/n*K.skyK;hz[i*4+3]=1}
 const ht=new THREE.DataTexture(hz,N,1,THREE.RGBAFormat,THREE.FloatType);ht.wrapS=THREE.RepeatWrapping;ht.minFilter=ht.magFilter=THREE.LinearFilter;ht.needsUpdate=true;
 G.uHz.value=ht;G.uHzU.value=skyU;G.uFog.value.set(...K.fog);G.uFogTint.value.setRGB(...K.tint);G.uFogSun.value.setRGB(...K.fogSun);G.uCloud.value.set(...K.cloud);
 const m=new THREE.ShaderMaterial({vertexShader:skyV,fragmentShader:skyF.replace('texture2DGradEXT','textureGrad'),depthTest:false,depthWrite:false,uniforms:{sky:{value:t},uHz:G.uHz,uHzU:G.uHzU,uTan:gfx.uTan,uRot:gfx.uRot,uSkyU:{value:skyU},uSunI:{value:K.disc},uSunC:{value:new THREE.Color(...K.sun)},uSkyK:{value:K.skyK},uLow:{value:K.low},uSunDir:G.uSunDir,uFogTint:G.uFogTint,uFogSun:G.uFogSun,uMax:{value:new THREE.Vector2()}}});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=-1000;
 G.uSunCol.value.setRGB(...K.sun).multiplyScalar(K.sunI);
 return{K,mesh,env:rt.texture,tex:t,skyU,dispose(){t.dispose();rt.dispose();ht.dispose();m.dispose();g.dispose()}}}
// ---------------------------------------------------------------- sun with three cascades
const CAS=[[6.5,2.2,2048],[34,22,2048],[165,115,2048]];
export class Sun{
 constructor(scene){this.l=CAS.map(([r,f,s],i)=>{const l=new THREE.DirectionalLight(0xffffff,i?0:1);l.castShadow=true;const c=l.shadow.camera;c.left=c.bottom=-r;c.right=c.top=r;c.near=1;c.far=i===2?1600:700;l.shadow.mapSize.set(s,s);l.shadow.bias=[-.00006,-.0002,-.0009][i];l.shadow.normalBias=[.012,.06,.62][i];l.shadow.radius=[1.8,1.5,1.3][i];l.shadow.autoUpdate=false;l.shadow.needsUpdate=true;c.userData.cas=i;l.userData.cas=i;scene.add(l,l.target);return l});this.n=0;this.X=new THREE.Vector3();this.Y=new THREE.Vector3();this.c=new THREE.Vector3()}
 set(col){this.l[0].color.copy(col);this.l[0].intensity=1}
 update(focus,fwd,force){const d=G.uSunDir.value;this.X.set(0,1,0).cross(d).normalize();this.Y.copy(d).cross(this.X).normalize();this.n++;
  this.l.forEach((l,i)=>{const due=force||i===0||(i===1&&this.n%3===0)||(i===2&&this.n%6===1);l.shadow.needsUpdate=!!due;if(!due)return;const[r,f,s]=CAS[i];const tx=2*r/s*(i===2?8:1);const c=this.c.copy(focus).addScaledVector(fwd,f);const a=Math.round(c.dot(this.X)/tx)*tx,b=Math.round(c.dot(this.Y)/tx)*tx,e=c.dot(d);
   l.target.position.set(0,0,0).addScaledVector(this.X,a).addScaledVector(this.Y,b).addScaledVector(d,e);l.position.copy(l.target.position).addScaledVector(d,i===2?900:350);l.updateMatrixWorld();l.target.updateMatrixWorld()})}
}
// ---------------------------------------------------------------- renderer + post
const FV='out vec2 vUv;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const HEAD='precision highp float;precision highp sampler2D;in vec2 vUv;out vec4 o;\n';
const DEP=/*glsl*/`${FISH}
uniform sampler2D tD;uniform vec2 uZ,uTan;uniform float uRev;float dist(vec2 uv){float v=textureLod(tD,uv,0.).r;float n=uRev>.5?v:2.*v-1.;return uZ.y/(n+uZ.x+(uRev>.5?1e-9:-1e-9));}`;
const IGN='float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}';
const mk=(f,u,o={})=>new THREE.RawShaderMaterial({glslVersion:THREE.GLSL3,vertexShader:FV,fragmentShader:HEAD+f,uniforms:u,depthTest:false,depthWrite:false,...o});
export class Gfx{
 constructor(canvas){patchChunks();const r=this.r=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',reversedDepthBuffer:true,stencil:false,alpha:false,depth:false});
  r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFShadowMap;r.toneMapping=THREE.NoToneMapping;r.outputColorSpace=THREE.LinearSRGBColorSpace;r.info.autoReset=false;this.rev=r.capabilities.reversedDepthBuffer?1:0;
  this.cam=new THREE.PerspectiveCamera(100,1,.06,9000);this.uTan={value:new THREE.Vector2(1,1)};this.uRot={value:new THREE.Matrix3()};G.uNoise.value=noiseTex();
  this.scale=1;this.maxPx=8.4e6;this.q={ao:1,mb:1,bloom:1};this.fs=new THREE.Mesh(new THREE.BufferGeometry());this.fs.geometry.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(9),3));this.fs.frustumCulled=false;this.fsS=new THREE.Scene();this.fsS.add(this.fs);this.fsC=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const H={type:THREE.HalfFloatType,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};this.H=H;
  this.main=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:4,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthTexture:new THREE.DepthTexture(4,4,THREE.FloatType)});
  this.ao=new THREE.WebGLRenderTarget(4,4,{...H,type:THREE.UnsignedByteType});this.ao2=this.ao.clone();this.mbT=new THREE.WebGLRenderTarget(4,4,H);this.bl=[0,1,2,3,4,5].map(()=>new THREE.WebGLRenderTarget(4,4,H));this.bu=[0,1,2,3,4].map(()=>new THREE.WebGLRenderTarget(4,4,H));
  this.ex=[0,1].map(()=>new THREE.WebGLRenderTarget(1,1,{...H,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter}));this.exi=0;
  const Z=this.uZ={value:new THREE.Vector2()},Rv={value:this.rev},T=this.uTan,D={value:this.main.depthTexture},tx=()=>({value:null}),v2=()=>({value:new THREE.Vector2()});this.px=v2();
  this.M={
   ao:mk(DEP+IGN+/*glsl*/`uniform vec2 uPx;uniform float uK;vec2 tz;vec3 P(vec2 uv){vec2 c=(floor(uv*tz)+.5)/tz;return fishDir(c*2.-1.,uTan)*min(dist(c),4000.);}
void main(){tz=vec2(textureSize(tD,0));vec2 e=uPx,v0=vUv+.25*e;float d0=dist(v0);if(d0>300.){o=vec4(1.);return;}vec3 p=P(v0);vec3 pr=P(v0+vec2(e.x,0.)),pl=P(v0-vec2(e.x,0.)),pu=P(v0+vec2(0.,e.y)),pd=P(v0-vec2(0.,e.y));
 vec3 dx=abs(pr.z-p.z)<abs(p.z-pl.z)?pr-p:p-pl,dy=abs(pu.z-p.z)<abs(p.z-pd.z)?pu-p:p-pd;vec3 n=normalize(cross(dx,dy));
 float R=mix(.35,2.2,clamp(d0/14.,0.,1.));float rp=clamp(R/d0*.42,3.*e.y,.16);float a0=ign(gl_FragCoord.xy)*6.2832,occ=0.,W=0.;
 for(int i=0;i<12;i++){float f=(float(i)+.5+ign(gl_FragCoord.yx+7.))/13.;float a=a0+float(i)*2.39996;vec2 q=v0+vec2(cos(a)*uTan.y/uTan.x,sin(a))*rp*f*f;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)continue;vec3 v=P(q)-p;float l=length(v);float c=max(dot(v/max(l,1e-4),n)-.12,0.);occ+=c*smoothstep(R*1.6,R*.2,l);W+=1.;}
 occ=1.-clamp(occ/max(W,1.)*uK,0.,.92);o=vec4(mix(occ,1.,smoothstep(120.,300.,d0)),clamp(d0/60.,0.,1.),0.,1.);}`,{tD:D,uZ:Z,uTan:T,uRev:Rv,uPx:v2(),uK:{value:2.1}}),
   aob:mk(DEP+/*glsl*/`uniform sampler2D tA;uniform vec2 uPx;void main(){float d0=dist(vUv),s=0.,w=0.;for(int y=-2;y<=1;y++)for(int x=-2;x<=1;x++){vec2 q=vUv+(vec2(x,y)+.5)*uPx;float d=dist(q);float k=exp(-abs(d-d0)/(d0*.03+.02));s+=textureLod(tA,q,0.).r*k;w+=k;}o=vec4(w>0.?s/w:1.);}`,{tD:D,uZ:Z,uTan:T,uRev:Rv,tA:tx(),uPx:v2()}),
   mb:mk(DEP+IGN+/*glsl*/`uniform sampler2D tC,tA;uniform mat4 uPrev,uBikeM;uniform mat3 uRotM;uniform vec2 uPx,uT0;uniform float uSh,uAo,uF;uniform vec3 uAxF,uAxR,uAxD;uniform vec2 uWh;
vec3 rad(vec3 c){return min(c,vec3(24.));}
void main(){vec4 c0=textureLod(tC,vUv,0.);float d=min(dist(vUv),6000.);vec3 vp=fishDir(vUv*2.-1.,uTan)*d;vec3 pv;float m=c0.a;
 if(m<1.5)pv=(uPrev*vec4(vp,1.)).xyz;else{pv=(uBikeM*vec4(vp,1.)).xyz;if(m>2.5){bool f=m<3.5;vec3 r=vp-(f?uAxF:uAxR);pv-=cross(uAxD,r)*(f?uWh.x:uWh.y);}}
 vec2 vel=(vUv-fishUV(pv,uT0))*uSh;float l=length(vel*vec2(uTan.x/uTan.y,1.));float mx=.13;if(l>mx)vel*=mx/l;
 float ao=mix(1.,textureLod(tA,vUv,0.).r,uAo);vec3 s=rad(c0.rgb)*ao;float w=1.;
 if(l>uPx.y*.7){float j=ign(gl_FragCoord.xy+uF*5.588)-.5;bool bk=m>=1.5;for(int i=0;i<13;i++){float t=(float(i)+j+.5)/13.-.5;vec2 q=clamp(vUv+vel*t,vec2(.001),vec2(.999));vec4 c=textureLod(tC,q,0.);bool b2=c.a>=1.5;if(bk!=b2)continue;float a2=mix(1.,textureLod(tA,q,0.).r,uAo);s+=rad(c.rgb)*a2;w+=1.;}}
 o=vec4(s/w,1.);}`,{tD:D,uZ:Z,uTan:T,uT0:v2(),uRev:Rv,tC:{value:this.main.texture},tA:tx(),uPrev:{value:new THREE.Matrix4()},uBikeM:{value:new THREE.Matrix4()},uRotM:{value:new THREE.Matrix3()},uPx:this.px,uSh:{value:1},uAo:{value:1},uF:{value:0},uAxF:{value:new THREE.Vector3()},uAxR:{value:new THREE.Vector3()},uAxD:{value:new THREE.Vector3(1,0,0)},uWh:v2()}),
   dn:mk(/*glsl*/`uniform sampler2D t;uniform vec2 uPx;uniform float uFirst;vec3 S(vec2 d){return min(textureLod(t,vUv+d*uPx,0.).rgb,vec3(40.));}float L(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
void main(){vec3 a=S(vec2(-2,-2)),b=S(vec2(0,-2)),c=S(vec2(2,-2)),d=S(vec2(-2,0)),e=S(vec2(0)),f=S(vec2(2,0)),g=S(vec2(-2,2)),h=S(vec2(0,2)),i=S(vec2(2,2)),j=S(vec2(-1,-1)),k=S(vec2(1,-1)),l=S(vec2(-1,1)),m=S(vec2(1,1));
 if(uFirst>.5){vec3 q0=(j+k+l+m)*.25,q1=(a+b+d+e)*.25,q2=(b+c+e+f)*.25,q3=(d+e+g+h)*.25,q4=(e+f+h+i)*.25;float w0=.5/(1.+L(q0)),w1=.125/(1.+L(q1)),w2=.125/(1.+L(q2)),w3=.125/(1.+L(q3)),w4=.125/(1.+L(q4));o=vec4((q0*w0+q1*w1+q2*w2+q3*w3+q4*w4)/(w0+w1+w2+w3+w4),1.);}
 else o=vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1.);}`,{t:tx(),uPx:v2(),uFirst:{value:0}}),
   up:mk(/*glsl*/`uniform sampler2D t,t2;uniform vec2 uPx;uniform float uK;vec3 S(float x,float y){return textureLod(t,vUv+vec2(x,y)*uPx,0.).rgb;}void main(){vec3 s=S(0.,0.)*4.+(S(-1.,0.)+S(1.,0.)+S(0.,-1.)+S(0.,1.))*2.+S(-1.,-1.)+S(1.,-1.)+S(-1.,1.)+S(1.,1.);o=vec4(mix(textureLod(t2,vUv,0.).rgb,s/16.,uK),1.);}`,{t:tx(),t2:tx(),uPx:v2(),uK:{value:.6}}),
   ex:mk(/*glsl*/`uniform sampler2D t,tP;uniform float uDt,uReset;uniform vec2 uLim;void main(){float s=0.,w=0.;for(int y=0;y<8;y++)for(int x=0;x<12;x++){vec2 u=(vec2(x,y)+.5)/vec2(12.,8.);float k=1.-.6*length(u-.5);s+=log(max(dot(textureLod(t,u,0.).rgb,vec3(.2126,.7152,.0722)),1e-3))*k;w+=k;}float L=exp(s/w);float e=clamp(.20/L,uLim.x,uLim.y);float p=textureLod(tP,vec2(.5),0.).r;o=vec4(uReset>.5||!(p>0.)?e:mix(p,e,1.-exp(-uDt*(e<p?2.6:1.5))));}`,{t:tx(),tP:tx(),uDt:{value:.016},uReset:{value:1},uLim:{value:new THREE.Vector2(.5,2)}}),
   fin:mk(IGN+/*glsl*/`uniform sampler2D t,tB,tE;uniform vec2 uPx,uAsp;uniform float uExp,uT,uDrop,uFade,uSat,uCon,uCa,uVig,uHurt,uSharp;uniform vec3 uTint,uLift;uniform vec4 uGrade;
vec3 agx(vec3 v){const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);v=A*v;v=clamp((log2(max(v,1e-10))+12.47393)/(4.026069+12.47393),0.,1.);vec3 x=v,x2=x*x,x4=x2*x2;v=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
 vec3 lw=vec3(.2126,.7152,.0722);float l=dot(v,lw);v=pow(max(v*1.0,0.),vec3(uCon));l=dot(v,lw);v=l+uSat*(v-l);const mat3 B=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);v=B*v;return clamp(v,0.,1.);}
vec3 g(vec2 u){return min(textureLod(t,u,0.).rgb,vec3(24.));}
vec3 dh(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
// water beads on the lens: each one is a small inverted picture of the scene
vec2 drops(vec2 u){vec2 o=vec2(0.);for(int k=0;k<3;k++){float s=k==0?7.:k==1?13.:26.;vec2 p=u*uAsp/max(uAsp.x,uAsp.y)*2.*s;float cx=floor(p.x);p.y+=(1.-uDrop)*(1.-uDrop)*(k==0?7.:3.)*dh(vec2(cx,float(k)+3.)).x;vec2 id=floor(p);vec3 h=dh(id+float(k)*17.);if(h.z>uDrop*(k==2?.8:.62))continue;vec2 f=fract(p)-.5-(h.xy-.5)*.5;f.x+=.05*sin(f.y*9.+h.x*6.);float r=(.10+.17*h.y)*smoothstep(0.,.25,uDrop-h.z*.6);float d=length(f*vec2(1.,.86));float m=smoothstep(r,r*.72,d);o-=f/s*m*(2.6+1.8*h.x)*(.55+.45*smoothstep(0.,r,d));}return o;}
void main(){vec2 c=vUv-.5;float r2=dot(c*uAsp,c*uAsp);vec2 off=c*r2*uCa;vec2 U=vUv;float dl=0.;if(uDrop>.004){vec2 q=drops(vUv);U=clamp(vUv+q,.002,.998);dl=length(q);}vec3 col;vec3 m=g(U);col.g=m.g;col.r=g(U-off).r;col.b=g(U+off).b;if(dl>0.){col*=1.-min(.32,dl*2.4);m=col;}
 vec3 nb=(g(U+vec2(uPx.x,0.))+g(U-vec2(uPx.x,0.))+g(U+vec2(0.,uPx.y))+g(U-vec2(0.,uPx.y)))*.25;vec3 sh=(m-nb)/(1.+max(max(m.r,m.g),m.b)+max(max(nb.r,nb.g),nb.b));col=max(col*(1.+clamp(dot(sh,vec3(.3333))*uSharp*4.,-.35,.35)),0.);
 vec3 b=textureLod(tB,vUv,0.).rgb;col=mix(col,b,.055)+max(b-1.2,0.)*.03;float e=textureLod(tE,vec2(.5),0.).r*uExp;col*=e*uTint;
 float vg=1.-uVig*smoothstep(.12,.72,r2);col*=vg;col=agx(col);
 // camera curve: black point, white point with a soft shoulder, S contrast
 col=max((col-uGrade.x)/uGrade.y,0.);col=mix(col,.72+.28*(1.-exp(-(col-.72)/.28)),step(.72,col));col=mix(col,col*col*(3.-2.*col),uGrade.z);col=max(mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,uGrade.w),0.);col+=uLift*(1.-col);
 float gn=ign(gl_FragCoord.xy+mod(uT*60.,64.)*5.588)+ign(gl_FragCoord.yx*1.3+mod(uT*60.,64.)*3.17)-1.;float lu=dot(col,vec3(.33));col+=gn*(.020*(1.-lu)+.006);
 if(uHurt>0.){float q=smoothstep(.05,.6,r2+uHurt*.25);col=mix(col,vec3(dot(col,vec3(.3,.6,.1)))*(1.-q*.7),uHurt*.8);}
 o=vec4(max(col*uFade,0.),1.);}`,{t:tx(),tB:tx(),tE:tx(),uPx:this.px,uAsp:v2(),uExp:{value:1},uT:G.uT,uDrop:{value:0},uFade:{value:1},uSat:{value:1.20},uCon:{value:1.26},uCa:{value:.0042},uVig:{value:.42},uHurt:{value:0},uSharp:{value:.8},uTint:{value:new THREE.Color(1,1,1)},uLift:{value:new THREE.Color(0,0,0)},uGrade:{value:new THREE.Vector4(.055,.72,.4,.95)}})};
  this.prevV=new THREE.Matrix4();this.prevB=new THREE.Matrix4();this.bikeW=new THREE.Matrix4();this.first=true;this.reset=1;this.m4=new THREE.Matrix4();this.m5=new THREE.Matrix4()}
 // lens: corner angle in degrees
 lens(corner,near=.06){this.corner=corner;const L=Math.tan(corner*Math.PI/180),a=this.cam.aspect;this.cam.near=near;this.cam.fov=2*Math.atan(L/Math.hypot(1,a))*180/Math.PI;this.cam.updateProjectionMatrix();const P=this.cam.projectionMatrix.elements;this.uTan.value.set(1/P[0],1/P[5]);this.uZ.value.set(P[10],P[14])}
 size(w,h,dpr){const k=Math.min(dpr,Math.sqrt(this.maxPx/(w*h)));this.cw=w;this.ch=h;const W=Math.max(2,Math.round(w*k)),H=Math.max(2,Math.round(h*k));this.r.setPixelRatio(1);this.r.setSize(W,H,false);this.W=W;this.H_=H;this.applyScale()}
 applyScale(){const w=Math.round(this.W*this.scale/2)*2,h=Math.round(this.H_*this.scale/2)*2;if(this.w===w&&this.h===h)return;this.w=w;this.h=h;this.main.setSize(w,h);this.mbT.setSize(w,h);const a=w>>1,b=h>>1;this.ao.setSize(a,b);this.ao2.setSize(a,b);this.bl.forEach((t,i)=>t.setSize(Math.max(2,w>>(i+1)),Math.max(2,h>>(i+1))));this.bu.forEach((t,i)=>t.setSize(Math.max(2,w>>(i+1)),Math.max(2,h>>(i+1))));this.px.value.set(1/w,1/h);this.cam.aspect=w/h;this.lens(this.corner||68);this.M.fin.uniforms.uAsp.value.set(w/h/1.777*1.777/1.4,1/1.4*1.0)}
 pass(m,t){this.fs.material=m;this.r.setRenderTarget(t);this.r.render(this.fsS,this.fsC)}
 render(scene,dt,o={}){const r=this.r,c=this.cam;r.info.reset();c.updateMatrixWorld();this.uRot.value.setFromMatrix4(c.matrixWorld);G.uCam.value.copy(c.position);
  r.setRenderTarget(this.main);r.shadowMap.autoUpdate=true;r.autoClear=true;r.setClearColor(0,0);r.render(scene,c);{const P=c.projectionMatrix.elements;this.uZ.value.set(P[10],P[14]);this.uTan.value.set(1/P[0],1/P[5])}r.shadowMap.autoUpdate=false;r.autoClear=false;
  const M=this.M;if(this.q.ao){M.ao.uniforms.uPx.value.set(2/this.w,2/this.h);this.pass(M.ao,this.ao);M.aob.uniforms.tA.value=this.ao.texture;M.aob.uniforms.uPx.value.set(2/this.w,2/this.h);this.pass(M.aob,this.ao2)}
  const u=M.mb.uniforms;u.tA.value=this.ao2.texture;u.uAo.value=this.q.ao?1:0;
  if(this.first||o.cut){this.prevV.copy(c.matrixWorldInverse);this.prevB.copy(this.bikeW);u.uT0.value.copy(this.uTan.value);this.first=false}
  u.uPrev.value.multiplyMatrices(this.prevV,c.matrixWorld);this.m4.copy(this.bikeW).invert().multiply(c.matrixWorld);u.uBikeM.value.multiplyMatrices(this.m5.multiplyMatrices(this.prevV,this.prevB),this.m4);u.uSh.value=this.q.mb?Math.min(1.6,(o.shutter??.0095)/Math.max(dt,.004)):0;u.uF.value=(u.uF.value+1)%64;
  if(o.wheels){u.uAxF.value.copy(o.wheels.f).applyMatrix4(c.matrixWorldInverse);u.uAxR.value.copy(o.wheels.r).applyMatrix4(c.matrixWorldInverse);u.uAxD.value.copy(o.wheels.d).transformDirection(c.matrixWorldInverse);u.uWh.value.set(o.wheels.wf*dt,o.wheels.wr*dt)}
  this.pass(M.mb,this.mbT);u.uT0.value.copy(this.uTan.value);this.prevV.copy(c.matrixWorldInverse);this.prevB.copy(this.bikeW);
  let src=this.mbT;for(let i=0;i<this.bl.length;i++){M.dn.uniforms.t.value=src.texture;M.dn.uniforms.uPx.value.set(1/src.width,1/src.height);M.dn.uniforms.uFirst.value=i?0:1;this.pass(M.dn,this.bl[i]);src=this.bl[i]}
  let lo=this.bl[5];for(let i=4;i>=0;i--){M.up.uniforms.t.value=lo.texture;M.up.uniforms.t2.value=this.bl[i].texture;M.up.uniforms.uPx.value.set(1/lo.width,1/lo.height);M.up.uniforms.uK.value=[.55,.6,.62,.62,.6][i];this.pass(M.up,this.bu[i]);lo=this.bu[i]}
  M.ex.uniforms.t.value=this.bl[4].texture;M.ex.uniforms.tP.value=this.ex[this.exi].texture;M.ex.uniforms.uDt.value=dt;M.ex.uniforms.uReset.value=this.reset;this.reset=0;this.exi^=1;this.pass(M.ex,this.ex[this.exi]);
  const f=M.fin.uniforms;f.t.value=this.mbT.texture;f.tB.value=this.bu[0].texture;f.tE.value=this.ex[this.exi].texture;this.pass(M.fin,null)}
}
