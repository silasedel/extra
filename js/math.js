export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x, lerp=(a,b,t)=>a+(b-a)*t, sat=x=>x<0?0:x>1?1:x;
export const sstep=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)}, D2R=Math.PI/180, R2D=180/Math.PI, TAU=Math.PI*2;
export const damp=(a,b,k,dt)=>b+(a-b)*Math.exp(-k*dt);
export const wrap=a=>{a=(a+Math.PI)%TAU;return a<0?a+Math.PI:a-Math.PI};
export const smax=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.max(a,b)+h*h*k*.25}, smin=(a,b,k)=>-smax(-a,-b,k);
export function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}}
const P=new Uint8Array(512),GX=new Float32Array(256),GY=new Float32Array(256);
{const r=rng(1234);const p=[...Array(256).keys()];for(let i=255;i>0;i--){const j=(r()*(i+1))|0;[p[i],p[j]]=[p[j],p[i]]}for(let i=0;i<512;i++)P[i]=p[i&255];for(let i=0;i<256;i++){const a=r()*TAU;GX[i]=Math.cos(a);GY[i]=Math.sin(a)}}
// gradient noise, about -0.7..0.7 scaled to ~-1..1
export function noise(x,y){const xi=Math.floor(x),yi=Math.floor(y),fx=x-xi,fy=y-yi,X=xi&255,Y=yi&255;
 const u=fx*fx*fx*(fx*(fx*6-15)+10),v=fy*fy*fy*(fy*(fy*6-15)+10);
 const a=P[P[X]+Y],b=P[P[X+1]+Y],c=P[P[X]+Y+1],d=P[P[X+1]+Y+1];
 const n0=GX[a]*fx+GY[a]*fy,n1=GX[b]*(fx-1)+GY[b]*fy,n2=GX[c]*fx+GY[c]*(fy-1),n3=GX[d]*(fx-1)+GY[d]*(fy-1);
 return(n0+(n1-n0)*u+((n2+(n3-n2)*u)-(n0+(n1-n0)*u))*v)*1.5}
export function fbm(x,y,o=4,l=2.03,g=.5){let s=0,a=1,n=0;for(let i=0;i<o;i++){s+=a*noise(x,y);n+=a;a*=g;const t=x*l*.8-y*l*.6+17.3;y=x*l*.6+y*l*.8-9.1;x=t}return s/n}
export function ridge(x,y,o=4){let s=0,a=1,n=0;for(let i=0;i<o;i++){const v=1-Math.abs(noise(x,y));s+=a*v*v;n+=a;a*=.5;const t=x*1.64-y*1.23+7.7;y=x*1.23+y*1.64+3.1;x=t}return s/n}
export const hash2=(x,y)=>{const h=Math.sin(x*127.1+y*311.7)*43758.5453;return h-Math.floor(h)};
// small vec3 / quat helpers on plain arrays
export const V={add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul:(a,k)=>[a[0]*k,a[1]*k,a[2]*k],
 dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len:a=>Math.hypot(a[0],a[1],a[2]),
 norm:a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l]},mad:(a,b,k)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]};
export const Q={mul:(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]],
 ax:(x,y,z,a)=>{const s=Math.sin(a/2);return[x*s,y*s,z*s,Math.cos(a/2)]},conj:q=>[-q[0],-q[1],-q[2],q[3]],
 rot:(q,v)=>{const[x,y,z,w]=q,tx=2*(y*v[2]-z*v[1]),ty=2*(z*v[0]-x*v[2]),tz=2*(x*v[1]-y*v[0]);return[v[0]+w*tx+y*tz-z*ty,v[1]+w*ty+z*tx-x*tz,v[2]+w*tz+x*ty-y*tx]},
 norm:q=>{const l=Math.hypot(...q)||1;return q.map(v=>v/l)}};
