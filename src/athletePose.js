// Moves the players. Function body: (T, motion, rig) => {pose(state, out), hand, lift}. state: see HOOK.md.
// A pose is 77 numbers: pelvis position and turn, 12 upper body turns, then per leg ankle position, foot turn, knee direction and toe bend.
const SIZE=77,LEG=[55,66],HAND=7,EYES=4,TAU=Math.PI*2
const clips={}
for(const [k,c] of Object.entries(motion.clips)){const a=new Int16Array(Uint8Array.from(atob(c.d),x=>x.charCodeAt(0)).buffer);clips[k]={...c,d:Float32Array.from(a,x=>x/motion.k)}}
const QUAT=[];for(let i=0;i<13;i++)QUAT.push(3+4*i)
QUAT.push(58,69)
const rest=rig.rest,parent=rig.parent,off=rest.map((r,i)=>parent[i]<0?r:r.map((v,j)=>v-rest[parent[i]][j]))
const clamp=(x,a,b)=>x<a?a:x>b?b:x,ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x)},mix=(a,b,t)=>a+(b-a)*t
const v3=new Float64Array(3)
function qmul(o,k,a,i,b,j){const x=a[i],y=a[i+1],z=a[i+2],w=a[i+3],X=b[j],Y=b[j+1],Z=b[j+2],W=b[j+3];o[k]=w*X+x*W+y*Z-z*Y;o[k+1]=w*Y-x*Z+y*W+z*X;o[k+2]=w*Z+x*Y-y*X+z*W;o[k+3]=w*W-x*X-y*Y-z*Z}
function turn(q,i,x,y,z){const a=q[i],b=q[i+1],c=q[i+2],d=q[i+3],t=2*(b*z-c*y),u=2*(c*x-a*z),v=2*(a*y-b*x);v3[0]=x+d*t+b*v-c*u;v3[1]=y+d*u+c*t-a*v;v3[2]=z+d*v+a*u-b*t}
function unitQ(q,i){const l=1/(Math.hypot(q[i],q[i+1],q[i+2],q[i+3])||1);q[i]*=l;q[i+1]*=l;q[i+2]*=l;q[i+3]*=l}
const e1=new Float64Array(4),e2=new Float64Array(4)
function euler(o,i,pitch,yaw,roll){const a=pitch/2,b=yaw/2,c=roll/2,sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b),sc=Math.sin(c),cc=Math.cos(c);o[i]=cb*sa*cc+sb*ca*sc;o[i+1]=sb*ca*cc-cb*sa*sc;o[i+2]=cb*ca*sc-sb*sa*cc;o[i+3]=cb*ca*cc+sb*sa*sc}
// Extra turn of a joint, in its parent's frame or in its own
const before=(P,i,p,y,r)=>{euler(e1,0,p,y,r);qmul(e2,0,e1,0,P,i);P[i]=e2[0];P[i+1]=e2[1];P[i+2]=e2[2];P[i+3]=e2[3]}
const after=(P,i,p,y,r)=>{euler(e1,0,p,y,r);qmul(e2,0,P,i,e1,0);P[i]=e2[0];P[i+1]=e2[1];P[i+2]=e2[2];P[i+3]=e2[3]}

// ---- blending
function add(P,c,f,w,loop){ // P += w * clip(frame)
 if(w<=0)return
 let i=Math.floor(f),t=f-i,j
 if(loop){i=(i%c.n+c.n)%c.n;j=(i+1)%c.n}else{if(i<0){i=0;t=0}if(i>=c.n-1){i=c.n-1;t=0}j=Math.min(c.n-1,i+1)}
 const d=c.d,a=i*SIZE,b=j*SIZE;let q=0
 for(let k=0;k<SIZE;){
  if(k===QUAT[q]){q++;const s=d[a+k]*d[b+k]+d[a+k+1]*d[b+k+1]+d[a+k+2]*d[b+k+2]+d[a+k+3]*d[b+k+3]<0?-1:1
   e1[0]=d[a+k]+(s*d[b+k]-d[a+k])*t;e1[1]=d[a+k+1]+(s*d[b+k+1]-d[a+k+1])*t;e1[2]=d[a+k+2]+(s*d[b+k+2]-d[a+k+2])*t;e1[3]=d[a+k+3]+(s*d[b+k+3]-d[a+k+3])*t
   const g=P[k]*e1[0]+P[k+1]*e1[1]+P[k+2]*e1[2]+P[k+3]*e1[3]<0?-w:w
   P[k]+=g*e1[0];P[k+1]+=g*e1[1];P[k+2]+=g*e1[2];P[k+3]+=g*e1[3];k+=4
  }else{P[k]+=w*(d[a+k]+(d[b+k]-d[a+k])*t);k++}
 }
}
const settle=P=>{for(const q of QUAT)unitQ(P,q)}
function blend(P,A,w){ // P = mix(P, A, w)
 let q=0
 for(let k=0;k<SIZE;){
  if(k===QUAT[q]){q++;const g=P[k]*A[k]+P[k+1]*A[k+1]+P[k+2]*A[k+2]+P[k+3]*A[k+3]<0?-w:w;for(let j=0;j<4;j++)P[k+j]=P[k+j]*(1-w)+g*A[k+j];unitQ(P,k);k+=4}
  else{P[k]+=(A[k]-P[k])*w;k++}
 }
}
const swapBuffer=new Float64Array(SIZE)
function mirror(P){
 const M=swapBuffer;M.set(P)
 const quat=(a,b)=>{P[a]=M[b];P[a+1]=-M[b+1];P[a+2]=-M[b+2];P[a+3]=M[b+3]},pos=(a,b)=>{P[a]=-M[b];P[a+1]=M[b+1];P[a+2]=M[b+2]}
 pos(0,0);for(let k=0;k<5;k++)quat(3+4*k,3+4*k)
 for(let k=0;k<4;k++){quat(23+4*k,39+4*k);quat(39+4*k,23+4*k)}
 for(let l=0;l<2;l++){const a=LEG[l],b=LEG[1-l];pos(a,b);quat(a+3,b+3);pos(a+7,b+7);P[a+10]=M[b+10]}
}

// ---- pose to bone matrices
const G=new Float64Array(84),W=new Float64Array(63),UPPER=[1,2,3,4,5,6,7,8,13,14,15,16],SOLE=[[.005,-.074,-.052],[.014,-.074,.145],[.004,-.074,.196]]
const yawQ=new Float64Array(4),basis=new Float64Array(9)
function fromBasis(o,k,a,b){ // rotation taking rest direction a (unit) with +x beside it to direction basis[0..2], hinge basis[3..5]
 const d0=basis[0],d1=basis[1],d2=basis[2],n0=basis[3],n1=basis[4],n2=basis[5],c0=d1*n2-d2*n1,c1=d2*n0-d0*n2,c2=d0*n1-d1*n0
 const [ax,ay,az,bx,by,bz,cx,cy,cz]=a
 const m00=d0*ax+n0*bx+c0*cx,m01=d0*ay+n0*by+c0*cy,m02=d0*az+n0*bz+c0*cz,m10=d1*ax+n1*bx+c1*cx,m11=d1*ay+n1*by+c1*cy,m12=d1*az+n1*bz+c1*cz,m20=d2*ax+n2*bx+c2*cx,m21=d2*ay+n2*by+c2*cy,m22=d2*az+n2*bz+c2*cz
 const tr=m00+m11+m22;let x,y,z,q
 if(tr>0){const s=Math.sqrt(tr+1)*2;q=s/4;x=(m21-m12)/s;y=(m02-m20)/s;z=(m10-m01)/s}
 else if(m00>m11&&m00>m22){const s=Math.sqrt(1+m00-m11-m22)*2;q=(m21-m12)/s;x=s/4;y=(m01+m10)/s;z=(m02+m20)/s}
 else if(m11>m22){const s=Math.sqrt(1+m11-m00-m22)*2;q=(m02-m20)/s;x=(m01+m10)/s;y=s/4;z=(m12+m21)/s}
 else{const s=Math.sqrt(1+m22-m00-m11)*2;q=(m10-m01)/s;x=(m02+m20)/s;y=(m12+m21)/s;z=s/4}
 o[k]=x;o[k+1]=y;o[k+2]=z;o[k+3]=q
}
// Rest frame of a limb bone after scaling: its direction, the hinge axis (+x made square to it) and their cross product
function restFrame(o,v,sx,sy){let x=v[0]*sx,y=v[1]*sy,z=v[2]*sx,l=Math.hypot(x,y,z);x/=l;y/=l;z/=l;const h=Math.sqrt(1-x*x),a=(1-x*x)/h,b=-x*y/h,c=-x*z/h;o[0]=x;o[1]=y;o[2]=z;o[3]=a;o[4]=b;o[5]=c;o[6]=y*c-z*b;o[7]=z*a-x*c;o[8]=x*b-y*a;return l}
const restF=new Float64Array(9)
function place(b,sx,sy){const p=parent[b],o=off[b];turn(G,p*4,o[0]*sx,o[1]*sy,o[2]*sx);W[b*3]=W[p*3]+v3[0];W[b*3+1]=W[p*3+1]+v3[1];W[b*3+2]=W[p*3+2]+v3[2]}
let lift=0
// Both wrists to a ball held in front of the body
const armRest=['L','R'].map((n,l)=>{const u=off[l?15:7],f=off[l?16:8],U=Math.hypot(...u),F=Math.hypot(...f),x=u[1]*f[2]-u[2]*f[1],y=u[2]*f[0]-u[0]*f[2],z=u[0]*f[1]-u[1]*f[0],h=Math.hypot(x,y,z),b=v=>{const d=v.map(c=>c/Math.hypot(...v)),k=[x/h,y/h,z/h];return[...d,...k,d[1]*k[2]-d[2]*k[1],d[2]*k[0]-d[0]*k[2],d[0]*k[1]-d[1]*k[0]]};return{U,F,u:b(u),f:b(f)}})
function reachFor(l,x,y,z,ex,ey,ez,sx,sy,w){
 const up=l?14:6,fo=up+1,ha=up+2;x=mix(W[ha*3],x,w);y=mix(W[ha*3+1],y,w);z=mix(W[ha*3+2],z,w)
 const a=armRest[l],A=a.U*sy,B=a.F*sy;let dx=x-W[up*3],dy=y-W[up*3+1],dz=z-W[up*3+2],D=Math.hypot(dx,dy,dz)||1e-6;dx/=D;dy/=D;dz/=D;D=clamp(D,.15,(A+B)*.99)
 let q=ex*dx+ey*dy+ez*dz;ex-=q*dx;ey-=q*dy;ez-=q*dz;q=Math.hypot(ex,ey,ez)||1;ex/=q;ey/=q;ez/=q
 const c=clamp((A*A+D*D-B*B)/(2*A*D),-1,1),n=Math.sqrt(1-c*c),ux=dx*c+ex*n,uy=dy*c+ey*n,uz=dz*c+ez*n
 basis[3]=ey*dz-ez*dy;basis[4]=ez*dx-ex*dz;basis[5]=ex*dy-ey*dx
 basis[0]=ux;basis[1]=uy;basis[2]=uz;fromBasis(G,up*4,a.u);place(fo,sx,sy)
 basis[0]=(dx*D-ux*A)/B;basis[1]=(dy*D-uy*A)/B;basis[2]=(dz*D-uz*A)/B;fromBasis(G,fo*4,a.f);place(ha,sx,sy)
 for(let k=0;k<4;k++)G[ha*4+k]=G[fo*4+k]
}
function solve(P,s,out,grounded){
 const sx=s.scaleXZ,sy=s.scaleY,angle=s.angle,cy=Math.cos(angle),sn=Math.sin(angle)
 yawQ[1]=Math.sin(angle/2);yawQ[3]=Math.cos(angle/2)
 // Planted feet decide how low the hips must be
 let drop=0
 for(let l=0;l<2;l++){
  const a=LEG[l],d=l?-1:1,hip=off[l?17:9],shin=off[l?18:10],foot=off[l?19:11],full=(Math.hypot(shin[0]*sx,shin[1]*sy,shin[2]*sx)+Math.hypot(foot[0]*sx,foot[1]*sy,foot[2]*sx))*.996
  let low=9;for(let k=0;k<3;k++){const o=SOLE[k];turn(P,a+3,o[0]*d*sx,o[1]*sy,o[2]*sx);low=Math.min(low,P[a+1]*sy+v3[1])}
  if(low<0){P[a+1]-=low/sy;low=0}
  if(!grounded)continue
  turn(P,3,hip[0]*sx,0,0);const hx=P[0]*sx+v3[0],hy=P[1]*sy+v3[1],hz=P[2]*sy+v3[2],dx=P[a]*sx-hx,dz=P[a+2]*sy-hz
  const need=hy-(P[a+1]*sy+Math.sqrt(Math.max(.05,full*full-dx*dx-dz*dz))),on=1-ease(low/.05)
  drop=Math.max(drop,need*on)
 }
 const px=P[0]*sx,pz=P[2]*sy
 W[0]=s.x+cy*px+sn*pz;W[1]=P[1]*sy-drop;W[2]=s.z-sn*px+cy*pz
 qmul(G,0,yawQ,0,P,3)
 for(let k=0;k<12;k++){const b=UPPER[k];qmul(G,b*4,G,parent[b]*4,P,7+4*k);place(b,sx,sy)}
 if(s.hold)for(let l=0;l<2;l++){const d=l?-1:1,side=s.ballR*.8+.03;reachFor(l,s.ballX+cy*d*side-sn*.05,s.ballY-.03,s.ballZ-sn*d*side-cy*.05,cy*d*.6-sn*.6,-1,-sn*d*.6-cy*.6,sx,sy,s.hold)}
 lift=9
 for(let l=0;l<2;l++){
  const a=LEG[l],th=l?17:9,sh=th+1,ft=th+2,to=th+3;place(th,sx,sy)
  const hx=W[th*3],hy=W[th*3+1],hz=W[th*3+2],fx=P[a]*sx,fz=P[a+2]*sy
  let ax=s.x+cy*fx+sn*fz-hx,ay=P[a+1]*sy-hy,az=s.z-sn*fx+cy*fz-hz
  const A=restFrame(restF,off[sh],sx,sy);let F=off[ft];const Bl=Math.hypot(F[0]*sx,F[1]*sy,F[2]*sx)
  let D=Math.hypot(ax,ay,az)||1e-6;const most=(A+Bl)*.998,least=.26*sy
  if(D<least&&Math.abs(ay)<least){const h=Math.hypot(ax,az),k=Math.sqrt(least*least-ay*ay);if(h>1e-4){ax*=k/h;az*=k/h}else{ax=-sn*k;az=-cy*k}D=least} // a folded leg moves its foot along the grass, not into it
  const D2=clamp(D,least,most);ax/=D;ay/=D;az/=D
  // Knee direction, made square to the line from hip to ankle
  const kx0=P[a+7],kz0=P[a+9];let kx=cy*kx0+sn*kz0,ky=P[a+8],kz=-sn*kx0+cy*kz0,q=kx*ax+ky*ay+kz*az;kx-=q*ax;ky-=q*ay;kz-=q*az;q=Math.hypot(kx,ky,kz)||1;kx/=q;ky/=q;kz/=q
  const c1=clamp((A*A+D2*D2-Bl*Bl)/(2*A*D2),-1,1),s1=Math.sqrt(1-c1*c1)
  const under=.055*sy-(hy+ay*c1*A),r=s1*A // a knee that would go into the grass turns up beside the leg
  if(ky*r<under){const vy=az*kx-ax*kz,R=Math.hypot(ky,vy)*r,f0=Math.atan2(vy,ky),w=Math.acos(clamp(under/(R||1e-6),-1,1)),f=f0>0?f0-w:f0+w,c=Math.cos(f),n=Math.sin(f),vx=ay*kz-az*ky,vz=ax*ky-ay*kx;kx=kx*c+vx*n;ky=ky*c+vy*n;kz=kz*c+vz*n}
  const tx=ax*c1+kx*s1,ty=ay*c1+ky*s1,tz=az*c1+kz*s1
  const nx=ky*az-kz*ay,ny=kz*ax-kx*az,nz=kx*ay-ky*ax // hinge: knee direction x leg direction, +x for a standing player
  basis[0]=tx;basis[1]=ty;basis[2]=tz;basis[3]=nx;basis[4]=ny;basis[5]=nz;fromBasis(G,th*4,restF)
  W[sh*3]=hx+tx*A;W[sh*3+1]=hy+ty*A;W[sh*3+2]=hz+tz*A
  basis[0]=(ax*D2-tx*A)/Bl;basis[1]=(ay*D2-ty*A)/Bl;basis[2]=(az*D2-tz*A)/Bl;restFrame(restF,F,sx,sy);fromBasis(G,sh*4,restF)
  W[ft*3]=hx+ax*D2;W[ft*3+1]=hy+ay*D2;W[ft*3+2]=hz+az*D2
  qmul(G,ft*4,yawQ,0,P,a+3);place(to,sx,sy);e1[0]=-Math.sin(P[a+10]/2);e1[1]=e1[2]=0;e1[3]=Math.cos(P[a+10]/2);qmul(G,to*4,G,ft*4,e1,0)
  for(let k=0;k<2;k++){const o=SOLE[k];turn(G,ft*4,o[0]*(l?-1:1)*sx,o[1]*sy,o[2]*sx);lift=Math.min(lift,W[ft*3+1]+v3[1])}
 }
 for(let b=0;b<21;b++){
  const i=b*4,x=G[i],y=G[i+1],z=G[i+2],q=G[i+3],o=b*16
  out[o]=(1-2*(y*y+z*z))*sx;out[o+1]=2*(x*y+z*q)*sx;out[o+2]=2*(x*z-y*q)*sx;out[o+3]=0
  out[o+4]=2*(x*y-z*q)*sy;out[o+5]=(1-2*(x*x+z*z))*sy;out[o+6]=2*(y*z+x*q)*sy;out[o+7]=0
  out[o+8]=2*(x*z+y*q)*sx;out[o+9]=2*(y*z-x*q)*sx;out[o+10]=(1-2*(x*x+y*y))*sx;out[o+11]=0
  out[o+12]=W[b*3];out[o+13]=W[b*3+1];out[o+14]=W[b*3+2];out[o+15]=1
 }
}

// ---- what each player is doing
const P=new Float64Array(SIZE),A=new Float64Array(SIZE),memory=[],kept=new Float64Array(11),swing=new Float64Array(11),running=new Float64Array(SIZE)
function reface(P,a){ // the same pose, seen from a heading that is a smaller
 const c=Math.cos(a),n=Math.sin(a);for(const k of [0,55,66,62,73]){const x=P[k],z=P[k+2];P[k]=c*x+n*z;P[k+2]=c*z-n*x}
 for(const k of [3,58,69])before(P,k,0,a,0)
}
const noise=(row,k)=>{const v=Math.sin(row*127.1+k*311.7)*43758.5453;return (v-Math.floor(v))*2-1}
const GAITS=[clips.walk,clips.jog,clips.run,clips.sprint],AT=[1.5,3.3,5.4,8.3]
const elbowAxis=armRest.map(a=>a.f.slice(3,6))
function armSet(P,l,out,bend){ // carry an arm wider, bend its elbow more
 before(P,3+4*(l?10:6),0,0,l?-out:out)
 const a=elbowAxis[l],n=Math.sin(bend/2),i=3+4*(l?11:7);e1[0]=a[0]*n;e1[1]=a[1]*n;e1[2]=a[2]*n;e1[3]=Math.cos(bend/2);qmul(e2,0,P,i,e1,0);for(let k=0;k<4;k++)P[i+k]=e2[k]
}
function clear(P){P.fill(0)}
let facing=0,goX=0,goZ=0,step=0,fast=0 // heading, travel, stride and speed, a little smoother than the game's
const WAIT=['idle0','hips','idle2','easy','idle1','idle3','idle2','hips','idle1','easy','idle3']
function moveBody(s,e,look){
 const row=s.row,t=s.t,idleW=1-ease(e/1.35),n1=noise(row,1),n2=noise(row,2),n3=noise(row,3)
 clear(P)
 if(idleW<1){
  const f=s.phase/TAU;let D=0
  for(let k=0;k<4;k++){const w=e<=AT[0]?+!k:e>=AT[3]?+(k===3):k&&e<=AT[k]&&e>AT[k-1]?ease((e-AT[k-1])/(AT[k]-AT[k-1])):k<3&&e>AT[k]&&e<AT[k+1]?1-ease((e-AT[k])/(AT[k+1]-AT[k])):0
   if(w>0){add(P,GAITS[k],f*GAITS[k].n,w,true);D+=w*GAITS[k].stride}}
  settle(P)
  // Steps as long as the ground covered, laid along the direction of travel
  const ratio=clamp(step/s.scaleY/D,.3,1.42),move=Math.hypot(goX,goZ),use=ease((move-.3)/.9),cy=Math.cos(facing),sn=Math.sin(facing)
  let dx=0,dz=1;if(use>0){dx=(goX*cy-goZ*sn)/move*use;dz=1-use+(goX*sn+goZ*cy)/move*use;const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l}
  let way=Math.atan2(dx,dz);if(Math.abs(way)>1.85)way-=Math.sign(way)*Math.PI
  const hips=clamp(way,-1.05,1.05)*ease((move-1.2)/3)*ease((Math.abs(way)-.12)/.5),side=Math.abs(dx)
  for(let l=0;l<2;l++){
   const a=LEG[l],d=l?-1:1,o=SOLE[1];turn(P,a+3,o[0]*d,o[1],o[2])
   const fz=v3[2],z=(P[a+2]+fz)*ratio,c=Math.cos(s.phase-(l?Math.PI:0)),touch=c>0?.055*s.carry*Math.pow(c,8):0,across=z*dx,lim=.14+.22*(1-side)+.36*ease((move-1.8)/2)
   P[a]+=Math.abs(across)>lim?Math.sign(across)*(lim+(1-Math.exp(-(Math.abs(across)-lim)*4))*.12):across
   P[a]+=d*side*.14*(1-ease((move-3)/3));P[a+2]=z*dz+touch-fz
  }
  if(hips){ // sideways: hips and feet turn towards the run, the chest stays with the play
   before(P,3,0,hips,0);before(P,7,0,-hips*.4,0);before(P,11,0,-hips*.4,0)
   for(const a of LEG){before(P,a+3,0,hips,0);const x=P[a+7],z=P[a+9],c=Math.cos(hips),n=Math.sin(hips);P[a+7]=c*x+n*z;P[a+9]=c*z-n*x}
  }
  const acc=clamp((Math.min(s.speed,9)-e)/2.6,-1,1),near=s.carry
  P[1]-=.022*near+.03*Math.abs(acc)*Math.min(1,e/3);before(P,3,.15*acc+.03*near,0,0);P[2]+=.09*acc+.01*near;before(P,7,.07*near+.02*n1,0,0)
  const tilt=-.30*s.bank*ease(e/6);before(P,3,0,0,tilt);P[0]-=Math.sin(tilt)*.62
  if(s.keeper&&s.guard>0){clear(A);add(A,clips.set,s.t*12,1,true);settle(A);for(let k=55;k<SIZE;k++)A[k]=P[k];blend(P,A,.85*ease(s.guard*2)*(1-ease((move-1.8)/2)))} // side steps in his ready stance
  for(let l=0;l<2;l++)armSet(P,l,.05+.05*(l?n2:n1)+.10*near+.13*Math.abs(s.bank),.10*n3)
  for(let l=0;l<2;l++)before(P,3+4*(l?10:6),.15*(1-ease((e-1.4)/2.5)),0,0)
 }
 if(idleW>0){
  clear(A)
  const guard=s.guard,far=Math.hypot(s.ballX-s.x,s.ballZ-s.z),ready=s.keeper?guard:s.referee?0:Math.max(s.owner?1:0,ease((17-far)/11)*(.45+.3*n2))*(s.calm?0:1),c=s.referee?clips.idle2:clips[WAIT[row%11]],speed=.85+.12*n1
  if(ready<1)add(A,c,(t*speed+row*2.37)*c.fps,1-ready,true)
  if(ready>0){const r=s.keeper?clips.set:clips.alert;add(A,r,(t*(1+.15*n3)+row*.61)*r.fps,ready,true)}
  settle(A);if(!s.keeper&&(row*5+(row>10))%3===1)mirror(A)
  before(A,7,.02*n3,0,0);for(let l=0;l<2;l++){armSet(A,l,.03*(l?n1:n2),(.06+.10*n3)*ready);before(A,3+4*(l?10:6),.17*(1-ready),0,0)}
  if(idleW<1){ // small steps instead of skating while he starts or stops
   for(const a of LEG){const gap=Math.hypot(P[a]-A[a],P[a+2]-A[a+2]);A[a+1]+=.16*Math.min(.6,gap)*Math.sin(Math.PI*idleW)}
   blend(P,A,idleW)
  }else P.set(A)
 }
 if(look)watch(s,.82,s.calm&&!s.keeper&&!s.referee&&row%11!==4&&row%11!==9?idleW:0)
}
const C1=new Float64Array(4),C2=new Float64Array(4),H1=new Float64Array(4),N1=new Float64Array(4),keepHead=new Float64Array(8)
function watch(s,w,away){ // eyes on the ball, within what a neck can do
 const dx=s.ballX-s.x,dz=s.ballZ-s.z,far=Math.hypot(dx,dz),by=Math.atan2(dx,dz)-facing,own=.5*Math.sin(s.t*(.23+.05*noise(s.row,4))+s.row*2.1),yaw=mix(1.12*Math.sin(by)*ease(far/1.3),own,away),down=Math.atan2(1.62*s.scaleY-s.ballY,Math.max(.35,far))
 const glance=s.carry*(.5+.5*Math.sin(s.phase*.31+s.row)),pitch=clamp(down*(Math.cos(by)>0?1:.4),-.6,mix(.34,.5,s.carry))*(1-.55*glance)*(1-away)-.04*away // before kick-off most look up the pitch, one or two at the ball
 before(P,7,0,yaw*.10,0);before(P,11,0,yaw*.14,0)
 qmul(C1,0,P,3,P,7);qmul(C2,0,C1,0,P,11);euler(H1,0,pitch,yaw,-.06*yaw)
 const g=C2[0]*H1[0]+C2[1]*H1[1]+C2[2]*H1[2]+C2[3]*H1[3]<0?-1:1;for(let k=0;k<4;k++)N1[k]=C2[k]*.55+g*H1[k]*.45
 unitQ(N1,0);for(let k=0;k<8;k++)keepHead[k]=P[15+k]
 C2[0]*=-1;C2[1]*=-1;C2[2]*=-1;qmul(P,15,C2,0,N1,0);N1[0]*=-1;N1[1]*=-1;N1[2]*=-1;qmul(P,19,N1,0,H1,0)
 for(let q=0;q<8;q+=4){const d=P[15+q]*keepHead[q]+P[16+q]*keepHead[q+1]+P[17+q]*keepHead[q+2]+P[18+q]*keepHead[q+3]<0?-1:1;for(let k=0;k<4;k++)P[15+q+k]=P[15+q+k]*w+d*keepHead[q+k]*(1-w);unitQ(P,15+q)}
}
function act(c,frame,w,flip){clear(A);add(A,c,frame,1,false);settle(A);if(flip)mirror(A);blend(P,A,w)}

const LOCO=0,KICK=1,SLIDE=2,DIVE=3,LEAP=4,BIKE=5,SPIN=6,JOY=7,THROW=8,CARD=9,HOLD=10
const INTO=[.2,.085,.16,.1,.1,.12,.12,.22,.12,.35,.2],OUT=[.2,.12,.42,.5,.2,.5,.4,.3,.25,.3,.2]
const quatAt=new Uint8Array(SIZE);for(const q of QUAT)quatAt[q]=1
function difference(o,a,b){for(let k=0;k<SIZE;){if(quatAt[k]){e1[0]=-b[k];e1[1]=-b[k+1];e1[2]=-b[k+2];e1[3]=b[k+3];qmul(e2,0,a,k,e1,0);const g=e2[3]<0?-1:1;for(let j=0;j<4;j++)o[k+j]=g*e2[j];k+=4}else{o[k]=a[k]-b[k];k++}}}
function offset(P,o,w){for(let k=0;k<SIZE;){if(quatAt[k]){e1[0]=o[k]*w;e1[1]=o[k+1]*w;e1[2]=o[k+2]*w;e1[3]=1-w+o[k+3]*w;unitQ(e1,0);qmul(e2,0,e1,0,P,k);for(let j=0;j<4;j++)P[k+j]=e2[j];k+=4}else{P[k]+=o[k]*w;k++}}}
function broken(a,b,dt){for(let k=0;k<SIZE;){if(quatAt[k]){if(Math.abs(a[k]*b[k]+a[k+1]*b[k+1]+a[k+2]*b[k+2]+a[k+3]*b[k+3])<Math.cos((.12+16*dt)/2))return true;k+=4}else{if((k<3||k>=55)&&Math.abs(a[k]-b[k])>(k<3?.03+3*dt:.06+13*dt))return true;k++}}return false}
const view={}
// The referee's card: its long side continues the fingers of the right hand, its face looks the way the referee does
const [palmX,palmY,palmZ]=armRest[1].f
function holdCard(out){
 const h=mover.hand,X=out[256]*palmX+out[260]*palmY+out[264]*palmZ,Y=out[257]*palmX+out[261]*palmY+out[265]*palmZ,Z=out[258]*palmX+out[262]*palmY+out[266]*palmZ,l=Math.hypot(X,Y,Z)
 const ux=X/l,uy=Y/l,uz=Z/l,d=ux*Math.sin(facing)+uz*Math.cos(facing);let zx=Math.sin(facing)-ux*d,zy=-uy*d,zz=Math.cos(facing)-uz*d;const n=Math.hypot(zx,zy,zz)||1;zx/=n;zy/=n;zz/=n
 h[0]=(uy*zz-uz*zy)*l;h[1]=(uz*zx-ux*zz)*l;h[2]=(ux*zy-uy*zx)*l;h[4]=X;h[5]=Y;h[6]=Z;h[8]=zx*l;h[9]=zy*l;h[10]=zz*l
 h[12]=out[268]+X*.21;h[13]=out[269]+Y*.21;h[14]=out[270]+Z*.21;h[15]=1
}
const mover={clips,solve,add,settle,SIZE,hand:new Float32Array(16),shift:[0,0],lift:0,pose(s,out){
 const m=memory[s.row]||(memory[s.row]={t:NaN,x:0,z:0,yaw:0,mode:0,target:new Float64Array(SIZE),shown:new Float64Array(SIZE),off:new Float64Array(SIZE),from:0,last:0,mx:0,mz:0,hold:0,kick:-1,step:0,fast:0,pace:0,kickSpeed:0,risen:-9,side:false,way:1})
 let mode=LOCO,grounded=true,up=0
 if(s.spin)mode=SPIN;else if(s.bike>0)mode=BIKE;else if(s.dive>0)mode=DIVE;else if(s.slide>0)mode=SLIDE;else if(s.air>=0)mode=LEAP
 else if(s.cheer)mode=JOY;else if(s.kick>=0)mode=KICK;else if(s.throwTime>0||s.throwIn)mode=THROW;else if(s.card)mode=CARD;else if(s.hold)mode=HOLD
 // Heading and travel follow the game within a few frames; the match can turn a runner about in one
 const dt=s.t-m.t,fresh=!(dt>=0&&dt<.2)||Math.hypot(s.x-m.x,s.z-m.z)>.8+18*dt
 const star=mode===JOY&&s.scorer,heading=star?0:s.angle // the scorer's clip holds its own turns; boots on the grass do not follow the game's sway
 if(star&&(fresh||m.mode!==JOY))m.way=Math.abs(s.x)>39?-s.x:s.room||s.x // run where there is room, but not into the net
 if(star&&!fresh&&m.mode!==JOY){reface(m.shown,m.yaw);m.yaw=0}
 if(fresh){m.risen=-9;m.yaw=heading;m.mx=s.mx;m.mz=s.mz;m.step=s.stride||1.6;m.fast=s.speed;m.pace=s.pace;m.hold=1}
 else if(dt>0){
  const quick=1-Math.exp(-dt*(mode===LOCO?18+14*s.carry:mode===KICK?30:45)),k=1-Math.exp(-dt*13),d=heading-m.yaw
  m.yaw+=Math.atan2(Math.sin(d),Math.cos(d))*quick;m.mx+=(s.mx-m.mx)*k;m.mz+=(s.mz-m.mz)*k;m.step+=((s.stride||1.6)-m.step)*k;m.fast+=(s.speed-m.fast)*k
 }
 facing=m.yaw;goX=m.mx;goZ=m.mz;step=m.step;fast=m.fast
 m.pace=s.cheer&&dt>=0&&!fresh?m.pace+(s.pace-m.pace)*(1-Math.exp(-dt*13)):s.pace;const e=clamp(m.pace,0,1)*9
 const again=mode===KICK&&(mode!==m.mode||s.kick<m.kick);if(fresh||again)m.kickSpeed=s.speed
 moveBody(s,e,mode!==BIKE&&mode!==SPIN&&mode!==DIVE)
 if(mode===KICK){
  const shot=s.windup>0||s.keeper,c=shot?clips.kick:clips.pass,at=s.windup||.046,f=s.kick<at?c.contact-(1-s.kick/at)*(s.windup?13:9):c.contact+(s.kick-at)*78,out=1-ease((s.kick-.2)/.12),w=ease(s.kick/(s.windup?at:shot?.13:.09))*out,early=ease(s.kick/(s.windup?at*.6:.055))*out // the kicking leg goes first, the rest arrives with the ball
  const l=s.foot>0?1:0,a=LEG[l],stay=shot?0:ease((m.kickSpeed-2.5)/3.5);for(let k=0;k<11;k++)kept[k]=P[a+k]
  const b=LEG[1-l];for(let k=0;k<11;k++)swing[k]=P[b+k]
  act(c,f,w,s.foot>0)
  for(let k=0;k<11;k++)P[b+k]=swing[k]+(A[b+k]*(k>2&&k<7&&swing[3]*A[b+3]+swing[4]*A[b+4]+swing[5]*A[b+5]+swing[6]*A[b+6]<0?-1:1)-swing[k])*early
  unitQ(P,b+3)
  if(stay)for(let k=0;k<11;k++)P[a+k]+=(kept[k]-P[a+k])*stay
  if(stay)unitQ(P,a+3)
 }else if(mode===SLIDE){const u=.55-s.slide;act(clips.slide,u*30,ease(u/.13),s.row%2===1);grounded=false}
 else if(mode===DIVE){const a=5*s.dive,f=s.landed?Math.min(1,a/1.45)+.45*ease(s.landed/.32):s.rising?a/1.45:a>1.5708?clamp((3-a)/1.43,0,1):1+(1-a/1.5708);m.side=s.lean<0;act(clips.dive,Math.min(f,s.rising&&!s.landed?1:2)*24,1,m.side);up=s.jump||0;grounded=false}
 else if(mode===LEAP){
  act(clips.leap,s.air*24,ease(s.air/.12),s.row%2===0);up=s.jump;grounded=false
  if(s.nod>0){const k=Math.sin(Math.PI*clamp(1-s.nod/.21,0,1));before(P,3,-.18*k,0,0);before(P,7,.34*k,0,0);before(P,11,.34*k,0,0);before(P,15,.16*k,0,0);before(P,19,.12*k,0,0);for(const a of LEG)P[a+2]+=.10*k}
 }else if(mode===BIKE){const u=.78-s.bike;act(clips.bike,u*50,ease(u/.12),false);grounded=false}
 else if(mode===SPIN){act(clips.spin,s.spin.t*30,ease(s.spin.t/.14),false);up=1.02*s.spin.air;grounded=up<.01}
 else if(mode===JOY){
  const t=3-s.cheerT,c=s.scorer?clips['goal'+s.row%4]:clips['joy'+s.row%3],legs=s.scorer?0:ease((fast-.3)/1.8);running.set(P)
  clear(A);add(A,c,(s.scorer?t:t+s.row*.37)*c.fps,1,!s.scorer);settle(A);if(s.scorer?m.way<0:s.row%2===1)mirror(A);P.set(A)
  if(legs){A.set(running);for(let k=11;k<55;k++)A[k]=P[k];blend(P,A,legs)} // still running up to the scorer: arms only
 }else if(mode===THROW){const c=s.keeper?clips.sling:clips.throw;act(c,s.throwIn?0:(.42-s.throwTime)*30,1,false)}
 else if(mode===CARD){clear(A);add(A,clips.card,s.t*clips.card.fps,1,true);settle(A);P.set(A)}
 else if(mode===LOCO&&!fresh){ // after a dive: from hand and knee back to his feet
  if(m.mode===DIVE)m.risen=s.t
  const u=(s.t-m.risen)/.6;if(u>=0&&u<1)act(clips.dive,(2+u)*24,(1-ease((u-.45)/.55))*(1-ease((fast-2.5)/2)),m.side)
 }
 mover.shift[0]=star?P[0]:0;mover.shift[1]=star?P[2]:0
 if(up){P[1]+=up;for(const a of LEG)P[a+1]+=up}
 // A change of action starts from the pose on screen and lets go of it over a moment
 if(fresh)m.last=0
 else if(dt>0&&(mode!==m.mode||again||mode===LOCO&&broken(P,m.target,dt))){
  difference(m.off,m.shown,P);m.from=s.t-dt
  m.last=mode===LOCO&&m.mode!==LOCO||mode===HOLD?OUT[m.mode]:mode===KICK&&s.windup&&m.mode===LOCO&&!m.last?0:INTO[mode]
 }
 const holding=mode===HOLD||mode===THROW&&s.throwIn;m.hold=holding?Math.min(1,(mode===m.mode||fresh?m.hold:0)+(dt>0&&!fresh?dt/.28:0)):0
 m.target.set(P)
 if(m.last){const k=(s.t-m.from)/m.last;if(k<1)offset(P,m.off,1-ease(k));else m.last=0}
 m.shown.set(P);m.t=s.t;m.x=s.x;m.z=s.z;m.kick=s.kick;m.mode=mode
 view.x=s.x;view.z=s.z;view.scaleXZ=s.scaleXZ;view.scaleY=s.scaleY;view.angle=facing;view.hold=ease(m.hold);view.ballX=s.ballX;view.ballY=s.ballY;view.ballZ=s.ballZ;view.ballR=s.ballR
 solve(P,view,out,grounded&&!m.last||grounded&&mode===LOCO&&m.last<.3)
 if(s.card)holdCard(out)
 mover.lift=lift
}}
return mover
