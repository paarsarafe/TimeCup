// Checks the players' movement: feet on the grass, no jumps, contact at the right moment
const fs=require('fs'),load=n=>JSON.parse(fs.readFileSync(__dirname+'/src/'+n,'utf8'))
const rig=load('rig.json'),make=()=>new Function('T','motion','rig',fs.readFileSync(__dirname+'/src/athletePose.js','utf8'))(null,load('motion.json'),rig)
const TAU=2*Math.PI,id=n=>rig.names?rig.names.indexOf(n):rig.bones.indexOf(n),failed=[]
const check=(ok,what)=>{if(!ok)failed.push(what)}
const base=o=>({row:0,x:0,z:0,scaleXZ:1,scaleY:1,angle:0,t:1,pace:0,speed:0,phase:0,stride:1.63,mx:0,mz:0,bank:0,carry:0,keeper:false,referee:false,owner:false,scorer:false,guard:0,kick:-1,windup:0,foot:1,slide:0,dive:0,lean:1,rising:false,air:-1,jump:0,nod:0,bike:0,spin:null,cheer:false,cheerT:0,room:0,throwTime:0,throwIn:false,card:false,hold:false,ballX:0,ballY:.146,ballZ:6,ballR:.146,...o})
const rate=(v,carry)=>Math.min(17.8,v*3.85,8.3+.77*v+.65*carry)
const at=(out,b)=>[out[b*16+12],out[b*16+13],out[b*16+14]],gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
// The points under heel, ball and toe of each boot, from the rest pose
const under=['L','R'].flatMap(s=>{const f=id('foot'+s),t=id('toe'+s),F=rig.rest[f],O=rig.rest[t];return[[f,[F[0],0,F[2]-.05]],[f,[O[0],0,O[2]]],[t,[O[0],0,O[2]+.05]]]})
const point=(out,[b,p])=>{const m=b*16,x=p[0]-rig.rest[b][0],y=p[1]-rig.rest[b][1],z=p[2]-rig.rest[b][2];return[0,1,2].map(r=>out[m+r]*x+out[m+4+r]*y+out[m+8+r]*z+out[m+12+r])}
let lowest=0,frames=0,where=''
function sound(out,name,s){
 frames++
 for(let b=0;b<21;b++){const m=b*16,len=[0,4,8].map(c=>Math.hypot(out[m+c],out[m+c+1],out[m+c+2])),dot=(a,c)=>out[m+a]*out[m+c]+out[m+a+1]*out[m+c+1]+out[m+a+2]*out[m+c+2]
  if(!len.every(Number.isFinite)||len.some(l=>l<.5||l>2.5))return check(false,name+': broken matrix, bone '+b)
  // a stretched body (scaleY differs from scaleXZ) shears a turned bone by at most that difference
  const loose=.002+1.1*Math.abs(s.scaleXZ-s.scaleY);check(Math.max(Math.abs(dot(0,4)),Math.abs(dot(0,8)),Math.abs(dot(4,8)))<loose,name+': skewed bone '+b)}
 for(const p of under){const y=point(out,p)[1];if(y<lowest){lowest=y;where=name}}
}
// 1. Steady running: a boot on the ground stays where it is
const slips={}
for(const [v,o] of [[1.4,{}],[2.4,{}],[3.4,{}],[5.5,{}],[7.5,{}],[9,{}],[5,{carry:1,owner:true}],[4,{way:1.57,keeper:true,guard:.5}],[4,{way:2.8}]]){
 const m=make(),out=new Float32Array(336),w=rate(v,o.carry||0),mx=v*Math.sin(o.way||0),mz=v*Math.cos(o.way||0);let last=null,worst=0,on=0,sum=0
 for(let i=0;i<150;i++){const t=1+i/60,s=base({...o,t,pace:Math.min(1,v/9),speed:v,mx,mz,stride:v*TAU/w,phase:w*t,x:mx*t,z:mz*t,ballX:mx*t,ballZ:mz*t+5});m.pose(s,out);sound(out,'run '+v,s)
  const now=[1,4].map(k=>point(out,under[k]));if(last&&i>5)now.forEach((q,k)=>{if(q[1]<.02&&last[k][1]<.02){const d=Math.hypot(q[0]-last[k][0],q[2]-last[k][2])*60;worst=Math.max(worst,d);sum+=d;on++}});last=now}
 slips[v+(o.way?' sideways '+o.way:o.carry?' dribble':'')]=+(sum/on/v).toFixed(3);check(on>10,'run '+v+': boots never touch the grass');check(sum/on<.12*v+.1,'run '+v+': planted boot slides '+(sum/on).toFixed(2)+' m/s')
}
// 2. One long scene through every action at 60 frames a second: no joint may jump
const jolts={},cheers={}
function scene(name,from,frames,step,limit){const m=make(),out=new Float32Array(336);let last=null,worst=0,where=0
 for(let i=0;i<frames;i++){const s=base({...from,...step(i/60)});s.t=1+i/60;m.pose(s,out);sound(out,name,s)
  if(last)for(let b=0;b<21;b++){const p=at(out,b),d=Math.hypot(p[0]-last[b][0]-(s.x-last.x),p[1]-last[b][1],p[2]-last[b][2]-(s.z-last.z));if(d>worst){worst=d;where=i+' '+b}}
  last=[...Array(21)].map((_,b)=>at(out,b));last.x=s.x;last.z=s.z}
 jolts[name]=+worst.toFixed(3)+' @'+where;check(worst<limit,name+': a joint jumps '+worst.toFixed(2)+' m in a frame')}
const run=(v,t,carry=0)=>({pace:Math.min(1,v/9),speed:v,mz:v,z:v*t,stride:v*TAU/rate(v,carry),phase:rate(v,carry)*t,ballZ:v*t+4})
scene('start and stop',{},240,t=>{const v=t<2?Math.min(8,t*6):Math.max(0,8-(t-2)*9),r=run(v,1);return{...r,pace:v/9,phase:8*t,z:0}},.33)
for(const [n,windup] of [['shot',.096],['pass',0]])scene(n,{},90,t=>({...run(4,t),...(t>.5&&t<.82?{kick:t-.5,windup,foot:1}:{})}),n==='shot'?.55:.42) // the game gives a shot 96 ms from trigger to contact: the boot has to be this fast
// As the match does it: the kicker loses half the speed at once and turns to the target; a team-mate stops at the scorer
for(const [n,windup] of [['shot',.096],['pass',0]])scene(n+' in play',{carry:.8,owner:true},90,t=>{const u=t-.5,v=u<0?6.2:u<.017?3.9:u<.034?2:Math.min(5,1+u*8);return{...run(6.2,Math.min(t,.5)+Math.max(0,u)*.5),speed:v,mz:v,stride:v*TAU/rate(v,.6),angle:u<0?0:.9*(1-Math.exp(-u*32)),...(u>.0&&u<.3?{kick:u+.02,windup,foot:1}:{})}},.55)
scene('joining the cheer',{row:3},120,t=>({...run(5,Math.min(t,.8)),speed:t<.8?4:0,mz:t<.8?4:0,pace:t<.8?.44:0,cheer:t>.5,cheerT:3-t}),.32)
scene('slide',{},120,t=>({...run(5,t),...(t>.5&&t<1.05?{slide:1.05-t,speed:3}:{})}),.36)
scene('header',{},90,t=>{const u=(t-.4)/.56;return{...run(3,t),...(u>0&&u<1?{air:u,jump:.76*Math.sin(Math.PI*u),nod:u>.5?Math.max(0,.21-(u-.5)*.56):0}:{})}},.32)
for(const lean of [1,-1])scene('dive '+lean,{keeper:true,guard:1,row:10},120,t=>({guard:t<.5?1:.5,...(t>.5&&t<1.08?{dive:1.08-t,lean}:{})}),.34)
scene('bicycle kick',{},120,t=>t>.4&&t<1.18?{bike:1.18-t}:{},.42)
for(let row=0;row<8;row++)scene('goal '+row,{scorer:true,row,room:row>3?-1:1},208,t=>t>.5?{cheer:true,cheerT:3.5-t,angle:Math.sin((t-.5)*5)*.65}:{},.32)
for(let row=0;row<6;row++)scene('team-mate '+row,{row},208,t=>t>.5?{cheer:true,cheerT:3.5-t}:{},.32)
// Celebrations spend most of the time on the ground (goal 1 slides on the knees), and a boot on the grass stays put
for(const scorer of [true,false])for(let row=0;row<(scorer?4:3);row++){const m=make(),out=new Float32Array(336),n=(scorer?'goal ':'team-mate ')+row;let last=null,air=0,slid=0
 for(let i=0;i<170;i++){m.pose(base({row,scorer,cheer:true,cheerT:3-i/60,t:9+i/60}),out);const now=[1,4].map(k=>point(out,under[k]));if(Math.min(...under.map(u=>point(out,u)[1]))>.05)air++
  if(last&&i>20&&!(scorer&&row===1))now.forEach((q,k)=>{if(q[1]<.012&&last[k][1]<.012)slid=Math.max(slid,Math.hypot(q[0]-last[k][0],q[2]-last[k][2])*60)});last=now}
 check(row===1||scorer&&row===3||air>15,n+': the jump is missing')
 check(scorer&&row===1||air<170*.45,n+': '+air+' of 170 frames in the air');check(slid<1.2,n+': planted boot slides '+slid.toFixed(2)+' m/s');cheers[n]=[air,+slid.toFixed(2)]}
scene('card',{referee:true,row:22},120,t=>({card:t>.5&&t<1.4}),.25)
scene('turns',{},150,t=>({...run(6,t),angle:Math.sin(t*4)*1.5,bank:Math.cos(t*4)}),.4)
const reach={}
// 3. Contact: boot at the ball at the same moment as before, hands and head as far as before
{const near=(a,b,r,n)=>check(gap(a,b)<r,n+' is '+gap(a,b).toFixed(2)+' m away');
 for(const [n,w] of [['shot',.096],['pass',0]])for(const foot of [1,-1]){const m=make(),out=new Float32Array(336);let best=9,when=0
  for(let i=0;i<=19;i++){const e=i/60,s=base({t:1+e,kick:e,windup:w,foot,ballX:.12*foot,ballZ:.64});m.pose(s,out);if(i/60<=.2){const d=gap(at(out,id(foot>0?'toeL':'toeR')),[.12*foot,.146,.64]);if(d<best){best=d;when=e}}}
  m.pose(base({t:5,kick:w||.046,windup:w,foot}),out);near(at(out,id(foot>0?'footL':'footR')),[.18*foot,.307,.555],w?.15:.21,n+' ankle');check(Math.abs(when-(w||.046))<.04,n+' touches the ball at '+when.toFixed(3));reach[n+foot]=when.toFixed(3)}
 const one=o=>{const out=new Float32Array(336);make().pose(base(o),out);return out}
 {const o=one({row:10,keeper:true,dive:.314,scaleXZ:1.045,scaleY:1.048}),l=at(o,id('handL')),r=at(o,id('handR'));near(l.map((v,i)=>(v+r[i])/2),[-1.0,1.13,.085],.15,'keeper: middle of the hands')}
 near(at(one({bike:.49}),id('footL')),[.14,2.07,-.41],.15,'bicycle kick ankle')
 const stand=one({ballZ:30}),head=at(stand,id('head'))[1];check(head>1.45&&head<1.68,'standing head pivot at '+head.toFixed(2))
}
check(lowest>-.02,'a boot is '+(-lowest*100).toFixed(1)+' cm under the grass')
// 4. The same film twice, with a jump back, gives the same pictures
{const film=()=>{const m=make(),o=new Float32Array(336),all=[];for(let i=0;i<60;i++)m.pose(base({...run(5,i/60),t:9+i/60}),o);for(let i=0;i<30;i++){m.pose(base({...run(5,i/60),t:2+i/60}),o);all.push(...o)}return all},a=film(),b=film();check(a.every((v,i)=>v===b[i]),'replay differs')
 const m=make(),o=new Float32Array(336);m.pose(base({...run(5,.3),t:2}),o);const f=[...o];for(let i=0;i<5;i++)m.pose(base({...run(5,.3),t:2}),o);check(f.every((v,i)=>Math.abs(v-o[i])<1e-6),'a paused player moves')}
console.log({frames,'lowest boot cm':+(lowest*100).toFixed(1)+' '+where,'slide / speed':slips,'largest joint step m':jolts,'celebration: frames in the air, fastest planted boot m/s':cheers,'contact s':reach})
if(failed.length){console.error([...new Set(failed)].slice(0,40).join('\n'));process.exit(1)}
console.log('Motion checks passed')
