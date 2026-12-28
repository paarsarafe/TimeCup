// Editorial portraits dated by the photographer, never by the file upload.
const datedShots={
 lionelmessi:{
  2009:['1/16/Messi_Training_%28cropped%29.jpg','Alex Tremps','by/2.0'],
  2015:['8/8d/2015_UEFA_Super_Cup_64_crop.jpg','Олег Дубина','by-sa/3.0'],
  2022:['b/b4/Lionel-Messi-Argentina-2022-FIFA-World-Cup_%28cropped%29.jpg','Hossein Zohrevand','by/4.0']},
 cristianoronaldo:{2017:['6/6c/Russia-Portugal_CC2017_%2811%29_%28cropped%29.jpg','Дмитрий Садовников','by-sa/3.0']},
 neymar:{2015:['4/43/Neymar_%2816245492137%29_%28cropped%29.jpg','Alex Fau','by/2.0']},
 kylianmbappe:{2018:['9/9e/Kylian_Mbapp%C3%A9_Russia_2018_%28cropped%29.jpg','Эдгар Брещанов','by-sa/3.0']}
}
function verifiedPhoto(p){
 const ref=datedShots[headKey(p)]?.[+p.season]
 if(!ref)return
 const [path,author,license]=ref
 return {year:+p.season,url:'https://upload.wikimedia.org/wikipedia/commons/'+path,link:'https://commons.wikimedia.org/wiki/File:'+path.split('/').pop(),source:author,license:'https://creativecommons.org/licenses/'+license+'/'}
}
function photoYear(info){
 // DateTimeOriginal refers to exposure. DateTime can refer to an edit or upload.
 const original=info.metadata?.find(v=>v.name==='DateTimeOriginal')?.value
 const date=info.extmetadata?.DateTimeOriginal?.value
 const years=[original,date].filter(Boolean).map(s=>[...new Set(String(s).replace(/<[^>]*>/g,' ').match(/\b(?:18|19|20)\d{2}\b/g)||[])])
 if(years.some(a=>a.length>1))return 0
 const list=new Set(years.flat())
 return list.size===1?Number([...list][0]):0
}
async function yearPictures(p,page,signal){
 const id=page.pageprops?.wikibase_item
 if(!/^Q[1-9]\d*$/.test(id))return []
 const year=+p.season
 const clean=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&[^;]+;/g,' ').trim().replace(/\s+/g,' ')
 const player=page.title.split(' (')[0]
 const params={generator:'search',gsrnamespace:6,gsrlimit:24,prop:'imageinfo',iiprop:'url|extmetadata|size|mime|metadata',iiurlwidth:500,iiextmetadatafilter:'DateTimeOriginal|LicenseShortName|LicenseUrl|Artist|ImageDescription',iiextmetadatalanguage:'en'}
 const out=[],seen=new Set()
 async function search(query,strict){
 const data=typeof query==='string'?await wmQuery('commons.wikimedia.org',{...params,gsrsearch:query+' filetype:bitmap '+year},signal):query
 for(const file of data.pages||[]){
  const a=file.imageinfo?.[0],title=file.title||''
  if(seen.has(title))continue
  const taken=a&&photoYear(a)
  if(!taken||Math.abs(taken-year)>6||!['image/jpeg','image/png','image/webp'].includes(a.mime)||a.width>a.height*1.08||a.width<95)continue
  const meta=a.extmetadata||{},caption=clean(meta.ImageDescription?.value)
  if(/\b(team photo|lineup|group|squad|line-up|poster|drawing|statue|mural|wax figure|montage|caricature)\b/i.test(title+' '+caption))continue
  const label=foldName(title)
  const match=foldName(player)
  const named=label.includes(match)||label.includes(foldName(p.name))
  const cropped=/headshot|portrait|crop|close.up/i.test(title)
  if(!named&&!cropped&&!foldName(caption).includes(match))continue
  if(strict&&!named&&!foldName(caption).includes(match))continue
  if(/\b(vs|versus|against|with|and)\b/i.test(title)&&!cropped)continue
  const url=a.thumburl||a.url
  if(!/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(url))continue
  const author=clean(meta.Artist?.value).slice(0,65)
  const license=meta.LicenseUrl?.value
  const link='https://commons.wikimedia.org/wiki/'+encodeURIComponent(title)
  seen.add(title)
  out.push({year:taken,url,link,source:author||'Wikimedia',license:/^https?:\/\/creativecommons\.org\//.test(license)?license:'',score:(named?6:0)+(cropped?9:0)+(a.width/a.height>.64?2:0)+(label.includes(year)?1:0)-25*Math.abs(taken-year)})
 }
 }
 await search('haswbstatement:P180='+id,false)
 if(!out.some(e=>e.year===year)){
  const q=new URLSearchParams({origin:'*',action:'wbgetentities',format:'json',ids:id,props:'sitelinks|claims',sitefilter:'commonswiki|enwiki'})
  const response=await fetch('https://www.wikidata.org/w/api.php?'+q,{credentials:'omit',referrerPolicy:'no-referrer',signal})
  const entity=(await response.json()).entities?.[id]
  const cat=entity?.claims?.P373?.[0]?.mainsnak?.datavalue?.value||entity?.sitelinks?.commonswiki?.title?.replace(/^Category:/,'')
  if(cat&&typeof cat==='string'&&!cat.includes('"'))await search('incategory:"'+cat+'"',false)
  if(!out.some(e=>e.year===year)&&entity?.sitelinks?.enwiki?.title){
   const title=entity.sitelinks.enwiki.title
   if(!title.includes('|')){
    const links=await wmQuery('en.wikipedia.org',{prop:'images',titles:title,imlimit:100},signal)
    const titles=links.pages?.[0]?.images?.map(x=>x.title).filter(t=>/\.(jpg|jpeg|png|webp)$/i.test(t)&&foldName(t).includes(foldName(player))).sort((a,b)=>Number(b.includes(year))-Number(a.includes(year))).slice(0,25)
    if(titles?.length){
     const {generator,gsrnamespace,gsrlimit,...props}=params
     const articles=await wmQuery('commons.wikimedia.org',{...props,titles:titles.join('|')},signal)
     await search(articles,true)
    }
   }
  }
 }
 return out.sort((a,b)=>b.score-a.score)
}
