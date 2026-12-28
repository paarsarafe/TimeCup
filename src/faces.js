const lookData=LOOKDATA
function cardLook(p){
 const key=foldName(p.name),y=+p.season
 const d=y>=2010&&y<=2030?lookData[key]:null
 let hair,cut=seasonCut(p.name,y),facial
 if(d){
  hair=({0:'#19151a',3:'#35221d',5:'#836045',6:'#57372b',2:'#bc904c',1:'#baa070',15:'#e1c078',4:'#bb9058'})[d[0]]||'#241b1b'
  if(y>=2022){cut=({65:2,77:0,82:1,240:3,451:5,28:3})[d[1]]??cut;facial=d[2]===0?7:[251,252,289].includes(d[2])?0:3}
 }
 if(/^(lionelmessi|leomessi|messi)$/.test(key)){cut=y<2009?4:y<2013?7:y<2017?2:0;hair=y===2016?'#cda063':'#42291e';facial=y<2016?7:1}
 if(/^(cristianoronaldo|cristianoronaldodossantosaveiro|cronaldo)$/.test(key)){hair='#23191a';cut=y<2007?1:y===2017?3:2;facial=7}
 if(key.includes('mbappe')){hair='#151217';cut=3;facial=7}
 if(key.includes('haaland')){hair='#e8c57e';cut=y>=2021?6:2;facial=7}
 if(key.includes('salah')){hair='#17151a';cut=y<2025?1:3;facial=0}
 if(key.startsWith('neymar')){cut=y<2016?0:1;hair=[2014,2018,2022].includes(y)?'#c79b5c':'#211919';facial=y<2016?7:2}
 return {cut,hair,facial,skin:playerTones.has(p.name)?toneFor(p.name):palette[d?.[3]]||toneFor(p.name)}
}
