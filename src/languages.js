// Native option values, player names and team IDs stay independent of display text.
;(()=>{
const {codes,keys,calls,rows}=LANGUAGE_PACK
const locale={en:'en-GB',fa:'fa-IR',ar:'ar-SA',zh:'zh-CN',pt:'pt-BR',no:'nb-NO',ur:'ur-PK',hi:'hi-IN',bn:'bn-IN',ta:'ta-IN',ja:'ja-JP',ko:'ko-KR',he:'he-IL'}
const byId=id=>document.getElementById(id)
const box=byId('settings')
byId('settingsHeading').parentElement.insertAdjacentHTML('afterend',
'<div id="languageBox"><label><span>Menu language</span><select id="menuLanguage" dir="auto"></select></label><label><span>Commentary language</span><select id="voiceLanguage" dir="auto"></select></label><button type="button" id="voiceTest">Test voice</button><small id="voiceExample" aria-live="polite" dir="auto"></small></div>')
const ui=byId('menuLanguage'),audio=byId('voiceLanguage')
for(const code of codes){
 let name=code
 try{name=new Intl.DisplayNames([code],{type:'language'}).of(code)}catch{}
 if(code==='fa')name='فارسی (Farsi)'
 if(code==='en')name='English'
 if(code==='zh')name='简体中文'
 for(const el of [ui,audio])el.add(new Option(name,code))
}
const storage='timecup.languages.v1'
try{
 const data=JSON.parse(localStorage.getItem(storage))
 if(codes.includes(data?.menu))ui.value=data.menu
 if(codes.includes(data?.voice))audio.value=data.voice
}catch{}
const save=()=>{try{localStorage.setItem(storage,JSON.stringify({menu:ui.value,voice:audio.value}))}catch{}}
const rtl=code=>['fa','ar','ur','he'].includes(code)
const index=new Map(keys.map((s,i)=>[s,i]))
const short={Short:'Short pass',Call:'Call for pass',Slide:'Slide tackle',Switch:'Switch player',Drop:'Drop ball',Field:'Outfield',Clear:'Clear the ball'}
const tr=(s,code=ui.value)=>code==='en'?s:rows[code]?.[index.get(short[s]||s)]||s
const original=new WeakMap()
function label(text){
 if(ui.value==='en')return text
 const key=text.trim().replace(/\s+/g,' ')
 if(!key)return text
 let display=tr(key)
 if(key==='⚙ Settings')display='⚙ '+tr('Settings')
 if(key==='Start match →'||key==='Play career match →')display=tr(key.slice(0,-2))+(rtl(ui.value)?' ←':' →')
 if(key.startsWith('C · '))display='C · '+tr(key.slice(4))
 if(key==='Squad (M)')display=tr('Squad')+' (M)'
 if(key==='GAME MODE')display=tr('Game mode')
 for(const prefix of ['GOAL!','SAVED!','Offside · Indirect free kick for','No lineup for','Match on']){
 if(key.startsWith(prefix+' '))display=tr(prefix)+key.slice(prefix.length)
 }
 if(key==='⚙')return text
 if(display===key&&/[·()]/.test(key))display=key.split(/( · |\s*\(\d+\))/).map(k=>tr(k)).join('')
 return display===key?text:text.replace(text.trim(),display)
}
function translate(node){
 const el=node.parentElement
 if(!el||!node.data.trim()||el.closest('script,style,svg,canvas,textarea,#menuLanguage,#voiceLanguage,#voiceLine,#voiceExample,#pad,#deckPick,#deckRows,ol,.extras label,select[aria-label="Country"],select[aria-label="Club"]'))return
 let prior=original.get(node)
 const source=prior?.translated===node.data?prior.source:node.data
 const translated=label(source)
 if(node.data===translated)return
 if(el.tagName==='OPTION'&&!el.hasAttribute('value'))el.value=el.value
 original.set(node,{source,translated})
 node.data=translated
}
const placeholders=new WeakMap()
function scan(root){
 if(root.nodeType===3)return translate(root)
 if(root.nodeType!==1)return
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
 while(walker.nextNode())translate(walker.currentNode)
 for(const el of root.querySelectorAll('[placeholder]')){
 if(!placeholders.has(el))placeholders.set(el,el.placeholder)
 el.placeholder=label(placeholders.get(el))
 }
}
let context
function menu(){
 document.documentElement.lang=ui.value
 const dir=rtl(ui.value)?'rtl':'ltr'
 for(const n of document.querySelectorAll('#menu,#settings,#playerDeck,#manager,#message,#restart'))n.dir=dir
 document.body.classList.toggle('international',ui.value!=='en')
 scan(document.body)
 touchLabels()
}
const monitor=new MutationObserver(records=>{
 for(const m of records){
 if(m.type==='characterData')translate(m.target)
 else for(const child of m.addedNodes)scan(child)
 }
})
const packs=new Map(),fallbackFA=FARSI_AUDIO
function pack(code){
 if(code==='en')return
 if(code==='fa')return Promise.resolve(fallbackFA)
 if(!packs.has(code)){
 const base=location.protocol==='file:'?'https://paarsarafe.github.io/TimeCup/':'./'
 const task=fetch(base+'voices/'+code+'.json?v=radio2').then(r=>{if(!r.ok)throw Error();return r.json()}).catch(()=>{packs.delete(code);return null})
 packs.set(code,task)
 }
 return packs.get(code)
}
function voiceFor(code){
 const lang=(locale[code]||code).split('-')[0]
 const quality=v=>/premium|neural|enhanced|natural/i.test(v.name)?3:/espeak|compact/i.test(v.name)?0:1
 return window.speechSynthesis?.getVoices().filter(v=>v.lang.toLowerCase().split(/[-_]/)[0]===lang).sort((a,b)=>quality(b)-quality(a))[0]
}
let serial=0,source,previous='',celebrationUntil=0
const radio=new Audio()
let previewing=false
function unlock(){
 try{
 const AC=window.AudioContext||window.webkitAudioContext
 if(!context&&AC)context=new AC()
 if(context?.state==='suspended')context.resume().catch(()=>{})
 }catch{}
}
function stop(){
 serial++
 radio.pause()
 if(source){try{source.stop()}catch{}source=null}
}
async function playClip(code,key,ticket){
 const data=await pack(code)
 if(serial!==ticket||!data?.[key])return false
 if(context?.state==='running')try{
 const bytes=Uint8Array.from(atob(data[key]),x=>x.charCodeAt(0))
 const decoded=await context.decodeAudioData(bytes.buffer)
 if(serial!==ticket)return
 const gain=context.createGain()
 gain.gain.value=Number(prefs.volume)/100
 source=context.createBufferSource();source.buffer=decoded
 const live=['lead','goal','chance','range','save','bike','through','lateLevel','lateLead','stop','save2','block','three','counter','chance2'].includes(key)
 source.playbackRate.value=(live?1.055:1)+(Math.random()-.5)*.032
 const compressor=context.createDynamicsCompressor()
 compressor.threshold.value=-15
 compressor.ratio.value=3
 compressor.attack.value=.005
 compressor.release.value=.14
 const filter=context.createBiquadFilter()
 filter.type='highpass';filter.frequency.value=78
 source.connect(filter).connect(compressor).connect(gain).connect(context.destination)
 source.onended=()=>{if(serial===ticket)source=null}
 source.start()
 return true
 }catch{}
 if(serial!==ticket)return false
 try{
  radio.src='data:audio/mpeg;base64,'+data[key]
  radio.volume=Number(prefs.volume)/100
  await radio.play()
  return true
 }catch{return false}
}
async function play(code,key,words){
 stop()
 const ticket=serial,voice=voiceFor(code)
 if(code!=='en'){
 unlock()
 if(await playClip(code,key,ticket)||ticket!==serial)return
 }
 if(voice||code==='en'&&window.speechSynthesis){
 const phrase=new SpeechSynthesisUtterance(words)
 phrase.lang=voice?.lang||locale[code]||code
 if(voice)phrase.voice=voice
 phrase.volume=Number(prefs.volume)/100
 phrase.pitch=key==='goal'?1.32:1
 phrase.rate=key==='goal'?1.08:1
 window.speechSynthesis.speak(phrase)
 }
}
function goal(player,pen=false){
 const preview=!player,code=audio.value
 stopWing();stopLongGoal();silenceCommentators()
 previewing=preview
 goalCall.pause();siuAudio.pause()
 const ticket=goalTicket
 const special=player&&clubPower(player)==='power'
 const barca=player&&isMessi(player)&&/^FC Barcelona [0-9]{4}$/.test(teams[player.side])
 const key=preview||pen||!Object.hasOwn(calls,finishKey)?'goal':finishKey
 const name=player?.name||''
 const caption=byId('voiceLine')
 const shoutText=code==='fa'?'گــــــل!':'GOOOOOOL!'
 if(!preview){
  lastCall=performance.now()
  goalVoiceUntil=lastCall+5000
  clearTimeout(captionTimeout)
  caption.textContent=prefs.captions?shoutText+' '+name:''
  captionTimeout=setTimeout(()=>caption.textContent='',4700)
  if(!speechOn)return
 }
 celebrationUntil=performance.now()+4800
 let finished=false
 function follow(){
  if(finished||ticket!==goalTicket||audio.value!==code||(!preview&&!speechOn))return
  finished=true
  longGoal.onended=null
  if(preview&&!box.open)return
  const line=tr(calls[key],code)
  if(!preview&&prefs.captions)caption.textContent=name+' · '+line
  if(special){siuAudio.currentTime=0;siuAudio.volume=+prefs.volume/100;siuAudio.play().catch(()=>{});return}
  if(barca&&code==='en'){goalCall.currentTime=0;goalCall.volume=+prefs.volume/100;goalCall.play().catch(()=>{});return}
  if(code==='en'){
   if(preview){
    const clip=boothClips.first?.[0]
    if(clip){boothPlayer.src=clip[1];boothPlayer.volume=+prefs.volume/100;boothPlayer.play().catch(()=>{})}
   }else boothCall(key==='goal'?'first':key,line,true,'finish')
  }else play(code,key,line)
 }
 longGoal.onended=follow
 longGoal.volume=Number(prefs.volume)/100
 longGoal.currentTime=0
 longGoal.playbackRate=1
 longGoal.play().catch(e=>{if(e.name!=='AbortError')follow()})
 setTimeout(()=>{if(!finished&&ticket===goalTicket){longGoal.pause();follow()}},3100)
}
function matchCall(key,priority,tone,text){
 const code=audio.value
 if(code==='en')return false
 const now=performance.now()
 if(!priority&&(now-lastCall<3050||now<goalVoiceUntil))return true
 if(!Object.hasOwn(calls,key))key=tone==='goal'?'goal':text.includes('spot')?'penalty':'free'
 const alternatives={pass:['pass2','pass3'],chance:['chance2'],save:['save2'],wing:['wing2']}
 if(key===previous&&alternatives[key])key=alternatives[key][Math.floor(Math.random()*alternatives[key].length)]
 previous=key
 if(priority)silenceCommentators()
 lastCall=now
 if(key==='goal')goalVoiceUntil=now+3500
 const name=players.filter(p=>p.name&&text?.includes(p.name)).sort((a,b)=>text.indexOf(b.name)-text.indexOf(a.name))[0]?.name
 const line=tr(calls[key],code)
 const words=name?name+'! '+line:line
 clearTimeout(captionTimeout)
 byId('voiceLine').textContent=prefs.captions?words:''
 captionTimeout=setTimeout(()=>byId('voiceLine').textContent='',3700)
 if(speechOn)play(code,key,words)
 return true
}
function voiceSettings(){
 const code=audio.value
 byId('voiceLine').dir=rtl(code)?'rtl':'ltr'
 byId('boothMode').closest('label').hidden=code!=='en'
 byId('voiceExample').textContent=''
 if(code!=='en')pack(code)
}
ui.onchange=()=>{save();menu()}
audio.onchange=()=>{stopLongGoal();silenceCommentators();byId('voiceLine').textContent='';save();voiceSettings();unlock()}
byId('voiceTest').onclick=()=>{
 unlock();silenceCommentators()
 const line=tr(calls.goal,audio.value)
 byId('voiceExample').textContent=line
 goal(null)
}
box.addEventListener('close',()=>{if(previewing){previewing=false;stopLongGoal();silenceCommentators();celebrationUntil=0}})
byId('defaults').addEventListener('click',()=>{ui.value=audio.value='en';silenceCommentators();save();menu();voiceSettings()})
document.addEventListener('pointerdown',()=>{if(audio.value!=='en'&&context?.state!=='running')unlock()},true)
window.tcLang={stop,matchCall,tr,goal,celebrating:()=>performance.now()<celebrationUntil,code:()=>audio.value}
menu();voiceSettings()
monitor.observe(document.body,{subtree:true,childList:true,characterData:true})
})()
