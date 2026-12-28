module.exports=function(s,read){
function change(a,b){if(!s.includes(a))throw Error('Missing '+a);s=s.replace(a,()=>b)}
let i=s.indexOf('const guestRegions='),j=s.indexOf('t=t||{};let seasons=',i)
if(i<0||j<0)throw Error('national source')
s=s.slice(0,i)+read('nationalYears.js')+`
function squadSource(country,records,y){
let t=records||{},guest=''
if(!Object.keys(t).length){
 const line='CF LW RW AM CM DM LB RB CB CB GK'.split(' ').map((pos,j)=>[pos,'Player '+(j+1)])
 return {line,bench:[],note:'No club roster. Enter your own players.'}
}
`+s.slice(j)
change("(guest?'Guest players from '+guest+' · ':'')+","")
change("function kitFor(name,y,side,away){","baseKits['West Germany']=['ffffff','15181c','15181c','Plain'];baseKits['Soviet Union']=['d0161b','ffffff','ffffff','Plain']\nfunction kitFor(name,y,side,away){")
change("loc.onchange=()=>populate()", "loc.onchange=()=>{if(mode.selectedIndex===1){preferredCountry=loc.value;customYear.value=nearestNationalYear(loc.value,+customYear.value)}populate()}")
change("function show(){\nlet t=records(),y=+customYear.value,res=squadSource(loc.value,t,y)",`let preferredCountry=''
function refreshCountries(preferred){
 preferredCountry=preferred
 let v=+customYear.value
 const names=nationalOptions(v)
 const wanted=equivalentNation(preferred,v)
 options(loc,names,names.includes(wanted)?wanted:['Argentina','Portugal','Brazil','England'].filter(n=>names.includes(n))[i]||names[0])
 for(const n of pastCountries)if(!names.includes(n))loc.add(new Option(n,n),[...loc.options].find(o=>o.value.localeCompare(n)>0)||null)
 for(const o of loc.options)if(o.value==='Soviet Union')o.textContent='Soviet Union (USSR)'
 loc.dataset.listYear=v
}
function show(){
 const y=+customYear.value,national=mode.selectedIndex===1
 if(national&&loc.dataset.listYear!==String(y)){refreshCountries(preferredCountry||loc.value);years();return}
 let t=records(),res=national?nationalLineup(loc.value,y):squadSource(loc.value,t,y)
 customYear.setCustomValidity(res.line.length?'':'No national team records. Select a different year.')
 for(const el of a.querySelectorAll('.openCards'))el.disabled=!res.line.length`)
change("mode.onchange=()=>{options(loc,countries,mode.selectedIndex?['Argentina','Portugal'][i]:'Spain');populate()}",
`mode.onchange=()=>{if(mode.selectedIndex===1)refreshCountries(['Argentina','Portugal'][i]);else options(loc,countries.filter(c=>c!=='German DR'),'Spain');populate()}`)
change('customYear.oninput=()=>{if(customYear.validity.valid)show()}',"customYear.oninput=()=>{customYear.setCustomValidity('');if(customYear.validity.valid)show()}")
change("let label=t[y]?.[0]||''","let label=mode.selectedIndex===1&&!nationalActive(loc.value,y)?'':t[y]?.[0]||''")
change('setupGroups=drawFor(slot,y)',`setupGroups=drawFor(slot,y)
if(!slot)setupGroups=nationalGroups(setupGroups,y)
if(!setupGroups.length){entry.replaceChildren();$('#enter').disabled=true;$('#preview').replaceChildren();$('#format').textContent='Not enough squads for this year. Select another year.';return}`)
change('Generated groups with teams from ', 'Generated groups based on ')
change("m.selectedIndex=cup.type?0:1;m.onchange()", "a.querySelector('input[type=number]').value=cup.year;m.selectedIndex=cup.type?0:1;m.onchange()")
change('set(m,p.values[0]);set(l,p.values[1]);',`a.querySelector('input[type=number]').value=p.year
set(m,p.values[0]);set(l,p.values[0]==='Country'?equivalentNation(p.values[1],p.year):p.values[1]);`)
change("if(!enabled)return\nlet j=Math.max(0,who.selectedIndex)","if(!enabled||!careerFields().length)return\nlet j=Math.max(0,who.selectedIndex)")
change("$('#savedCup').onclick=()=>{cup=readCup(slot);showCup()}",`$('#savedCup').onclick=()=>{cup=readCup(slot);if(!slot&&cup.groups.flat().some(n=>!nationalOptions(cup.year).includes(n))){$('#format').textContent='This saved draw contains an unavailable team. Start a new cup.';return}showCup()}`)
return s
}
