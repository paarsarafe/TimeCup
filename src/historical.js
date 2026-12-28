const historicHeads=PACK_LEGENDS
const squadPortraits=new Map()
const photoAliases={edsonpele:'Pelé',ronaldonazario:'Ronaldo (Brazilian footballer)',zico:'Zico (footballer)',rudiwoller:'Rudi Völler',rudivoller:'Rudi Völler',rudivoeller:'Rudi Völler',rivellino:'Rivelino',carlosjosecastilho:'Carlos Castilho',desordi:'Nílton de Sordi',joelantoniomartins:'Joel (footballer, born 1931)',raul:'Raúl (footballer)'}
function historicKey(p){
 const key=headKey(p)
 if(key==='pele'||key==='ronaldo')return ''
 if(p.season<1985&&p.team==='Brazil'&&key==='carlosalberto')return 'carlosalbertotorres'
 if(p.season<1975&&p.team==='Brazil'&&key==='moacir')return 'moacir'
 return ({rudivoeller:'rudivoller',rudolfvoller:'rudivoller',voller:'rudivoller',cruijff:'johancruyff',johancruijff:'johancruyff',maradona:'diegomaradona',yashin:'levyashin',beckenbauer:'franzbeckenbauer',puskas:'ferencpuskas',rivellino:'rivelino',carlosjosecastilho:'carloscastilho',desordi:'niltondesordi'})[key]||key
}
function archivedHead(p,rec){
 const key=historicKey(p),item=historicHeads[key]
 if(!item||p.season-item.born<15||p.season-item.born>43)return
 if(rec&&rec[1]!==item.born&&p.season>=2000)return
 if(key==='moacir'&&p.team!=='Brazil')return
 if(key==='fritzwalter'&&p.season>1960)return
 if(key==='rudivoller'&&(p.season<1977||p.season>1996))return
 if(['didi','gilmar','brito','gerson','dunga','bebeto','cafu','romario','tostao','robertocarlos'].includes(key)&&Object.hasOwn(archive.National,p.team)&&p.team!=='Brazil')return
 const matches=[item]
 for(const [k,d] of Object.entries(offlineMatches)){
  const [name,team,season]=k.split('|')
  if(historicKey({name,team,season:+season})===key&&Math.abs(season-item.born-28)<15)matches.push(d)
 }
 return matches.sort((a,b)=>Math.abs((a.year||0)-p.season)-Math.abs((b.year||0)-p.season))[0]
}
function squadPhotoKey(p){return 'teamPhoto4:'+JSON.stringify([p.name,p.team,+p.season])}
async function collectSquadPhotos(roster){
 const needed=roster.filter(p=>!archivedHead(p,identifyHead(p))&&!offlineMatches[[p.name,p.team,p.season].join('|')]&&!squadPortraits.has(squadPhotoKey(p)))
 for(let i=0;i<needed.length;i+=18){
 const batch=needed.slice(i,i+18)
 const pending=(async()=>{
 const lookup=new Map()
 const result=new Map()
 for(const p of batch){
  const key=squadPhotoKey(p)
  const prior=await cachedHead(key)
  if(prior?.url){result.set(key,prior);continue}
  const title=photoAliases[headKey(p)]||p.name
  if(!title||title.includes('|')||title.includes(':')||title.length>95)continue
  lookup.set(title,p)
 }
 if(lookup.size&&navigator.onLine){
 const q=await wmQuery('en.wikipedia.org',{titles:[...lookup.keys()].join('|'),redirects:1,prop:'pageimages|extracts',piprop:'thumbnail|name',pithumbsize:330,pilimit:20,exintro:1,explaintext:1,exchars:700,exlimit:20},AbortSignal.timeout(8500))
 for(const [title,p] of lookup){
 const resolved=q.normalized?.find(t=>t.from===title)?.to||title
 const page=q.pages?.find(a=>a.title===(q.redirects?.find(t=>t.from===resolved)?.to||resolved))
 const file=page?.pageimage,url=page?.thumbnail?.source,desc=page?.extract||''
 if(!file||!/^https:\/\/(upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//.test(url)||/signature|statue|drawing|stamp|caricature|coat of arms|logo|flag of|mural/i.test(file))continue
 if(!/footballer|football player|soccer player|football (?:winger|forward|defender|midfielder|goalkeeper|striker)/i.test(desc))continue
 const born=Number(desc.match(/\b(?:18|19|20)\d{2}\b/)?.[0]),rec=identifyHead(p)
 if(!born||p.season-born<14||p.season-born>46||(rec&&rec[1]!==born))continue
 if(!rec&&!title.includes(' ')&&!desc.toLowerCase().includes(p.team.toLowerCase())&&!page.title.includes('footballer'))continue
 const key=squadPhotoKey(p)
 const entry={url,profile:true,source:'Wikimedia Commons',link:'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(file)}
 result.set(key,entry);cachedHead(key,entry)
 }
 }
 return result
 })().catch(()=>new Map())
 for(const p of batch){
 const key=squadPhotoKey(p)
 const job=pending.then(data=>data.get(key))
 squadPortraits.set(key,job)
 job.then(hit=>{if(!hit)setTimeout(()=>squadPortraits.delete(key),60000)})
 }
 if(squadPortraits.size>500)for(let j=0;j<100;j++)squadPortraits.delete(squadPortraits.keys().next().value)
 }
}
