const photoDirectory=PHOTO_INDEX
const rosterNames=new Set(ROSTER_NAMES)
const photoMemory=new Map()
let photoTimer
function identifyHead(p){
 const raw=foldName(p.name),key=headKey(p),group=photoDirectory[raw]||photoDirectory[key]
 if(!Array.isArray(group)||key==='edsonpele'||key==='ronaldonazario')return null
 const normalize=t=>foldName(t.replace(/\b(FC|CF|AFC|SC|AC|AS|FK)\b/ig,''))
 const team=normalize(p.team)
 const possible=group.filter(r=>r[1]&&p.season-r[1]>=14&&p.season-r[1]<=46&&(!r[6]||((r[6]==='Goalkeeper')===(p.pos==='GK'))))
 const specific=possible.filter(r=>normalize(r[4])===team||r[5].some(t=>normalize(t)===team))
 if(specific.length===1)return specific[0]
 if(group.length>1||(!p.name.includes(' ')&&!['neymar','pedri','gavi','raphinha','rodrygo','casemiro','alisson','ederson','marquinhos','rodri','koke','ronaldinho','isco','messi','mbappe','haaland'].includes(raw)))return null
 if(Object.hasOwn(archive.National,p.team)&&possible[0]&&normalize(possible[0][4])!==team)return null
 return possible[0]||null
}
const photoDB=new Promise(resolve=>{
 try{const req=indexedDB.open('tc-profile-images',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('portraits')
 req.onsuccess=()=>resolve(req.result);req.onerror=req.onblocked=()=>resolve(null)}catch{resolve(null)}
})
async function cachedHead(key,write){
 const db=await photoDB
 if(!db)return
 return new Promise(resolve=>{try{
 const store=db.transaction('portraits',write?'readwrite':'readonly').objectStore('portraits')
 const r=write?store.put(write,key):store.get(key)
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>resolve()
 }catch{resolve()}})
}
function readPortrait(url,cors=true){
 return new Promise((ok,fail)=>{
 const im=new Image();if(cors)im.crossOrigin='anonymous';im.referrerPolicy='no-referrer'
 let timeout=setTimeout(()=>{im.src='';fail()},4800)
 im.onload=()=>{clearTimeout(timeout);if(im.naturalWidth>48&&im.naturalHeight>48)ok(im);else fail()}
 im.onerror=()=>{clearTimeout(timeout);fail()};im.src=url
 })
}
async function encyclopaediaHead(p,rec,signal){
 const key=headKey(p)
 const exact={edsonpele:'Pelé',ronaldonazario:'Ronaldo (Brazilian footballer)',ronaldinho:'Ronaldinho',diegomaradona:'Diego Maradona',eusebio:'Eusébio',johancruyff:'Johan Cruyff',fritzwalter:'Fritz Walter',levyashin:'Lev Yashin',rudivoller:'Rudi Völler',garrincha:'Garrincha'}
 if(p.team==='Brazil'&&p.season===1958)Object.assign(exact,{didi:'Didi (footballer, born 1928)',oreco:'Oreco',hilderaldobellini:'Hilderaldo Bellini',desordi:'De Sordi',carlosjosecastilho:'Carlos Castilho',moacir:'Moacir (footballer, born 1936)',zozimo:'Zózimo',joelantoniomartins:'Joel (footballer, born 1931)',mariozagallo:'Mário Zagallo'})
 if(p.season<1990)Object.assign(exact,{gerdmuller:'Gerd Müller',johancruyff:'Johan Cruyff',ferencpuskas:'Ferenc Puskás',franzbeckenbauer:'Franz Beckenbauer',eusebio:'Eusébio',diegomaradona:'Diego Maradona',zico:'Zico (footballer)',socrates:'Sócrates',romario:'Romário',bobbycharlton:'Bobby Charlton',georgebest:'George Best',jairzinho:'Jairzinho'})
 const name=Object.hasOwn(exact,key)?exact[key]:p.name
 if(!rec&&!exact[key]&&photoDirectory[key]?.filter(r=>p.season-r[1]>=14&&p.season-r[1]<=46).length>1)return
 const titles=[name,name+' (footballer)',name+' (soccer)']
 if(rec?.[1])titles.push(name+' (footballer, born '+rec[1]+')')
 const answer=await wmQuery('en.wikipedia.org',{prop:'pageprops|extracts|pageimages',piprop:'name',pilimit:6,ppprop:'wikibase_item',exintro:'1',explaintext:'1',exchars:'950',exlimit:6,redirects:'1',titles:titles.join('|')},signal)
 const candidates=(answer.pages||[]).filter(page=>{
 if(!page.pageprops?.wikibase_item||!/(footballer|football player|soccer player|football (?:winger|forward|defender|midfielder|goalkeeper|striker))/i.test(page.extract))return false
 if(!rec&&!exact[key]&&!name.includes(' ')&&!new RegExp('football|soccer','i').test(page.title)&&!page.extract.toLowerCase().includes(p.team.toLowerCase()))return false
 const yr=Number(page.extract.match(/\b(?:18|19|20)\d{2}\b/)?.[0])
 return yr&&p.season-yr>=14&&p.season-yr<=46&&(!rec||rec[1]===yr)
 })
 const unique=[...new Map(candidates.map(a=>[a.pageid,a])).values()]
 return unique.length===1?unique:[]
}
function displayProfile(art,p){
 clearTimeout(photoTimer)
 art.search?.abort()
 const search=art.search=new AbortController()
 const token=art.token={},current=()=>art.token===token&&$('#playerDeck').open
 const info=$('#photoStatus'),save=$('#deckSave')
 const rec=identifyHead(p),key='yearPortrait2:'+JSON.stringify([rec?.[0]||headKey(p),rec?'':p.team,+p.season])
 const fallbackKey='profile2:'+JSON.stringify([rec?.[0]||headKey(p),rec?'':p.team,rec?'':p.season])
 const manual='local:'+JSON.stringify([p.name,p.team,p.season])
 p.profile=headProfile(p)
 p.loadingPhoto=true
 function status(label,link){
 info.replaceChildren()
 if(!link){info.textContent=label;return}
 const a=document.createElement('a');a.href=link;a.target='_blank';a.rel='noopener noreferrer';a.textContent=label+' ↗';a.style.color='#d5fc82';info.append(a)
 }
 function paint(data){
 if(!current())return
 p.photo=data?.im
 save.disabled=!!data?.restricted
 save.title=data?.restricted?'This photo can only appear in the game.':'Save a PNG'
 const atlas=headAtlases[p.profile[0]>>4]
 if(!p.photo&&!atlas.naturalWidth){atlas.addEventListener('load',()=>{if(current()&&!p.photo)paintPlayerCard(art,p)},{once:true})}
 paintPlayerCard(art,p)
 if(data){
  status((data.year?'Photo '+data.year:'Profile photo')+' · '+(data.source?.length>48?'Photo credits':data.source?.replace(/Unknown authorUnknown author|UnknownUnknown/gi,'Wikimedia Commons'))+(data.restricted?' · View only':''),data.link)
  if(data.license){const a=document.createElement('a');a.href=data.license;a.target='_blank';a.rel='noopener noreferrer';a.style.color='#cfedff';a.textContent='Cropped · License';info.append(' · ',a)}
  photoMemory.set(key,data);if(photoMemory.size>32)photoMemory.delete(photoMemory.keys().next().value)
 }
 }
 const add=$('#portraitFile'),remove=$('#portraitReset')
 remove.hidden=true
 add.onchange=async()=>{
  const file=add.files[0];add.value=''
  if(!file)return
  const blobURL=URL.createObjectURL(file)
  try{
   const im=await readPortrait(blobURL,false)
   if(!current())return
   const t=document.createElement('canvas'),size=Math.min(im.width,im.height)
   t.width=t.height=Math.min(size,500)
   t.getContext('2d').drawImage(im,(im.width-size)/2,(im.height-size)/2,size,size,0,0,t.width,t.height)
   art.token={};clearTimeout(photoTimer)
   const data={url:t.toDataURL('image/jpeg',.94),source:'Your photo'}
   photoMemory.set(manual,data)
   await cachedHead(manual,data)
   if(art.paintFor===p)displayProfile(art,p)
  }catch{if(current())status('Choose a larger JPG or PNG')}
  finally{URL.revokeObjectURL(blobURL)}
 }
 art.paintFor=p
 remove.onclick=async()=>{
  photoMemory.delete(manual);await cachedHead(manual,{removed:true})
  if(current())displayProfile(art,p)
 }
 const packed=storedPhoto(p,rec)
 const profile=directoryPhoto(rec)
 const quick=[packed,profile].find(e=>e?.url?.startsWith('data:'))
 paint(null);status('Loading portrait…')
 if(quick)readPortrait(quick.url,false).then(im=>{if(current()&&!p.photo)paint({...quick,im})}).catch(()=>{})
 photoTimer=setTimeout(async()=>{
 const local=photoMemory.get(manual)||await cachedHead(manual)
 if(!current())return
 if(local?.url)try{
  const im=await readPortrait(local.url,false)
  if(!current())return
  remove.hidden=false;p.photo=im;save.disabled=false;save.title='Save a PNG'
  paintPlayerCard(art,p);status('Your photo');return
 }catch{}
 if(photoMemory.has(key)){const data=photoMemory.get(key);paint(data);if(data.year===+p.season||data.searched)return}
 const old=await cachedHead(key)
 if(old?.url&&old.year===+p.season)try{const im=await readPortrait(old.url,false);paint({...old,im});return}catch{}
 if(!current())return
 const get=async (entry,alternate=false)=>{
 if(!current()||!entry||(!alternate&&entry.year!==+p.season))return false
 try{
 let im,restricted=false
 try{im=await readPortrait(entry.url)}catch{if(!current())return false;im=await readPortrait(entry.url,false);restricted=true}
 if(!current())return false
 const shown=photoMemory.get(key)
 if(alternate&&shown?.year&&(!entry.year||Math.abs(shown.year-p.season)<=Math.abs(entry.year-p.season)))return true
 const data={...entry,im,restricted}
 paint(data)
 if(!restricted&&!entry.url.startsWith('data:'))try{
 const t=document.createElement('canvas');t.width=Math.min(im.width,440);t.height=Math.round(t.width*im.height/im.width)
 t.getContext('2d').drawImage(im,0,0,t.width,t.height)
 cachedHead(entry.year===+p.season?key:fallbackKey,{source:entry.source,year:entry.year,license:entry.license,link:entry.link,url:t.toDataURL('image/jpeg',.93)})
 }catch{}
 return true
 }catch{return false}
 }
 if(packed?.year===+p.season&&await get(packed))return
 if(!p.photo){
 const saved=await cachedHead(fallbackKey)
 if(saved?.url)await get(saved,true)
 }
 if(!navigator.onLine){if(!p.photo){p.loadingPhoto=false;paint(null);status('Offline · No saved photo')}return}
 if(!p.photo)status('Looking for a '+p.season+' photo…')
 if(await get(verifiedPhoto(p)))return
 if(!current())return
 const alternate=(async()=>{
  if(p.photo)return true
  if(packed&&await get(packed,true))return true
  const teamJob=squadPortraits.get(squadPhotoKey(p))
  if(!profile&&teamJob&&await get(await teamJob,true))return true
  if(profile&&await get(profile,true))return true
  if(profile&&teamJob&&await get(await teamJob,true))return true
  try{return await get(await portraitFallback(p,rec,search.signal),true)}catch{return false}
 })()
 const timer=setTimeout(()=>search.abort(),19000)
 let offline=false
 try{
  const matches=await findSeasonImage(p,rec,search.signal)
  for(const entry of matches.slice(0,3))if(await get(entry,entry.year!==+p.season))return
 }catch{offline=true}
 finally{await alternate;clearTimeout(timer)}
 if(!current())return
 if(!p.photo){p.loadingPhoto=false;paint(null);status(offline?'Photo service unavailable':'No verified photo')}
 else if(photoMemory.has(key))photoMemory.get(key).searched=true
 },160)
}
function drawClubPortrait(c,p){
 const tile=document.createElement('canvas');tile.width=tile.height=320
 const t=tile.getContext('2d')
 if(p.photo){
 const im=p.photo,s=Math.min(im.naturalWidth,im.naturalHeight)
 t.drawImage(im,(im.naturalWidth-s)/2,(im.naturalHeight-s)*.07,s,s,0,0,320,320)
 }else if(p.loadingPhoto||p.season<2010){
 t.fillStyle='#153353';t.fillRect(0,0,320,320)
 t.fillStyle='#fff';t.font='bold 104px system-ui';t.textAlign='center'
 t.fillText(p.name.split(/\s+/).map(s=>s[0]).slice(0,2).join(''),160,191)
 }else if(p.profile)renderHead(t,p.profile)
 t.globalCompositeOperation='destination-in'
 for(const vertical of [true,false]){
  const fade=t.createLinearGradient(0,0,vertical?0:320,vertical?320:0)
  fade.addColorStop(0,'transparent');fade.addColorStop(vertical?.02:.13,'black');fade.addColorStop(vertical?1:.87,'black');fade.addColorStop(1,vertical?'black':'transparent')
  t.fillStyle=fade;t.fillRect(0,0,320,320)
 }
 if(p.photo)c.drawImage(tile,2,11,107,102)
 else c.drawImage(tile,-3,9,122,104)
}
