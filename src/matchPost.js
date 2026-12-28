// Desktop GPUs render to an HDR target, then add bloom and a floodlit colour grade. Other devices draw directly.
const drawMatch=(()=>{
 if(!desktopGPU||!R.capabilities.isWebGL2)return ()=>R.render(scene,cam)
 const target=samples=>new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples,depthBuffer:!!samples})
 const main=target(4),half=target(0),quarterA=target(0),quarterB=target(0),wideA=target(0),wideB=target(0)
 const quad=new T.Mesh(new T.PlaneGeometry(2,2)),flatCam=new T.OrthographicCamera(-1,1,1,-1,0,1)
 quad.frustumCulled=false
 const pass=(uniforms,fragment)=>new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 vUv;\n'+fragment})
 // Clamp the bright pass so one hot pixel cannot flicker across the whole glow.
 const bright=pass({map:{value:null}},`uniform sampler2D map;
void main(){vec3 c=min(texture2D(map,vUv).rgb,vec3(6.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.95,2.1,l),1.);}`)
 const blur=pass({map:{value:null},step:{value:new T.Vector2()}},`uniform sampler2D map;uniform vec2 step;
void main(){vec3 c=texture2D(map,vUv).rgb*.227;
c+=(texture2D(map,vUv+step*1.385).rgb+texture2D(map,vUv-step*1.385).rgb)*.316;
c+=(texture2D(map,vUv+step*3.231).rgb+texture2D(map,vUv-step*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}`)
 const grade=pass({map:{value:null},near:{value:null},far:{value:null}},`uniform sampler2D map,near,far;
void main(){
 vec3 c=texture2D(map,vUv).rgb+texture2D(near,vUv).rgb*.34+texture2D(far,vUv).rgb*.26;
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 c=gl_FragColor.rgb;
 c=mix(c,c*c*(3.-2.*c),.2);
 float l=dot(c,vec3(.2126,.7152,.0722));
 c=mix(vec3(l),c,.94);
 c*=mix(vec3(.95,1.,1.05),vec3(1.03,1.,.965),smoothstep(.1,.75,l));
 gl_FragColor=vec4(clamp(c,0.,1.),1.);
}`)
 function run(material,out){quad.material=material;R.setRenderTarget(out);R.render(quad,flatCam)}
 function soften(from,a,b){
  blur.uniforms.map.value=from.texture;blur.uniforms.step.value.set(1/a.width,0);run(blur,a)
  blur.uniforms.map.value=a.texture;blur.uniforms.step.value.set(0,1/a.height);run(blur,b)
 }
 return (w,h)=>{
  if(main.width!==w||main.height!==h)for(const [t,d] of [[main,1],[half,2],[quarterA,4],[quarterB,4],[wideA,12],[wideB,12]])t.setSize(Math.max(1,w/d|0),Math.max(1,h/d|0))
  R.setRenderTarget(main);R.render(scene,cam)
  bright.uniforms.map.value=main.texture;run(bright,half)
  soften(half,quarterA,quarterB);soften(quarterB,wideA,wideB)
  Object.assign(grade.uniforms.map,{value:main.texture});grade.uniforms.near.value=quarterB.texture;grade.uniforms.far.value=wideB.texture
  run(grade,null)
 }
})()
// Four roof lights throw four soft shadows from each player.
function floodShadow(){
 return surface(256,256,c=>{
  c.translate(128,128)
  for(const angle of [.62,Math.PI-.62,Math.PI+.62,-.62]){
   c.save();c.rotate(angle)
   const fade=c.createLinearGradient(0,0,122,0)
   fade.addColorStop(0,'rgba(2,10,8,.34)');fade.addColorStop(.55,'rgba(2,10,8,.15)');fade.addColorStop(1,'rgba(2,10,8,0)')
   c.filter='blur(3px)';c.fillStyle=fade
   c.beginPath();c.moveTo(0,-9);c.lineTo(122,-15);c.lineTo(122,15);c.lineTo(0,9);c.fill();c.restore()
  }
  const core=c.createRadialGradient(0,0,0,0,0,44)
  core.addColorStop(0,'rgba(2,10,8,.5)');core.addColorStop(1,'rgba(2,10,8,0)')
  c.fillStyle=core;c.fillRect(-128,-128,256,256)
 })
}
