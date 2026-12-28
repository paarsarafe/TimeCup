(()=>{
const live=()=>!playing&&!replay&&!spaceMode&&!failed3&&prefs.graphics==='3d'&&!$('#menu').hidden&&!document.hidden&&innerWidth>=1100&&!document.querySelector('dialog[open]')
const calm=matchMedia('(prefers-reduced-motion: reduce)')
// The kits colour the team panels.
function tint(){
 for(const a of cards){a.style.setProperty('--shirt',a.kit.colors[0]);a.style.setProperty('--trim',a.kit.colors[1])}
}
new MutationObserver(tint).observe($('#menu section'),{subtree:true,childList:true,characterData:true})
$('#menu section').addEventListener('input',tint);$('#menu section').addEventListener('change',tint);tint()

// Both line-ups stand in the match stadium behind the menu. All match state goes back after each picture.
const still={red:false,speed:0,gait:0,phase:0,kick:0,air:0,dive:0,slide:0,bike:0,nod:0,bank:0,carry:0,loadTime:0,plant:0}
const poseKeys=[...Object.keys(still),'x','z','angle','name','number','season']
function picture(now,dt){
 const kept=players.map(p=>poseKeys.map(k=>p[k])),ball=B,old=[owner,delay,shootout,teams],empty=$('#menu').classList.contains('cupMode'),flip=getComputedStyle($('#menu')).direction==='rtl'
 try{
  B={...B,x:0,y:.44,z:empty?-60:2.7,vx:0,vy:0,vz:0};owner=null;delay=0;shootout=null;teams=cards.map(a=>a.titleText())
  cards.forEach((a,side)=>{
   const labels=[...a.querySelectorAll('ol label')],marks=labels.map(l=>+l.querySelector('.ratingChip')?.textContent||0)
   const star=marks.indexOf(Math.max(...marks.slice(0,10))),season=+a.querySelector('.yearBox input').value,dir=side^flip?1:-1
   let row=0
   labels.forEach((l,j)=>{
    const p=players[side*11+j];if(!p)return
    const k=j===star?-1:row++
    Object.assign(p,still,{red:empty,name:l.querySelector('input').value,number:+l.dataset.number,season,
     x:dir*(k<0?.98:1.62+k*.47),z:k<0?2.3:.5-k*1.15,angle:-dir*(k<0?.42:.3)})
   })
  })
  const a=calm.matches?0:Math.sin(now*.00016)*.1
  window.__eaCamOverride={px:Math.sin(a)*8.3,py:1.35,pz:2+Math.cos(a)*6.3,lx:0,ly:1.22,lz:0}
  window.tcStage=true
  stadium3??=buildStadium()
  stadium3(dt,innerWidth,innerHeight,0,0,false)
  document.body.classList.add('stageLive')
 }catch(e){failed3=true;console.warn('Using the drawn menu background',e)}
 finally{
  window.tcStage=false;window.__eaCamOverride=null
  players.forEach((p,i)=>poseKeys.forEach((k,j)=>{p[k]=kept[i][j]}))
  B=ball;[owner,delay,shootout,teams]=old
 }
}
let last=0
function tick(now){
 const on=live()
 if(on&&now-last>31){picture(now,Math.min(.05,(now-last)/1000));last=now}
 // Dialogs pause the picture. A new view, size or mode returns to the drawn background.
 if(!on&&(spaceMode||failed3||prefs.graphics!=='3d'||innerWidth<1100))document.body.classList.remove('stageLive')
 requestAnimationFrame(tick)
}
setTimeout(()=>requestAnimationFrame(tick),300)

// The goal banner uses the scorer's colours.
const banner=$('#message')
new MutationObserver(()=>{
 const goal=!!(delay&&scorer&&banner.textContent)
 document.body.classList.toggle('goalNow',goal)
 if(goal){const c=cards[scorer.side].kit.colors;document.body.style.setProperty('--goal',c[0]);document.body.style.setProperty('--goalTrim',c[1])}
}).observe(banner,{childList:true,characterData:true,subtree:true})
})()
// Replaces the plain card painter. The portrait, flag, rating, position and name are the same.
function paintPlayerCard(canvas,p){
 const c=canvas.getContext('2d'),tier=tierOf(p.stats[0])
 const [light,mid,deep,ink]={Bronze:['#f3cfa9','#b0714a','#4a2616','#2a130a'],Silver:['#f6f8f7','#a9b1b3','#4b5558','#171c1e'],Gold:['#fff2b8','#dcae3f','#6e4a10','#2b1a02']}[tier]
 canvas.width=880;canvas.height=1056
 c.scale(6,6);c.translate(2,2)
 const path=new Path2D('M14 1H127L141 15V143L71 171L1 143V15Z')
 const fill=(v,...a)=>{const f=c.createLinearGradient(...a);v.forEach((x,i)=>f.addColorStop(i/(v.length-1),x));return f}
 c.save();c.clip(path)
 c.fillStyle=fill([light,mid,deep],20,0,110,172);c.fillRect(0,0,142,172)
 c.save();c.globalAlpha=.2
 for(let j=-6;j<16;j++){c.fillStyle=j%2?light:deep;c.beginPath();c.moveTo(j*14,0);c.lineTo(j*14+6,0);c.lineTo(j*14+76,172);c.lineTo(j*14+70,172);c.fill()}
 c.restore()
 const glow=c.createRadialGradient(56,52,4,56,52,84);glow.addColorStop(0,light+'dd');glow.addColorStop(1,light+'00')
 c.fillStyle=glow;c.fillRect(0,0,142,172)
 drawClubPortrait(c,p)
 const text=(v,x,y,size,w,color,face=tcFace)=>{c.font='700 '+size+'px '+face;c.fillStyle=color;c.textAlign='center';c.fillText(v,x,y,w)}
 text(p.stats[0],122,43,33,34,ink)
 c.fillStyle=ink;c.fillRect(104,50,36,1)
 text(p.pos,122,71,19,34,ink)
 flagForCard(c,p)
 c.fillStyle=fill([ink,deep],0,112,0,172);c.fillRect(0,113,142,60)
 c.fillStyle=light;c.fillRect(0,112,142,1.6)
 const parts=p.name.trim().split(/\s+/),west=canvas.title.endsWith(' · West Germany')
 text(parts.length===1?p.name:parts[0][0]+'. '+parts.slice(1).join(' '),71,west?134:138,20,122,'#fff')
 if(west)text('WEST GERMANY',71,147,9,90,light)
 c.restore();c.strokeStyle=fill([light,mid,light],0,0,142,172);c.lineWidth=2;c.stroke(path)
}
