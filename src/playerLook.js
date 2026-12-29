// Looks on the pitch follow the player cards. Names the cards do not know: famous players, then a default for the country.
const legendTones={4:'socrates valderrama higuita ruggeri burruchaga cha bumkun',3:'rivelino rivellino tostao zico gerson bebeto passarella mariokempes batistuta gabrielbatistuta robertobaggio paolomaldini francobaresi alessandrodelpiero francescototti gianluigibuffon gerdmuller',2:'marcovanbasten dennisbergkamp michelplatini ericcantona lotharmatthaus ferencpuskas sandorkocsis michaelowen alanshearer stevengerrard franklampard paolorossi',1:'bobbycharlton bobbymoore ronaldkoeman jurgenklinsmann paulgascoigne',5:'rivaldo vava',6:'romario robertocarlos clodoaldo henriklarsson',7:'ruudgullit patrickkluivert cafu zeroberto aldair maicon everaldo paulince ashleycole rioferdinand christiankarembeu cubillas teofilocubillas owomoyela',8:'jairzinho dida gilbertosilva cesarsampaio paulocesarcaju leonidas leonidasdasilva joseleandroandrade frankrijkaard edgardavids michaelreiziger jimmyfloydhasselbaink aronwinter stanleymenzo johnbarnes dwightyorke jermaindefoe vivanderson lauriecunningham lilianthuram louissaha florentmalouda coluna mariocoluna hilario luisboamorte',9:'djalmasantos ramires clarenceseedorf winstonbogarde marceldesailly patrickvieira claudemakelele williamgallas ericabidal patriceevra nicolasanelka jeantigana mariustresor ianwright solcampbell emileheskey andycole ledleyking cyrilleregis faustinoasprilla freddyrincon geraldasamoah nwankwokanu kanu okocha jayjayokocha abedipele',10:'didierdrogba kolotoure yayatoure emmanueleboue salomonkalou rogermilla samueletoo rigobertsong rashidiyekini georgeweah danielamokachi sundayoliseh finidigeorge michaelessien stephenappiah asamoahgyan sulleymuntari emmanueladebayor elhadjidiouf'}
const legendTone=new Map(Object.entries(legendTones).flatMap(([tone,names])=>names.split(' ').map(n=>[n,+tone])))
const darkNations=new Set('Ghana,Nigeria,Uganda,DR Congo,Ivory Coast,Senegal,Congo,Zambia,Cameroon,Zimbabwe,Guinea,Kenya,Mali,Togo,Lesotho,Benin,Tanzania,Niger,Sierra Leone,Burkina Faso,Gambia,Mozambique,Malawi,Angola,Liberia,Gabon,Burundi,Eswatini,Botswana,Guinea-Bissau,Namibia,Rwanda,Equatorial Guinea,Central African Republic,Chad,South Sudan,Haiti,Jamaica,Trinidad and Tobago,Barbados,Saint Lucia,Grenada,Bahamas'.split(','))
function knownTone(p){
 const key=foldName(p.name)
 return legendTone.get(key)||(darkNations.has(p.team)?8+playerSeed(key)%3:0)
}
const pitchLooks=new Map()
function pitchLook(p){
 p={name:p.name,season:p.season,team:p.team||String(teams[p.side]).replace(/ \d{4}$/,'')} // players on the pitch only know their side
 const id=p.name+'|'+p.season+'|'+p.team;let look=pitchLooks.get(id);if(look)return look
 const card=cardLook(p),tone=headProfile(p)[1]||knownTone(p),seed=playerSeed(foldName(p.name)),pick=seed%20
 const hair=card.hair||headProfile(p)[2]||(tone>4?'#1a1514':!tone?['#1d1715','#2a1d17','#35231a'][seed%3]:tone>2?(pick<12?'#241915':'#38261c'):pick<8?'#2a1d17':pick<15?'#432c1f':pick<18?'#5e412b':'#93714a')
 look={skin:tone?palette[tone]:toneFor(p.name),hair,style:card.cut,facialHair:{7:0,0:2,1:2,2:3,3:1}[card.facial]}
 pitchLooks.set(id,look);return look
}
