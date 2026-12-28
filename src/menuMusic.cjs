// Writes the start page anthem (src/menuMusic.mp3). Original tune, made from scratch. Needs ffmpeg.
// Run: node src/menuMusic.cjs
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process')
const SR=44100,BEAT=SR/2,BAR=BEAT*4,BARS=32,N=BAR*BARS,TAU=Math.PI*2 // 120 beats a minute
const bus=()=>[new Float32Array(N),new Float32Array(N)],pads=bus(),plucks=bus(),bass=bus(),lead=bus(),drums=bus(),hall=bus()
const hz=m=>440*2**((m-69)/12);let seed=7;const rnd=()=>(seed=Math.imul(seed^seed>>>15,2246822519)+3266489917|0,(seed>>>0)/2147483648-1)
// Every note wraps round the end, so the loop has no seam
const put=(b,at,len,pan,f,send=0)=>{const l=Math.cos((pan+1)*Math.PI/4),r=Math.sin((pan+1)*Math.PI/4);for(let i=0;i<len;i++){const v=f(i/SR,i),k=(at+i)%N;b[0][k]+=v*l;b[1][k]+=v*r;if(send){hall[0][k]+=v*l*send;hall[1][k]+=v*r*send}}}
const saw=(f,ph)=>{let p=(ph+1)%1;const d=f/SR;return ()=>{p+=d;if(p>=1)p--;let v=2*p-1;if(p<d){const t=p/d;v-=t+t-t*t-1}else if(p>1-d){const t=(p-1)/d;v-=t*t+t+t+1}return v}}
const low=()=>{let a=0,b=0;return (x,cut)=>{const g=1-Math.exp(-TAU*cut/SR);a+=g*(x-a);b+=g*(a-b);return b}}
const band=(f,q)=>{let lo=0,bp=0;const c=2*Math.sin(Math.PI*f/SR);return x=>{lo+=c*bp;const h=x-lo-bp/q;bp+=c*h;return bp}}
const env=(t,len,a,r)=>Math.min(1,t/a)*Math.min(1,Math.max(0,(len-t)/r))

const CH={Bm:[47,[59,62,66,69]],G:[43,[59,62,67,71]],D:[50,[57,62,66,69]],A:[45,[57,61,64,69]]}
const song=bar=>['Bm','G','D','A','Bm','G','D','A'][bar%8]
const energy=bar=>bar<8?0:bar<16?1:bar<24?2:0 // verse, build, chorus, calm
const hook=[[78,3,76,1,74,2,71,2],[74,3,76,1,79,4],[78,3,81,3,78,2],[76,6,73,2],[78,3,76,1,74,2,78,2],[83,3,81,1,79,2,74,2],[81,3,78,3,74,2],[76,4,78,2,76,2]]

for(let bar=0;bar<BARS;bar++){
 const at=bar*BAR,[root,notes]=CH[song(bar)],e=energy(bar),e8=BEAT/2
 // Wide strings
 for(const [j,n] of notes.entries())for(let v=0;v<5;v++){
  const o=saw(hz(n)*(1+(v-2)*.0032),rnd()),f=low(),len=BAR+SR*.35|0,gain=(e===2?.036:e===1?.027:.024)*(j===3?.8:1)
  put(pads,at,len,(v-2)*.42,t=>f(o(),e===2?2600+500*Math.sin(t*2):900+(bar%8)*(e?150:70))*env(t,len/SR,.09,.42)*gain,.35)
 }
 // Bright arpeggio
 const arp=[0,2,1,3,2,1,3,2]
 for(let s=0;s<16;s++){
  const n=notes[arp[s%8]]+12+(s%8===3?12:0),o=saw(hz(n),0),f=low(),len=SR*.34|0,g=(s%4===0?.085:.055)*(e===2?.75:1)
  put(plucks,at+s*e8/2,len,Math.sin(s*2.1)*.6,t=>f(o(),500+4200*Math.exp(-t*15))*Math.exp(-t*9)*Math.min(1,t/.003)*g,.3)
 }
 // Bass drives in eighths, rests in the calm part
 for(let s=0;s<8;s++){
  if(e===0&&s%4>2)continue
  const n=root-12+(e&&s===7?12:0),o=saw(hz(n+12),0),f=low(),len=e8*.95|0;let p=0
  put(bass,at+s*e8,len,0,t=>{p+=hz(n)/SR;return (Math.sin(TAU*p)*.30+f(o(),260+(e?700:250)*Math.exp(-t*11))*.17)*env(t,len/SR,.006,.05)})
 }
 // Hook: horn first, then the crowd sings it
 if(e){let s=0;const line=hook[bar%8];for(let k=0;k<line.length;k+=2){
  const n=line[k]-(e===1?12:0),len=line[k+1]*e8*.97|0,start=at+s*e8;s+=line[k+1]
  {const a=saw(hz(n),.1),b=saw(hz(n)*1.004,.6),f=low();put(lead,start,len,0,t=>f(a()+b(),700+2300*Math.min(1,t/.07)*Math.exp(-t*1.1)+500)*env(t,len/SR,.02,.07)*(e===1?.085:.065),.45)}
  if(e===2)for(let v=0;v<7;v++){
   const o=saw(hz(n-12)*(1+rnd()*.007),rnd()),F=[band(520,7),band(900,8),band(2500,9)],late=.02+.03*Math.abs(rnd()),wob=4.6+rnd()*.5;let g=0
   put(lead,start,len,(v-3)*.3,t=>{const x=o();g=env(Math.max(0,t-late),len/SR-late,.07,.1);return (F[0](x)*1+F[1](x)*.62+F[2](x)*.16)*g*(1+.12*Math.sin(TAU*wob*t))*.026},.6)
  }
 }}
 // Drums: kick, stadium claps, hats
 const kick=(b,g=1)=>{let p=0;put(drums,at+b*BEAT|0,SR*.32|0,0,t=>{p+=(46+130*Math.exp(-t*32))/SR;return Math.sin(TAU*p)*Math.exp(-t*8.5)*.62*g+rnd()*Math.exp(-t*400)*.12*g})}
 const clap=(b,g=1)=>{for(const side of [-.5,.5]){const f=band(1250+side*300,1.4);put(drums,at+b*BEAT|0,SR*.28|0,side,t=>{const burst=t<.034?Math.exp(-(t%.0115)*260):Math.exp(-(t-.034)*17);return f(rnd())*burst*.36*g},.28)}}
 const hat=(b,g,d)=>{let l=0;put(drums,at+b*BEAT|0,SR*.09|0,.25,t=>{const x=rnd(),h=x-l;l=x;return h*Math.exp(-t*d)*g})}
 if(bar<4)kick(0,.7);else if(e===0){kick(0,.85);kick(2,.7)}else for(let b=0;b<4;b++)kick(b)
 if(e===1){clap(1);clap(3)}
 if(e===2){clap(1);clap(3);clap(3.5,.6);if(bar%4===3){clap(2.5,.6)}}
 if(e===0&&bar>=4&&bar<8)clap(3,.6)
 if(e)for(let s=0;s<8;s++)hat(s/2,s%2?.075:.035,s%2?55:90)
 // Fills and cymbals at each change
 if(bar===7||bar===15)for(let s=0;s<8;s++)clap(2+s/4,.25+.08*s)
 if(bar===8||bar===16||bar===24){let l=0;for(const side of [-.6,.6])put(drums,at,SR*2.2|0,side,t=>{const x=rnd(),h=x-l;l=x;return h*Math.exp(-t*2.1)*.085},.3)}
 if(bar===15||bar===7){const f=band(1,1.2);let lo=0,bp=0;put(drums,at-BAR,BAR*2,0,t=>{const c=2*Math.sin(Math.PI*(400+1500*t)/SR),x=rnd();lo+=c*bp;bp+=c*(x-lo-bp/1.5);return bp*.028*(t/4)**2},.3)}
}

// The strings and bass duck under each kick
for(let i=0;i<N;i++){const bar=i/BAR|0,e=energy(bar),t=(i%BEAT)/BEAT,d=e?1-.55*Math.exp(-t*6)*(1-Math.exp(-t*90)):1;for(const c of [0,1]){pads[c][i]*=d;bass[c][i]*=1-(1-d)*.8;hall[c][i]*=1-(1-d)*.4}}
// Echo on the arpeggio, then a hall; two rounds so the tail runs into the start
const mix=bus(),D=BEAT*.75|0
for(const c of [0,1]){const line=new Float32Array(D);let k=0;for(let r=0;r<2;r++)for(let i=0;i<N;i++){const e=line[k];line[k]=plucks[1-c][i]+e*.38;k=(k+1)%D;if(r)mix[c][i]+=e*.42}}
for(const c of [0,1]){
 const combs=[1557,1617,1491,1422,1277,1356].map(n=>({b:new Float32Array(n+(c?23:0)),k:0,l:0})),aps=[225,556,441].map(n=>({b:new Float32Array(n+(c?23:0)),k:0}));let hp=0
 for(let r=0;r<2;r++)for(let i=0;i<N;i++){
  hp+=.03*(hall[c][i]-hp);const x=(hall[c][i]-hp)*.5;let y=0
  for(const q of combs){const o=q.b[q.k];q.l=o*.68+q.l*.32;q.b[q.k]=x+q.l*.87;q.k=(q.k+1)%q.b.length;y+=o}
  for(const q of aps){const o=q.b[q.k],v=y+o*.5;q.b[q.k]=v;q.k=(q.k+1)%q.b.length;y=o-v*.5}
  if(r)mix[c][i]+=y*.17
 }
}
let peak=0;for(const c of [0,1])for(let i=0;i<N;i++){const v=pads[c][i]*1.25+plucks[c][i]*1.35+bass[c][i]*.42+lead[c][i]*1.45+drums[c][i]*.62+mix[c][i];mix[c][i]=Math.tanh(v*1.25);peak=Math.max(peak,Math.abs(mix[c][i]))}
// One bar before and after the loop lets the player cut exactly on the beat
const pcm=new Int16Array((N+2*BEAT)*2);for(let i=0;i<N+2*BEAT;i++)for(const c of [0,1])pcm[i*2+c]=mix[c][(i-BEAT+N)%N]/peak*.84*32767
if(!mix[0].every(Number.isFinite))throw Error('Bad sample')
execFileSync('ffmpeg',['-y','-loglevel','error','-f','s16le','-ar',SR,'-ac','2','-i','-','-map_metadata','-1','-fflags','+bitexact','-codec:a','libmp3lame','-b:a','112k',path.join(__dirname,'menuMusic.mp3')],{input:Buffer.from(pcm.buffer),maxBuffer:1e9})
console.log('peak before level',peak.toFixed(3),'KB',fs.statSync(path.join(__dirname,'menuMusic.mp3')).size>>10)
