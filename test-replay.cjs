const {chromium}=require('playwright')
;(async()=>{const b=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{const p=await b.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message))
await p.goto(require('url').pathToFileURL(require('path').resolve(process.argv[2]||'TimeCup.html')).href,{waitUntil:'domcontentloaded'})
await p.waitForTimeout(1500);await p.evaluate(()=>document.querySelector('#start').click());await p.waitForTimeout(2500)
// The visible size of a phone changes without an event; the picture must follow it
const size=await p.evaluate(async()=>{const own=['innerWidth','innerHeight'].map(k=>[k,Object.getOwnPropertyDescriptor(window,k)]);own.forEach(([k],i)=>Object.defineProperty(window,k,{get:()=>[608,281][i],configurable:true}));await new Promise(r=>setTimeout(r,400));const a=[screen2.width,screen2.height,Math.round(608*ratio),Math.round(281*ratio)];own.forEach(([k,d])=>Object.defineProperty(window,k,d));return a})
if(size[0]!==size[2]||size[1]!==size[3])throw Error('The picture did not follow the screen size: '+size)
// A replay is shown while the match waits for the kick-off; a player who runs in the film must move his legs
const stride=await p.evaluate(async()=>{const {R,scene}=__eaDebug;let pose;scene.traverse(o=>{for(const m of [].concat(o.material||[]))pose??=R.properties.get(m).uniforms?.uPose?.value.image})
if(!pose)throw Error('No poses found')
const film=[],start=moment();for(let i=0;i<60;i++)film.push({...start,t:i*.03,celebration:0,roster:start.roster.map((q,k)=>k===3?{...q,x:-20+i*.18,z:0,speed:6,mx:6,mz:0,angle:Math.PI/2,phase:i*.4}:q)})
ready=true;goalTape=film;goalAt=1.8;replay={t:0,at:0,end:film.at(-1).t}
const low=Array(21).fill(9),high=Array(21).fill(-9);while(replay&&replay.t<1.6){await new Promise(requestAnimationFrame);if(!replay||replay.t<.3)continue;for(let b=1;b<21;b++){const at=b=>pose.data[(3*pose.width+b*3)*4+3],d=at(b)-at(0);low[b]=Math.min(low[b],d);high[b]=Math.max(high[b],d)}}
closeReplay();return Math.max(...high.map((v,b)=>b?v-low[b]:0))})
if(!(stride>.2))throw Error('Players glide in the replay: '+stride)
console.log('replay stride',stride.toFixed(2))
if(await p.evaluate(()=>failed3))throw Error('The 3D view stopped and the game fell back to 2D')
if(errors.length)throw Error(errors[0])
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
