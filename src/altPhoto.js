const offlineMatches=PACKED_HEADS
const offlineProfiles=PACKED_PROFILES
function directoryPhoto(rec){
 if(!rec?.[2]||rec[2]==='default.jpg')return
 const id=rec[0]
 return {url:offlineProfiles[id]||'https://img.a.transfermarkt.technology/portrait/header/'+rec[2]+'?lm=1',source:'Transfermarkt',link:'https://www.transfermarkt.com/'+encodeURIComponent(rec[3])+'/profil/spieler/'+id,profile:true}
}
function storedPhoto(p,rec){
 const exact=offlineMatches[[p.name,p.team,p.season].join('|')]
 if(exact)return exact
 const list=datedShots[headKey(p)]
 const available=[]
 const archivePhoto=archivedHead(p,rec)
 if(archivePhoto)available.push(archivePhoto)
 if(list)for(const year of Object.keys(list))available.push(verifiedPhoto({...p,season:+year}))
 if(rec){
  const entries=Object.entries(offlineMatches).filter(([k,v])=>{
   const [name,team,season]=k.split('|')
   return p.name===name&&identifyHead({...p,name,team,season:+season})?.[0]===rec[0]
  })
  for(let [,e] of entries)available.push(e)
 }
 return available.sort((a,b)=>Math.abs(a.year-p.season)-Math.abs(b.year-p.season))[0]
}
async function portraitFallback(p,rec,signal){
 let id,article
 try{id=await rosterEntity(p,rec,signal)}catch{}
 if(!id){
 const pages=await encyclopaediaHead(p,rec,signal)
 article=pages?.[0]?.pageimage;id=pages?.[0]?.pageprops?.wikibase_item
 }
 if(!/^Q[1-9]\d*$/.test(id))return
 const q=new URLSearchParams({origin:'*',action:'wbgetentities',format:'json',ids:id,props:'claims'})
 const response=await fetch('https://www.wikidata.org/w/api.php?'+q,{credentials:'omit',referrerPolicy:'no-referrer',signal})
 const titles=(await response.json()).entities?.[id]?.claims?.P18?.filter(c=>c.rank!=='deprecated').map(c=>c.mainsnak?.datavalue?.value).filter(s=>typeof s==='string'&&/\.(jpe?g|png|webp|tiff?)$/i.test(s)).slice(0,8)||[]
 if(article&&!titles.includes(article))titles.unshift(article)
 if(!titles?.length)return
 const files=await wmQuery('commons.wikimedia.org',{titles:titles.map(t=>'File:'+t).join('|'),prop:'imageinfo',iiprop:'url|extmetadata|size|metadata',iiurlwidth:500,iiextmetadatafilter:'DateTimeOriginal|LicenseUrl|Artist'},signal)
 const entries=[]
 for(const file of files.pages||[]){
 const a=file.imageinfo?.[0],url=a?.thumburl||a?.url
 if(!url||!/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(url))continue
 const license=a.extmetadata?.LicenseUrl?.value
 const date=photoYear(a),fileDate=Number(file.title.match(/(?:^|[^0-9])((?:18|19|20)[0-9]{2})(?![0-9])/)?.[1])
 const year=[date,fileDate].find(y=>y&&Math.abs(y-p.season)<=15)||null
 entries.push({year,url,profile:true,source:(a.extmetadata?.Artist?.value||'Wikimedia').replace(/<[^>]*>/g,'').trim().slice(0,55),link:'https://commons.wikimedia.org/wiki/'+encodeURIComponent(file.title),license:/^https?:\/\/creativecommons\.org\//.test(license)?license:''})
 }
 return entries.sort((a,b)=>Math.abs((a.year||0)-p.season)-Math.abs((b.year||0)-p.season))[0]
}
