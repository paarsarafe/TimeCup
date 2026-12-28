function openPlayerDeck(side,index=-1,live=false){
 const teamEl=cards[side],kit=teamEl.kit
 const season=live?players[side*11].season:+teamEl.querySelector('.yearBox input').value
 const team=live?players[side*11].ratingTeam:teamEl.titleText().replace(/ [0-9]+$/,'').trim()||'My club'
 const fieldLabels=['Pace','Shooting','Passing','Dribbling','Defending','Physical']
 const gkLabels=['Diving','Handling','Kicking','Reflexes','Speed','Positioning']
 const starters=live?players.slice(side*11,side*11+11).map(p=>[p.pos,p.name,p.number]):
  [...teamEl.querySelectorAll('ol label')].map((row,i)=>[row.firstChild.value,row.lastChild.value.trim()||'Player '+(i+1),+row.dataset.number])
 const roster=starters.concat(live?benches[side]:teamEl.bench()).map(([pos,name,number])=>{
  const {values:stats,method}=seasonEstimate(name,pos,season,team)
  return {team,side,kit,season,pos,name,number,stats,method,labels:pos==='GK'?gkLabels:fieldLabels}
 })
 collectSquadPhotos(roster)
 const dlg=$('#playerDeck'),art=$('#cardArt'),pick=$('#deckPick'),rows=$('#deckRows')
 const xi=$('#deckXI'),sub=$('#deckBench')
 $('#deckTeam').textContent=team+' · '+season
 pick.replaceChildren();rows.replaceChildren()
 const list=roster.map((p,i)=>{
  const b=document.createElement('button')
  b.type='button'
  b.innerHTML='<i></i><em></em><span></span><b></b>'
  const cols=['#'+p.number,p.pos,p.name,p.stats[0]]
  cols.forEach((value,j)=>b.children[j].textContent=value)
  b.title=p.name+' · '+p.stats[0]+' OVR'
  b.onclick=()=>show(i)
  rows.append(b)
  pick.add(new Option((i>=11?'Sub · ':'')+p.pos+' · '+p.name+' · '+p.stats[0],i))
  return b
 })
 sub.disabled=list.length<=11
 sub.textContent='Substitutes ('+Math.max(0,list.length-11)+')'
 function show(i){
  index=(i+list.length)%list.length
  const p=roster[index],bench=index>=11
  paintPlayerCard(art,p)
  art.setAttribute('aria-label',[p.name,team,season,p.pos,'Number '+p.number,p.stats[0]+' overall',...p.labels.map((l,i)=>l+' '+p.stats[i+1])].join(', '))
  $('#cardInfo').textContent=(index+1)+' / '+list.length+'  ·  '+p.method+'  ·  '+cutNames[seasonCut(p.name,season)]
  xi.setAttribute('aria-pressed',!bench);sub.setAttribute('aria-pressed',bench)
  pick.selectedIndex=index
  list.forEach((b,j)=>{b.hidden=(j>=11)!==bench;b.setAttribute('aria-current',j===index)})
  const box=rows.getBoundingClientRect(),row=list[index].getBoundingClientRect()
  if(row.top<box.top)rows.scrollTop+=row.top-box.top
  else if(row.bottom>box.bottom)rows.scrollTop+=row.bottom-box.bottom
 }
 $('#deckSave').onclick=()=>{
  const link=document.createElement('a'),p=roster[index]
  link.download=('Time Cup - '+p.name+' - '+team+' '+season).replace(/[<>:"/\\|?*\u0000-\u001f]/g,'-')+'.png'
  link.href=art.toDataURL('image/png');document.body.append(link);link.click();link.remove()
 }
 $('#deckClose').onclick=()=>dlg.close()
 $('#deckPrev').onclick=()=>show(index-1);$('#deckNext').onclick=()=>show(index+1)
 xi.onclick=()=>{if(index>=11)show(0)}
 sub.onclick=()=>{if(index<11&&list.length>11)show(11)}
 pick.onchange=()=>show(pick.selectedIndex)
 dlg.onkeydown=e=>{
  if(e.target===pick||!['ArrowRight','ArrowLeft'].includes(e.key))return
  e.preventDefault();show(index+(e.key==='ArrowRight'?1:-1))
 }
 let touch=null
 art.onpointerdown=e=>{touch=e;art.setPointerCapture(e.pointerId)}
 art.onpointerup=e=>{
  if(!touch||touch.pointerId!==e.pointerId)return
  const x=e.clientX-touch.clientX,y=e.clientY-touch.clientY;touch=null
  if(Math.abs(x)>40&&Math.abs(y)<Math.abs(x))show(index+(x<0?1:-1))
 }
 art.onpointercancel=()=>touch=null
 if(index<0)index=starters.reduce((best,_,i)=>roster[i].stats[0]>roster[best].stats[0]?i:best,0)
 dlg.showModal()
 show(index)
}
;(()=>{
 function cardButton(){
  const b=document.createElement('button')
  b.type='button';b.className='openCards'
  b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="7" y="4" width="14" height="18" rx="2"/><path d="M4 18 2 5q0-2 2-2l10-1M14 8l1.5 3.3 3.5.5-2.6 2.5.6 3.4-3-1.6-3 1.6.6-3.4L9 11.8l3.5-.5z"/></svg>Player cards'
  return b
 }
 cards.forEach((a,i)=>{
  const button=cardButton()
  button.onclick=()=>openPlayerDeck(i)
  a.querySelector('.squad').before(button)
 })
 const button=cardButton()
 $('#which').after(button)
 button.onclick=()=>openPlayerDeck(which.selectedIndex,Math.max(0,outgoing.selectedIndex),true)
})()
