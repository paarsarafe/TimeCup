// Players and referee: skinned people in kits, drawn for all 23 at once.
// kitBake.py, skinBake.py and motionBake.py prepare the shapes, pictures and movement; the *Material.js files colour them.
const athlete=(()=>{
 if(!R.capabilities.isWebGL2)throw Error('3D players need WebGL 2') // the game then opens its 2D view
 const rig=RIG_DATA,sets=[KIT_DATA,SKIN_DATA],BONES=21,TRAITS=14,WIDTH=BONES*3+TRAITS,ROWS=23
 const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),floats=(a,k)=>Float32Array.from(a,x=>x/k)
 const data=new Float32Array(WIDTH*ROWS*4),pose=new T.DataTexture(data,WIDTH,ROWS,T.RGBAFormat,T.FloatType);pose.needsUpdate=true
 function geometry(p){
  const g=new T.BufferGeometry(),set=(n,a,k)=>g.setAttribute(n,new T.BufferAttribute(a,k))
  set('position',floats(new Int16Array(bytes(p.pos).buffer),16000),3);set('normal',floats(new Int8Array(bytes(p.nor).buffer),127),3)
  set('uv',floats(new Uint16Array(bytes(p.uv).buffer),65535),2);set('aBone',Float32Array.from(bytes(p.bone)),4);set('aWgt',floats(bytes(p.wgt),255),4)
  for(const [n,e] of Object.entries(p.extra||{}))set(n,floats(new Int16Array(bytes(e.d).buffer),e.k),e.n)
  g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(p.idx).buffer),1));return g
 }
 const HELP=`uniform highp sampler2D uPose;flat varying int vRow;varying vec3 vRest;varying vec2 vUvB;
vec4 trait(int i){return texelFetch(uPose,ivec2(${BONES*3}+i,vRow),0);}
`
 function skinned(mat,key,spec,row){ // row: a number for a shirt of one player, else read per instance
  const own=row!==undefined
  mat.customProgramCacheKey=()=>'athlete-'+key+own
  const base=mat.userData.compile
  mat.onBeforeCompile=(s,r)=>{
   base?.call(mat,s,r);s.uniforms.uPose={value:pose};if(own)s.uniforms.uRow={value:row}
   s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
${HELP}attribute vec4 aBone,aWgt;${own?'uniform':'attribute'} float ${own?'uRow':'aRow'};
mat4 boneOf(float b){int x=int(b+.5)*3;vec4 a=texelFetch(uPose,ivec2(x,vRow),0),c=texelFetch(uPose,ivec2(x+1,vRow),0),d=texelFetch(uPose,ivec2(x+2,vRow),0);return mat4(a.x,c.x,d.x,0.,a.y,c.y,d.y,0.,a.z,c.z,d.z,0.,a.w,c.w,d.w,1.);}
${spec.vertexHead||''}`)
    .replace('void main() {',`void main() {
 vRow=int(${own?'uRow':'aRow'}+.5);vRest=position;vUvB=uv;vec3 bodyP=position,bodyN=normal;
 ${spec.shape||''}
 vec4 bodyW=aWgt/dot(aWgt,vec4(1.));mat4 bodyM=boneOf(aBone.x)*bodyW.x+boneOf(aBone.y)*bodyW.y+boneOf(aBone.z)*bodyW.z+boneOf(aBone.w)*bodyW.w;`)
    .replace('#include <beginnormal_vertex>','vec3 objectNormal=mat3(bodyM)*bodyN;')
    .replace('#include <begin_vertex>','vec3 transformed=(bodyM*vec4(bodyP,1.)).xyz;')
   s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
${HELP}
float hash3(vec3 p){p=fract(p*.3183099+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
${key.endsWith('depth')?'':`vec3 perturb(vec3 n,vec3 m,vec2 uv){vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 s0=dFdx(uv),s1=dFdy(uv);vec3 a=cross(q1,n),b=cross(n,q0),t=a*s0.x+b*s1.x,u=a*s0.y+b*s1.y;float d=max(dot(t,t),dot(u,u));return d<1e-20?n:normalize((t*m.x+u*m.y)*inversesqrt(d)*(gl_FrontFacing?1.:-1.)+n*m.z);}`}
${spec.fragmentHead||''}`)
    .replace('#include <color_fragment>','#include <color_fragment>\n'+(spec.paint||''))
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+(spec.rough||''))
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+(spec.normal||''))
    .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n'+(spec.light||''))
  }
  return mat
 }
 const depthOf=(key,spec,row)=>skinned(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:spec.material.side}),key+'-depth',{vertexHead:spec.vertexHead,shape:spec.shape},row)
 const textures={},ctx={T,desktopGPU,makeJerseyMaterial,tex(name,srgb){
  if(textures[name])return textures[name]
  const t=textures[name]=new T.Texture(),img=new Image();t.flipY=false;t.anisotropy=Math.min(8,R.capabilities.getMaxAnisotropy());if(srgb)t.colorSpace=T.SRGBColorSpace
  img.onload=()=>{t.image=img;t.needsUpdate=true};img.src=sets.map(s=>s.textures?.[name]).find(Boolean);return t
 }}
 const looks={...(ctx=>{KIT_LOOK})(ctx),...(ctx=>{SKIN_LOOK})(ctx)},{refereeShirt}=looks
 const levels=[0,1,2].map(l=>{const out={};for(const s of sets)for(const [n,p] of Object.entries(s.lods[l]))out[n]=geometry(p);return out})
 const ONE=new T.Matrix4(),drawn=levels.map(level=>Object.entries(level).filter(([n])=>n!=='shirt').map(([name,geo])=>{
  const spec=looks[name];if(!spec)throw Error('No material for '+name)
  spec.ready??=(spec.material.userData.compile=spec.material.onBeforeCompile,skinned(spec.material,name,spec))
  const m=new T.InstancedMesh(geo,spec.material,ROWS);geo.setAttribute('aRow',new T.InstancedBufferAttribute(new Float32Array(ROWS),1).setUsage(T.DynamicDrawUsage))
  for(let i=0;i<ROWS;i++)m.setMatrixAt(i,ONE)
  m.count=0;m.frustumCulled=false;m.castShadow=desktopGPU&&spec.shadow!==false;m.receiveShadow=desktopGPU
  if(m.castShadow)m.customDepthMaterial=spec.depth??=depthOf(name,spec)
  scene.add(m)
  return {m,rows:geo.attributes.aRow.array,style:/^hair\d$/.test(name)?+name[4]:-1,keeper:name==='gloves'||name==='ksleeves'}
 }))
 const wear=(o,row)=>{
  const spec=looks.shirt,mat=spec.material.clone();mat.userData={compile:spec.material.onBeforeCompile}
  o.material=skinned(mat,'shirt',spec,row);o.geometry=levels[0].shirt;o.customDepthMaterial=depthOf('shirt',spec,row)
  o.frustumCulled=false;o.matrixAutoUpdate=false;o.matrix.identity()
 }
 shirts.forEach(wear)
 const official=mesh(levels[0].shirt,looks.shirt.material);wear(official,22);official.castShadow=official.receiveShadow=desktopGPU;official.visible=false
 official.material.map=surface(1024,512,refereeShirt)
 const mover=((T,motion,rig)=>{POSE_CODE})(T,MOTION_DATA,rig),world=new Float32Array(BONES*16),worn=[],col=new T.Color()
 const trait=(row,i,color,w)=>{const o=(row*WIDTH+BONES*3+i)*4;col.set(color);data[o]=col.r;data[o+1]=col.g;data[o+2]=col.b;data[o+3]=w}
 const numbers=(row,i,...v)=>data.set(v,(row*WIDTH+BONES*3+i)*4)
 return {official,mover,
  begin(){for(const l of drawn)for(const d of l)d.m.count=0;official.visible=false},
  move(row,state){
   // Face: a smile in a celebration, effort in a sprint, shot, slide or dive
   const mood=(row*WIDTH+BONES*3+11)*4+3;data[mood]+=((state.cheer?1:state.kick>=0||state.slide>0||state.dive>0||state.bike>0||state.pace>.8?-1:0)-data[mood])*.12
   mover.pose(state,world)
   for(let b=0;b<BONES;b++){const r=rig.rest[b],e=b*16,o=(row*WIDTH+b*3)*4
    for(let j=0;j<3;j++){data[o+j*4]=world[e+j];data[o+j*4+1]=world[e+4+j];data[o+j*4+2]=world[e+8+j];data[o+j*4+3]=world[e+12+j]-world[e+j]*r[0]-world[e+4+j]*r[1]-world[e+8+j]*r[2]}}
  },
  dress(row,o){
   if(o.referee)official.visible=true
   const id=[o.name,o.skin,o.main,o.accent,o.shortCol,o.sockCol,o.cuffCol,o.keeper,o.captain].join();if(worn[row]?.id===id&&worn[row].look===o.look)return
   worn[row]={id,look:o.look,keeper:o.keeper}
   const l=o.look,b=l.bootKit,seed=[...o.name].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261),r=k=>(seed>>>k&255)/255
   col.set(o.skin);const deep=1-T.MathUtils.smoothstep(col.r*.3+col.g*.59+col.b*.11,.06,.34),east=(1-deep)*(r(8)*.55)
   trait(row,0,o.skin,+o.keeper);trait(row,1,o.main,+!o.referee);trait(row,2,o.accent,0);trait(row,3,o.shortCol,0);trait(row,4,o.sockCol,0)
   trait(row,5,l.hair,l.style);trait(row,6,l.hairRoot,l.facialHair);trait(row,7,b[0],0);trait(row,8,b[1],+o.captain)
   trait(row,9,l.iris,l.bothWrists?2:l.wristTape||0);trait(row,10,l.headbandWhite?'#f2f6fb':o.accent,+o.referee);trait(row,11,o.cuffCol,0)
   numbers(row,12,deep,east,1-deep-east,o.build||0);numbers(row,13,r(0),r(5),r(11),r(16))
  },
  show(row,size){ // size: player height in pixels
   const k=size>(desktopGPU?230:420)?0:size>(desktopGPU?85:120)?1:2,style=worn[row].look.style
   for(const d of drawn[k])if((d.style<0||d.style===style)&&(!d.keeper||worn[row].keeper))d.rows[d.m.count++]=row
   ;(shirts[row]||official).geometry=levels[k].shirt
  },
  end(){pose.needsUpdate=true;for(const l of drawn)for(const d of l)if(d.m.count)d.m.geometry.attributes.aRow.needsUpdate=true;}
 }
})()
