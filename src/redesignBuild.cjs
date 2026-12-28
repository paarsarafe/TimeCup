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
// Players and referee: one human body each, moved by the same pose code as before
swap('const maxKitAniso =',read('athleteSetup.js').replace('ATHLETE_DATA',()=>read('athlete.json'))+'\nconst maxKitAniso =')
swap('function part(parent, batchId, col, x, y, z, w, h, d, angle = 0, roll = 0, yaw = 0) {','function part() {}\nfunction headPart(parent, batchId, col, x, y, z, w, h, d, angle = 0, roll = 0, yaw = 0) {')
swap('\n  for (let i = 0; i <= 22; i++) {\n    const referee = i === 22;','\n  athlete.begin();\n  for (let i = 0; i <= 22; i++) {\n    const referee = i === 22;')
swap(`      shirt.matrixAutoUpdate = false;
      shirt.matrix.makeTranslation(0, .32, 0).scale(_clothScale).premultiply(_root.matrixWorld);
      shirt.matrixWorldNeedsUpdate = true;
`,'')
swap('    // Pelvis / Sleek Athletic Shorts Waistband & Seat',`    athlete.dress(i, { skin, main, accent, shortCol, sockCol, cuffCol, look, keeper, captain, referee, name: p.name || '' });
    athlete.show(i, R.domElement.height * scale * cam.projectionMatrix.elements[5] * .5 / Math.max(.5, cam.position.distanceTo(_root.position)));
    athlete.bone(i, 0, _pelvis.matrixWorld);
    athlete.bone(i, 1, _root.matrixWorld);
    // Pelvis / Sleek Athletic Shorts Waistband & Seat`)
swap('_gaze.position.set(0, .808, .043);','_gaze.position.fromArray(athlete.rest[2]);')
swap('    // Sculpted Athletic Head\n',`    athlete.bone(i, 2, _gaze.matrixWorld.scale(athlete.headScale));
    if (look.style === 5) for (let n = -3; n <= 3; n++) for (let k = 0; k < 4; k++) headPart(_gaze, B_HAIR_ORB, k & 1 ? look.hairRoot : look.hair, n * .021 * (1 - k * .05), .055 - k * .026, -.118 - .004 * k + Math.abs(n) * .009, .0105, .0165, .0105);
    if (look.style === 6) { headPart(_gaze, B_HAIR_ORB, look.hair, 0, .172, -.103, .031, .028, .030); headPart(_gaze, B_HAIR_ORB, look.hairRoot, 0, .160, -.088, .024, .010, .024, 1.0); }
    // Sculpted Athletic Head
`)
swap('_joint, _pelvis, d * .099, -.065, 0,','_joint, _pelvis, d * .112, -.065, 0,')
swap('      // Lean Athletic Thigh + Clean','      athlete.bone(i, 3 + si * 5, _joint.matrixWorld);\n      // Lean Athletic Thigh + Clean')
swap('      part(_tip, B_FAB_CALF, sockCol,','      athlete.bone(i, 4 + si * 5, _tip.matrixWorld);\n      part(_tip, B_FAB_CALF, sockCol,')
swap('      const bk = look.bootKit;','      athlete.bone(i, 5 + si * 5, _ankle.matrixWorld);\n      const bk = look.bootKit;')
swap('_joint, _root, d * .206, .514, .006,','_joint, _root, d * athlete.rest[11][0], athlete.rest[6][1], athlete.rest[6][2],')
swap('      // Lean Athletic Upper Arm + Tailored','      athlete.bone(i, 6 + si * 5, _joint.matrixWorld);\n      // Lean Athletic Upper Arm + Tailored')
swap('pivot(_tip, _joint, 0, -.326, 0, jump','pivot(_tip, _joint, 0, -.268, 0, jump')
swap('      if (keeper) {\n        // Goalkeeper long sleeve','      athlete.bone(i, 7 + si * 5, _tip.matrixWorld);\n      if (keeper) {\n        // Goalkeeper long sleeve')
swap('  for (let bi = 0; bi < batches.length; bi++) {\n    const b = batches[bi];\n    b.instanceMatrix.needsUpdate','  athlete.end();\n  for (let bi = 0; bi < batches.length; bi++) {\n    const b = batches[bi];\n    b.instanceMatrix.needsUpdate')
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
const music=require('fs').readFileSync('menuMusic.mp3').toString('base64')
return s+'<style>'+read('redesign.css')+'</style><script>'+read('redesign.js')+'</script><script>'+read('menuMusic.js').replace('MUSICDATA',()=>music)+'</script>'
}
