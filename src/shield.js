function tierOf(v){return v<70?'Bronze':v<80?'Silver':'Gold'}
let nationList
function flagForCard(c,p){
 if(!nationList){
  nationList=new Map()
  for(let [country,years] of Object.entries(archive.National))for(let year of Object.values(years)){
   if(!Array.isArray(year?.[1]))continue
   for(let row of year[1].concat(Array.isArray(year[2])?year[2]:[])){
    const n=row?.[1];if(!n)continue
    if(!nationList.has(n))nationList.set(n,country)
    else if(nationList.get(n)!==country)nationList.set(n,null)
   }
  }
 }
 let country=Object.hasOwn(archive.National,p.team)?p.team:nationList.get(p.name)
 if(foldName(p.name)==='franzbeckenbauer')country='West Germany'
 if(country==='German DR')country='East Germany'
 if(country==='Germany'&&p.season>=1950&&p.season<=1990)country='West Germany'
 c.canvas.title=p.name+(country?' · '+country:'')
 c.canvas.setAttribute('aria-label',c.canvas.title)
 const flags={Belgium:'!101010 ffda25 e62036',Argentina:'7ab7f4 ffffff 7ab7f4',Germany:'101010 da1326 ffce18',France:'!002b77 ffffff ef3040',Italy:'!008c49 ffffff d62d42',Spain:'b50520 ffc70e ffc70e b50520',Netherlands:'ae2034 ffffff 214787',Poland:'ffffff dc143c',Austria:'de152d ffffff de152d',Ukraine:'006ace ffd709',Nigeria:'!008751 ffffff 008751',Colombia:'ffd315 ffd315 004297 d62836',Japan:'ffffff',England:'ffffff',Switzerland:'e71625',Portugal:'!007038 007038 e51b25 e51b25 e51b25',Brazil:'159447',Ghana:'ce1126 fcd116 006b3f',Senegal:'!008550 ffdf20 e51b25',Denmark:'c21137',Norway:'cf102e',Sweden:'006ba8',Egypt:'cc1422 ffffff 101010',Russia:'ffffff 1244ae e33538',Cameroon:'!007657 ce1126 ffcb20',Ireland:'!009758 ffffff ff9126',Mexico:'!006948 ffffff c01525',Peru:'!db1825 ffffff db1825',Uruguay:'ffffff 135bb7 ffffff 135bb7 ffffff 135bb7 ffffff 135bb7 ffffff',Croatia:'ec2024 ffffff 1248a1',Serbia:'bd2436 123d72 ffffff',Romania:'!002b7f fcd116 ce1126',Mali:'!18aa51 fcd116 ce1126',Gabon:'009e60 fcd116 3a75c4',Morocco:'bd1728',Turkey:'dc1427',Finland:'ffffff'}
 Object.assign(flags,{'West Germany':flags.Germany,'East Germany':flags.Germany,'Soviet Union':'cc0000',Yugoslavia:'003893 ffffff de1c28',Czechoslovakia:'ffffff d7141a','Serbia and Montenegro':'003893 ffffff de1c28','Republic of Ireland':flags.Ireland})
 const spec=flags[country],vertical=!spec||spec.startsWith('!')
 const cols=spec?spec.replace('!','').split(' ').map(x=>'#'+x):p.kit.colors.slice(0,3)
 c.save();c.translate(102,85)
 const box=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
 cols.forEach((color,i)=>vertical?box(i*40/cols.length,0,40/cols.length+.07,24,color):box(0,i*24/cols.length,40,24/cols.length+.07,color))
 const dot=(x,y,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,7);c.fill()}
 if(country==='East Germany'){dot(20,12,5,'#d40000');dot(20,12,3,'#ffce18')}
 if(country==='Soviet Union'){c.font='bold 8px Arial';c.fillStyle='#ffdf00';c.textAlign='center';c.fillText('★',7,10)}
 if(country==='Czechoslovakia'){c.fillStyle='#11457e';c.fill(new Path2D('M0 0L20 12L0 24Z'))}
 if(country==='Brazil'){c.fillStyle='#ffe539';c.fill(new Path2D('M3 12L20 2L37 12L20 22Z'));dot(20,12,6,'#173b9d');box(15,11,10,1,'white')}
 if(country==='Argentina')dot(20,12,2.7,'#eeb11a')
 if(country==='Portugal')dot(16,12,4,'gold')
 if(country==='Japan')dot(20,12,7,'#bf002a')
 if(country==='Spain')dot(12,12,2.4,'#c92527')
 if(country==='Uruguay'){box(0,0,15,13,'white');dot(7,6,4,'gold')}
 const cross={England:'#dd122b',Sweden:'#ffce04',Finland:'#084392',Denmark:'white',Norway:'white',Switzerland:'white'}[country]
 if(cross){const x=country==='England'||country==='Switzerland'?18:11;box(0,10,40,4,cross);box(x,0,4,24,cross);if(country==='Norway'){box(0,11,40,2,'navy');box(12,0,2,24,'navy')}}
 c.restore()
}
function paintPlayerCard(canvas,p){
 const c=canvas.getContext('2d'),tier=tierOf(p.stats[0])
 const [top,mid,base,edge]={Bronze:['#ffe4bc','#b87d51','#865332','#e4b188'],Silver:['#fcfcfc','#acacae','#818185','#ddddde'],Gold:['#fffac9','#e9bd49','#9c7225','#ffe899'],Special:['#bcf9ff','#516ebc','#252062','#83efff']}[tier]
 canvas.width=880;canvas.height=1056
 c.scale(6,6);c.translate(2,2)
 const path=new Path2D('M1 17L71 1L141 17V141Q141 145 137 147L71 171L5 147Q1 145 1 141Z')
 const grad=c.createLinearGradient(12,97,117,19)
 ;[base,mid,mid,top].forEach((v,i)=>grad.addColorStop(i/3,v))
 c.save();c.clip(path);c.fillStyle=grad;c.fillRect(0,0,142,172)
 c.fillStyle='#ffffff22';c.fill(new Path2D('M17 0L94 0L142 63V104Z'))
 c.fillStyle=base;c.fillRect(0,114,142,59)
 drawClubPortrait(c,p)
 const text=(v,x,y,size,w,color)=>{c.font='bold '+size+'px Arial';c.fillStyle=color;c.textAlign='center';c.fillText(v,x,y,w)}
 text(p.stats[0],121,45,26,35,'#121419')
 c.fillStyle='#6ac51b';c.fillRect(102,59,40,26)
 text(p.pos,122,78,15,37,'#fff')
 flagForCard(c,p)
 c.fillStyle='#3ac42b';c.fillRect(7,113,128,7)
 const parts=p.name.trim().split(/\s+/)
 const name=parts.length===1?p.name:parts[0][0]+'. '+parts.slice(1).join(' ')
 text(name,71,canvas.title.endsWith(' · West Germany')?139:144,17,123,'white')
 if(canvas.title.endsWith(' · West Germany'))text('WEST GERMANY',71,151,8,90,'#fff2c0')
 c.restore();c.strokeStyle=edge;c.lineWidth=2.2;c.stroke(path)
}
