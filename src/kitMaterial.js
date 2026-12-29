// Cloth, boots and gloves of the players and the referee. Colours come from the trait table, folds from the baked maps.
// Maps: kitFold (shirt) and kitWear (the rest): rg = tangent normal, b = shade between the folds.
const std=o=>new T.MeshStandardMaterial({roughness:.8,metalness:0,side:T.DoubleSide,envMapIntensity:.55,...o})
// asked for at compile time: ctx.tex is not usable yet while the game is still starting
const withMap=(mat,name)=>{mat.onBeforeCompile=s=>{s.uniforms.uFold={value:ctx.tex(name)}};return mat}
const head=`uniform sampler2D uFold;varying vec2 vFold;float shade=1.,gloss=.84,far=0.;
vec3 foldN(vec4 m,float k){vec2 p=(m.xy*2.-1.)*k;return vec3(p,sqrt(max(.08,1.-dot(p,p))));}
// Knitted loops; they fade out before they get smaller than a pixel, so nothing shimmers
float knit(vec2 g){float on=1.-smoothstep(.25,.7,length(fwidth(g)));if(on<=0.)return 0.;vec2 c=fract(vec2(g.x+.5*floor(g.y),g.y))-.5;return on*(.42-dot(c,c)*2.);}
// Seen from afar the folds shrink to a few pixels: draw them deeper there
float folds(){vec2 w=fwidth(vFold)*1024.;far=smoothstep(1.,5.,max(w.x,w.y));return max(.6,pow(texture2D(uFold,vFold).z*1.25,1.05+.95*far));}
// Plain cloth next to the painted shirt: the painting is a little darker than the bare kit colour, and the official's yellow is its own
vec3 cloth(vec3 c){return trait(10).w>.5?vec3(.86,.599,.012):c*(trait(0).w>.5?.80:.88);}
float line(float x,float at,float half_){float w=fwidth(x)*.75;return 1.-smoothstep(half_-w,half_+w,abs(x-at));}
float edge(float x,float at){float w=fwidth(x)*.75+1e-6;return smoothstep(at-w,at+w,x);}
`
// Grazing light catches the fibres; the shade map darkens the valleys
const light=(k,deep=1)=>`{float g=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.),pale=smoothstep(.25,.6,dot(diffuseColor.rgb,vec3(.3,.6,.1))),white=pale*smoothstep(.3,.7,diffuseColor.b);
 reflectedLight.indirectDiffuse+=(diffuseColor.rgb*.75+.04)*g*(1.-pale)*${k.toFixed(2)};reflectedLight.directDiffuse*=1.-.35*g*pale;
 float s=mix(1.,mix(shade,1.,.5*pale),${deep.toFixed(2)});vec3 c=mix(vec3(s),pow(vec3(s),vec3(1.12,1.,.72)),white);reflectedLight.indirectDiffuse*=c*(.55+.45*s);reflectedLight.directDiffuse*=.35+.65*c;reflectedLight.indirectSpecular*=s;reflectedLight.directSpecular*=s;}`
const part=(mat,o,map='kitWear')=>({material:withMap(mat,map),shadow:true,...o,vertexHead:'attribute vec2 uvFold;varying vec2 vFold;'+(o.vertexHead||''),shape:'vFold=uvFold;'+(o.shape||''),fragmentHead:head+(o.fragmentHead||''),rough:'roughnessFactor=gloss;'})
// Raised thighs and arms: how far, 0..1, on the side of this vertex
const reach=`vec3 turned(float b,vec3 d){return normalize(mat3(boneOf(b))*d);}
float armUp(float x){float b=x>0.?6.:14.,s=sign(x);return smoothstep(-.1,.75,dot(turned(b,vec3(.661*s,-.75,0.)),turned(2.,vec3(0.,1.,0.))));}
`
// The front of the shirt lies on the belly side of a raised thigh, however far it is raised (kitBake.py checks the same sums)
const drape=`void drape(inout vec3 p,inout vec3 nor,float front,float side){
 mat4 P=boneOf(0.),I=inverse(P),m=I*(boneOf(aBone.x)*aWgt.x+boneOf(aBone.y)*aWgt.y+boneOf(aBone.z)*aWgt.z+boneOf(aBone.w)*aWgt.w)/dot(aWgt,vec4(1.));float inn=.0025*(1.-dot(nor,normalize(vec3(p.x,0.,p.z)))); // the turned-in edge stays a little further inside
 vec3 x=(m*vec4(p,1.)).xyz,D=vec3(0.),N=vec3(0.);
 for(int i=0;i<2;i++){float s=i==0?1.:-1.;vec3 a=normalize(mat3(I)*mat3(boneOf(i==0?9.:17.))*vec3(.098*s,-.992,.082)),n=normalize(cross(a,vec3(1.,0.,0.))),o=cross(n,a),q=x-vec3(.1124*s,.9667,0.);
  float u=dot(q,o),t=dot(q,a),h=dot(q,n),v=abs(u),on=(1.-smoothstep(.88,.985,-a.y))*smoothstep(-.07,.02,t)*(1.-smoothstep(.42,.52,t));
  float e=.130*(1.-.30*smoothstep(.03,.11,v)-.70*smoothstep(.09,.21,v))*(1.-.60*(1.-smoothstep(.34,.94,-a.y))*(1.-smoothstep(-.02,.13,t)))-h-inn,d=front*on*min(.5*(e+sqrt(e*e+.0004)),.26);
  float l=.105*sqrt(clamp(1.-h*h/.0196,0.,1.))-u*s-inn,w=clamp(side*s,0.,1.)*on*min(.5*(l+sqrt(l*l+.0001)),.06);
  D+=d*(n+.45*a)+w*s*o;N+=n*smoothstep(.02,.16,d);}
 mat3 b=inverse(mat3(m));p+=b*D;nor=normalize(b*(normalize(mat3(m)*nor)+1.2*N));}
`
const kitVary='varying vec2 vKit;',keeperOnly='if(trait(0).w<.5)bodyP=vec3(0.);'
const shirt=part(std(),{vertexHead:'attribute vec2 aKit;'+kitVary+reach+drape,shape:`vKit=aKit;{float low=1.-smoothstep(1.36,1.42,position.y),side=low*smoothstep(.12,.17,abs(position.x)),front=(low-.8*side)*smoothstep(-.05,.05,position.z);if(front+side>0.&&(aKit.x<.5||(aKit.x>2.5&&aKit.y<.5)))drape(bodyP,bodyN,front,side*sign(position.x));
 float top=smoothstep(1.36,1.43,position.y)*smoothstep(.09,.16,abs(position.x));if(top>0.&&aKit.x<1.5)bodyP+=bodyN*.012*armUp(position.x)*top*(1.-smoothstep(.24,.36,abs(position.x)));}
 if(trait(0).w>.5&&abs(aKit.x-1.)<.3)bodyP-=bodyN*.019*smoothstep(.55,.95,aKit.y);if(trait(0).w>.5&&aKit.x>2.5&&aKit.y>.5)bodyP=vec3(0.,1.2,0.);`,fragmentHead:kitVary,
 paint:`{shade=folds();float kind=floor(vKit.x+.5),t=vKit.y;vec2 k=vUvB*vec2(420.,250.);
 if(kind==1.&&!gl_FrontFacing&&trait(0).w>.5)discard; // the keeper's long sleeve starts here
 if(kind==1.||(kind==3.&&t>.5)){vec3 a=trait(2).rgb;diffuseColor.rgb=cloth(trait(11).rgb);k=vFold*vec2(420.,390.);
  if(trait(0).w<.5&&trait(10).w<.5)diffuseColor.rgb=mix(diffuseColor.rgb,a,edge(t,.915));
  if(kind==1.){shade*=1.-.30*line(t,.012,.010)-.22*line(t,.90,.004)*step(trait(0).w,.5);
   if(trait(8).w>.5&&vRest.x>0.){float b=abs(t-.64);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.80,.56,.03),vec3(.012,.018,.05),max(1.-edge(b,.035),edge(b,.135))),1.-edge(b,.165));}}
  else shade*=.85;}
 else if(kind==2.){float on=1.-smoothstep(.2,.6,fwidth(vUvB.x)*200.);diffuseColor.rgb=trait(10).w>.5?vec3(.012):trait(2).rgb;shade=.95+.12*sin(vUvB.x*1257.)*on;shade*=1.-.4*line(t,.02,.05);shade*=1.-.45*smoothstep(.62,.95,t);}
 diffuseColor.rgb*=1.-.16*knit(k);if(!gl_FrontFacing){diffuseColor.rgb=cloth(trait(1).rgb)*.72;shade=max(shade,.8);}}`, // the print does not show on the inside
 normal:'if(vKit.x<1.5)normal=perturb(normal,foldN(texture2D(uFold,vFold),1.9+1.3*far),vFold);',light:light(.07)},'kitFold')
const shorts=part(std(),{paint:`{shade=folds();vec2 q=vec2(vUvB.x>.5?(vUvB.x-.51)/.49:vUvB.x/.49,vUvB.y);vec3 a=trait(2).rgb;diffuseColor.rgb=trait(3).rgb;
 float off=abs(q.x-.5);float stripe=1.-edge(off,.020+.012*q.y);diffuseColor.rgb=mix(diffuseColor.rgb,a,stripe*(1.-trait(10).w)*step(.05,q.y));
 shade*=1.-.25*line(off,.024+.012*q.y,.0014);shade*=1.-.28*line(q.y,.966,.0022);shade*=1.-.2*line(q.x,.004,.003)*step(q.y,.5);
 if(q.y<.07)shade*=.85+.15*sin(q.x*900.)*(1.-smoothstep(.2,.6,fwidth(q.x)*143.));
 diffuseColor.rgb*=1.-.15*knit(vFold*vec2(420.,420.));if(!gl_FrontFacing){diffuseColor.rgb*=.4;shade=max(shade,.7);}}`,
 normal:'normal=perturb(normal,foldN(texture2D(uFold,vFold),1.9+1.3*far),vFold);',light:light(.07)})
const socks=part(std(),{paint:`{shade=texture2D(uFold,vFold).z*1.25;gloss=.92;float y=vRest.y;vec3 a=trait(2).rgb,c=trait(4).rgb;
 float cuff=edge(y,.4392);diffuseColor.rgb=mix(c,mix(cloth(trait(1).rgb),a,trait(10).w),cuff);
 float bands=max(line(y,.4290,.0038),line(y,.4155,.0038));diffuseColor.rgb=mix(diffuseColor.rgb,mix(a,cloth(trait(1).rgb),trait(10).w),bands);
 shade*=1.-.35*line(y,.4385,.0012);float r=fract(vUvB.x*2.)*96.;shade*=1.-.16*(.5+.5*sin(r*6.2832))*(1.-smoothstep(.2,.6,fwidth(r)));
 diffuseColor.rgb*=1.-.12*knit(vec2(r*2.,y*420.));if(!gl_FrontFacing)diffuseColor.rgb*=.3;}`,
 normal:'normal=perturb(normal,foldN(texture2D(uFold,vFold),1.5),vFold);',light:light(.07)})
const boots=part(std({roughness:.4,envMapIntensity:.9}),{vertexHead:'attribute vec2 aKit;'+kitVary,shape:'vKit=aKit;',fragmentHead:kitVary,
 paint:`{vec3 a=trait(7).rgb,b=trait(8).rgb;float kind=floor(vKit.x+.5),u=vUvB.x,v=vUvB.y,d=abs(fract(u+.5)-.5);shade=1.;
 if(kind<.5){shade=texture2D(uFold,vFold).z*1.25;gloss=.36;diffuseColor.rgb=a;
  float knitted=1.-edge(v+.10*(1.-smoothstep(0.,.10,d)),.20),seam=.36+.30*smoothstep(.10,.40,d);
  float heel=edge(d,.35)*edge(v,.21);diffuseColor.rgb=mix(a,mix(a,b,.75),heel);
  float low=edge(v,seam)*(1.-heel);diffuseColor.rgb*=1.-.10*low;
  diffuseColor.rgb=mix(diffuseColor.rgb,b,smoothstep(.72,1.02,v+.10*sin(d*9.)));
  if(knitted>.5){diffuseColor.rgb=mix(a,b,.35)*(1.-.2*knit(vec2(u*150.,v*90.)));gloss=.85;}
  float tongue=(1.-edge(d,.049))*edge(v,.14)*(1.-edge(v,.64));diffuseColor.rgb=mix(diffuseColor.rgb,mix(a,b,.6)*.7,tongue);gloss=mix(gloss,.8,tongue);
  if(!gl_FrontFacing)diffuseColor.rgb=vec3(.02);}
 else if(kind<1.5){diffuseColor.rgb=mix(b,vec3(.8),.06);gloss=.3;}
 else if(kind<2.5){diffuseColor.rgb=mix(b,a,.25)*.8;gloss=.32;}
 else if(kind<3.5){diffuseColor.rgb=mix(a,vec3(.75),.35);gloss=.3;}
 else{diffuseColor.rgb=mix(b,vec3(.9),.15);gloss=.85;shade=.95-.15*step(.5,fract(u*9.+v));}}`,
 normal:'if(vKit.x<.5)normal=perturb(normal,foldN(texture2D(uFold,vFold),1.2),vFold);',light:light(.10)})
const gloves=part(std({roughness:.7}),{vertexHead:'attribute vec2 aKit;'+kitVary,shape:keeperOnly+'vKit=aKit;',fragmentHead:kitVary,
 paint:`{float palm=smoothstep(-.10,.10,vKit.x),t=vKit.y,w=(vUvB.x-.5)*.26;vec3 a=trait(2).rgb,m=cloth(trait(1).rgb);gloss=.9;shade=1.;
 vec3 latex=vec3(.80,.81,.80)*(1.-.10*noise3(vRest*900.)*(1.-smoothstep(.3,1.,length(fwidth(vRest*900.)))));
 vec3 back=mix(vec3(.80,.82,.84),m,1.-edge(t,.052));float rib=.5+.5*sin(t*420.+abs(w)*160.);back*=1.-.22*rib*step(.02,t)*(1.-smoothstep(.2,.7,fwidth(t)*67.));
 back=mix(back,a,line(t,.092,.004)+line(t,.106,.0025));
 diffuseColor.rgb=mix(back,latex,palm);shade*=1.-.35*(1.-smoothstep(.0,.16,abs(vKit.x)))*step(.0,t);
 if(t<.004){diffuseColor.rgb=m*.35+.01;float strap=1.-edge(abs(t+.026),.016);diffuseColor.rgb=mix(diffuseColor.rgb,mix(a,vec3(.9),.25),strap);shade*=1.-.4*line(abs(t+.026),.017,.0015);gloss=.7;}
 if(!gl_FrontFacing)diffuseColor.rgb*=.2;}`,light:light(.07)})
const ksleeves=part(std(),{shape:keeperOnly+'bodyP-=bodyN*.007*smoothstep(.86,.95,uv.y);', // the end slips under the glove cuff
 paint:`{shade=texture2D(uFold,vFold).z*1.25;diffuseColor.rgb=cloth(trait(11).rgb)*(1.-.14*knit(vFold*vec2(420.,420.)));
 float side=abs(fract(vUvB.x+.25)-.5);diffuseColor.rgb=mix(diffuseColor.rgb,trait(2).rgb,line(side,0.,.022)*.9);if(!gl_FrontFacing)diffuseColor.rgb*=.3;}`,
 normal:'normal=perturb(normal,foldN(texture2D(uFold,vFold),1.6),vFold);',light:light(.07)})
// Match official: yellow shirt, black yoke and side panels, chest pockets and a badge (1024 x 512, u=0 at the front centre)
function refereeShirt(c){
 const W=1024,H=512,Y='#f3cf1d',K='#15171c';c.fillStyle=Y;c.fillRect(0,0,W,H)
 c.fillStyle='rgba(20,20,10,.05)';for(let y=40;y<H;y+=9)c.fillRect(0,y,W,2)
 for(const x of [256,768]){c.fillStyle=K;c.beginPath();c.moveTo(x-34,H);c.quadraticCurveTo(x-10,330,x-26,170);c.lineTo(x+26,170);c.quadraticCurveTo(x+10,330,x+34,H);c.fill()}
 c.fillStyle=K;c.fillRect(0,0,W,46);c.fillRect(0,H-9,W,9)
 for(const x of [0,W]){c.beginPath();c.moveTo(x-8,40);c.lineTo(x+8,40);c.lineTo(x+7,128);c.lineTo(x-7,128);c.fill();c.fillStyle=Y;c.fillRect(x-1,44,2,80);c.fillStyle=K} // placket
 for(const x of [84,W-84]){
  c.fillStyle='rgba(0,0,0,.10)';c.fillRect(x-37,152,74,86);c.fillStyle=Y;c.fillRect(x-35,150,70,84)
  c.strokeStyle='rgba(60,48,0,.55)';c.lineWidth=2;c.strokeRect(x-35,150,70,84);c.setLineDash([4,3]);c.strokeStyle='rgba(60,48,0,.45)';c.strokeRect(x-31,154,62,76);c.setLineDash([])
  c.fillStyle=K;c.beginPath();c.moveTo(x-37,148);c.lineTo(x+37,148);c.lineTo(x+37,164);c.lineTo(x,174);c.lineTo(x-37,164);c.fill();c.fillStyle='#d9dce2';c.beginPath();c.arc(x,166,2.6,0,7);c.fill()}
 const x=84,y=112;c.fillStyle='#f4f6f8';c.beginPath();c.arc(x,y,20,0,7);c.fill();c.fillStyle='#1c4f98';c.beginPath();c.arc(x,y,16.5,0,7);c.fill()
 c.strokeStyle='#f4f6f8';c.lineWidth=3;c.beginPath();c.arc(x,y,9,0,7);c.stroke();c.beginPath();c.moveTo(x-14,y);c.lineTo(x+14,y);c.stroke()
}
return {shirt,shorts,socks,boots,gloves,ksleeves,refereeShirt}
