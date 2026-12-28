// Human players: one skinned body for all 23, posed by the game's own pivots
const athlete=(()=>{
 if(!R.capabilities.isWebGL2)throw Error('3D players need WebGL 2') // the game then opens its 2D view
 const raw=ATHLETE_DATA,bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),short=(s,k)=>{const a=new Int16Array(bytes(s).buffer),o=new Float32Array(a.length);for(let i=0;i<a.length;i++)o[i]=a[i]/k;return o}
 const all={position:[short(raw.pos,20000),3],normal:[short(raw.nor,32000),3],aBone:[Float32Array.from(bytes(raw.bone)),4],aWgt:[Float32Array.from(bytes(raw.wgt),x=>x/255),4],aMat:[Float32Array.from(bytes(raw.mat)),1],aM1:[short(raw.m1,400000),3],aM2:[short(raw.m2,400000),3],uv:[short(raw.uv,16000),2]},index=new Uint32Array(bytes(raw.idx).buffer)
 function cut(names,layers=1){
  const g=new T.BufferGeometry(),span=names.map(n=>raw.part[n]),size=span.reduce((a,s)=>a+s[1],0)*layers,idx=[]
  for(const [k,[src,n]] of Object.entries(all)){const o=new Float32Array(size*n);let at=0;for(let l=0;l<layers;l++)for(const s of span){o.set(src.subarray(s[0]*n,(s[0]+s[1])*n),at);at+=s[1]*n}g.setAttribute(k,new T.BufferAttribute(o,n))}
  const layer=new Float32Array(size);let at=0
  for(let l=0;l<layers;l++)for(const s of span){layer.fill((l+1)/layers,at,at+s[1]);for(let i=0;i<s[3];i++)idx.push(index[s[2]+i]-s[0]+at);at+=s[1]}
  if(layers>1)g.setAttribute('aLayer',new T.BufferAttribute(layer,1))
  g.setIndex(idx);return g
 }
 // Distant players: the same skin with small triangles merged away
 function far(g,cell){
  const P=g.attributes.position,B=g.attributes.aBone,M=g.attributes.aMat,seen=new Map(),to=[],src=g.index.array,idx=[],keep=[]
  for(let i=0;i<P.count;i++){const c=P.getY(i)>.58?cell*.4:cell,k=[Math.round(P.getX(i)/c),Math.round(P.getY(i)/c),Math.round(P.getZ(i)/c),M.getX(i),B.getX(i),Math.round(g.attributes.uv.getX(i)*2)].join();if(!seen.has(k)){seen.set(k,keep.length);keep.push(i)}to.push(seen.get(k))}
  for(let i=0;i<src.length;i+=3){const a=to[src[i]],b=to[src[i+1]],c=to[src[i+2]];if(a!==b&&b!==c&&a!==c)idx.push(a,b,c)}
  const o=new T.BufferGeometry();for(const [k,at] of Object.entries(g.attributes)){const n=at.itemSize,a=new Float32Array(keep.length*n);keep.forEach((s,i)=>{for(let j=0;j<n;j++)a[i*n+j]=at.array[s*n+j]});o.setAttribute(k,new T.BufferAttribute(a,n))}
  o.setIndex(idx);return o
 }
 const rest=raw.rest,WIDTH=13*3+12,ROWS=23,data=new Float32Array(WIDTH*ROWS*4),pose=new T.DataTexture(data,WIDTH,ROWS,T.RGBAFormat,T.FloatType)
 pose.needsUpdate=true
 const V3=p=>`vec3(${p.map(x=>x.toFixed(5)).join()})`
 const vertexHead=row=>`
uniform highp sampler2D uPose;
attribute vec4 aBone,aWgt;attribute vec3 aM1,aM2;attribute float aMat;${row}
varying vec3 vRest;varying float vArm;flat varying int vRow;flat varying float vMat;
vec4 trait(int i){return texelFetch(uPose,ivec2(39+i,vRow),0);}
mat4 boneOf(float b){int x=int(b+.5)*3;vec4 a=texelFetch(uPose,ivec2(x,vRow),0),c=texelFetch(uPose,ivec2(x+1,vRow),0),d=texelFetch(uPose,ivec2(x+2,vRow),0);return mat4(a.x,c.x,d.x,0.,a.y,c.y,d.y,0.,a.z,c.z,d.z,0.,a.w,c.w,d.w,1.);}
mat4 skinOf(){vec4 w=aWgt/dot(aWgt,vec4(1.));return boneOf(aBone.x)*w.x+boneOf(aBone.y)*w.y+boneOf(aBone.z)*w.z+boneOf(aBone.w)*w.w;}
vec4 armBones(){return vec4(equal(ivec4(aBone+.5)%5,ivec4(1)))*vec4(greaterThan(aBone,vec4(5.5)))+vec4(equal(ivec4(aBone+.5)%5,ivec4(2)))*vec4(greaterThan(aBone,vec4(5.5)));}
vec3 shaped(){
 vRest=position;vMat=aMat;vArm=dot(armBones(),aWgt);
 vec3 p=position+aM1*trait(1).w+aM2*trait(2).w;
 // Keeper: long sleeves and padded gloves over the arms
 if(aMat<.5&&vArm>.5&&trait(0).w>.5)p+=normal*(position.y<-.052?.0085:position.y<.28?.0075+.0035*smoothstep(-.05,.18,position.y):0.);
 return p;
}
`
 // Every material shares the skinning; "paint" adds its colours
 function skinned(mat,key,{row='attribute float aRow;',rowValue='aRow',vertex='',shape='',fragment='',paint='',rough='',light=''}={}){
  const before=mat.onBeforeCompile,oldKey=mat.customProgramCacheKey?.call(mat)||''
  mat.customProgramCacheKey=()=>'athlete-'+key+oldKey
  mat.onBeforeCompile=(s,r)=>{
   before?.call(mat,s,r);s.uniforms.uPose={value:pose};if(mat.userData.row!==undefined)s.uniforms.uRow={value:mat.userData.row}
   s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+vertexHead(row)+vertex)
    .replace('void main() {',`void main() {\n vRow=int(${rowValue}+.5);vec3 bodyP=shaped(),bodyN=normal;${shape}\n mat4 bodyM=skinOf();`)
    .replace('#include <beginnormal_vertex>','vec3 objectNormal=mat3(bodyM)*bodyN;')
    .replace('#include <begin_vertex>','vec3 transformed=(bodyM*vec4(bodyP,1.)).xyz;')
   s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
uniform highp sampler2D uPose;varying vec3 vRest;varying float vArm;flat varying int vRow;flat varying float vMat;
vec4 trait(int i){return texelFetch(uPose,ivec2(39+i,vRow),0);}
float hash3(vec3 p){p=fract(p*.3183099+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
${fragment}`)
    .replace('#include <color_fragment>','#include <color_fragment>\n'+paint)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+rough)
    .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n'+light)
  }
  return mat
 }
 const HAIRLINE='float hairline(vec3 q){float a=abs(q.x);return q.z>.03?mix(.728,.796,smoothstep(.035,.095,q.z))+.013*smoothstep(.026,.058,a)*smoothstep(.07,.10,q.z):mix(.628,.728,smoothstep(-.06,.03,q.z));}'
 const depth=(key,o)=>skinned(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),key+'-depth',o)
 const [ex,ey,ez]=raw.eye
 const bodyMat=skinned(new T.MeshStandardMaterial({roughness:.8,metalness:0,side:T.DoubleSide,envMapIntensity:.5}),'body',{
  fragment:`${HAIRLINE}
float bodyRough=.8;
float oval(vec2 p,vec2 c,vec2 r){return length((p-c)/r);}
vec3 skinPaint(){
 vec3 q=vRest,c=trait(0).rgb,root=trait(6).rgb;float ax=abs(q.x),lum=dot(c,vec3(.3,.59,.11));
 bodyRough=.52+.1*noise3(q*420.);
 c*=.95+.1*noise3(q*95.);
 if(q.y>.56&&vArm<.5){
  float front=smoothstep(.06,.10,q.z);
  // Blood under thin skin: cheeks, nose, ears
  float flush=(1.-smoothstep(.4,1.2,oval(vec2(ax,q.y),vec2(.045,.684),vec2(.026,.024))))*front+.7*(1.-smoothstep(.3,1.1,oval(vec2(ax,q.y),vec2(0.,.682),vec2(.017,.015))))*front+.6*smoothstep(.078,.088,ax)*step(q.y,.76);
  c*=mix(vec3(1.),vec3(1.05,.84,.80),flush*.55);
  // Eye sockets
  float socket=1.-smoothstep(.55,1.25,oval(vec2(ax,q.y),vec2(${ex.toFixed(4)},${(ey+.001).toFixed(4)}),vec2(.021,.0135)));c*=mix(vec3(1.),vec3(.76,.68,.67),socket*front);
  // Lips
  float bow=.0022*cos(q.x*260.)*smoothstep(.02,0.,ax),half_=1.-pow(min(1.,ax/.0265),2.2);
  float lip=smoothstep(-.0016,.0008,.6440+(.0082+bow)*half_-q.y)*smoothstep(-.0016,.0008,q.y-(.6440-.0112*half_))*step(ax,.0262)*front;
  c=mix(c,c*vec3(.90,.60,.60)+vec3(.022,.0,.004),lip*.82);bodyRough=mix(bodyRough,.38,lip);
  c*=1.-.5*exp(-pow((q.y-.6438)/.0011,2.))*step(ax,.027)*front;
  // Brows: short strokes along an arch
  float t=clamp((ax-.012)/.041,0.,1.),arch=.7392+.0050*sin(t*2.2)-.0012*t,thick=mix(.0062,.0026,t*t);
  float brow=smoothstep(thick,thick*.35,abs(q.y-arch))*smoothstep(.010,.015,ax)*smoothstep(.056,.049,ax)*front;
  brow*=.55+.6*noise3(vec3((ax+(q.y-arch)*.9)*1500.,q.y*260.,3.));c=mix(c,root*.72,clamp(brow,0.,.93));
  // Beard: 1 stubble, 2 full, 3 goatee
  float kind=trait(4).w;
  if(kind>.5){
   float jaw=smoothstep(.690,.668,q.y+.05*smoothstep(.055,.02,ax))*smoothstep(.585,.603,q.y)*smoothstep(-.005,.022,q.z);
   float side=smoothstep(.060,.070,ax)*smoothstep(.722,.700,q.y)*smoothstep(-.002,.02,q.z)*smoothstep(.07,.05,q.z);
   float tash=smoothstep(1.15,.75,oval(vec2(ax,q.y),vec2(.008,.6575),vec2(.026,.0055)))*front;
   float chin=smoothstep(1.2,.7,oval(vec2(ax,q.y),vec2(0.,.616),vec2(.024,.019)))*front;
   float area=kind>2.5?max(tash,chin):max(max(jaw,side),tash);area*=1.-lip;
   float hairs=noise3(q*vec3(1500.,700.,1500.));
   c=mix(c,root*.85,area*(kind<1.5?.20+.26*hairs:.62+.36*hairs));bodyRough=mix(bodyRough,.8,area*.7);
  }
  // Scalp under the hair
  float line=hairline(q),crown=smoothstep(line-.003,line+.024,q.y+.006*(noise3(q*vec3(900.,300.,900.))-.5));
  c=mix(c,mix(c,mix(root,trait(5).rgb,.55)*.8,.80),crown);
 }
 // Knees and elbows
 c*=1.-.10*smoothstep(.05,0.,abs(q.y+.462))*step(vArm,.5)*step(q.y,-.3);
 if(vArm>.5){
  if(trait(0).w>.5){ // keeper
   if(q.y<-.046){c=vec3(.88,.90,.92);float back=smoothstep(.012,.0,abs(q.x)-.174);c=mix(trait(2).rgb,c,step(q.y,-.115)*.75+.25*step(.5,fract(q.y*60.)));bodyRough=.7;if(q.y>-.066){c=trait(3).rgb;}}
   else{c=trait(1).rgb*(.93+.09*sin(q.y*330.+q.x*90.));bodyRough=.85;}
  }else{
   float tape=trait(9).w;if(q.y<-.034&&q.y>-.064&&(tape>1.5||tape*q.x>.05)){c=vec3(.88,.9,.92);bodyRough=.9;}
   if(trait(10).w>.5&&q.x<0.&&q.y<-.030&&q.y>-.062){c=vec3(.012);bodyRough=.35;} // referee's watch
   if(q.y<-.128)c*=mix(vec3(1.),vec3(1.05,.87,.84),.5); // knuckles
  }
 }
 return c;
}
vec3 bodyPaint(){
 vec3 q=vRest;float s=sign(q.x);
 if(vMat<.5)return skinPaint();
 if(vMat<1.5){ // shorts
  if(q.y>-.055)discard;bodyRough=.86;vec3 c=trait(3).rgb,a=trait(2).rgb;vec2 leg=vec2(q.x*s-.108,q.z);float at=atan(leg.y,leg.x);
  float stripe=smoothstep(.20,.16,abs(at+.05))*step(q.y,-.02);c=mix(c,a,stripe);c=mix(c,a,step(q.y,-.3255));
  c*=.92+.10*noise3(vec3(q.x*30.,q.y*14.,q.z*30.));c*=1.-.35*smoothstep(.045,.0,abs(q.x))*smoothstep(-.08,-.2,q.y);
  return c*(gl_FrontFacing?1.:.45);
 }
 if(vMat<2.5){ // socks
  bodyRough=.95;vec3 c=trait(4).rgb,a=trait(2).rgb;float cuff=step(-.560,q.y);c=mix(c,trait(1).rgb,cuff);
  c=mix(c,a,step(abs(q.y+.583),.0055)+step(abs(q.y+.603),.0055));
  c*=.90+.12*(.5+.5*sin(atan(q.z,q.x*s-.112)*70.));return c;
 }
 if(vMat<3.5||vMat>6.5){ // boots and studs
  vec3 c=trait(7).rgb,a=trait(8).rgb;bodyRough=.30;float h=q.y-(${raw.sole.toFixed(4)}),lx=q.x*s-.112;
  if(vMat>6.5){bodyRough=.35;return a*.8+.1;}
  float swoosh=smoothstep(.0035,.0015,abs(h-.030-.55*(q.z-.02)+7.*(q.z-.03)*(q.z-.03)))*step(.0,q.z)*step(q.z,.085)*step(.018,abs(lx));
  float lace=step(abs(lx),.014)*step(.045,q.z)*step(q.z,.115)*step(.030,h);
  c=mix(c,a,max(swoosh,lace*step(.45,fract(q.z*130.))));c=mix(c,c*.55,lace*step(fract(q.z*130.),.45));
  c=mix(c,trait(8).rgb*.8,step(h,.0105));c=mix(c,c*.6,step(.0105,h)*step(h,.0125));
  c=mix(c,trait(7).rgb*.5,step(.082,h));return c;
 }
 if(vMat<4.5){ // eyes
  bodyRough=.06;vec2 g=vec2(q.x*s-${ex.toFixed(5)},q.y-${ey.toFixed(5)});float r=length(g);
  if(q.z<${ez.toFixed(5)})return vec3(.3,.1,.08);
  vec3 iris=trait(9).rgb*(.8+.9*noise3(vec3(atan(g.y,g.x)*5.,r*300.,1.)));
  vec3 c=mix(vec3(.74,.71,.69),vec3(.60,.42,.38),smoothstep(.007,.0145,r));
  c=mix(iris,c,smoothstep(.0060,.0068,r));c*=1.-.75*smoothstep(.0050,.0062,r)*smoothstep(.0074,.0064,r);c=mix(vec3(.004),c,smoothstep(.0023,.0029,r));
  c*=.45+.55*smoothstep(.0085,.001,g.y); // lid shadow
  return c+vec3(.9)*smoothstep(.0014,.0008,length(g-vec2(-.0022*s,.0026)));
 }
 return vec3(0.);
}`,
  paint:'diffuseColor.rgb=bodyPaint();',rough:'roughnessFactor=bodyRough;',
  light:`{float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
 if(vMat<.5)reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.34,.10,.05)*(.25+rim);else if(vMat<3.)reflectedLight.indirectDiffuse+=diffuseColor.rgb*rim*.16;}`})
 const instanced=(geo,mat,name,o)=>{
  const m=new T.InstancedMesh(geo,mat,ROWS),row=new T.InstancedBufferAttribute(new Float32Array(ROWS),1),one=new T.Matrix4()
  row.setUsage(T.DynamicDrawUsage);geo.setAttribute('aRow',row);for(let i=0;i<ROWS;i++)m.setMatrixAt(i,one)
  m.count=0;m.frustumCulled=false;m.castShadow=desktopGPU&&!!o;m.receiveShadow=desktopGPU&&!!o;if(o)m.customDepthMaterial=depth(name,o);scene.add(m);return m
 }
 const bodyParts=['skin','eyes','shorts','socks','boots'],body=[instanced(cut([...bodyParts,'studs']),bodyMat,'body',{}),instanced(far(cut(bodyParts),desktopGPU?.018:.024),bodyMat,'body',{})]
 // Hair: thin shells of strands. Each style has its own length on top, at the sides and its own direction
 const hairMat=()=>skinned(new T.MeshStandardMaterial({roughness:.62,metalness:0,side:T.DoubleSide,envMapIntensity:.35}),'hair',{
  vertex:`
${HAIRLINE}
attribute float aLayer;varying float vLayer,vLen,vTop,vEdge;
`,
  shape:`
 vLayer=aLayer;int cutId=int(trait(5).w+.5);float edge=smoothstep(-.002,.030,position.y-hairline(position));vEdge=edge;float up=smoothstep(.715,.835,position.y);vTop=up;
 float top_=.010,side_=.004;vec3 comb=vec3(0.);
 if(cutId==0){top_=.019;side_=.004;comb=vec3(0.,.1,.35);}
 else if(cutId==1){top_=.036;side_=.011;}
 else if(cutId==2){top_=.024;side_=.005;comb=vec3(.42*(position.x>-.028?1.:-1.),.15,-.18);}
 else if(cutId==3){top_=.0065;side_=.0045;}
 else if(cutId==4){top_=.019;side_=.015;comb=vec3(0.,-.15,-1.05);}
 else if(cutId==5){top_=.013;side_=.010;comb=vec3(0.,0.,-.5);}
 else if(cutId==6){top_=.012;side_=.006;comb=vec3(0.,.1,-.9);}
 else{top_=.028;side_=.018;comb=vec3(.12*sin(position.x*60.),-.25,.30);}
 float lump=sin(position.x*88.+position.z*37.)*sin(position.z*71.-position.x*23.)*.5+.5;
 float band=cutId==4?1.-smoothstep(.012,.016,abs(position.y-.738-.34*position.z)):0.;
 vLen=mix(side_,top_,up)*edge*(cutId==1||cutId==7?.78+.34*lump:.92+.12*lump);
 vLen=mix(vLen,.0065,band);comb*=1.-band;
 bodyP+=normalize(normal+comb*aLayer)*vLen*aLayer;bodyP.y-=.10*vLen*aLayer*aLayer*(1.-up);
 bodyN=normalize(normal+comb*.4);`,
  fragment:'varying float vLayer,vLen,vTop,vEdge;float hairShade;',
  paint:`{
 int cutId=int(trait(5).w+.5);if(cutId==4&&abs(vRest.y-.738-.34*vRest.z)<.0125){diffuseColor.rgb=trait(10).rgb;}else{if(vLen<.0006||noise3(vRest*vec3(1300.,420.,1300.))>.10+2.2*vEdge)discard;vec3 q=vRest;vec3 cell;float curly=cutId==1?1.:0.;
 if(cutId==1)cell=q*430.;else if(cutId==4||cutId==6||cutId==5)cell=q*vec3(900.,170.,120.);else if(cutId==2)cell=q*vec3(150.,420.,900.);else if(cutId==3)cell=q*1500.;else cell=q*vec3(820.,240.,260.);
 float n=noise3(cell)*.72+noise3(cell*2.3+7.)*.28,fine=clamp(1.6-length(fwidth(cell))*.55,0.,1.);n=mix(.5,n,fine);
 float clump=noise3(q*vec3(170.,120.,130.)+trait(7).w);float cover=mix(1.15,.34+.30*clump,pow(vLayer,1.25));
 if(cutId==5){float rowG=abs(fract(q.x*46.+.5)-.5)*2.;if(rowG>.80&&vLayer>.25)discard;}
 if(vLayer>.12&&n>cover*(.55+.45*smoothstep(.001,.006,vLen)))discard;
 hairShade=(.58+.42*vLayer)*(.72+.56*n);vec3 tip=trait(5).rgb,root=trait(6).rgb;
 diffuseColor.rgb=mix(root,tip,mix(.45,1.,smoothstep(.0,.5,vLayer)*mix(.55,1.,vTop)))*hairShade;}}`,
  light:'{vec3 v=normalize(vViewPosition);float sheen=pow(clamp(1.-abs(dot(normal,normalize(v+vec3(0.,.8,.2)))-.72)*2.6,0.,1.),3.);reflectedLight.indirectDiffuse+=(diffuseColor.rgb*.6+.012)*sheen*vLayer;}'})
 const hair=[instanced(cut(['scalp'],desktopGPU?18:8),hairMat(),'hair'),instanced(cut(['scalp'],desktopGPU?5:3),hairMat(),'hair')]
 // Shirts keep his kit painter; sleeves, collar and hem take the kit's trim
 const shirtGeo=cut(['shirt','sleeves']),shirtFar=far(shirtGeo,.02),NEAR=desktopGPU?150:300,worn=[],shirtLook={row:'uniform float uRow;',rowValue:'uRow',paint:`
 {vec3 q=vRest;bool arm=vArm>.52;
 if(trait(10).w<.5||arm){if(arm){diffuseColor.rgb=trait(11).rgb*(.95+.07*noise3(q*vec3(40.,22.,40.)));if(q.y<.272)diffuseColor.rgb=trait(2).rgb;}}
 if(arm&&trait(8).w>.5&&q.x>0.&&q.y<.322&&q.y>.283)diffuseColor.rgb=q.y<.306&&q.y>.299?vec3(.01,.015,.04):vec3(.92,.66,.04);
 if(arm&&abs(vArm-.52)<.03)diffuseColor.rgb*=.72;
 if(!gl_FrontFacing)diffuseColor.rgb*=.42;}`}
 const wear=(o,row)=>{o.geometry=shirtGeo;o.frustumCulled=false;o.matrixAutoUpdate=false;o.matrix.identity();o.material.side=T.DoubleSide;o.material.userData.row=row;skinned(o.material,'shirt',shirtLook);const d=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});d.userData.row=row;o.customDepthMaterial=skinned(d,'shirt-depth',{row:shirtLook.row,rowValue:'uRow'})}
 shirts.forEach(wear)
 // Match official: black yoke and collar, chest pockets with cards and pen, badge
 const official=mesh(torso,makeJerseyMaterial());official.castShadow=official.receiveShadow=desktopGPU;wear(official,22)
 official.material.map=surface(1024,512,c=>{
  c.fillStyle='#f2b616';c.fillRect(0,0,1024,512);
  c.fillStyle='rgba(0,0,0,.05)';for(let y=0;y<512;y+=10)c.fillRect(0,y,1024,3)
  c.fillStyle='#14181f';c.fillRect(0,0,1024,92);c.beginPath();for(const x of [0,512,1024]){c.moveTo(x-250,92);c.quadraticCurveTo(x,150,x+250,92)}c.fill()
  for(const x of [256,768]){c.fillStyle='#14181f';c.fillRect(x-24,0,48,512)}
  c.fillStyle='#14181f';c.fillRect(0,498,1024,14)
  for(const x of [96,928]){c.strokeStyle='#14181f';c.lineWidth=4;c.strokeRect(x-44,196,88,92);c.fillStyle='#14181f';c.fillRect(x-44,196,88,20)}
  c.fillStyle='#d8242f';c.fillRect(66,186,16,12);c.fillStyle='#f5f7fa';c.fillRect(108,178,6,20)
  c.fillStyle='#f5f7fa';c.beginPath();c.arc(928,164,24,0,7);c.fill();c.fillStyle='#1d56a5';c.beginPath();c.arc(928,164,19,0,7);c.fill();c.fillStyle='#ffd24a';c.font='900 22px Arial';c.textAlign='center';c.fillText('★',928,172)
 })
 official.visible=false
 const M=new T.Matrix4(),col=new T.Color()
 return {rest,headScale:new T.Vector3(.95,.95,.95),official,body,hair,
  begin(){for(const m of [...body,...hair])m.count=0;official.visible=false},
  bone(row,b,world){ // world * translate(-rest)
   const e=world.elements,r=rest[b],o=(row*WIDTH+b*3)*4
   for(let j=0;j<3;j++){data[o+j*4]=e[j];data[o+j*4+1]=e[4+j];data[o+j*4+2]=e[8+j];data[o+j*4+3]=e[12+j]-e[j]*r[0]-e[4+j]*r[1]-e[8+j]*r[2]}
  },
  trait(row,i,color,w){const o=(row*WIDTH+39+i)*4;col.set(color);data[o]=col.r;data[o+1]=col.g;data[o+2]=col.b;data[o+3]=w},
  dress(row,o){
   const id=[o.name,o.skin,o.main,o.accent,o.shortCol,o.sockCol,o.cuffCol,o.keeper,o.captain].join();if(o.referee)official.visible=true
   if(worn[row]?.id===id&&worn[row].look===o.look)return
   worn[row]={id,look:o.look}
   const l=o.look,b=l.bootKit,seed=[...o.name].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261),r=k=>(seed>>>k&255)/255
   col.set(o.skin);const deep=1-T.MathUtils.smoothstep(col.r*.3+col.g*.59+col.b*.11,.06,.34),set=(...a)=>this.trait(row,...a)
   set(0,o.skin,+o.keeper);set(1,o.main,deep*(.7+.4*r(0))-(1-deep)*.6*r(0));set(2,o.accent,(1-deep)*(1.1*r(8)-.5));set(3,o.shortCol,0)
   set(4,o.sockCol,l.facialHair);set(5,l.hair,l.style);set(6,l.hairRoot,0);set(7,b[0],r(16)*50);set(8,b[1],+o.captain)
   set(9,l.iris,l.bothWrists?2:l.wristTape||0);set(10,l.headbandWhite?'#f2f6fb':o.accent,+o.referee);set(11,o.cuffCol,0)
  },
  show(row,size){const k=size>NEAR?0:1;for(const m of [body[k],hair[k]])m.geometry.attributes.aRow.array[m.count++]=row;(shirts[row]||official).geometry=k?shirtFar:shirtGeo},
  end(){pose.needsUpdate=true;for(const m of [...body,...hair])m.geometry.attributes.aRow.needsUpdate=true}
 }
})()
