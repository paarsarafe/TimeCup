const headSettings=new Map()
function headSettingKey(p){return 'tc.head.1.'+JSON.stringify([headKey(p),p.team,p.season])}
function readHead(p){
 const k=headSettingKey(p)
 let value=headSettings.get(k)
 try{if(!value)value=JSON.parse(localStorage.getItem(k))}catch{}
 return Array.isArray(value)&&Number.isInteger(value[0])&&value[0]>=0&&value[0]<32?value:headProfile(p)
}
function renderHead(c,profile){
 const [id,tone,hair]=profile,a=headAtlases[id>>4],i=id%16,w=a.naturalWidth/4
 if(!w)return
 const N=c.canvas.width
 c.drawImage(a,(i%4)*w+2,Math.floor(i/4)*w+2,w-4,w-4,0,0,N,N)
 if(!tone&&!hair)return
 // Match the material to the palette while retaining the clay's shadows.
 const src=[3,3,2,2,5,4,5,5,6,6,6,7,9,9,9,10,4,3,3,2,5,4,4,4,6,6,7,7,3,2,4,3][id]
 const gain=[1,1.12,1.065,1,.95,.88,.79,.71,.63,.54,.45]
 const factor=tone?gain[tone]/gain[src]:1
 const rgb=hair?[1,3,5].map(j=>parseInt(hair.slice(j,j+2),16)):null
 const im=c.getImageData(0,0,N,N),data=im.data
 const limit=x=>Math.min(1,Math.max(0,x))
 for(let j=0;j<data.length;j+=4){
  const r=data[j],g=data[j+1],b=data[j+2],y=(j/4/N|0)/N
  const matte=limit((r-b-6)/22)
  const mask=rgb&&id!==23&&id!==15?limit((.41-y)*15)*limit((.34-y)*16+(110-r)/28)*limit((136-r)/34)*limit((r-b+1)/12):0
  for(let k=0;k<3;k++){
   const l=data[j+k],lit=l*(1+(factor-1)*matte*limit((r-36)/68))
   data[j+k]=mask?lit+(rgb[k]*.8+(.6*r+.4*g-42)*.92-lit)*mask*.8:lit
  }
 }
 c.putImageData(im,0,0)
}
function drawClubPortrait(c,p){
 const tile=document.createElement('canvas');tile.width=tile.height=320
 const t=tile.getContext('2d')
 renderHead(t,p.profile)
 t.globalCompositeOperation='destination-in'
 for(const vertical of [true,false]){
  const fade=t.createLinearGradient(0,0,vertical?0:320,vertical?320:0)
  fade.addColorStop(0,'transparent');fade.addColorStop(vertical?.02:.13,'black');fade.addColorStop(vertical?1:.87,'black');fade.addColorStop(1,vertical?'black':'transparent')
  t.fillStyle=fade;t.fillRect(0,0,320,320)
 }
 c.drawImage(tile,-3,9,122,104)
}
function headPreview(art,p){
 p.profile=readHead(p)
 const img=headAtlases[p.profile[0]>>4]
 art.paintFor=p
 const render=()=>{if(art.paintFor===p){paintPlayerCard(art,p);$('#deckSave').disabled=false}}
 if(img.naturalWidth)render()
 else{$('#deckSave').disabled=true;img.addEventListener('load',render,{once:true})}
}
function changeHead(p,refresh){
 const dlg=$('#hc'),grid=$('#hcHeads'),preview=$('#hcPreview')
 const original=headProfile(p)
 let draft=readHead(p).slice()
 function paint(){
  const a=headAtlases[draft[0]>>4]
  if(a.naturalWidth)renderHead(preview.getContext('2d'),draft)
  else a.addEventListener('load',paint,{once:true})
  for(const [el,idx] of [[grid,0],[$('#hcTone'),1],[$('#hcHair'),2]])
   for(const b of el.children)b.setAttribute('aria-pressed',String((draft[idx]||0)==b.value))
 }
 $('#hcTitle').textContent=p.name+' · '+p.season
 grid.replaceChildren()
 for(let i=0;i<32;i++){
  const b=document.createElement('button'),tile=document.createElement('canvas')
  tile.width=tile.height=90;b.type='button';b.value=i;b.setAttribute('aria-label','Face '+(i+1))
  const a=headAtlases[i>>4],draw=()=>renderHead(tile.getContext('2d'),[i])
  if(a.naturalWidth)draw();else a.addEventListener('load',draw,{once:true})
  b.append(tile);b.onclick=()=>{draft[0]=i;draft[2]=null;paint()};grid.append(b)
 }
 for(const [row,colors,idx] of [[$('#hcTone'),[null,...palette.slice(1)],1],[$('#hcHair'),[null,'#161415','#362321','#71482c','#aa6c3d','#d29d58','#e4c27a','#adacaa'],2]]){
  row.replaceChildren()
  colors.forEach((color,i)=>{
   const b=document.createElement('button');b.type='button';b.value=i?(idx===1?i:color):0
   if(i)b.style.background=color;else b.textContent='Auto'
   b.setAttribute('aria-label',i?(idx===1?'Skin tone ':'Hair color ')+i:'Original color')
   b.onclick=()=>{draft[idx]=idx===1?i:color;paint()};row.append(b)
  })
 }
 $('#hcDefault').onclick=()=>{draft=original.slice();paint()}
 $('#hcApply').onclick=()=>{
  const key=headSettingKey(p)
  headSettings.set(key,draft)
  try{localStorage.setItem(key,JSON.stringify(draft))}catch{}
  dlg.close();refresh()
 }
 $('#hcCancel').onclick=()=>dlg.close()
 dlg.showModal();paint()
}
