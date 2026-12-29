const {chromium}=require('playwright'),fs=require('fs')
;(async()=>{let b=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{let p=await b.newPage()
const errors=[];p.on('pageerror',e=>errors.push(e.message))
await p.context().setOffline(true)
await p.goto(require('url').pathToFileURL(require('path').resolve('TimeCup.html')).href,{waitUntil:'domcontentloaded'})
console.log(await p.evaluate(()=>{
let failures=[],lines=0
for(let y=1900;y<=2027;y++){
 const opts=nationalOptions(y)
 for(let c of opts){
 let r=nationalLineup(c,y)
 if(r.line!==archive.National[c][r.pick]?.[1]||r.line.length!==11||!nationalActive(c,y)||c==='German DR'||c==='Germany'&&opts.includes('West Germany'))failures.push([c,y])
 lines++
 }
 let groups=nationalGroups(drawFor(0,y),y)
 if(draws[0][y]&&JSON.stringify(groups)!==JSON.stringify(draws[0][y]))failures.push(['draw',y])
}
if(failures.length||!lines)throw Error('National selection check failed');return {lines}
}))
console.log(await p.evaluate(()=>{
let a=cards[0],[m,c,y]=a.querySelectorAll('select'),v=a.querySelector('input[type=number]')
m.selectedIndex=1;m.onchange();c.value='Germany';c.onchange()
for(const n of ['West Germany','Soviet Union']){
 v.value=2027;v.oninput();c.value=n;c.onchange()
 if(c.value!==n||!nationalActive(n,+v.value)||a.querySelectorAll('ol label').length!==11)throw Error('Past country failed: '+n)
}
v.value=2027;v.oninput();c.value='Germany';c.onchange()
let report=[]
for(let year of [1974,1990,1992,2026,1901,1954,1974]){
 v.value=year;v.oninput()
 report.push([year,c.value,c.length,[...c.options].filter(o=>/Germany|German DR|Soviet|Russia/.test(o.value)).map(o=>o.value),a.querySelectorAll('ol label').length])
}
openPlayerDeck(0,9)
return report
}))
await p.waitForTimeout(300)
console.log(await p.textContent('#cardInfo'))
console.log(await p.getAttribute('#cardArt','title'))
if(!(await p.getAttribute('#cardArt','title')).includes('West Germany'))throw Error('Unexpected card')
console.log(await p.evaluate(()=>{document.querySelector('#playerDeck').close();cup={type:0,year:1974};loadCupTeam(cards[1],'West Germany');let team=cards[1].titleText();document.querySelector('#start').click();if(!playing||team!=='West Germany 1974')throw Error('Match did not start');return [team,playing]}))
await p.waitForTimeout(2500)
if(await p.evaluate(()=>failed3))throw Error('The 3D view stopped and the game fell back to 2D')
if(errors.length)throw Error(errors[0])
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
