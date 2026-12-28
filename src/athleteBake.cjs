// Fits the MakeHuman base mesh (public domain, CC0) to the player skeleton and cuts a football kit for it.
// Run once: node src/athleteBake.cjs <folder with base.obj, default.mhskel, default_weights.mhw and the *.target files>
const fs=require('fs'),path=require('path'),dir=process.argv[2],read=f=>fs.readFileSync(path.join(dir,f),'utf8')
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>mul(a,1/(Math.hypot(...a)||1)),mix=(a,b,t)=>a+(b-a)*t,clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}

// Mesh
const verts=[],groups={};let group
for(const l of read('base.obj').split('\n')){
 if(l.startsWith('v '))verts.push(l.split(/\s+/).slice(1,4).map(Number))
 else if(l.startsWith('g '))group=groups[l.slice(2).trim()]??=[]
 else if(l.startsWith('f '))group.push(l.trim().split(' ').slice(1).map(x=>parseInt(x)-1))
}
const target=f=>{const o=new Map();for(const l of read(f).split('\n')){if(!l||l[0]==='#')continue;const [i,...d]=l.split(' ').map(Number);o.set(i,d)}return o}
const races=['african','asian','caucasian'].map(r=>target(r+'-male-young.target')),muscle=target('universal-male-young-maxmuscle-averageweight.target')
const zero=[0,0,0],base=verts.map((v,i)=>{let p=v;for(const r of races)p=add(p,mul(r.get(i)||zero,1/3));return add(p,mul(muscle.get(i)||zero,.4))})

// Skeleton: 13 bones that follow the game's pivots
const rig=JSON.parse(read('default.mhskel')),joint=(b,end='head')=>{const s=rig.joints[rig.bones[b][end]];return mul(s.reduce((a,i)=>add(a,base[i]),zero),1/s.length)}
const PELVIS=0,TORSO=1,HEAD=2,limb=(side,k)=>3+side*5+k // side 0 = -x; k: thigh, shin, foot, arm, forearm
const share=name=>{
 const side=name.endsWith('.L')?1:0,n=name.replace(/\.[LR]$/,'')
 if(/^(root|pelvis|spine05)/.test(n))return [[PELVIS,1]]
 if(n==='spine04')return [[PELVIS,.5],[TORSO,.5]]
 if(/^(spine|breast|clavicle|shoulder|neck01)/.test(n))return [[TORSO,1]]
 if(n==='neck02')return [[TORSO,.5],[HEAD,.5]]
 if(/^upperleg/.test(n))return [[limb(side,0),1]]
 if(/^lowerleg/.test(n))return [[limb(side,1),1]]
 if(/^(foot|toe)/.test(n))return [[limb(side,2),1]]
 if(/^upperarm/.test(n))return [[limb(side,3),1]]
 if(/^(lowerarm|wrist|metacarpal|finger)/.test(n))return [[limb(side,4),1]]
 return [[HEAD,1]]
}
const weights=base.map(()=>new Array(13).fill(0))
for(const [bone,list] of Object.entries(JSON.parse(read('default_weights.mhw')).weights))for(const [b,k] of share(bone))for(const [i,w] of list)weights[i][b]+=w*k
const scale=.1122,hipY=joint('upperleg01.L')[1],toBody=p=>[p[0]*scale,(p[1]-hipY)*scale-.065,(p[2]-.1)*scale]
const turn=(from,to)=>{const v=cross(from,to),c=dot(from,to),k=1/(1+c);return p=>add(add(mul(p,c),cross(v,p)),mul(v,dot(v,p)*k))}
const rest=[zero,zero,toBody(joint('head'))],lean=p=>{const q=toBody(p);return [q[0]*.91,q[1],q[2]*.92]},moves=[lean,lean,toBody],down=[0,-1,0]
for(let side=0;side<2;side++){
 const n=side?'.L':'.R',x=side?1:-1
 const chain=(names,origin,lengths,k)=>{
  let R=p=>p
  names.slice(0,-1).forEach((b,j)=>{
   const from=joint(b+n),to=joint(names[j+1]+n),d=sub(to,from),prev=R,min=turn(unit(prev(d)),down),stretch=lengths[j]/(Math.hypot(...d)*scale),at=origin
   R=p=>min(prev(p));const r=R
   rest[limb(side,k+j)]=at
   moves[limb(side,k+j)]=p=>{const q=mul(r(sub(p,from)),scale);return add(at,[q[0]*.94,q[1]*(q[1]<-lengths[j]/stretch&&k===3?1:stretch)-(q[1]<-lengths[j]/stretch&&k===3?lengths[j]-lengths[j]/stretch:0),q[2]*.94])}
   origin=add(at,[0,-lengths[j],0])
  })
  return origin
 }
 const ankle=chain(['upperleg01','lowerleg01','foot'],[x*.112,-.065,0],[.406,.411],0),a=joint('foot'+n)
 rest[limb(side,2)]=ankle;moves[limb(side,2)]=p=>add(ankle,mul(sub(p,a),scale*1.12))
 const s=toBody(joint('upperarm01'+n));chain(['upperarm01','lowerarm01','wrist'],[x*.174,s[1],s[2]*.92],[.268,.254],3)
}
const pose=(p,w)=>{let o=zero,t=0;w.forEach((k,b)=>{if(k>.002){o=add(o,mul(moves[b](p),k));t+=k}});return mul(o,1/t)}
const V=base.map((p,i)=>({p:pose(p,weights[i]),w:weights[i],m:races.slice(0,2).map(r=>{const d=r.get(i)||zero,h=weights[i][HEAD];let avg=zero;for(const q of races)avg=add(avg,mul(q.get(i)||zero,1/3));return mul(sub(d,avg),scale*h)})}))
// The African and Asian shapes sit at another height: keep only the facial difference
for(let j=0;j<2;j++){const s=[...groups.body.flat()].filter(i=>V[i].w[HEAD]>.99);const c=mul(s.reduce((a,i)=>add(a,V[i].m[j]),zero),1/s.length);for(const v of V)v.m[j]=sub(v.m[j],mul(c,v.w[HEAD]))}

// Stronger jaw
for(const v of V)if(v.w[HEAD]>.3){const k=v.w[HEAD]*smooth(.70,.645,v.p[1])*smooth(.585,.615,v.p[1]);v.p[0]*=1+.075*k;v.p[1]-=.004*k*smooth(.05,.13,v.p[2])}

const blend=(a,b,t)=>({p:a.p.map((x,i)=>mix(x,b.p[i],t)),w:a.w.map((x,i)=>mix(x,b.w[i],t)),m:a.m.map((q,j)=>q.map((x,i)=>mix(x,b.m[j][i],t))),...(a.n&&{n:unit(a.n.map((x,i)=>mix(x,b.n[i],t)))})})
const mesh=faces=>{const map=new Map(),v=[],f=faces.map(q=>q.map(i=>{if(!map.has(i)){map.set(i,v.length);v.push(structuredClone(V[i]))}return map.get(i)}));return {v,f}}
const normals=m=>{const n=m.v.map(()=>zero);for(const q of m.f){const c=q.length>3?cross(sub(m.v[q[2]].p,m.v[q[0]].p),sub(m.v[q[3]].p,m.v[q[1]].p)):cross(sub(m.v[q[1]].p,m.v[q[0]].p),sub(m.v[q[2]].p,m.v[q[0]].p));for(const i of q)n[i]=add(n[i],c)}m.v.forEach((v,i)=>v.n=unit(n[i]));return m}
const cut=(m,keep)=>{ // keep(v)>=0 stays; edges are cut exactly
 const val=m.v.map(keep),edge=new Map(),v=[...m.v],f=[]
 const mid=(a,b)=>{const k=a<b?a+'_'+b:b+'_'+a;if(!edge.has(k)){edge.set(k,v.length);v.push(blend(m.v[a],m.v[b],val[a]/(val[a]-val[b])))}return edge.get(k)}
 for(const q of m.f){const o=[];q.forEach((a,i)=>{const b=q[(i+1)%q.length];if(val[a]>=0)o.push(a);if(val[a]>=0!==val[b]>=0)o.push(mid(a,b))});if(o.length>2)f.push(o)}
 return compact({v,f})
}
const compact=m=>{const map=new Map(),v=[];return {f:m.f.map(q=>q.map(i=>{if(!map.has(i)){map.set(i,v.length);v.push(m.v[i])}return map.get(i)})),v}}
const refine=m=>{ // Catmull-Clark step
 const v=m.v.map(x=>x),edges=new Map(),f=[],fp=m.f.map(q=>{let p=m.v[q[0]];q.slice(1).forEach((i,j)=>p=blend(p,m.v[i],1/(j+2)));v.push(p);return v.length-1})
 m.f.forEach((q,k)=>q.forEach((a,i)=>{const b=q[(i+1)%q.length],key=a<b?a+'_'+b:b+'_'+a;(edges.get(key)||edges.set(key,{a,b,k:[]}).get(key)).k.push(k)}))
 const around=m.v.map(()=>({f:[],e:[],rim:[]}))
 for(const e of edges.values()){let p=blend(m.v[e.a],m.v[e.b],.5);const c=p;if(e.k.length>1)p=blend(p,blend(v[fp[e.k[0]]],v[fp[e.k[1]]],.5),.5);e.i=v.length;v.push(p);for(const a of [e.a,e.b]){around[a].e.push(c.p);if(e.k.length<2)around[a].rim.push(c.p)}}
 m.f.forEach((q,k)=>q.forEach((a,i)=>{around[a].f.push(v[fp[k]].p);const E=(x,y)=>edges.get(x<y?x+'_'+y:y+'_'+x).i,b=q[(i+1)%q.length],z=q[(i+q.length-1)%q.length];f.push([a,E(a,b),fp[k],E(z,a)])}))
 const mean=l=>mul(l.reduce(add,zero),1/l.length)
 m.v.forEach((x,i)=>{const r=around[i],n=r.f.length;if(!n)return;v[i]={...x,p:r.rim.length?add(mul(x.p,.5),mul(mean(r.rim),.5)):mul(add(add(mean(r.f),mul(mean(r.e),2)),mul(x.p,n-3)),1/n)}})
 return {v,f}
}
const soften=(m,n)=>{ // even out bone weights so seams run straight and cloth bends smoothly
 const near=m.v.map(()=>new Set());for(const q of m.f)q.forEach((a,i)=>{const b=q[(i+1)%q.length];near[a].add(b);near[b].add(a)})
 for(;n--;){const w=m.v.map((v,i)=>v.w.map((x,b)=>{let t=0;for(const j of near[i])t+=m.v[j].w[b];return x*.4+.6*t/(near[i].size||1)}));m.v.forEach((v,i)=>v.w=w[i])}
}
const armW=v=>v.w[6]+v.w[7]+v.w[11]+v.w[12],side=v=>v.p[0]>0?1:0

// Cloth hangs from the widest point above it: radius grows downwards and never follows the body back in
function drape(m,sel,centre,t,gap,cling,flare=()=>0){
 const T=64,A=48,lo=Math.min(...m.v.filter(sel).map(t)),hi=Math.max(...m.v.filter(sel).map(t)),R=Array.from({length:T+1},()=>new Array(A).fill(0)),polar=v=>{const c=centre(t(v),v),x=v.p[0]-c[0],z=v.p[2]-c[1];return [Math.atan2(x,z)/(2*Math.PI)*A+A,Math.hypot(x,z),c]}
 const cell=v=>(t(v)-lo)/(hi-lo)*T
 for(const v of m.v)if(sel(v)){const [a,r]=polar(v),j=cell(v);for(let dj=-3;dj<=3;dj++)for(let da=-3;da<=3;da++){const y=Math.round(j)+dj;if(y>=0&&y<=T)R[y][(Math.round(a)+da+A)%A]=Math.max(R[y][(Math.round(a)+da+A)%A],r-Math.abs(dj)*.0012-Math.abs(da)*.0016)}}
 for(let j=1;j<=T;j++)for(let a=0;a<A;a++)R[j][a]=Math.max(R[j][a],R[j-1][a]*cling) // t grows downwards
 for(let k=0;k<3;k++)for(let j=0;j<=T;j++){const o=[...R[j]];for(let a=0;a<A;a++)R[j][a]=(o[(a+A-1)%A]+2*o[a]+o[(a+1)%A])/4}
 for(const v of m.v)if(sel(v)){
  const [a,r,c]=polar(v),j=clamp(cell(v),0,T-.001),j0=j|0,a0=Math.floor(a),q=(y,b)=>R[y][b%A],g=mix(mix(q(j0,a0),q(j0,a0+1),a-a0),mix(q(j0+1,a0),q(j0+1,a0+1),a-a0),j-j0)
  const want=Math.max(r,g)+gap+flare(t(v),a/A*2*Math.PI,v),k=want/(r||1),e=sel(v)===true?1:sel(v)
  v.p=[mix(v.p[0],c[0]+(v.p[0]-c[0])*k,e),v.p[1],mix(v.p[2],c[1]+(v.p[2]-c[1])*k,e)]
 }
}

const out={pos:[],nor:[],bone:[],wgt:[],mat:[],m1:[],m2:[],uv:[],idx:[],part:{}}
function emit(name,m,mat,uv=()=>[0,0],keepNormals){
 if(!keepNormals)normals(m)
 const at=out.pos.length/3,start=out.idx.length
 for(const v of m.v){
  const w=v.w.map((k,b)=>[b,k]).sort((a,b)=>b[1]-a[1]).slice(0,4),t=w.reduce((a,x)=>a+x[1],0)
  out.pos.push(...v.p);out.nor.push(...v.n);out.bone.push(...w.map(x=>x[0]));out.wgt.push(...w.map(x=>x[1]/t));out.mat.push(mat);out.m1.push(...v.m[0]);out.m2.push(...v.m[1]);out.uv.push(...uv(v))
 }
 for(const q of m.f)for(let i=2;i<q.length;i++)out.idx.push(at+q[0],at+q[i-1],at+q[i])
 out.part[name]=[at,m.v.length,start,out.idx.length-start]
}

// Skin: only what the kit leaves visible
const skin=normals(mesh(groups.body)),knee=v=>-.471-v.p[1]
const shown=q=>q.some(i=>{const v=skin.v[i],leg=v.w[3]+v.w[4]+v.w[5]+v.w[8]+v.w[9]+v.w[10];if(leg>.5)return v.p[1]<-.22&&v.p[1]>-.56;if(armW(v)>.5)return v.p[1]<.30;return v.w[HEAD]>.4||v.p[1]>.50&&Math.hypot(v.p[0],v.p[2])<.13})
emit('skin',compact({v:skin.v,f:skin.f.filter(shown)}),0,undefined,true)
emit('eyes',mesh([...groups['helper-l-eye'],...groups['helper-r-eye']]),4)

const suit=()=>mesh(groups['helper-tights'])
// Shirt
{
 let m=cut(suit(),v=>armW(v)>.35?v.p[1]-.345:v.p[1]+.115)
 const arm=v=>smooth(.45,.9,armW(v)),torso=v=>1-arm(v)
 drape(m,v=>torso(v)>.02&&torso(v),()=>[0,0],v=>-v.p[1],.005,.984,(t)=>.006*smooth(-.3,-.1,t)+.018*smooth(-.04,.09,t))
 drape(m,v=>arm(v)>.02&&v.p[0]>0&&arm(v),()=>[.174,.004],v=>-v.p[1],.005,.99,t=>.008*smooth(-.42,-.26,t))
 drape(m,v=>arm(v)>.02&&v.p[0]<0&&arm(v),()=>[-.174,.004],v=>-v.p[1],.005,.99,t=>.008*smooth(-.42,-.26,t))
 m=refine(m);soften(m,5);normals(m)
 // Creases: radiating from the armpit, stacking at the waist
 for(const v of m.v){const [x,y,z]=v.p,a=Math.atan2(x,z),w=1-armW(v),low=smooth(.12,-.08,y);const f=w*(low*.0024*Math.sin(y*78+3.1*Math.sin(a*2.+1.)+1.3*Math.sin(a*5.))+.0012*smooth(.10,.2,Math.abs(x))*Math.sin(y*60+Math.abs(x)*70))+armW(v)*.0022*Math.sin(y*95+a*2.);v.p=add(v.p,mul(v.n,f))}
 let top=-9,bottom=9;for(const v of m.v){top=Math.max(top,v.p[1]);bottom=Math.min(bottom,v.p[1])}
 // Front seam: give triangles that cross it their own vertices
 const u=v=>{const a=Math.atan2(v.p[0],v.p[2])/(2*Math.PI);return a<0?a+1:a};normals(m);for(const v of m.v)v.u=u(v)
 const dup=new Map();m.f=m.f.map(q=>{const us=q.map(i=>m.v[i].u);if(Math.max(...us)-Math.min(...us)<.5)return q;return q.map(i=>{if(m.v[i].u>=.5)return i;if(!dup.has(i)){dup.set(i,m.v.length);m.v.push({...m.v[i],u:m.v[i].u+1})}return dup.get(i)})})
 emit('shirt',m,6,v=>[v.u,(v.p[1]-bottom)/(top-bottom)],true)
}
// Sleeves: one tube per arm, tucked into the shoulder so a raised arm never opens the seam
{
 const m={v:[],f:[]},A=24,ys=[.440,.420,.395,.368,.340,.312,.286,.264,.248],ref=side=>rest[limb(side,3)]
 for(let side=0;side<2;side++){
  const c=ref(side),arm=skin.v.filter(v=>v.w[limb(side,3)]>.8),at=m.v.length
  const radius=(y,a)=>{let r=0;for(const v of arm){const x=v.p[0]-c[0],z=v.p[2]-c[2];if(Math.abs(v.p[1]-y)<.03&&Math.cos(Math.atan2(x,z)-a)>.93)r=Math.max(r,Math.hypot(x,z))}return r}
  const base=Array.from({length:A},(_,k)=>Math.max(...[.36,.34,.32,.30].map(y=>radius(y,k/A*2*Math.PI)))),round=base.map((_,k)=>(base[(k+A-1)%A]+2*base[k]+base[(k+1)%A])/4)
  ys.forEach((y,j)=>round.forEach((r,k)=>{const a=k/A*2*Math.PI,t=j/(ys.length-1),q=r*(j<3?.80+.07*j:1)+.007+.007*t+.0016*Math.sin(a*3+j*1.7)*t;m.v.push({p:[c[0]+q*Math.sin(a),y,c[2]+q*Math.cos(a)],w:V[0].w.map((_,b)=>b===limb(side,3)?1:0),m:[zero,zero]})}))
  for(let j=0;j<ys.length-1;j++)for(let k=0;k<A;k++){const n=(k+1)%A;m.f.push([at+j*A+k,at+(j+1)*A+k,at+(j+1)*A+n,at+j*A+n])}
 }
 emit('sleeves',m,6)
}
// Shorts
{
 let m=cut(suit(),v=>armW(v)>.2?-1:Math.min(.02-v.p[1],v.p[1]+.335))
 const leg=v=>smooth(-.06,-.16,v.p[1])*smooth(0,.035,Math.abs(v.p[0]))
 drape(m,v=>v.p[1]>-.17,()=>[0,0],v=>-v.p[1],0,.97,t=>.004*smooth(.1,.15,t))
 for(const x of [-1,1])drape(m,v=>v.p[0]*x>0&&leg(v)>.02&&leg(v),()=>[x*.108,-.004],v=>-v.p[1],.008,.995,(t,a)=>.024*smooth(.10,.33,t)*(.6+.4*Math.max(0,x*Math.sin(a))))
 m=refine(m);normals(m)
 for(const v of m.v){const a=Math.atan2(v.p[0]-.108*Math.sign(v.p[0]),v.p[2]);v.p=add(v.p,mul(v.n,.0032*smooth(-.05,-.3,v.p[1])*Math.sin(a*6+v.p[1]*20)));if(Math.abs(v.p[0])<.004&&v.p[1]<-.15)v.p[0]*=.5}
 emit('shorts',m,1)
}
// Socks
{
 let m=refine(cut(suit(),v=>armW(v)>.2?-1:Math.min(-.515-v.p[1],v.p[1]+.90)));normals(m)
 for(const v of m.v)v.p=add(v.p,mul(v.n,.0035+.003*smooth(-.56,-.52,v.p[1])+.004*smooth(-.56,-.62,v.p[1])*smooth(-.84,-.74,v.p[1])*Math.max(0,v.n[2])))
 emit('socks',m,2)
}
// Boots
{
 let m=refine(cut(suit(),v=>armW(v)>.2?-1:-.862-v.p[1]));normals(m);let low=9;for(const v of m.v)low=Math.min(low,v.p[1])
 for(const v of m.v){v.p=add(v.p,mul(v.n,.006));v.p[1]=Math.max(v.p[1],low+.002)}
 emit('boots',m,3);out.sole=low
 // Studs
 const s={v:[],f:[]},foot=x=>m.v.filter(v=>v.p[0]*x>0),box=x=>{const f=foot(x),z=f.map(v=>v.p[2]),xs=f.map(v=>v.p[0]);return [Math.min(...z),Math.max(...z),(Math.min(...xs)+Math.max(...xs))/2]}
 for(const x of [-1,1]){const [z0,z1,cx]=box(x);for(const [t,o] of [[.12,.020],[.12,-.020],[.55,.030],[.55,-.030],[.72,.032],[.72,-.032],[.88,0]]){const at=s.v.length,c=[cx+o,low+.004,mix(z0,z1,t)];for(const [r,y] of [[.0085,0],[.0055,-.013]])for(let k=0;k<6;k++)s.v.push({p:[c[0]+r*Math.cos(k*Math.PI/3),c[1]+y,c[2]+r*Math.sin(k*Math.PI/3)],w:V[0].w.map((_,b)=>b===limb(x>0?1:0,2)?1:0),m:[zero,zero]});for(let k=0;k<6;k++)s.f.push([at+k,at+(k+1)%6,at+6+(k+1)%6,at+6+k]);s.f.push([6,7,8,9,10,11].map(k=>at+k))}}
 emit('studs',s,7)
}
// Hair grows from the scalp faces
{
 const head=normals(mesh(groups.body)),y0=rest[2][1],scalp=v=>{const [x,y,z]=[v.p[0],v.p[1]-y0,v.p[2]];const ear=Math.abs(x)>.079&&y<.052&&y>-.03&&z>-.045&&z<.03;return v.w[HEAD]>.3&&!ear&&(y>.045||z<.0&&y>-.055)&&!(z>.05&&y<.075)}
 emit('scalp',compact({v:head.v,f:head.f.filter(q=>q.every(i=>scalp(head.v[i])))}),8,undefined,true)
}
const eye=mul(groups['helper-l-eye'].flat().reduce((a,i)=>add(a,V[i].p),zero),1/groups['helper-l-eye'].flat().length)
out.eye=eye
out.rest=rest.map(p=>p.map(x=>+x.toFixed(5)))
const b64=a=>Buffer.from(a.buffer).toString('base64'),q=(a,k)=>{const o=new Int16Array(a.length);a.forEach((x,i)=>{const n=Math.round(x*k);if(Math.abs(n)>32767)throw Error('Range');o[i]=n});return b64(o)}
fs.writeFileSync(path.join(__dirname,'athlete.json'),JSON.stringify({source:'MakeHuman base mesh, CC0 1.0',rest:out.rest,part:out.part,sole:out.sole,eye:out.eye,pos:q(out.pos,20000),nor:q(out.nor,32000),bone:b64(new Uint8Array(out.bone)),wgt:b64(new Uint8Array(out.wgt.map(x=>Math.round(x*255)))),mat:b64(new Uint8Array(out.mat)),m1:q(out.m1,400000),m2:q(out.m2,400000),uv:q(out.uv,16000),idx:b64(new Uint32Array(out.idx))}))
console.log(out.part,'rest',out.rest.map((p,i)=>i+':'+p.join()).join(' '),'sole',out.sole,'KB',fs.statSync(path.join(__dirname,'athlete.json')).size>>10)
