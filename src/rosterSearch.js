const identityCache=new Map()
async function wmQuery(host,params,signal){
 const args=new URLSearchParams({origin:'*',action:'query',format:'json',formatversion:2,...params})
 const response=await fetch('https://'+host+'/w/api.php?'+args,{signal,credentials:'omit',referrerPolicy:'no-referrer'})
 if(!response.ok)throw Error('Photo service unavailable')
 const data=await response.json()
 if(data.error)throw Error('Photo lookup unavailable')
 return data.query||{}
}
async function rosterEntity(p,rec,signal){
 if(!rec)return
 const id=rec[0]
 if(identityCache.has(id))return identityCache.get(id)
 const query=await wmQuery('www.wikidata.org',{list:'search',srnamespace:0,srsearch:'haswbstatement:P2446='+id,srlimit:2,srprop:''},signal)
 if(query.search?.length!==1||!/^Q[1-9]\d*$/.test(query.search[0].title))return
 const q=query.search[0].title
 identityCache.set(id,q)
 return q
}
async function findSeasonImage(p,rec,signal){
 let entity,failed=false
 try{entity=await rosterEntity(p,rec,signal)}catch{failed=true}
 if(signal.aborted)return []
 const unique=entity?[{pageprops:{wikibase_item:entity},title:p.name}]:await encyclopaediaHead(p,rec,signal).catch(()=>{failed=true;return []})
 if(!unique?.length){
  if(failed)throw Error('Photo service unavailable')
  return []
 }
 return yearPictures(p,unique[0],signal)
}
