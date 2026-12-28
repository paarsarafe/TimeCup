module.exports=function(s,read){
const lang=read('languages.js').replace('LANGUAGE_PACK',()=>read('translations.json')).replace('FARSI_AUDIO',()=>read('../voices/fa.json'))
function after(start,extra){
 const i=s.indexOf(start)
 if(i<0)throw Error('Missing language hook: '+start)
 s=s.slice(0,i+start.length)+extra+s.slice(i+start.length)
}
after("function speak(text,priority=false,tone='play',key=''){","\nif(window.tcLang?.matchCall(key,priority,tone,text))return\n")
after('function silenceCommentators(){','window.tcLang?.stop();')
after('let txtButton=(id,t)=>{','t=window.tcLang?.tr(t)||t;')
after('let txt=(el,t)=>{','t=window.tcLang?.tr(t)||t;')
after('function screamGoal(p,detail=\'\',pen=false){',"\nif(window.tcLang){window.tcLang.goal(p,pen);return}\n")
after('function shout(){',"\nif(window.tcLang?.celebrating())return\n")
after('function messiGoal(){',"\nif(window.tcLang?.celebrating())return\n")
after("function openPrefs(){","window.tcLang?.stop();")
after("function applyPrefs(save){","if(!prefs.voice)window.tcLang?.stop();")
return s+'<style>'+read('languages.css')+'</style><script>'+lang+'</script>'
}
