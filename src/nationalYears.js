// National-team years follow football records. In 1990 the World Cup team was West Germany.
const eligibleRosterCache=new Map()
const nationalWindows={
 'West Germany':[1950,1990],'East Germany':[1952,1990],
 'Soviet Union':[1924,1991],Russia:[1992,9999],Czechoslovakia:[1920,1992],
 'Czech Republic':[1994,9999],Slovakia:[1994,9999],Yugoslavia:[1920,2002],
 'Serbia and Montenegro':[2003,2006],Serbia:[2007,9999],Montenegro:[2007,9999],
 Zaire:[1971,1996],Croatia:[1990,9999],Slovenia:[1992,9999],Ukraine:[1992,9999],
 'Bosnia and Herzegovina':[1995,9999],Uzbekistan:[1992,9999],Tajikistan:[1992,9999],
 'South Sudan':[2012,9999],Kosovo:[2014,9999],'North Macedonia':[1993,9999],
 'South Korea':[1948,9999],'North Korea':[1948,9999],'United Arab Emirates':[1971,9999],
 'DR Congo':[1960,9999],'Curaçao':[2011,9999],Israel:[1948,9999],
 'German DR':[0,0],'Vietnam Republic':[0,0]
}
function nationalActive(n,y){
 const [start,end]=nationalWindows[n]||[1,9999]
 if(y<start||y>end)return false
 if(n==='Germany')return y<=1942||y>=1991
 if(n==='DR Congo'&&y>=1971&&y<=1996)return false
 if(n==='Yugoslavia'&&y>=1992&&y<=1993)return false
 return true
}
function equivalentNation(n,y){
 if(n==='German DR')return 'East Germany'
 if(n==='Germany'||n==='West Germany')return y>=1950&&y<=1990?'West Germany':'Germany'
 if(n==='Zaire'||n==='DR Congo')return y>=1971&&y<=1996?'Zaire':'DR Congo'
 return n
}
function nationalRecords(n,y){
 if(!nationalActive(n,y))return {}
 const rows={}
 for(const [season,r] of Object.entries(archive.National[n]||{})){
  if(!Array.isArray(r?.[1])||r[1].length!==11||r[1][10][0]!=='GK')continue
  if(season==='pool'){if(y>=2019&&y<=2027)rows.pool=r;continue}
  if(!nationalActive(n,+season)||!Number.isInteger(+season))continue
  if(n==='Germany'&&(y<1945)!==(+season<1945))continue
  if(n==='Yugoslavia'&&(y<1992)!==(+season<1992))continue
  rows[season]=r
 }
 return rows
}
function nationalOptions(y){
 if(eligibleRosterCache.has(y))return eligibleRosterCache.get(y)
 const opts=Object.keys(archive.National).filter(n=>Object.keys(nationalRecords(n,y)).some(k=>k==='pool'||Math.abs(+k-y)<=4)).sort((a,b)=>a.localeCompare(b))
 if(eligibleRosterCache.size>200)eligibleRosterCache.clear()
 eligibleRosterCache.set(y,opts)
 return opts
}
// Always listed. Picking one outside its years moves to its closest recorded squad.
const pastCountries=['West Germany','Soviet Union']
function nearestNationalYear(n,y){
 if(!pastCountries.includes(n)||nationalOptions(y).includes(n))return y
 return Object.keys(archive.National[n]).map(Number).filter(v=>nationalOptions(v).includes(n)&&nationalLineup(n,v).pick===v).sort((a,b)=>Math.abs(a-y)-Math.abs(b-y))[0]
}
function nationalLineup(n,y){
 const records=nationalRecords(n,y)
 const year=Object.keys(records).map(Number).filter(v=>Math.abs(v-y)<=4).sort((a,b)=>Math.abs(a-y)-Math.abs(b-y)||a-b)[0]
 const r=records[year]||records.pool
 if(!r)return {line:[],bench:[],note:'No national squad for this year. Select another year.'}
 const label=year===y?'':year?'No lineup for '+y+' · Using '+year+' · ':'Undated squad · '
 return {line:r[1],bench:r[2]||[],benchNote:'',pick:year||'pool',note:label+(/^\d{4}-/.test(r[0])?'Match on ':'')+r[0]}
}
function nationalGroups(groups,y){
 const valid=nationalOptions(y),used=new Set()
 const out=groups.map(group=>group.map(n=>{
  const name=equivalentNation(n,y)
  if(!valid.includes(name)||used.has(name))return null
  used.add(name);return name
 }))
 const extra=valid.filter(n=>!used.has(n)&&nationalLineup(n,y).pick!=='pool').sort((a,b)=>Number(!!archive.National[b][y])-Number(!!archive.National[a][y]))
 for(const g of out)for(let i=0;i<g.length;i++)if(!g[i])g[i]=extra.shift()
 const full=out.flat().filter(Boolean)
 const count=[48,32,24,16,8].find(v=>v<=full.length)||0
 return Array.from({length:count/4},(_,j)=>full.slice(j*4,j*4+4))
}

