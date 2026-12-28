const clubForm=FORMSTATS
const profileFormIndex=FORMNAMES
function seasonEstimate(name,role,year,team=''){
 const result=originalSeason(name,role,year,team)
 const y=Number(year),raw=foldName(name||'')
 if(!raw||!team||!Number.isFinite(y)||y<1||result.method==='Career estimate')return result
 const id=ratingIdentity(raw,y,role,team)
 const gk=role==='GK'
 const current=result.values[0]
 function revise(target,method){
  const n=Math.round(Math.max(35,Math.min(99,target)))
  if(n===current)return result
  return {values:adjustSeason(result.values,current-n,gk,y<2025),method}
 }
 // A curve ending with the latest published squad is not evidence of retirement.
 if(result.method==='Outside career estimate'){
  const scores=careerScores[id]
  if(scores&&scores.at(-2)>=2025&&y===scores.at(-2)+1&&y<=2027){
   const age=y-birthSeasons[id]
   return revise(scores.at(-1)-(age>=33?1:0),'One-year projection')
  }
  return result
 }
 if(classicRatings[id]||result.method==='Peak season estimate')return result
 const bucket=profileFormIndex[raw]||profileFormIndex[id]
 if(y>=2013&&y<=2027&&Array.isArray(bucket)){
  const possible=bucket.filter(([pid,birth,keeper])=>y-birth>=14&&y-birth<=46&&keeper===+gk)
  const exact=possible.filter(r=>r[3].includes(team))
  const candidate=exact.length===1?exact[0]:bucket.length===1&&possible.length===1&&!id.includes('@')?possible[0]:null
  if(candidate){
   const stats=clubForm[candidate[0]],a=stats[y],b=stats[y-1],c=stats[y+1]
   if(a||b&&c){
    const focus=a??(b+c)/2
    const average=(focus*4+(b||focus)+(c||focus))/6
    const regular=average>85?85+.68*(average-85):average
    const weak=/^(Age|Squad history|Simulated|Nearest|Season lineup)/.test(result.method)
    const international=Array.isArray(nationalYears[raw])&&nationalYears[raw].includes(y)
    let estimate=regular+(international&&regular>=76?.8:0)
    let weight=weak?.78:result.method==='Current squad estimate'?.21:.46
    if(!a)weight*=.65
    if(current>=89&&!weak)weight*=.22
    if(estimate<current&&/Age|Squad history/.test(result.method))weight*=.45
    const target=current+weight*(estimate-current)
    return revise(target,'Season form estimate')
   }
  }
 }
 if((result.method==='Age estimate'||result.method==='Squad history estimate')&&y<2023&&current<84){
  const record=teamEstimate(raw,team,y,role,id.includes('@'))
  if(record.method==='Season lineup estimate'&&record.values[0]>current+3){
   return revise(current+Math.min(11,(record.values[0]-current)*.64),'Squad and career estimate')
  }
 }
 return result
}
