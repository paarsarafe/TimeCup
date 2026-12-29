// Who somebody is, worked out from the four random numbers in trait 13: sixteen independent axes from -1 to 1.
// One function moves skin, eyes, lashes, beard and hair alike, so nothing comes apart. part: 0 skin and what grows on it, 1 eyeball, 2 hair.
const PERSON=`mat4 axes(vec4 o){mat4 m;for(int i=0;i<4;i++){vec4 v=fract(o*mat4(97.3,57.1,31.7,11.9, 41.3,89.9,17.7,63.1, 23.9,37.3,101.1,71.7, 67.7,13.1,53.9,83.3)+o.yzwx*(float(i)*29.3+3.7))*2.-1.;m[i]=sign(v)*pow(abs(v),vec4(.75));}return m;}
float near(vec3 p,vec3 c,vec3 r){p=(p-c)/r;return exp(-dot(p,p));}
vec3 person(vec3 v,mat4 k,float strong,float mood,int part){
 if(v.y<1.48)return vec3(0.);
 float s=v.x<0.?-1.:1.;vec3 p=vec3(abs(v.x),v.yz),c=vec3(.0312,1.6888,.1366),d=p-c,o=vec3(0.),q=part==1?c:p;float w=length(d);
 // eye opening, tilt and distance: the lids slide round a ball that keeps its place in them
 float a=(k[2].z*.060+.035)*(part==1?0.:1.),open=1.+.15*k[2].y+.03-.10*max(mood,0.)-.10*max(-mood,0.),free=smoothstep(.0165,.029,w);
 vec3 e=vec3(d.x*cos(a)-d.y*sin(a),d.y*cos(a)+d.x*sin(a),d.z);if(part==0){e.y*=open;e*=w/max(length(e),1e-5);}
 e.x+=k[2].x*.0021*smoothstep(0.,.013,p.x);o+=(e-d)*(1.-smoothstep(.017,.036,w));
 vec4 A=k[0],B=k[1],D=k[3];float jaw=clamp(A.x+.35*strong,-1.2,1.2),full=k[2].w*.85+.2;
 float g=near(q,vec3(.056,1.597,.085),vec3(.032,.030,.055));o+=vec3(.0068,-.0022,0.)*jaw*g;                       // jaw angle
 g=near(q,vec3(0.,1.578,.150),vec3(.030,.021,.036));o+=vec3(q.x*.20*A.x,-.0030*A.z,.0050*A.z)*g;                   // chin
 g=near(q,vec3(.053,1.662,.116),vec3(.020,.014,.032));o+=vec3(.0032,0.,.0018)*A.w*g*free;                          // cheekbone
 g=near(q,vec3(.048,1.628,.126),vec3(.018,.018,.032));o+=vec3(.0042,0.,.0022)*full*g;                              // cheek, hollow to full
 g=near(q,vec3(0.,1.650,.178),vec3(.017,.014,.026));o+=vec3(0.,-.0042*B.x,.0036*B.w)*g;                            // nose length, how far it stands out
 g=near(q,vec3(.0135,1.6455,.163),vec3(.009,.010,.017));o.x+=(.0031*B.y-.0004)*g;                                  // nostrils
 g=near(q,vec3(0.,1.674,.170),vec3(.013,.014,.018));o+=vec3(q.x*.24*B.y,0.,.0030*B.z)*g*free;                      // bridge, straight to humped
 float b=A.y*.5+D.w*.5;g=near(q,vec3(.028,1.709,.156),vec3(.027,.010,.026));o+=vec3(0.,-.0022,.0032)*b*g*free;     // brow ridge
 g=near(q,vec3(0.,1.742,.150),vec3(.055,.022,.040));o.z-=.0040*b*g;                                                // forehead, upright to sloping
 g=near(q,vec3(0.,1.6173,.160),vec3(.030,.0105,.024));o+=vec3(q.x*.10*D.y,(q.y-1.6173)*(.46*D.x+.06),.0017*D.x)*g; // lips, full to thin; mouth width
 if(part==0){g=smoothstep(.0690,.0755,p.x)*smoothstep(1.634,1.642,p.y)*smoothstep(1.7015,1.6965,p.y)*smoothstep(.034,.042,p.z)*smoothstep(.077,.070,p.z);o+=(vec3(.004,0.,0.)+(p-vec3(.0705,1.672,.056))*.17)*D.z*g;} // ears
 // mood: 1 joy, -1 effort
 float j=max(mood,0.),f=max(-mood,0.);
 g=near(q,vec3(.0235,1.6165,.153),vec3(.012,.010,.018));o+=(vec3(0.,.0019,0.)+vec3(.0040,.0050,-.0020)*j+vec3(.0035,-.0012,-.0010)*f)*g;
 g=near(q,vec3(.041,1.652,.136),vec3(.017,.015,.030));o+=vec3(.0010,.0030,.0028)*(j+.45*f)*g*free;
 g=near(q,vec3(.017,1.706,.158),vec3(.015,.010,.022));o+=vec3(-.0018,-.0036,.0010)*f*g*free;
 o.x*=smoothstep(0.,.006,p.x); // the two halves meet at the middle
 // the whole head: narrow or broad, short or long below the eyes
 float neck=smoothstep(1.505,1.585,v.y);o.x+=(p.x+o.x)*.040*D.w*neck;o.y+=min(0.,p.y-1.668)*.085*A.y*smoothstep(1.500,1.570,v.y)*smoothstep(-.02,.06,p.z);
 return vec3(o.x*s,o.yz);}
`
const FACE='attribute vec4 xA,xB,xC,xF;'+PERSON,
 // the third source face is minus the other two
 MORPH=part=>`vec4 who=trait(12);float fa=who.x-who.z,fe=who.y-who.z;mat4 axis=axes(trait(13));float mood=trait(11).w;vec3 self=person(position,axis,who.w,mood,${part});
 bodyP+=fa*xA.xyz+fe*xB.xyz+self;bodyN=normalize(bodyN+10.*(fa*vec3(xA.w,xB.w,xC.x)+fe*xC.yzw));
`
const material=o=>new T.MeshStandardMaterial(o),bind=(m,maps)=>{m.onBeforeCompile=s=>{for(const [n,t] of Object.entries(maps))s.uniforms[n]={value:t}};return m}
const samplers=(...n)=>'uniform sampler2D '+n.join(',')+';\n'
const HAIRLINE=`float scalpHair(vec3 p,float h,float style){ // how dense the short hair under each style is
 h+=(noise3(p*vec3(1000.,330.,1000.))-.5)*.011;float f=smoothstep(-.011,.012,h),y=p.y+.10*(p.z-.05)*step(p.z,.05);
 float low=style<.5?smoothstep(1.668,1.742,y):style<1.5?smoothstep(1.635,1.715,y):style<2.5?.62+.38*smoothstep(1.640,1.680,y):style<3.5?.97:style<5.5?1.:style<6.5?.12+.88*smoothstep(1.660,1.725,y):1.;
 return f*low;}
float beardZone(vec3 p){float x=abs(p.x),t=clamp((x-.028)/.044,0.,1.),edge=x<.028?1.637-.013*smoothstep(.017,.028,x):1.624+.064*pow(t,1.25);
 float d=smoothstep(mix(.004,.008,smoothstep(.018,.045,x)),-mix(.004,.024,smoothstep(.018,.045,x)),p.y-edge)*smoothstep(1.550,1.580,p.y-.45*clamp(.10-p.z,0.,.06))*smoothstep(.046,.080,p.z+.25*(1.69-p.y));
 float lips=exp(-pow(x/.0245,4.)-pow((p.y-1.617)/.0088,4.)),bare=.7*exp(-pow((x-.013)/.007,2.)-pow((p.y-1.6035)/.0045,2.));
 return clamp(d*(1.+.7*smoothstep(1.620,1.625,p.y)*smoothstep(.034,.026,x))*(1.-min(1.,lips*1.35))*(1.-bare),0.,1.);}
float thin(float d,float s){return smoothstep(1.-d,1.32-d,s)*smoothstep(0.,.08,d);} // fewer and fewer drawn hairs towards an edge
float strands(float d,float s){return smoothstep(1.05-d*1.3,1.45-d*1.3,s+.2)*smoothstep(0.,.12,d);}
`
const LOCKS=`#undef OPAQUE
uniform sampler2D uHair;varying vec3 vLock;vec3 gStrand;
// coverage kept up in the distance, edges one pixel soft, so locks neither vanish nor crawl
float coverage(float a){vec2 d=fwidth(vUvB)*vec2(1024.,512.);a*=1.+.30*max(0.,log2(max(d.x,d.y)));return clamp((a-.42)/max(fwidth(a),.0001)+.5,0.,1.);}
`
// highlights that run along the strands, as on real hair
const SHINE=`{vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 s0=dFdx(vUvB),s1=dFdy(vUvB);float j=s0.x*s1.y-s1.x*s0.y;
 vec3 t=(q1*s0.x-q0*s1.x)*sign(j);t=normalize(t+1e-9);t=normalize(t+geometryNormal*(gStrand.b-.5)*.55);
 reflectedLight.directSpecular=vec3(0.);reflectedLight.directDiffuse=vec3(0.);reflectedLight.indirectSpecular*=.35*gStrand.g;
 #if NUM_DIR_LIGHTS>0
 for(int i=0;i<NUM_DIR_LIGHTS;i++){vec3 L=directionalLights[i].direction,h=normalize(L+geometryViewDir);float a=dot(t,h),b=sqrt(max(0.,1.-a*a)),w=smoothstep(-.25,.45,dot(geometryNormal,L));
  reflectedLight.directDiffuse+=directionalLights[i].color*clamp((dot(geometryNormal,L)+.30)/1.30,0.,1.)*diffuseColor.rgb*RECIPROCAL_PI*mix(.55,.92,gStrand.g);
  reflectedLight.directSpecular+=directionalLights[i].color*w*gStrand.g*(.016*pow(b,90.)+diffuseColor.rgb*.34*pow(b,14.))*gLockShine;}
 #endif
}`
const hairMaterial=()=>bind(material({roughness:.62,side:T.DoubleSide,alphaToCoverage:true}),{uHair:ctx.tex('skinHair')})
const LOCK={material:hairMaterial(),vertexHead:'attribute vec3 xA,xB,xF;varying vec3 vLock;'+PERSON,
 shape:`vLock=xF;vec4 who=trait(12);bodyP+=(who.x-who.z)*xA+(who.y-who.z)*xB+person(position,axes(trait(13)),who.w,0.,2);`,
 fragmentHead:LOCKS+'float gLockShine;',
 paint:`{gStrand=texture2D(uHair,vUvB).rgb;float kind=vLock.x,t=vLock.y,a=1.;vec3 tip=trait(5).rgb,root=mix(trait(6).rgb,tip,.45);gLockShine=.8;float fair=smoothstep(.04,.35,dot(tip,vec3(.3,.59,.11)));root=mix(root,tip,.45*fair);
 if(kind<2.5)a=coverage(gStrand.g);
 else if(kind>6.5){vec3 q=vRest+.0022*vec3(noise3(vRest*210.),noise3(vRest*210.+7.),noise3(vRest*210.+13.));float n=.5*noise3(q*150.)+.5*(1.-abs(2.*noise3(q*330.)-1.));a=coverage(clamp((n-mix(.10,.62,t)-(1.-vLock.z)*.55)*2.2+.42,0.,1.));gStrand=vec3(n,1.,n);}
 else if(kind<3.5){float n=noise3(vRest*1150.);a=coverage(clamp((n-t*.52-(1.-vLock.z)*.7)*1.9+.25,0.,1.));gStrand=vec3(.45+.5*n,1.,n);gLockShine=.5;}
 if(a<.04)discard;diffuseColor.a=a;
 float s=gStrand.r;vec3 c=mix(root,tip,smoothstep(.0,.55,t))*mix(.62+.66*s,.82+.32*s,fair)*mix(.86,1.05,smoothstep(0.,.6,t))*(.96+.08*vLock.z);
 if(kind>1.5&&kind<2.5){c=mix(root,tip,smoothstep(.2,.8,t))*mix(.62+.60*s,.66+.36*s,fair)*mix(.80,1.04,t);gLockShine=.28;}
 if(kind>6.5){c=mix(root,tip,smoothstep(.0,.7,t))*mix(.42+1.05*s,.42+.86*s,fair)*mix(.62,1.04,t);gLockShine=.30;}
 if(kind>3.5&&kind<4.5){c=trait(10).rgb*(.88+.12*noise3(vRest*vec3(900.,500.,900.)));gLockShine=0.;}
 if(kind>4.5&&kind<5.5){c=mix(root,tip,smoothstep(.3,1.,t))*(.30+.95*s);gLockShine=.6;}
 if(kind>5.5&&kind<6.5){c=mix(root,tip,.45)*(.75+.35*noise3(vRest*vec3(420.,90.,420.)));gLockShine=.5;}
 gStrand.g=smoothstep(.0,.6,t);
 diffuseColor.rgb=c;}`,
 rough:'roughnessFactor=.8;',normal:'normal=normalize(vNormal);',light:SHINE}
return {
 ...Object.fromEntries([0,1,2,3,4,5,6,7].map(i=>['hair'+i,LOCK])),
 skin:{material:bind(material({roughness:.5}),{uTone:ctx.tex('skinTone'),uForm:ctx.tex('skinShape'),uMask:ctx.tex('skinMask'),uMask2:ctx.tex('skinMask2')}),vertexHead:FACE,
  shape:MORPH(0)+`
 if(position.y>1.48){ // shade the person's own shape: the same function a step to either side
  vec3 u=normalize(cross(normal,vec3(.31,.22,.93))),v=cross(normal,u);const float e=.0012;
  bodyN=normalize(bodyN+normalize(cross(u*e+person(position+u*e,axis,who.w,mood,0)-self,v*e+person(position+v*e,axis,who.w,mood,0)-self))-normal);}
 // build thickens bare skin only; skin inside the sleeve (hem .167 m down the arm) the sock (top at y .478) and the shorts (hem at y .642) is tucked in, so it never pokes through
 if(position.y<1.42){vec3 q=vec3(abs(position.x),position.yz);float bare=q.y>.86?smoothstep(.158,.182,dot(q-vec3(.19,1.4,0.),vec3(0.7425,-0.6643,0.0867)))*step(.118,q.x):smoothstep(.470,.496,q.y)*smoothstep(.638,.600,q.y);
  // slim to strong: most on the bellies of the muscles, nothing at the hand
  float arm=q.y>.86?.30+exp(-pow((q.x-.345)/.036,2.))+.9*exp(-pow((q.x-.435)/.040,2.)):.75;arm*=q.y>.86?smoothstep(.545,.505,q.x):1.;bodyP+=normal*mix(-.003,(.0008+who.w*.0052)*arm,bare);}
 bodyP+=normal*who.w*.0040*step(abs(position.x),.118)*smoothstep(1.500,1.525,position.y)*smoothstep(1.595,1.560,position.y);
 {vec3 q=vec3(abs(position.x),position.yz);bodyP-=normal*.020*(1.-smoothstep(.105,.150,dot(q-vec3(.19,1.4,0.),vec3(.7425,-.6643,.0867))))*smoothstep(.105,.135,q.x)*(1.-smoothstep(1.47,1.50,q.y))*smoothstep(1.23,1.27,q.y);}
 if(trait(0).w>.5&&abs(position.x)>.2&&position.y>.9)bodyP=vec3(sign(position.x)*.215,1.40,.03); // keepers wear long sleeves and gloves`,
  fragmentHead:samplers('uTone','uForm','uMask','uMask2')+HAIRLINE+`float gHair,gWet,gAo,gTape,gOil;vec3 gMap;`,
  paint:`{
 vec3 q=texture2D(uTone,vUvB).rgb,m=texture2D(uMask,vUvB).rgb,k=texture2D(uMask2,vUvB).rgb,f=texture2D(uForm,vUvB).rgb;q=q*q*2.6;gMap=f*2.-1.;gAo=f.b;{vec3 e=(vec3(abs(vRest.x),vRest.yz)-vec3(.031,1.690,.145))/vec3(.026,.017,.03);gAo=mix(gAo,1.,.5*exp(-dot(e,e)));}
 vec4 who=trait(12),odd=trait(13),tone=trait(0),more=fract(odd*vec4(47.3,83.1,29.9,61.7));vec3 p=vRest;float dark=smoothstep(.30,.06,dot(tone.rgb,vec3(.3,.59,.11)));
 float l=dot(q,vec3(who.x,(1.-who.x)*(1.-.8*odd.w),(1.-who.x)*.8*odd.w));l=mix(1.,l,1.05);
 vec3 c=tone.rgb*mix(vec3(.95,.875,.85),vec3(1.),dark)*pow(vec3(max(l,.02)),vec3(.88,1.02,1.1));
 float red=m.r*(1.-.45*dark)*mix(.72,1.12,more.x);c*=mix(vec3(1.),vec3(1.08,.58,.55),red);
 c*=1.+.06*(noise3(p*38.)-.5)*(1.-dark);
 c*=pow(vec3(gAo),mix(vec3(.62,.95,1.05),vec3(.8),dark));
 float h=(k.r-.5)*.24,style=trait(5).w,face=trait(6).w,head=step(1.5,p.y);vec3 root=trait(6).rgb,tip=trait(5).rgb;
 float scalp=scalpHair(p,h,style)*head,x=abs(p.x);
 float a=scalp*mix(clamp(.35+.9*noise3(p*vec3(1300.,420.,1300.)),0.,1.),1.,smoothstep(.5,1.,scalp)*.8);
 // beard: 0 shaved shadow, 1 stubble, 2 full, 3 goatee
 float chin=smoothstep(.042,.021,x-.10*max(0.,1.60-p.y))*smoothstep(1.642,1.634,p.y),grow=face<.5?.10:face<1.5?.46:face<2.5?.98:mix(.16,.98,chin);
 float zone=beardZone(p)*(1.-smoothstep(-.006,.002,h))*head,soft=mix(1.,smoothstep(.004,-.030,p.y-1.624-.064*pow(clamp((x-.028)/.044,0.,1.),1.25)),(face>1.5&&face<2.5?0.:.85)*smoothstep(.026,.040,x)),dots=smoothstep(.40,.72,noise3(p*1500.)),fur=noise3(p*vec3(1150.,520.,1150.)),b=face>1.5?zone*grow*(.42+.5*fur):0.;
 b=max(b,dots*smoothstep(.0,1.,zone)*soft*(face<.5?.10:face<1.5?.52:.30));
 b=max(b,smoothstep(0.,1.,zone)*soft*(face<.5?.07:face<1.5?.34:0.)*(1.-dark*.3));
 c=mix(c,face<1.5?root*(.75+.9*m.b):mix(root*1.5,tone.rgb*.4,.3)*(.65+.8*fur),b);c=mix(c,mix(root,tip,style==3.?.2:.7)*(.6+.7*m.b),a*.94);
 float brow=(odd.y>.5?m.g:k.g)*mix(.35+.5*more.z,1.,smoothstep(.013,.024,x));c=mix(c,mix(root,tone.rgb*.35,.25)*.75,clamp(brow*mix(.95,1.75,more.y),0.,.93));
 gHair=max(max(a,b),brow);gWet=k.b;
 // wrist tape and the referee's watch strap
 gTape=0.;if(x>.4){vec3 e=vec3(.3965,1.21525,.02411),w=vec3(.54593,1.06683,.24791)-e,v=vec3(x,p.yz)-e;float t=dot(v,w)/dot(w,w),s=trait(9).w,on=s>1.5?1.:step(.5,s*sign(p.x));
  gTape=on*smoothstep(.835,.842,t)*smoothstep(.985,.978,t);c=mix(c,vec3(.80,.79,.76)*(.86+.14*sin(t*260.+noise3(p*60.)*2.)),gTape);
  if(trait(10).w>.5&&p.x>0.){float o=smoothstep(.898,.901,t)*smoothstep(.962,.959,t);c=mix(c,vec3(.012),o);gTape=max(gTape,o);}}
 gOil=smoothstep(.06,.0,x)*smoothstep(1.62,1.66,p.y)*head*(1.-gHair);
 diffuseColor.rgb=c;}`,
  rough:`{float s=noise3(vRest*210.)*.6+noise3(vRest*46.)*.4;roughnessFactor=mix(.56,.40,gOil)-.13*smoothstep(.45,.75,s);roughnessFactor=mix(roughnessFactor,.72,gHair);roughnessFactor=mix(roughnessFactor,.27,gWet);roughnessFactor=mix(roughnessFactor,.9,gTape);}`,
  normal:`{vec3 m=vec3(gMap.xy,0.);m.z=sqrt(max(.05,1.-dot(m.xy,m.xy)));m.xy*=1.-.8*gTape;normal=perturb(normal,m,vUvB);}`,
  light:`{
 #if NUM_DIR_LIGHTS>0
 for(int i=0;i<NUM_DIR_LIGHTS;i++){float d=dot(geometryNormal,directionalLights[i].direction),w=clamp((d+.32)/1.32,0.,1.)-clamp(d,0.,1.);
  reflectedLight.directDiffuse+=directionalLights[i].color*w*vec3(.42,.12,.05)*diffuseColor.rgb*RECIPROCAL_PI*(1.-gHair)*(1.-gTape)*gAo;}
 #endif
 float o=clamp(gAo*1.2-.1,0.,1.);o*=1.-.75*gHair;reflectedLight.directSpecular*=o;reflectedLight.indirectSpecular*=o*o;}`},
 fuzz:{material:hairMaterial(),vertexHead:FACE+'varying vec3 vLock;',
  shape:MORPH(0)+`bodyN=normal; // xF holds the lock data here, not a normal offset
 vLock=xF.xyz;{float kind=xF.x,face=trait(6).w;bool worn=kind<.5||(kind<2.5?face>1.5:trait(10).w>.5);if(!worn)bodyP=vec3(0.,1.6,.05);}`,
  fragmentHead:LOCK.fragmentHead,shadow:false,normal:LOCK.normal,light:LOCK.light,
  rough:'roughnessFactor=vLock.x>2.5?.16:.8;',
  paint:`{gStrand=texture2D(uHair,vUvB).rgb;float a=1.,t=vLock.y;vec3 c=mix(trait(6).rgb,trait(5).rgb,.25+.4*t)*(.40+.95*gStrand.r);gLockShine=.7;
 if(vLock.x>.5&&vLock.x<2.5){float only=trait(6).w<2.5?1.:smoothstep(.042,.021,abs(vRest.x)-.10*max(0.,1.60-vRest.y))*smoothstep(1.642,1.634,vRest.y);float n=noise3(vRest*vec3(1250.,560.,1250.));a=coverage(clamp((n-t*.34-(1.-vLock.z*only)*.95)*1.7+.20,0.,1.));c=mix(trait(6).rgb*1.5,trait(0).rgb*.4,.3)*(.6+1.*n)*(.85+.4*t);gStrand=vec3(n,1.,n);gLockShine=1.2;}
 if(vLock.x<.5)a=coverage(gStrand.g);if(vLock.x<.5){c=trait(6).rgb*.22;gLockShine=0.;}
 if(vLock.x>2.5){gLockShine=0.;float r=length(vUvB-.5)*2.;c=t>.5?mix(vec3(.004),vec3(.35,.75,.55),step(abs(vUvB.x-.5),.22)*step(abs(vUvB.y-.5),.07)):vec3(.02);}
 if(a<.04)discard;diffuseColor.a=a;gStrand.g=t;diffuseColor.rgb=c;}`},
 eyes:{material:bind(material({roughness:.08}),{uEye:ctx.tex('skinEye')}),vertexHead:FACE,shape:MORPH(1),shadow:false,
  fragmentHead:samplers('uEye')+'float gLid;vec2 gEye;',
  paint:`{vec2 p=vUvB*2.-1.;gEye=p;float r=length(p);const float I=.372;vec3 iris=trait(9).rgb;iris=mix(vec3(dot(iris,vec3(.3,.59,.11))),iris,.72)*.8;
 vec3 white=texture2D(uEye,.5+p*vec2(.5,-.5)*(r>I?1.06:.40/I)).rgb;white*=white;
 vec3 c=vec3(.39,.345,.315)*(.55+.55*white/.62);
 float g=dot(white,vec3(.33)),k=r/I;vec3 in_=iris*(.35+2.3*g)*(1.+.5*smoothstep(.75,.35,k))*mix(1.35,.7,smoothstep(-.3,.35,p.y));
 in_*=1.-.72*smoothstep(.78,1.,k);in_*=smoothstep(.30,.38,k);
 c=mix(in_,c,smoothstep(I-.022,I+.022,r));
 c=mix(c,vec3(.50,.20,.17),.55*smoothstep(.62,.95,abs(p.x)));
 gLid=smoothstep(.40,.06,p.y+.35*p.x*p.x)*smoothstep(-.75,-.25,p.y)*smoothstep(1.02,.55,abs(p.x));
 diffuseColor.rgb=c*mix(.38,1.08,gLid);}`,
  rough:'roughnessFactor=.09;',
  light:`{vec3 r=reflect(-geometryViewDir,geometryNormal);float w=min(.05,.45*length(fwidth(gEye))),s=smoothstep(.965-w,.985-w,dot(r,normalize(vec3(-.36,.50,.79))));reflectedLight.directSpecular+=vec3(1.1)*s*step(length(gEye),.5);reflectedLight.indirectSpecular*=mix(.25,1.,gLid);reflectedLight.directSpecular*=mix(.3,1.,gLid);}`}
}
