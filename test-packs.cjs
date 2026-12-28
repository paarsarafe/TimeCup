const {chromium}=require('playwright'),assert=require('node:assert/strict')
const {codes,keys,calls,rows}=require('./src/translations.json')
;(async()=>{
assert.equal(new Set(codes).size,50)
let b=await chromium.launch({channel:'chrome',args:['--mute-audio']})
try{
const p=await b.newPage()
await p.evaluate(()=>{window.ctx=new AudioContext()})
let count=0
for(const c of codes.slice(1)){
 const pack=require('./voices/'+c+'.json')
 assert.equal(rows[c].length,keys.length)
 assert(rows[c].every(t=>typeof t==='string'&&t.trim()))
 assert.deepEqual(Object.keys(pack),Object.keys(calls))
 const ok=await p.evaluate(async clips=>{
 const data=await Promise.all(clips.map(async clip=>{
 const bytes=Uint8Array.from(atob(clip),x=>x.charCodeAt(0))
 const buffer=await ctx.decodeAudioData(bytes.buffer)
 return buffer.duration>.1&&buffer.getChannelData(0).some(s=>Math.abs(s)>.001)
 }))
 return data.every(Boolean)
 },Object.values(pack))
 assert(ok,c)
 count+=Object.keys(pack).length
}
console.log(count,'decoded clips with audio')
}finally{await b.close()}
})().catch(e=>{console.log(e.message.slice(0,200));process.exitCode=1})
