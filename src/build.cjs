const fs=require('fs'),read=f=>fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')
process.chdir(__dirname)
const templates=['desktop','seasons','1954','touch','lite']
const paths=['../TimeCup.html','../TimeCup-Seasons.html','../TimeCup-1954.html','../TimeCup-iPhone-Touch.html','../TimeCup-Lite-Touch.html','../TimeCup-SIUUUU.html']
const portrait=read('headProfile.js').replace('CLAYFIRST',()=>fs.readFileSync('clay.png').toString('base64')).replace('CLAYMORE',()=>fs.readFileSync('sculpt.png').toString('base64'))+'\n'+read('faceRender.js').split('function renderHead')[1].split('function drawClubPortrait')[0].replace('(c,profile){','function renderHead(c,profile){')+'\n'+read('rosterSearch.js')+'\n'+read('dated.js')+'\n'+read('historical.js').replace('PACK_LEGENDS',()=>read('historicHeads.json'))+'\n'+read('altPhoto.js').replace('PACKED_HEADS',()=>read('timePhotos.json')).replace('PACKED_PROFILES',()=>read('timeProfiles.json'))+'\n'+read('identity.js').replace('PHOTO_INDEX',()=>read('photoIndex.json')).replace('ROSTER_NAMES',()=>read('profileNames.json'))
const deck=read('playerDeck.js').replace('paintPlayerCard(art,p)','displayProfile(art,p)').replace('cutNames[seasonCut(p.name,season)]',"''").replace("$('#cardInfo').textContent=","$('#deckStats').replaceChildren(...p.labels.map((l,i)=>{let el=document.createElement('div');el.innerHTML='<b>'+p.stats[i+1]+'</b>'+l;return el}));$('#cardInfo').textContent=tierOf(p.stats[0])+' · '+p.name+' · #'+p.number+' · '+").replace('xi.setAttribute', "const status=document.createElement('span');status.id='photoStatus';$('#cardInfo').append(status);displayProfile(art,p);xi.setAttribute").replace('displayProfile(art,p)','')
const script=[read('faces.js').replace('LOOKDATA',()=>read('cardData.json')),portrait,read('shield.js'),deck].join('\n')
new Function(script)
const forms=JSON.parse(read('seasonForm.json')),lookup={}
for(const [k,a] of Object.entries(JSON.parse(read('photoIndex.json')))){
 if(a.some(r=>forms[r[0]]))lookup[k]=a.map(r=>[r[0],r[1],+(r[6]==='Goalkeeper'),[r[4],...r[5]]])
}
const patch=read('formPatch.js').replace('FORMSTATS',()=>JSON.stringify(forms)).replace('FORMNAMES',()=>JSON.stringify(lookup)).replace('if(a||b&&c)','if(a||b&&c)').replace('const stats=clubForm[candidate[0]],','const stats=clubForm[candidate[0]]||{},')
for(const i of templates.keys()){
 const file=paths[i],base=read(templates[i]+'.html').replace('function seasonEstimate(name,role,year,team=',()=>patch+'\nfunction originalSeason(name,role,year,team=')
 const start=base.lastIndexOf('const lookData=')
 if(start<0)throw Error('no match')
 const s=require('./nationalPatch.cjs')(base.slice(0,start),read).replace('<button id="deckSave"',`<div class="photoActions"><input type="file" hidden accept="image/jpeg,image/png,image/webp" id="portraitFile"><button type="button" onclick="document.getElementById('portraitFile').click()">Add photo</button><button id="portraitReset" type="button" hidden>Reset</button><button id="deckSave"`).replace('Save card</button>','Save card</button></div>')+script+'\n</script>'+read('photos.css')
 const localized=require('./redesignBuild.cjs')(require('./languageBuild.cjs')(s,read),read)
 fs.writeFileSync(file,localized);console.log(file,localized.length)
}



