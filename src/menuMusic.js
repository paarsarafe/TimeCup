// Start page music: fades out for a match, back in on return. src/menuMusic.cjs composes the tune.
;(()=>{
const AC=window.AudioContext||window.webkitAudioContext,key='timecup.music',level=.32
if(!AC)return
let data='MUSICDATA',on=true,ctx,gain,quietAt=0
try{on=localStorage.getItem(key)!=='off'}catch{}
const button=document.createElement('button')
button.type='button';button.id='menuMusic';button.className='utility';button.title='Music';button.setAttribute('aria-label','Music')
button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0m11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0"/><path class="off" d="M3 3l18 18"/></svg>'
$('#menu .brand h1').after(button)
const show=()=>button.setAttribute('aria-pressed',on)
button.onclick=()=>{on=!on;show();try{localStorage.setItem(key,on?'on':'off')}catch{};follow()}
show()
const wanted=()=>on&&!playing&&!$('#menu').hidden&&!document.hidden
function follow(){
 if(!gain)return
 const now=ctx.currentTime,want=wanted()
 if(want){quietAt=0;if(ctx.state!=='running')ctx.resume().catch(()=>{})}
 else if(!quietAt)quietAt=now
 else if(now-quietAt>1.5&&ctx.state==='running')ctx.suspend().catch(()=>{})
 gain.gain.setTargetAtTime(want?level:0,now,want?.5:.18)
}
// Browsers allow sound only after the first tap or key, so the tune is unpacked and started there.
async function begin(){
 if(!wanted())return
 if(ctx){if(ctx.state!=='running')ctx.resume().catch(()=>{});return}
 ctx=new AC();ctx.resume().catch(()=>{})
 try{
  const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));data=null
  const tune=await new Promise((yes,no)=>ctx.decodeAudioData(bytes.buffer,yes,no)),source=ctx.createBufferSource(),out=ctx.createGain()
  out.gain.value=0;source.buffer=tune;source.loop=true
  // The file has a spare beat on both ends, so this 64 second loop has no gap
  source.loopStart=.25;source.loopEnd=64.25
  source.connect(out).connect(ctx.destination);source.start(0,.5);gain=out;follow();setInterval(follow,200)
 }catch(e){console.warn('Start page music is off',e);button.hidden=true}
}
for(const type of ['click','touchend','keydown'])addEventListener(type,begin)
document.addEventListener('visibilitychange',follow)
})()
