import { Round, CONTACT, driverTeeLoft, teeAim, thirdTeeLoft, lowWedgeLoft, lowNineLoft, raisedWoodLoft, runningWoodLoft, cornerWoodLoft, fairwayWoodLoft, fairwayWoodOffset, uphillFiveLoft } from './round.js'
import { CHECK_LOFT, clamp, clubs, smooth } from './physics.js'

// Absolute frame numbers from the 30 Hz reference. Meter readings describe
// the filmed input device, not club-face angles in the launch solver. The
// heading corrections below are radians relative to the line to the cup.
export const shots=[
  {start:0,scout:[343,451],contact:CONTACT,cut:659,power:.97,
    meter:{face:8.15,path:-5.2,power:97,transition:'PERFECT'}},
  {start:920,scout:[946,1273],contact:1319.25,cut:1469,power:1,offset:-.024,loft:CHECK_LOFT,
    meter:{face:15.84,path:0,power:100,transition:'PERFECT'}},
  {start:1686,scout:[1705,1817],contact:1857.25,power:.9689189975,offset:-.09,
    meter:{face:15.24,path:0,power:97,transition:'UNDERSWING'}},
  {start:2273,contact:2408,target:10,addressPower:48,power:.1086,offset:.068,
    meter:{face:-4.98,path:0,power:54,transition:'OVERSWING'}},

  // Second hole. The eagle putt misses low and keeps running down the shelf.
  {start:2600,scout:[3024,3120],contact:3166.125,cut:3330,power:1,aim:teeAim[2],loft:driverTeeLoft[2],club:0,target:287,
    meter:{face:0,path:0,power:100,transition:'PERFECT'}},
  {start:3622,scout:[3649,3807],contact:3847.625,cut:4010,power:.98,offset:.0070625,loft:8.5,club:5,target:186,addressPower:100,
    meter:{face:0,path:0,power:98,transition:'UNDERSWING'}},
  {start:4276,contact:4737.5,cut:4776,power:.08254,offset:.08484375,target:10,addressPower:48,
    meter:{face:-15.40,path:3.39,power:58,transition:'OVERSWING'}},
  {start:5315,contact:5540.5,power:.20014323,offset:-.136822917,target:20,addressPower:58,
    meter:{face:-11.58,path:0,power:64,transition:'OVERSWING'}},
  {start:5701,contact:5929.5,power:.06345833,offset:-.076822917,target:6,addressPower:42,
    meter:{face:6.76,path:-4.42,power:47,transition:'OVERSWING'}},
  {start:6040,contact:6083.75,power:.04488542,offset:-.01903646,target:4,addressPower:40,
    meter:{face:-11.54,path:0,power:51,transition:'OVERSWING'}},

  // Third hole. A 3 iron over the bunkers leaves 122 yards into the green.
  {start:6428,scout:[6474,6591],contact:6639.5,cut:6801,power:.98,aim:teeAim[3],loft:thirdTeeLoft,club:2,target:246,
    meter:{face:-15.80,path:0,power:98,transition:'PERFECT'}},
  {start:7114,scout:[7132,7287],contact:7319.5,cut:7452,power:.97,offset:-.00413260864,loft:1.6923,club:11,target:119,
    meter:{face:-5.23,path:0,power:97,transition:'PERFECT'}},
  {start:7767,contact:7958.5,power:.05215811584,offset:.0573702912,target:4,addressPower:37,
    meter:{face:-7.22,path:-8.45,power:44,transition:'OVERSWING'}},

  // Fourth hole. A low driver leaves a 41-yard pitch on the coast.
  {start:8010,scout:[8692,8801],contact:8829.25,cut:8988,power:.99962,aim:teeAim[4],loft:driverTeeLoft[4],club:0,target:280,
    meter:{face:4.63,path:0,power:100,transition:'PERFECT'}},
  {start:9247,scout:[9273,9419],contact:9455.875,cut:9503,power:0.53158830026,offset:0.00645094943,club:12,target:36,addressPower:93,
    meter:{face:10.34,path:4.06,power:87,transition:'UNDERSWING'}},
  {start:9723,contact:9989.5,power:.1413807225,offset:-.0361583104,target:22,addressPower:60,
    meter:{face:-7.57,path:0,power:61,transition:'OVERSWING'}},
  {start:10151,contact:10328.625,power:.0792840004,offset:-.0138994296,target:5,addressPower:40,
    meter:{face:-5.45,path:-8.48,power:52,transition:'OVERSWING'}},

  // Fifth hole. The lower 6 iron runs out on the narrow shelf above the beach.
  {start:10376,scout:[10725,10845],contact:10886.5,cut:11048,power:.98,aim:.0085793304,loft:-1.285502,club:5,target:197,addressPower:100,
    meter:{face:54.64,path:0,power:98,transition:'UNDERSWING'}},
  {start:11320,contact:11461.625,power:.062062163,offset:.07018648,target:7,addressPower:44,
    meter:{face:-21.59,path:0,power:49,transition:'OVERSWING'}},

  // Sixth hole. Driver down the bank, 5 iron over the cliff and an eagle
  // from the first cut behind the flag. The highlight reuses this chip.
  {start:11536,scout:[11924,12044],contact:12081.375,cut:12240,power:.91972,aim:.04568106085,loft:driverTeeLoft[6],club:0,target:313,addressPower:98,
    meter:{face:0,path:0,power:92,transition:'UNDERSWING'}},
  {start:12569,scout:[12603,12749],contact:12787.5,cut:12929,power:.967708101,offset:.00049645062,loft:uphillFiveLoft,club:4,target:184,addressPower:97,
    meter:{face:5.28,path:0,power:97,transition:'PERFECT'}},
  {start:13111,contact:13271.5,power:.298,loft:-1.1,offset:-.011397,target:3,addressPower:79,
    meter:{face:-4.81,path:-3.99,power:74,transition:'UNDERSWING'}},

  // The seventh falls thirteen metres to the rocks. A high lob wedge
  // lands on the front half. The first putt finishes left of the cup.
  {start:13974,scout:[14374,14537],contact:14583.125,cut:14711,power:.88,aim:-.0002397,loft:1.06741387,club:12,
    target:110,addressPower:95,adjust:[14432,14499,112,98],
    meter:{face:0,path:0,power:88,transition:'UNDERSWING'}},
  {start:14848,contact:15020.5,power:.1599006,offset:-.08395866,target:25,addressPower:62,adjust:[14878,14961,32,66],
    meter:{face:-7.36,path:0,power:66,transition:'OVERSWING'}},
  {start:15238,contact:15376.625,power:.03185011,offset:.15340261,target:3,addressPower:35,
    meter:{face:-5.31,path:4.40,power:38,transition:'OVERSWING'}},

  // Eighth. Lay up before the ravine, fly a 7 iron over the water,
  // leave the first putt six inches short, tap in for four.
  {start:15435,scout:[16082,16199],contact:16241.5,cut:16384,power:.94,aim:0.001224478673,loft:raisedWoodLoft,club:1,
    target:222,addressPower:94,adjust:[16155,16202,234,99],
    meter:{face:3.35,path:0,power:94,transition:'PERFECT'}},
  {start:16621,scout:[16652,16824],contact:16876.5,cut:17050,power:.99,offset:.0115943,loft:11.76485286,club:6,
    target:176,addressPower:99,adjust:[16791,16826,176,98],range:181,
    meter:{face:22.35,path:0,power:99,transition:'PERFECT'}},
  {start:17365,contact:17588.5,power:0.05950185052,offset:-0.0393092611,target:6,addressPower:42,adjust:[17499,17550,7,43],
    meter:{face:4.42,path:5.77,power:50,transition:'OVERSWING'}},
  {start:17704,contact:17739.5,power:.016220691,offset:.01902338,target:3,addressPower:32,
    meter:{face:0,path:0,power:32,transition:'PERFECT'}},

  // Ninth. The ball runs down the bank into the rough. The approach
  // just crosses the ridge at the back of the green and trickles back.
  {start:17752,scout:[18135,18242],contact:18284.5,cut:18448,power:1,aim:0.105764334329,loft:driverTeeLoft[9],club:0,target:291,
    meter:{face:-3.85,path:0,power:100,transition:'PERFECT'}},
  {start:18818,scout:[18843,19028],contact:19068.5,cut:19193,power:.96,offset:0,loft:lowWedgeLoft,club:9,
    target:137,addressPower:96,adjust:[18921,18945,140,98],range:142,
    meter:{face:12.61,path:0,power:96,transition:'PERFECT'}},
  {start:19607,contact:19767.5,power:.0671059174,offset:.039825015,target:8,addressPower:46,
    meter:{face:0,path:0,power:51,transition:'OVERSWING'}},
  {start:20162,contact:20391.5,power:.2002519176,offset:-.020026889,target:16,addressPower:55,adjust:[20183,20239,29,65],
    meter:{face:-7.36,path:-5.70,power:64,transition:'OVERSWING'}},
  {start:20546,contact:20584.5,power:.0215635489,offset:.0109408187,target:4,addressPower:36,
    meter:{face:3.35,path:0,power:38,transition:'OVERSWING'}},

  // Tenth. The downhill tee shot stays inside the first cut. From
  // there a 60° wedge checks just left of the pin for a short birdie.
  {start:20832,scout:[21217,21320],contact:21368.5,cut:21529,power:1.07,aim:teeAim[10],loft:driverTeeLoft[10],club:0,
    target:302,addressPower:100,meter:{face:-4.17,path:0,power:107,transition:'OVERSWING'}},
  {start:21918,scout:[21938,22081],contact:22120.5,cut:22235,power:.86,offset:-.01744279981,loft:-1.980111036,club:12,
    target:89,addressPower:86,adjust:[22013,22050,91,88],
    meter:{face:-6.93,path:0,power:86,transition:'PERFECT'}},
  {start:22521,contact:22676.5,power:.02795056894,offset:-.02947589113,target:3,addressPower:32,
    meter:{face:0,path:10.43,power:39,transition:'OVERSWING'}},

  // Eleventh. The elevated drive turns inland. After the 56° wedge,
  // the birdie attempt slides past, leaving ten inches for par.
  {start:22729,scout:[23082,23163],contact:23209.5,cut:23359,power:1,aim:teeAim[11],loft:driverTeeLoft[11],club:0,
    target:257,meter:{face:0,path:2.88,power:100,transition:'PERFECT'}},
  {start:23607,scout:[23628,23772],contact:23813.5,cut:23959,power:1,offset:-.02492923248,loft:7.127464345,club:11,
    target:99,addressPower:100,adjust:[23691,23723,98,100],meter:{face:-20.65,path:0,power:100,transition:'PERFECT'}},
  {start:24143,contact:24556.5,power:.07438909291,offset:-.06132373365,target:10,addressPower:48,adjust:[24443,24469,14,53],
    meter:{face:-11.34,path:0,power:54,transition:'OVERSWING'}},
  {start:24719,contact:24775.5,power:.019,offset:.023,target:3,addressPower:32,
    meter:{face:0,path:0,power:32,transition:'PERFECT'}},

  // Twelfth. The 6 iron plugs in the front bunker. The first splash
  // never clears the face, the second runs all the way to the hole.
  {start:24793,scout:[25168,25325],contact:25365.5,cut:25519,power:.93,aim:-.0078,loft:5.872874233,club:5,
    target:201,addressPower:97,adjust:[25252,25296,204,100],meter:{face:-11.54,path:0,power:93,transition:'UNDERSWING'}},
  {start:25622,scout:[25646,25734],contact:25766.5,power:.68,offset:0.038323200,loft:4.7400151,club:12,
    target:10,addressPower:83,adjust:[25647,25696,8,81],range:43,meter:{face:-15.20,path:0,power:68,transition:'UNDERSWING'}},
  {start:25852,contact:25963.5,power:.81057,offset:0.008928311,loft:0,club:12,target:8,addressPower:81,
    adjust:[25887,25904,7,80],range:43,meter:{face:1.99,path:6.09,power:81,transition:'PERFECT'}},

  // Thirteenth. The drive runs through the gap between four bunkers.
  // A short birdie attempt leaves a second putt to save par.
  {start:26623,scout:[26983,27076],contact:27123.5,cut:27283,power:1,aim:teeAim[13],loft:driverTeeLoft[13],club:0,
    target:296,adjust:[27025,27068,297,100],addressPower:100,meter:{face:0,path:0,power:100,transition:'PERFECT'}},
  {start:27572,scout:[27592,27724],contact:27768.5,cut:27905,power:.98,offset:.01040992661,loft:4.828548592,club:11,
    target:109,addressPower:99,adjust:[27665,27711,109,100],meter:{face:-7.15,path:0,power:98,transition:'UNDERSWING'}},
  {start:28199,contact:28322.5,power:.08632964826,offset:-.01395890946,target:12,addressPower:51,
    meter:{face:-4.17,path:-6.87,power:54,transition:'OVERSWING'}},
  {start:28474,contact:28575.5,power:.01496929954,offset:.02405799786,target:2,addressPower:29,
    meter:{face:3.96,path:0,power:38,transition:'OVERSWING'}},

  // Fourteenth. Two 3 woods turn the corner. A pitch onto the upper
  // shelf and two uphill putts complete the par five.
  {start:28899,scout:[29298,29385],contact:29428.125,cut:29590,power:1,aim:teeAim[14],loft:cornerWoodLoft,club:1,
    target:258,addressPower:100,meter:{face:15.64,path:0,power:100,transition:'PERFECT'}},
  {start:29890,scout:[29910,30005],contact:30048.25,cut:30204,power:1.01,offset:fairwayWoodOffset,loft:fairwayWoodLoft,club:1,
    target:242,addressPower:100,meter:{face:9.5,path:0,power:101,transition:'OVERSWING'}},
  {start:30445,scout:[30476,30603],contact:30640.5,cut:30687,power:.89,offset:.00382234798582,loft:5.10059168502,club:12,
    target:22,adjust:[30487,30547,30,91],addressPower:86,meter:{face:15.24,path:0,power:89,transition:'UNDERSWING'}},
  {start:31018,contact:31463.5,power:.1226566251,offset:.0587490809,target:20,addressPower:59,
    meter:{face:11.38,path:-7.85,power:61,transition:'OVERSWING'}},
  {start:31609,contact:31693.5,power:.041393274,offset:.0407969377,target:4,addressPower:36,
    adjust:[31650,31674,3,35],meter:{face:0,path:4.09,power:44,transition:'OVERSWING'}},

  // Fifteenth. The pitch runs through the back of the green. A short
  // chip from the rough crosses the cup line and leaves four feet.
  {start:31744,scout:[32099,32186],contact:32244.5,cut:32412,power:1,aim:-0.0258762435085,loft:driverTeeLoft[15],club:0,
    target:308,addressPower:100,meter:{face:-5.45,path:2.92,power:100,transition:'PERFECT'}},
  {start:32724,scout:[32760,32909],contact:32951.5,cut:33030,power:.99,offset:0.0402069223526,loft:10.525343454273,club:12,
    target:54,addressPower:99,adjust:[32782,32869,44,95],meter:{face:0,path:0,power:99,transition:'PERFECT'}},
  {start:33656,contact:33773.5,cut:33879,power:0.19838089884,offset:-0.09222375937,loft:-8.5305813574767,club:12,
    target:4,addressPower:83,adjust:[33706,33746,2,77],meter:{face:12.2,path:0,power:76,transition:'UNDERSWING'}},
  {start:34053,contact:34157.5,power:0.05228903000583,offset:0.0427288424604,target:4,addressPower:38,
    meter:{face:0,path:-8.66,power:42,transition:'OVERSWING'}},

  // Sixteenth. The wood runs down the bank into heavy rough. After the
  // wedge reaches the back fringe the player chips past the flag.
  {start:34227,scout:[34597,34716],contact:34756.5,cut:34921,power:.98,aim:teeAim[16],loft:runningWoodLoft,club:1,
    target:289,addressPower:99,meter:{face:-2.88,path:4.19,power:98,transition:'UNDERSWING'}},
  {start:35201,scout:[35219,35350],contact:35386.5,cut:35474,power:0.78000000000000,offset:0.02563434368107,loft:4.36062888938392,club:12,
    target:69,addressPower:78,adjust:[35294,35310,73,81],meter:{face:0,path:0,power:78,transition:'PERFECT'}},
  {start:35693,contact:35888.5,cut:35935,power:0.29298294893,offset:-0.06831763047,loft:6.18643343523481,club:12,type:'Chip',
    target:3,addressPower:80,adjust:[35734,35843,7,72],meter:{face:10.96,path:0,power:77,transition:'UNDERSWING'}},
  {start:36128,contact:36285.5,power:0.07154292877268,offset:0.03962619916894,target:6,addressPower:42,
    adjust:[36156,36179,7,46],meter:{face:-10.39,path:3.09,power:46,transition:'OVERSWING'}},
  // One swing on the seventeenth. The later grandstand feed reuses this launch.
  {start:36605,scout:[37261,37385],contact:37423.5,cut:37570,club:8,power:.98,aim:-0.000298171058,loft:lowNineLoft,
    target:167,addressPower:98,meter:{face:-5.23,path:0,power:98,transition:'PERFECT'}},

  // Eighteenth. The iron finishes beyond the cup. Both putts run past
  // on the player's right, with a much closer shave on the way back.
  {start:38541,scout:[38911,39013],contact:39056.5,cut:39213,club:0,power:1,aim:-0.04721752357933,loft:driverTeeLoft[18],
    target:290,addressPower:100,meter:{face:-9.46,path:0,power:100,transition:'PERFECT'}},
  {start:39507,scout:[39525,39669],contact:39712.125,cut:39863,club:5,power:.98,offset:-0.00200673978213,loft:13.42627339263288,
    target:192,addressPower:99,meter:{face:-23.24,path:0,power:98,transition:'PERFECT'}},
  {start:40126,contact:40239.5,cut:40360,power:.1400311119,offset:.0081325758,target:16,addressPower:56,adjust:[40152,40208,17,56],
    meter:{face:-4.59,path:0,power:62,transition:'OVERSWING'}},
  {start:40544,contact:40692.5,power:.1166155691,offset:.0168915345,target:14,addressPower:53,
    meter:{face:-7.36,path:0,power:60,transition:'OVERSWING'}},
  {start:40859,contact:40897.5,power:.0227569971,offset:0,target:3,addressPower:32,
    meter:{face:0,path:0,power:32,transition:'PERFECT'}}
]
export const FPS=30
export const lastFrame=41935

// Presentation time and scoring time diverge during a broadcast replay.
// Preserve the original result and resimulate from the same launch inputs
// into an isolated round. Repeated seeks must never add another stroke.
export function highlightRange(frame){
  if(frame>=37922&&frame<38541)return {first:38058,last:38427,exit:38541}
  if(frame>=26154&&frame<26623)return {first:26282,last:26510,exit:26623}
  if(frame>=13362&&frame<13974)return {first:13608,last:13865,exit:13974}
}

export function highlightAt(frame){
  if(frame>=37922&&frame<38541){
    if(frame<38058)return {scene:'wipe',age:frame-37922,duration:136}
    if(frame<38428)return {scene:'retake',age:frame-38058,offset:frame-38111.5}
    return {scene:'wipe',age:frame-38428,duration:113}
  }
  if(frame>=26154&&frame<26623){
    if(frame<26282)return {scene:'wipe',age:frame-26154,duration:128}
    if(frame<26511)return {scene:'retake',age:frame-26282,offset:frame-26330.5}
    return {scene:'wipe',age:frame-26511,duration:112}
  }
  if(!(frame>=13362 && frame<13974))return
  if(frame<13478)return {scene:'walk',age:frame-13362}
  if(frame<13608)return {scene:'wipe',age:frame-13478,duration:130}
  if(frame<13751){
    // The zoomed retake shows the first landing earlier, then
    // eases through the smaller skips. Sample the scored stroke.
    const t=frame-13660.5
    const lead=2.42*smooth(0,12.5,t)*(1-smooth(15,38,t))
    return {scene:'retake',age:frame-13608,offset:t*.978+lead}
  }
  if(frame<13866)return {scene:'walk',age:frame-13751,reverse:true}
  return {scene:'wipe',age:frame-13866,duration:108}
}

function restore(round,saved){
  Object.assign(round,saved,{scores:[...saved.scores],history:[...saved.history],events:[]})
  return round
}

function setShot(r,shot){
  if(shot.club!==undefined)r.club=clubs[shot.club]
  if(shot.type)r.type=shot.type
  if(shot.aim!==undefined)r.aim=shot.aim
  if(shot.offset!==undefined){
    const p=r.origin,q=r.course.pin
    r.aim=Math.atan2(q.x-p.x,p.z-q.z)+shot.offset
  }
  r.loft=shot.loft??0
  r.profileLoft=r.loft
  r.power=shot.power
  r.predict()
}

// Store a checkpoint at address only. Every ball position, including the
// starting lie of the next stroke, comes from Round and its 240 Hz solver.
// Recorded shots already supply the power and club. Skip the live power
// search at each address when building the checkpoints.
class RecordedRound extends Round {
  suggest(){this.power=1}
}

export class Replay {
  constructor(round){
    this.round=round
    this.checkpoints=[]
    this.index=-1
    this.frame=-1
    this.paused=false
    this.speed=1
    const simulation=new RecordedRound()
    for(const shot of shots){
      setShot(simulation,shot)
      this.checkpoints.push({...simulation,events:[],scores:[...simulation.scores],history:[...simulation.history]})
      simulation.fire()
      simulation.tick(45)
      simulation.advance()
    }
  }

  tick(dt){
    if(this.paused)return
    this.seek(this.frame+dt*FPS*this.speed)
    if(this.frame===lastFrame)this.paused=true
  }

  seek(frame){
    frame=clamp(frame,0,lastFrame)
    const i=shots.findLastIndex(shot=>frame>=shot.start)
    const shot=shots[i],r=this.round
    if(i!==this.index || frame<this.frame){
      restore(r,this.checkpoints[i])
      this.index=i
      this.frame=shot.start
    }
    const start=shot.contact-(CONTACT-473)
    if(frame>=start){
      if(r.address)r.fire()
      if(r.state!=='result')r.tick((frame-Math.max(start,this.frame))/FPS)
      if(r.state==='result')r.elapsed=Math.max(0,(frame-shot.contact)/FPS-r.ball.time)
    }
    this.frame=frame
    this.shot=shot
    r.time=frame/FPS
    r.scout=!!shot.scout && frame>=shot.scout[0] && frame<shot.scout[1]
    r.replay=this
    this.highlight=highlightAt(frame)
    if(!this.highlight||this.highlight.scene==='wipe'){
      this.speed=1
      this.alternate=false
    }
    this.view=r
    if(this.highlight?.scene==='retake'){
      const echo=restore(Object.create(RecordedRound.prototype),this.checkpoints[i])
      const age=this.highlight.offset+CONTACT-473
      if(age>=0){
        echo.fire()
        echo.tick(age/FPS)
      }
      echo.time=(shot.contact+this.highlight.offset)/FPS
      echo.replay=this
      this.view=echo
    }
  }
}
