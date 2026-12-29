// Match-night look: applied to every edition after the language layer. Changes visuals only.
module.exports=function(s,read){
function swap(from,to){
 const n=s.split(from).length-1
 if(n!==1)throw Error('Redesign hook found '+n+' times: '+from.slice(0,80))
 s=s.replace(from,()=>to)
}
// The menu controls are styled here now, so the imported web copy of them is not needed.
const web=s.indexOf('// The native controls stay active until Glisse'),end='available. */}\n})()'
if(web>=0)s=s.slice(0,web)+s.slice(s.indexOf(end,web)+end.length)

// 3D: HDR image with bloom and grade, clearer air, darker sky, floodlight shadows
swap('R.render(scene,cam)\n','drawMatch(rw,rh)\n')
swap('return function render(dt,w,h,top,bottom,wide){',read('matchPost.js')+'\nreturn function render(dt,w,h,top,bottom,wide){')
swap('scene.fog.density=Math.min(.0036,.15/Math.max(1,distance))','scene.fog.density=Math.min(.0015,.07/Math.max(1,distance))')
swap('bUni.uIntensity.value = 0.105 * heightFade;','bUni.uIntensity.value = 0.05 * heightFade;')
swap('vec3 horizonCol = vec3(0.172, 0.306, 0.471);','vec3 horizonCol = vec3(0.060, 0.098, 0.150);')
swap('vec3 midCol = vec3(0.059, 0.141, 0.278);','vec3 midCol = vec3(0.022, 0.044, 0.082);')
swap('vec3 zenithCol = vec3(0.019, 0.043, 0.094);','vec3 zenithCol = vec3(0.006, 0.012, 0.026);')
swap('vec3 cloudLit = mix(vec3(0.13, 0.23, 0.38), vec3(0.31, 0.45, 0.63), haloBand);','vec3 cloudLit = mix(vec3(0.05, 0.08, 0.12), vec3(0.14, 0.18, 0.24), haloBand);')
swap('const shadowMap = surface(64, 64, (c) => {','const shadowMap = desktopGPU ? floodShadow() : surface(64, 64, (c) => {')
swap('shade.scale.set(1.42 * scale * shShrink, 1.02 * scale * shShrink, 1);','shade.scale.set(3.9 * scale * shShrink, 3.1 * scale * shShrink, 1);')
swap('shadows[23].scale.set(radius*2.6,radius*2.2,1)','shadows[23].scale.set(radius*(desktopGPU?7:2.6),radius*(desktopGPU?5.6:2.2),1)')
swap('const cTip = [1.24, 1.36, 1.05];','const cTip = [1.08, 1.17, 0.92];')
// Fill light keeps every skin tone readable under the roof lights
swap('R.toneMappingExposure = 0.95;','R.toneMappingExposure = 1.12;')
swap('const sky = new T.HemisphereLight(0xcbe2ff, 0x1e4d22, 0.58);','const sky = new T.HemisphereLight(0xe4edf5, 0x4b5a45, 1.05);')
swap('const crossFill = new T.DirectionalLight(0xffe7c8, 0.36);\ncrossFill.position.set(36, 42, 26);','const crossFill = new T.DirectionalLight(0xfff1df, 0.95);\ncrossFill.position.set(26, 20, 44);')
swap('float nearFade = smoothstep(5.5, 15.0, camDist);','float nearFade = smoothstep(32.0, 62.0, camDist);')
// Leaner players: narrower shirt, shorts, thighs and boots on the same skeleton
// Players and referee: people in kits (athleteSetup.js), moved by athletePose.js from the game's own state
const put=(text,o)=>Object.entries(o).reduce((t,[k,f])=>{if(t.split(k).length!==2)throw Error('Athlete slot '+k);return t.replace(k,()=>read(f))},text)
swap('const keeperKits = [',put(read('athleteSetup.js'),{RIG_DATA:'rig.json',KIT_DATA:'kit.json',SKIN_DATA:'skin.json',MOTION_DATA:'motion.json',KIT_LOOK:'kitMaterial.js',SKIN_LOOK:'skinMaterial.js',POSE_CODE:'athletePose.js'})+'\nconst keeperKits = [')
swap('\n  for (let i = 0; i <= 22; i++) {\n    const referee = i === 22;','\n  athlete.begin();\n  for (let i = 0; i <= 22; i++) {\n    const referee = i === 22;')
// The old bodies were drawn from here to the end of the loop
const from=s.indexOf('    _pelvis.matrixWorld.copy(_root.matrixWorld);'),to=s.indexOf('  }\n\n  for (let bi = 0; bi < batches.length; bi++) {',from)
if(from<0||to<0)throw Error('Player loop')
s=s.slice(0,from)+read('athleteHook.js')+s.slice(to)
swap('  }\n\n  for (let bi = 0; bi < batches.length; bi++) {','  }\n  athlete.end();\n\n  for (let bi = 0; bi < batches.length; bi++) {')
// Painted creases would fight the real folds
swap('for (let j = 0; j < 10; j++) {\n      c.beginPath();\n      c.moveTo(0, 326 + 17 * j);','for (let j = 0; j < 0; j++) {\n      c.beginPath();\n      c.moveTo(0, 326 + 17 * j);')
swap('c.fillStyle = chestShade;\n    c.fillRect(0, 150, 175, 100);\n    c.fillRect(W - 175, 150, 175, 100);','')
// Players on the pitch look like their cards
swap("const skin = referee ? '#c38c63' : toneFor(p.name);","const seen = referee ? null : pitchLook(p), skin = seen ? seen.skin : '#c38c63';")
swap('const look = getPlayerLook(p.name, skin, referee, p.season);','const look = getPlayerLook(p.name, skin, referee, p.season, seen);')
swap('function getPlayerLook(name, skinHex, referee, season) {','function getPlayerLook(name, skinHex, referee, season, card) {')
swap("(name + '|' + skinHex + '|' + season)","(name + '|' + skinHex + '|' + season + '|' + card.hair)")
swap('    hair = HAIR_DARK[(h >>> 3) % HAIR_DARK.length];','    hair = card.hair;')
swap('    hair = HAIR_MID[(h >>> 3) % HAIR_MID.length];','    hair = card.hair;')
swap('    hair = HAIR_LIGHT[(h >>> 3) % HAIR_LIGHT.length];','    hair = card.hair;')
swap('const style = referee ? 2 : seasonCut(name,season);','const style = referee ? 2 : card.style;')
swap('const facialHair = referee ? 1 : (','const facialHair = referee ? 1 : card.facialHair ?? (')
swap('function cardLook(p){',read('playerLook.js')+'function cardLook(p){')
// Numbers stay readable on yellow and on light stripes
swap('const isLight = _hsl.l > 0.68;',"const luma = x => { _col.set(x); _col.convertLinearToSRGB(); return _col.r * .299 + _col.g * .587 + _col.b * .114; };\n    const striped = /Stripe/i.test(k.pattern), loud = striped && Math.abs(luma(base) - luma(trim)) > .6; // black and white: gold numbers\n    const isLight = !loud && (striped ? (luma(base) + luma(trim)) / 2 : luma(base)) > .62;")
swap("const ink = isLight ? '#0f1d36' : '#f8fbff';","const ink = loud ? '#ffcf33' : isLight ? '#0f1d36' : '#f8fbff';")
// Menu stage: same renderer, without the match overlay
swap('ring.visible=intro<.2','ring.visible=!window.tcStage&&intro<.2')
swap('paintBroadcastPost(g,w,h,follow,intro)\n','if(window.tcStage){depth=-1;return}\npaintBroadcastPost(g,w,h,follow,intro)\n')
swap("g.font='bold 12px Arial'","g.font='600 14px '+tcFace")
swap('g.roundRect(x-len/2,y-10,len,19,5)','g.roundRect(x-len/2,y-10,len,19,2)')
swap("'#06142c90'","'#080c11b8'")
swap("let stadium3,failed3=false","const tcFace=\"Bahnschrift,'DIN Condensed','Avenir Next Condensed','Roboto Condensed','Arial Narrow',sans-serif\"\nlet stadium3,failed3=false")

// 2D full pitch: the side stands reach the corners and fade into the night
swap('g.drawImage(section,-28,-57+jump,56,10);g.restore()}}','g.drawImage(section,-46,-64.5+jump,92,17);g.restore()}\nconst night=g.createRadialGradient(0,0,38,0,0,74);night.addColorStop(0,"#070b1000");night.addColorStop(1,"#070b10f0");g.fillStyle=night;g.fillRect(-400,-400,800,800)}')
swap("rect(-130,-90,260,180,'#0c1f32')","rect(-130,-90,260,180,'#070b10')")
swap("ctx.fillStyle='#06112570';ctx.fillRect(0,0,960,180)","const dusk=ctx.createLinearGradient(0,0,0,180);dusk.addColorStop(0,'#070b10f5');dusk.addColorStop(1,'#070b1070');ctx.fillStyle=dusk;ctx.fillRect(0,0,960,180)")
swap("a.fillStyle=j%2?'#40863f':'#4d9449'","a.fillStyle=j%2?'#2b7336':'#378440'")
swap("rect(-46,-27,92,54,'#174e35')","rect(-46,-27,92,54,'#123d28')")
swap("let c=i%2?'#dfff42':'#46c4ff';","let c=i%2?'#cdfb45':'#e8eee6';")
swap("g.save();g.scale(1,.38);circle(0,.86,.85,'#052f3980');g.restore()","g.save();g.lineCap='round';for(const [a,b] of [[1.35,.42],[-1.35,.42],[1.2,-.3],[-1.2,-.3]])line(0,.62,a,.62+b,'#02140c42',.36);g.scale(1,.38);circle(0,1.62,.62,'#02140c80');g.restore()")

// The touch editions run the website: they open in 3D. A view saved before this change switches once, later choices stay.
if(s.includes("graphics:'2d',mobile:'on'")){
 swap("graphics:'2d',mobile:'on'","graphics:'3d',mobile:'on'")
 swap("try{Object.assign(prefs,JSON.parse(localStorage.getItem(prefsKey))||{})}catch{}","try{Object.assign(prefs,JSON.parse(localStorage.getItem(prefsKey))||{});if(!localStorage.getItem('timecup.opens3d')){prefs.graphics='3d';localStorage.setItem(prefsKey,JSON.stringify(prefs));localStorage.setItem('timecup.opens3d','1')}}catch{}")
}
// Phones can change the visible size without a resize event; a smaller picture was then drawn over the old one
swap('touchLabels();if(ratio!==','touchLabels();if(screen2.width!==Math.round(innerWidth*ratio)||screen2.height!==Math.round(innerHeight*ratio)||ratio!==')
// The taped referee moves between two pictures of the film like the players do
swap('ref.position.x=f.refX;ref.position.z=f.refZ;refPhase=f.phase;','ref.position.x=f.refX+frac*(n.refX-f.refX);ref.position.z=f.refZ+frac*(n.refZ-f.refZ);refPhase=f.phase+frac*(n.phase-f.phase);')
swap('g.translate(w*.5,Math.max(83,h*.18))','g.translate(w*.5,Math.max(replay?112:83,h*.18))') // below the replay bar on low screens
const music=require('fs').readFileSync('menuMusic.mp3').toString('base64')
return s+'<style>'+read('redesign.css')+'</style><script>'+read('redesign.js')+'</script><script>'+read('menuMusic.js').replace('MUSICDATA',()=>music)+'</script>'
}
