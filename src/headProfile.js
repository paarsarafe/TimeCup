const headAtlases=['CLAYFIRST','CLAYMORE'].map(src=>{const im=new Image();im.src='data:image/png;base64,'+src;return im})
const headAliases={leomessi:'lionelmessi',lionelandresmessi:'lionelmessi',lionelandresmessicuccitini:'lionelmessi',cronaldo:'cristianoronaldo',cristianoronaldodossantosaveiro:'cristianoronaldo',neymarjr:'neymar',neymarjunior:'neymar',kylianmbappelottin:'kylianmbappe',vinijr:'viniciusjunior',viniciusjr:'viniciusjunior',erlingbrauthaaland:'erlinghaaland',danielcarvajal:'danicarvajal'}
function headKey(p){
 const k=foldName(p.name)
 if(k==='pele'&&p.season<1980&&/Brazil|Santos|Cosmos|Brasil/i.test(p.team))return 'edsonpele'
 if(k==='ronaldo'&&p.season<2013&&/Brazil|Real Madrid|Inter|PSV|Corinthians|Barcelona|Milan/i.test(p.team))return 'ronaldonazario'
 if(k==='messi'&&/Argentina|Barcelona|Miami|Paris/.test(p.team))return 'lionelmessi'
 return Object.hasOwn(headAliases,k)?headAliases[k]:k
}
function headProfile(p){
 const k=headKey(p),y=+p.season
 // Each entry uses a fictional sculpt, a palette index and an optional hair tint.
 const profiles={
 lionelmessi:[y<2010?16:y<2016?17:y===2016?19:18,2],
 cristianoronaldo:[y<2007?20:[2017,2020].includes(y)?22:21,5],
 neymar:[y<2014?25:[2014,2018,2022].includes(y)?9:y<2017?8:10,6],
 kylianmbappe:[27,7],erlinghaaland:[y>=2021?3:2,2],mohamedsalah:[y>=2025?10:6,4],
 viniciusjunior:[y<=2021?12:13,9],judebellingham:[26,7],lamineyamal:[y>=2025?9:8,8],
 ronaldinho:[24,7],edsonpele:[26,8],ronaldonazario:[23,6],zinedinezidane:[y<1999?22:23,4],
 luissuarez:[y<=2012?30:4,4],ivanrakitic:[y<2015?28:13+16,2],sergiroberto:[0,3],sergiobusquets:[y>=2016?15+16:7,4],
 jeremymathieu:[2,1,'#a25430'],danialves:[22,6],thomasvermaelen:[17,2],javiermascherano:[23,4],
 claudiobravo:[21,4],karimbenzema:[y<2015?7:y<=2020?31:15,4],lukamodric:[28,2],
 tonikroos:[2,2],casemiro:[7,6],marcelo:[y<2010?8:13,6],danicarvajal:[1,3],
 sergioramos:[y<2013?16:y<2017?1:31,3],raphaelvarane:[20,6,'#201916'],keylornavas:[7,5],
 manuelneuer:[2,3,'#876342'],robertlewandowski:[4,2],xavi:[4,4],andresiniesta:[y<2011?22:23,2],
 pedri:[y<2022?0:1,4],gavi:[17,2],paucubarsi:[30,4],frenkiedejong:[29,2],
 raphinha:[y>=2024?11:27,6],ousmanedembele:[12,10],bukayosaka:[13,9],rodrygo:[26,8],
 antoniorudiger:[15,10],thibautcourtois:[0,2],trentalexanderarnold:[11,7],
 maradona:[30,4],diegoarmandomaradona:[30,4],diegomaradona:[30,4],garrincha:[30,6],
 johancruyff:[28,2,'#805130'],franzbeckenbauer:[0,2],levyashin:[0,2],eusebio:[26,8],
 davidbeckham:[y<2001?29:y<2004?22:31,2,'#b18a54'],zlatanibrahimovic:[3,4,'#37251a'],
 virgilvandijk:[11,6],harrykane:[18,2,'#80563b'],kevindebruyne:[2,1,'#ca8754'],antoinegriezmann:[y<2019?29:28,3],
 garethbale:[y<2015?4:3,2,'#473422'],alisson:[1,4],alissonbecker:[1,4],thierryhenry:[23,8],
 thiagosilva:[7,6],kaka:[17,3],angeldimaria:[4,4],julianalvarez:[17,4],alexismacallister:[18,2],
 rudivoller:[30,2,'#a87b40'],mariogotze:[17,2],fritzwalter:[0,2],giorgiochiellini:[23,3]
 }
 const known=Object.hasOwn(profiles,k)?profiles[k]:null
 if(known)return known
 const d=y>=2010&&y<=2030?lookData[k]:null
 const look=cardLook(p),tone=playerTones.get(p.name)||d?.[3]||0
 const seed=playerSeed(k),cut=d?look.cut:([0,1,2,3,7][seed%5])
 const beard=d&&y>=2022&&[251,252,289,245].includes(d[2])
 let face
 if(beard)face=tone>=8?15:tone>=5?10:cut===3?31:cut===1?6:1
 else if(cut===5)face=tone>7?14:11
 else if(cut===6)face=3
 else if(tone>=8)face=cut===1?13:cut===3?12:26
 else if(tone>=6)face=cut===1?8:cut===3?27:26
 else if(d&&[15,2,4].includes(d[0]))face=cut===2?29:2
 else if(cut===3)face=tone>3?7:22
 else if(cut===1)face=30
 else if(cut===7)face=5
 else face=[0,4,17,21][seed%4]
 return [face,tone,look.hair]
}
