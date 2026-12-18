import {postRound} from './postround.js'
import { clamp, smooth } from './physics.js'

// Establishing views are interstitials of other landmarks on the course.
// They share the replay clock, independently of the address checkpoint.
const views=[
  {name:'fairway',through:1,start:2600,end:2930,in:2630,out:2888,black:2912,tee:2930,card:2651,clear:2839,player:2965,aim:2942},
  {name:'lodge',through:2,start:6129,end:6428,in:6144,out:6396,black:6421,tee:6436,card:6150,clear:6354,player:6461,aim:6451},
  {name:'coast',through:3,start:8010,end:8312,in:8024,out:8271,black:8295,tee:8314,card:8023,clear:8234,player:8353,aim:8634},
  {name:'bluff',through:4,start:10376,end:10679,in:10390,out:10638,black:10662,tee:10679,card:10393,clear:10600,player:10702,aim:10690},
  {name:'peninsula',through:5,start:11536,end:11839,in:11548,out:11798,black:11821,tee:11839,card:11550,clear:11762,player:11870,aim:11848},
  {name:'seventh',through:6,start:13974,end:14292,in:13983,out:14250,black:14276,tee:14291,card:14005,clear:14216,player:14320,aim:14302},
  {name:'grove',through:7,start:15435,end:15739,in:15448,out:15695,black:15722,tee:15738,card:15449,clear:15661,player:15763,aim:16054},
  {name:'valley',through:8,start:17752,end:18057,in:17764,out:18014,black:18038,tee:18056,card:17764,clear:17980,player:18082,aim:18066},
  {name:'clubhouse',through:9,start:20832,end:21165,in:20855,out:21123,black:21147,tee:21164,card:20882,clear:21074,player:21198,aim:21179},
  {name:'villa',through:10,start:22729,end:23029,in:22741,out:22986,black:23011,tee:23028,card:22742,clear:22953,player:23052,aim:23037},
  {name:'peninsula',through:11,start:24783,end:25088,in:24794,out:25046,black:25070,tee:25087,card:24799,clear:25007,player:25111,aim:25096},
  {name:'fifth',through:12,start:26623,end:26930,in:26623,out:26898,black:26921,tee:26936,card:26642,clear:26853,player:26963,aim:26943},
  {name:'grove',through:13,start:28899,end:29239,in:28908,out:29197,black:29221,tee:29238,card:28950,clear:29148,player:29274,aim:29250},
  {name:'valley',through:14,start:31744,end:32048,in:31756,out:32007,black:32030,tee:32047,card:31756,clear:31970,player:32068,aim:32055},
  {name:'sixteenth',through:15,start:34227,end:34522,in:34238,out:34491,black:34513,tee:34521,card:34229,clear:34448,player:34555,aim:34535},
  {name:'clubhouse',through:16,start:36605,end:36959,in:36630,out:36909,black:36933,tee:36958,card:36646,clear:36863,player:36991,aim:37222},
  {name:'lastGreen',through:17,start:38541,end:38854,in:38541,out:38816,black:38839,tee:38853,card:38590,clear:38791,player:38889,aim:38863}
]

export function broadcastAt(frame){
  if(!Number.isFinite(frame))return
  if(frame>=40913)return postRound(frame)
  const cue=views.find(v=>frame>=v.start-28 && frame<v.player+35)
  if(!cue)return
  const {name,start,end,through,card,clear,aim,player}=cue
  const before=frame<start,after=frame>=end
  const dissolve=name!=='fairway'&&name!=='clubhouse'&&cue.through!==13
  // A linear change of exposure gives a square-root curve in display space.
  const ramp=(a,b)=>Math.sqrt(clamp((frame-a)/(b-a)))
  const brightness=before ? (dissolve?1:ramp(start-7,start-28)) :
    after?ramp(cue.tee,cue.tee+24):(dissolve?1:ramp(start,cue.in))*ramp(cue.black,cue.out)
  return {
    name:before||after?null:name,course:name==='lastGreen'||name==='sixteenth'||name==='villa'||name==='coast'||name==='bluff'||name==='seventh',through,age:frame-start,brightness,
    panel:smooth(card,card+16,frame)*(1-smooth(clear,clear+19,frame)),
    quest:name==='villa'?smooth(22786,22806,frame)*(1-smooth(22911,22928,frame)):name==='fairway'?1-smooth(2795,2813,frame):name==='seventh'&&!before?1-smooth(14163,14189,frame):0,
    player:before?1:smooth(player,player+34,frame),
    aim:before?1:smooth(aim,aim+13,frame)
  }
}
