const {webkit,chromium,devices}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const b=process.argv.includes('webkit')?await webkit.launch():await chromium.launch({channel:'chrome',args:['--mute-audio']})
 try{
 const p=await b.newPage({...devices['iPhone 13'],deviceScaleFactor:1})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>{
  localStorage.setItem('timecup.music','off') // the start page music is not commentary
  window.plays=[]
  const play=HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play=function(...a){if(this.volume)window.plays.push([this.src.startsWith('data:audio/mpeg')?'clip':'audio',this.duration,performance.now()]);return play.apply(this,a)}
  if(!window.AudioBufferSourceNode)return
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(...a){window.plays.push(['clip',this.buffer?.duration,performance.now()]);return start.apply(this,a)}
 })
 p.setDefaultTimeout(10000)
 await p.goto(process.argv.find(a=>a.startsWith('https:'))||pathToFileURL(process.cwd()+'/TimeCup-iPhone-Touch.html').href,{waitUntil:'domcontentloaded',timeout:110000})
 await p.tap('#settingsOpen')
 await p.selectOption('#voiceLanguage','fa')
 await p.tap('#voiceTest')
 await p.waitForTimeout(3300)
 const preview=await p.evaluate(()=>window.plays)
 console.log('Farsi sample',preview)
 assert(preview.some(a=>a[0]==='clip'))
 await p.tap('#done')
 await p.tap('#start')
 await p.waitForTimeout(450)
 await p.evaluate(()=>{window.plays=[];finishKey='first';screamGoal(players[0],'Goal!')})
 await p.waitForTimeout(3180)
 let report=await p.evaluate(()=>[window.plays,document.getElementById('voiceLine').textContent])
 console.log('Match goal',report)
 assert(report[0].some(a=>a[0]==='audio'&&(a[1]>2||process.argv.includes('webkit'))))
 assert(report[0].some(a=>a[0]==='clip'&&a[2]-report[0][0][2]>2000))
 assert.match(report[1],/گل/)
 await p.evaluate(()=>{window.plays=[];prefs.voice=false;prefs.fans='0';applyPrefs(false);screamGoal(players[0])})
 await p.waitForTimeout(200)
 assert.equal(await p.evaluate(()=>window.plays.length),0)
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,350));process.exitCode=1})
