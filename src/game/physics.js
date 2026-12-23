import { Vector3 } from 'three'

export const YARD = 0.9144
export const FOOT = 0.3048
export const RADIUS = 0.021335
export const CUP = 0.053975
// A flagstick is 22 mm across at the hole and stands 2.31 m tall.
const STICK = 0.011, STAFF = 2.31
export const DT = 1 / 240
export const GRAVITY = 9.80665
const RAD = Math.PI / 180
const AERO = 1.21 * Math.PI * RADIUS ** 2 / (2 * 0.04593)
export const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x))
export const smooth = (a, b, x) => {
  const t = clamp((x-a)/(b-a))
  return t*t*(3-2*t)
}

// Club distances are shown in yards. Launch speed is m/s, loft degrees, spin rpm.
export const clubs = [
  ['Driver', 289, 77.28, 11.8, 2290],
  ['3 Wood', 258, 70.55, 8.67, 3200],
  ['3 Iron', 227, 57.80, 15, 3800],
  ['4 Iron', 217, 55.56, 15.8, 4400],
  ['5 Iron', 205, 53.77, 17.3, 5000],
  ['6 Iron', 193, 52.15, 18.5, 5600],
  ['7 Iron', 180, 50.54, 20, 6400],
  ['8 Iron', 166, 48.67, 22.6, 7300],
  ['9 Iron', 159, 48.03, 24.7, 8200],
  ['PW', 139, 43.38, 27, 9000],
  ['50° Wedge', 125, 40.58, 30.5, 9500],
  ['56° Wedge', 112, 38, 34, 10200],
  ['60° Wedge', 101, 36.07, 38, 10800],
  ['Putter', 44, 0, 0, 0],
].map(([name, yards, speed, angle, rpm], index) => ({name, yards, speed, angle, rpm, index}))

// What a live player gets from a full strike: ball speed in m/s, launch in
// degrees and spin in rpm. Launch and spin follow the averages TrackMan
// measured on the PGA Tour. The speeds carry each club its number of yards
// through the air below, which takes a touch more pace than the tour mean.
export const struck = [
  [78.96,10.9,2500],[72.85,10,3450],[66.92,11,4500],[64.84,11.6,4800],[62.44,12.6,5300],
  [60.20,14.1,6100],[57.52,16.2,6950],[54.22,18.1,7850],[52.72,20.2,8500],[47.66,24,9200],
  [44.31,27.4,9600],[41.24,30.5,10000],[38.75,33.5,10200]
]
// Lift and drag of a dimpled ball by airspeed and spin. Fitted to carry,
// height and landing angle of the twelve clubs in the same averages. With
// their launches it carries them to within 7 yards and peaks within 2 yards.
// Lift levels off as the ball spins faster, as in the wind tunnel, and below
// about 26 m/s the flow lets go of the ball earlier and drag doubles.
export function air(speed,ratio){
  const s=Math.min(.55,ratio)
  return {
    lift:.35549*(1-Math.exp(-s/.17319))-.00358*s,
    drag:.16214+.61308*s-.64444*s*s+.28107/(1+Math.exp((speed-26.45659)/4))
  }
}

// Restitution, rolling deceleration, impact friction, then optional
// horizontal loss and normal compression (both in s/m of impact speed).
// A 3.2 m (10.5 ft) Stimp green slows a 1.83 m/s ball by about 0.52 m/s².
// Hard paths yield less on contact than turf. Taller grass slows the
// bounce as well as the roll, while sand can stop a ball almost dead.
export const surfaces = {
  Green: [.42, .52, .23],
  Fringe: [.38, .94, .27],
  'Tee Box': [.46, 1.12, .24],
  Fairway: [.48, 1.15, .23],
  'Light Rough': [.34, 2.1, .34, .082],
  Rough: [.24, 3.65, .40, .11],
  Bunker: [.13, 6, .57],
  Path: [.72, .8, .17, .021, .045],
  Water: [0, 10, .7],
  Rocks: [.55, 3, .3],
}

// Neutral three-wood wind-relative speed samples from 20 to 70 m/s,
// spaced 6.25 m/s apart. Derived jointly from the tracer and yardages.
// In particular, lift falls rapidly as the ball crosses 60 m/s.
const woodDrag=[.48991054,.40422739,.33414756,.30306858,.29827248,.30040173,.29455554,.27172932,.22757355]
const woodLift=[.59983065,.58380212,.35950712,.24956903,.24054613,.23716592,.1975487,.09210444,.08045584]
// The low 56° fade has a shallow launch and high spin. Fitted from
// the first approach using both distance and angular elevation. Samples
// run from 10 to 45 m/s with a 5 m/s spacing.
export const CHECK_LOFT=-6.92539971
const checkDrag=[.4943438,.52696174,.57386351,.62817822,.6624412,.67454278,.67068141,.66086464]
const checkLift=[.64693417,.69276914,.71049304,.71865121,.68952251,.57400481,.36682783,.13751859]
function coefficient(table,speed,start=20,spacing=6.25){
  const u=clamp((speed-start)/spacing,0,table.length-1)
  const i=Math.min(Math.floor(u),table.length-2)
  return table[i]+(u-i)*(table[i+1]-table[i])
}

// Curves fitted to the changing yardage display. The green and fairway
// loss terms use the complete release, including fractional contact times.
// Normalized airspeed drives quadratic lift and linear drag. Each filmed
// setup has a reference loft. Nearly identical lofts can have very different
// arcs, so select a profile from the setup once, before manual adjustments.
const flights={
  lowNine:{
    center:34,width:21,rpm:7936,max:1.5,
    drag:[.360201602985,.357754655114,.237820962101,.234131000273],
    lift:[.195768776385,-.646346373138,.113194142520,.764283608441]
  },
  inlandDrive:{
    center:45,width:30,rpm:2290,max:1.5,
    drag:[.30032535818539,-.066089840765458,.016142576517217,-.20381503077203],
    lift:[.22972312981321,-.17755679484025,.048552585101821,0]
  },
  fadingDrive:{
    center:45,width:30,rpm:2396.19751471,max:1.5,
    drag:[.27735645654346,-.01989524731249,-.0095114746895313,-.18203353788586],
    lift:[.23187698952526,-.086667766107287,-.0033529890953829,-.27256637597817]
  },
  runningWood:{
    center:45,width:25,rpm:3060,max:1.5,
    drag:[.245789062289564,-.029613238516731,-.0343344347537118,-.0682146589864611],
    lift:[.208828509621966,-.214759077159167,.0553235653918814,.254465533898245]
  },
  cornerWood:{center:45,width:30,rpm:3200,max:1.5,
    drag:[.274241652127891,-.00684902867054898,.121647525378262,-.093231460488531],
    lift:[.229829983384323,-.20724097693917,.0427548457004404,.0799035682886922]
  },
  fairwayWood:{center:45,width:30,rpm:3200,max:1.5,
    drag:[.280771829083847,-.0352806625316204,.122367530111563,-.104356229221299],
    lift:[.220441657243944,-.193514253433708,.0435806189863488,.0836174917513951]
  },
  openLob:{center:26,width:14,drag:[.410302,.16],lift:[.288528,.30,-.5],rpm:7770,max:1.5},
  downhillDrive:{center:45,width:30,rpm:2290,max:1.5,
    drag:[.236346350220562,-.0810550439014658,.0773702429728314,.0141795791289891],
    lift:[.189590106811896,-.041228774696637,-.0731540314983671,.000395944950895138]
  },
  longPitch:{center:20,width:12,drag:[.376284,-.145262],lift:[.06,-.00245,-.49999],rpm:4600,max:1.5},
  softPitch:{center:13,width:7,drag:[.543917826,-.15],lift:[.532752705,.298032352,-.518579419],rpm:4100,max:1.5},
  runningDrive:{center:45,width:30,rpm:2290,max:1.5,
    drag:[.238842180617904,-.0434485721408924,.0801388370172387,-.00527800771499978],
    lift:[.180422047822125,-.145611830004116,.0217488161910165,.162967990197665]
  },
  risingWedge:{center:28,width:14,drag:[.3903605,.00095397],lift:[.326994,-.103857,.299659],rpm:10050,max:1.5},
  climbingDrive:{center:45,width:30,drag:[.283538,-.078981],lift:[.081813,.034924,-.093179],rpm:2290,max:1.5},
  openWedge:{center:28,width:14,drag:[.405108,-.103266],lift:[.417587,-.5,.3],rpm:10200,max:1.5},
  powerDrive:{center:45,width:30,drag:[.252821,-.074776],lift:[.078513,-.015643,.203123],rpm:2396,max:1.5},
  lowLob:{center:28,width:14,drag:[.46129,.16],lift:[.5,-.5,.3],rpm:9755,max:1.5},
  longDrive:{center:45,width:30,drag:[.281552,-.074587],lift:[.064577,-.012521,.135097],rpm:2290,max:1.5},
  pitchingWedge:{center:31,width:16,
    drag:[.50618042948498,.1721961346842,-.030943254738407,-.25233605841676],
    lift:[.3758557009449,-.34945983212287,-.068832159725212,.18747393437245],rpm:7584.2689654089,max:1.5},
  raisedWood:{center:45,width:30,drag:[0.3102245732,-0.1181072382],lift:[0.2638401273,-0.2363527055,-0.1558024189],rpm:3044,max:1.5},
  sevenIron:{center:34,width:21,drag:[.38604,-.15],lift:[.270678,-.171567,-.023074],rpm:6355,max:1.5},
  lobWedge:{center:28,width:14,drag:[.392116,.16],lift:[.223878,-.378682,.30],rpm:9900,max:1.5},
  highDrive:{center:45,width:30,drag:[0.22622265776,-0.016100551124],lift:[0.21731025656,0.012931304424,-0.20607646852],rpm:2166,max:1.5},
  fiveIron:{center:34,width:21,drag:[.218633,-.07129],lift:[.379872,.142505,-.5],rpm:4899,max:1.5},
  coastDrive:{center:45,width:30,rpm:2290,max:1.5,
    drag:[.265480174944897,-.0732149658848505,.0188121761250673,-.0447889181691671],
    lift:[.185630159720595,-.0313342782506035,-.0362556638955784,-.10963181230446]
  },
  softSix:{center:32,width:20,drag:[.35784,-.006137],lift:[.14974,-.42429,.30],rpm:5520,max:1.5},
  lowCoast:{center:45,width:30,drag:[.272411541501,-.113577731825],lift:[.192428794033,-.0362697284806,.0547361086071],rpm:2290,max:1.12},
  driver:{center:45,width:30,drag:[.27681,-.13136],lift:[.21095,-.09268,.06721],rpm:2290,max:1.12},
  lowIron:{center:34,width:20,drag:[.32566,-.03155],lift:[.25671,-.19329,.30],rpm:5525,max:1.5},
  loftedSix:{center:32,width:20,drag:[.314595,-.0212214],lift:[.202596,-.212623,.299993],rpm:5333,max:1.5},
  sixIron:{center:32,width:20,drag:[.34092,-.15],lift:[.38378,-.11634,-.31],rpm:5525,max:1.12},
  threeIron:{center:40,width:22,drag:[.24920357523,-.0270891036587],lift:[.0956930859112,-.162779860032,.31334686034],rpm:3749,max:1.5},
  wedge:{center:28,width:14,drag:[.30538,.16],lift:[.37137,-.38273,.01387],rpm:9994,max:1.5}
}

// Interpolate the speed range as well as the aerodynamic coefficients
// once at launch. The pitch covers two different speed regimes.
function blendFlight(a,b,t){
  const mix=(x,y)=>x+t*(y-x)
  const blend=key=>{
    const left=a.curve[key],right=b.curve[key]
    return Array.from({length:Math.max(left.length,right.length)},(_,i)=>mix(left[i]??0,right[i]??0))
  }
  const curve={center:mix(a.curve.center,b.curve.center),width:mix(a.curve.width,b.curve.width),lift:blend('lift'),drag:blend('drag'),
    rpm:mix(a.curve.rpm,b.curve.rpm),max:mix(a.curve.max,b.curve.max)}
  return {curve,mix:1,velocity:mix(a.velocity,b.velocity),fairway:mix(a.fairway??0,b.fairway??0),
    heading:mix(a.heading??0,b.heading??0),tilt:mix(a.tilt??0,b.tilt??0)}
}

function calibratedFlight(index,loft){
  if(!loft)return null
  if(index===1&&loft<0)return {curve:flights.runningWood,mix:smooth(0,-.3,loft),velocity:-2.96173844713705}
  if(index===1&&loft>0){
    const raised={curve:flights.raisedWood,mix:smooth(0,1.32,loft),velocity:0.6468017103}
    if(loft<=1.44)return raised
    // A small fade from the tee on fourteen and a higher one off
    // the fairway. Both use the same controls after club selection.
    const corner={curve:flights.cornerWood,mix:1,velocity:2.74210617539204,heading:.405589170737582,tilt:.769233833718272}
    if(loft<1.73)return blendFlight(raised,corner,smooth(1.44,1.73,loft))
    const wood={curve:flights.fairwayWood,mix:1,velocity:.855605646477258,heading:1.25182775281124,tilt:.898970116442334}
    return blendFlight(corner,wood,smooth(1.75,3.58,loft))
  }
  if(index===8 && loft<0)return {curve:flights.lowNine,mix:smooth(0,-6,loft),
    velocity:1.33931382053,rpm:8044.645091268,clock:.931493992939,
    heading:-1.7553326377,tilt:1.4318255103}
  if(index===6 && loft>0)return {curve:flights.sevenIron,mix:smooth(0,11.5,loft),velocity:4.589,green:0.01163444856}
  if(index===12 && loft<0)return {curve:flights.lowLob,mix:smooth(0,-1.8,loft),velocity:-1.224164,green:0.02904687654,rebound:1.6207627594254619}
  if(index===12 && loft>0){
    const lob={curve:flights.lobWedge,mix:smooth(0,1,loft),velocity:-1.748,green:0.02780178398}
    if(loft<=1.5)return lob
    const open={curve:flights.openLob,velocity:3.2324781717264,green:-0.02346372145,rebound:0.9938669564174}
    const t=smooth(1.5,4.3,loft)
    return {...blendFlight(lob,open,t),green:lob.green+t*(open.green-lob.green),rebound:1+t*(open.rebound-1)}
  }
  if(index===9 && loft<0)return {curve:flights.pitchingWedge,mix:smooth(0,-9.5,loft),
    velocity:9.317783353668,rpm:8825.6093196012,clock:.96442976619755,
    heading:-5.1327705603819,tilt:10.080322829579}
  if(index===0 && loft>0){
    const coast={curve:flights.coastDrive,mix:smooth(0,.36,loft),velocity:3.07652947926644,
      heading:1.16139647218489,tilt:-.231147221927973}
    if(loft<=.37)return coast
    const high={curve:flights.highDrive,mix:1,velocity:5.8740895549}
    if(loft<.76)return blendFlight(coast,high,smooth(.37,.76,loft))
    if(loft<=.78)return high
    const downhill={curve:flights.downhillDrive,velocity:5.05588402407109,
      heading:1.36481259266242,tilt:-.146042428127158}
    if(loft<=1.35)return blendFlight(high,downhill,smooth(.78,1.33,loft))
    const long={curve:flights.longDrive,velocity:7.553,fairway:-0.02830494308}
    if(loft<=2.5)return blendFlight(downhill,long,smooth(1.35,2.45,loft))
    return blendFlight(long,{curve:flights.climbingDrive,velocity:7.10018,fairway:-0.03923728084},smooth(2.5,10.7,loft))
  }
  if(index===4 && loft>0)return {curve:flights.fiveIron,mix:smooth(0,1.24,loft),velocity:-.973,green:-0.00104449466,rebound:1.87}
  if(index===0 && loft<0){
    const low={curve:flights.driver,mix:1,velocity:-1.757,fairway:-0.01515992599}
    if(loft< -5.8){
      const coast={curve:flights.lowCoast,velocity:-.646717304299}
      return blendFlight(low,coast,smooth(-5.8,-7.75,loft))
    }
    if(loft===-5.8)return low
    const power={curve:flights.powerDrive,mix:smooth(0,-1.26,loft),velocity:.55889,fairway:-0.0131454225}
    if(loft<=-1.92){
      const inland={curve:flights.inlandDrive,velocity:2.56907921886}
      if(loft< -4.98)return blendFlight(inland,low,smooth(-4.98,-5.8,loft))
      if(loft<=-4.79)return {...inland,mix:1}
      // The tenth starts left and turns back to the right. Fade
      // the spin axis and face angle with the measured lift curve.
      const fade={curve:flights.fadingDrive,velocity:-.55068906180824,
        heading:-1.4856866316624,tilt:5.6394863784268}
      if(loft< -3.2)return blendFlight(fade,inland,smooth(-3.2,-4.79,loft))
      if(loft<=-3.04)return {...fade,mix:1}
      return blendFlight(power,fade,smooth(-1.92,-3.04,loft))
    }
    if(loft<=-1.26)return power
    const running={curve:flights.runningDrive,velocity:8.33996460888875,mix:smooth(0,-.62,loft),
      heading:2.37121657128394,tilt:-1.81494229992949}
    return loft>=-.96?running:blendFlight(running,power,smooth(-.96,-1.26,loft))
  }
  if(index===5 && loft<0)return {curve:flights.lowIron,mix:smooth(0,-1.28,loft),velocity:2.39,green:-0.00086486004}
  if(index===5 && loft>0){
    const high={curve:flights.sixIron,velocity:1.225,green:-0.0215154157}
    const middle={curve:flights.loftedSix,mix:smooth(0,5.16,loft),velocity:5.115886573,green:0}
    if(loft<=6.03)return middle
    if(loft>8.5){
      const soft={curve:flights.softSix,velocity:7.8428927346808,green:0.0046297879,rebound:1.3378170311235}
      const t=smooth(8.5,13.4,loft)
      return {...blendFlight(high,soft,t),green:high.green+t*(soft.green-high.green),
        rebound:1+t*(soft.rebound-1)}
    }
    const t=smooth(6.03,8.5,loft)
    return {...blendFlight(middle,high,t),green:t*high.green}
  }
  if(index===2 && loft>0)return {curve:flights.threeIron,mix:smooth(0,7.29,loft),velocity:8.08272640847}
  if(index===11 && loft>0 && loft<9.8){
    const base={curve:flights.wedge,mix:smooth(0,1.68,loft),velocity:-1.173,green:0.03633253017}
    if(loft<=1.7)return base
    const rising={curve:flights.risingWedge,mix:1,velocity:1.8728696734376697,green:0.00434332477,rebound:1.3692827392464217}
    const t=smooth(1.7,4.65,loft),mix=smooth(9.8,7.5,loft)
    if(loft<4.65)return {...blendFlight(base,rising,t),green:base.green+t*(rising.green-base.green),rebound:1+t*(rising.rebound-1)}
    if(loft<=5.1)return rising
    const open={curve:flights.openWedge,velocity:1.81967,green:0.01155792984,rebound:1.3211079569874906}
    const u=smooth(5.1,7,loft)
    return {...blendFlight(rising,open,u),mix,green:rising.green+u*(open.green-rising.green),rebound:rising.rebound+u*(open.rebound-rising.rebound)}
  }
  return null
}

function pitchFlight(loft){
  if(loft<=0)return null
  const soft={curve:flights.softPitch,mix:smooth(0,5,loft),velocity:-6.71006986139,
    green:0.01951795968,rebound:.881229415079}
  if(loft<=5.5)return soft
  const full={curve:flights.longPitch,velocity:1.945166270581,green:-0.0210967574,rebound:0.743269966219}
  const t=smooth(5.5,10.4,loft)
  return {...blendFlight(soft,full,t),green:soft.green+t*(full.green-soft.green),
    rebound:soft.rebound+t*(full.rebound-soft.rebound)}
}

// Squared ball speed is proportional to energy. A weak strike moves
// the ball with the sand, a strong one breaks through the plug. Round
// the corner between these responses over 9 m²/s² (about 0.21 J).
// Both filmed strikes, at 68% and 81%, lie above that transition.
function sandSpeed(power){
  const low=5*power**2
  const high=367.23098632*power**2-158.05344743
  const width=9
  const blend=Math.max(0,width-Math.abs(high-low))
  return Math.sqrt(Math.max(high,low)+blend*blend/(4*width))
}

// Solve the rolling loss over the requested distance. The player uses
// this same speed to choose the length and pace of the putting stroke.
export function puttSpeed(club,power){
  return Math.sqrt(surfaces.Green[1] * Math.expm1(2 * .013 * club.yards * YARD * power) / .013)
}

export function launch({ club, power = 1, aim = 0, face = 0, path = 0,
  loft = 0, profileLoft = 0, shape = 0, lie = 1, type = 'Full', wind = new Vector3(), open = false }) {
  const putt = club.name === 'Putter'
  const full = type === 'Full' && !putt
  const chip = type === 'Chip', pitch = type === 'Pitch', splash = type === 'Splash'
  // Blend direct contact into a sand strike between the rough and
  // bunker lie factors. Loft also works on a splash played from grass.
  const sand=splash ? smooth(.78,.72,lie) : 0
  // A live ball flies through still, measured air. The curves fitted to the
  // film, one for each filmed shot, stay with the replay.
  const sheet=open&&full ? struck[club.index] : null
  const stock=chip ? open?31:30.41 : pitch ? open?35:37 : splash ? 47+5.1295422*sand : sheet?.[1]??club.angle
  // Ease very low wood launches towards a 2° floor as the player takes
  // loft off. Keep the measured low drives at their actual start angles.
  const nominal=stock+(open?0:profileLoft)
  const requested=stock+loft
  const limit=Math.min(6,nominal)
  const degrees=limit>2 && requested<limit ?
    2+(limit-2)*Math.exp((requested-limit)/(limit-2)) : requested
  // A putt starts rolling on the surface. An airborne club's loft must
  // not remove horizontal speed if the player switches to a putter.
  const angle = putt ? 0 : RAD * degrees
  // The checking shot starts left of the landing line. Blend the
  // launch and spin axis together as the player takes loft off.
  const wedge56=full && club.index===11 && !open
  const check=wedge56 ? smooth(0,CHECK_LOFT,loft) : 0
  const wood = club.index === 1 && type === 'Full' && !open
  // Opening the loft on a sand wedge produces a higher, spinning approach.
  // Keep the stock club calibration at neutral loft.
  const high = wedge56 ? smooth(7.5,9.8,loft) : 0
  const flight=open ? null : full ? calibratedFlight(club.index,profileLoft) : pitch ? pitchFlight(profileLoft) : null
  // The carry fits use near-full swings. Fade their correction towards
  // the stock ball for partial strokes and large changes of launch angle.
  if(flight&&(club.index===0||wood||club.index===2||club.index===8||club.index===9)){
    const fullSpeed=smooth(10,0,Math.abs(degrees-nominal))*smooth(.12,.9,power)
    // The raised wood already includes the short punch and grazing
    // slide. Preserve that response as the new flight blends in.
    const fade=wood&&profileLoft>0?smooth(1.44,1.73,profileLoft):1
    flight.mix*=fade===1?fullSpeed:1+fade*(fullSpeed-1)
  }
  // The drives and low irons can turn in either direction. Blend their
  // launch direction and spin axis with the measured speed correction.
  const startAngle=flight?.heading ? flight.heading*flight.mix : 0
  const axis=flight?.tilt ? flight.tilt*flight.mix : 0
  const heading = aim + RAD * (face * .8 + path * .2 + startAngle)-.0614980452387083*check
  const adjustment=flight?flight.velocity*flight.mix:0
  const effort=clamp(power, 0, 1.1)
  const scale = Math.pow(effort, wood ? .80 : .67) * Math.sqrt(lie)
  // Approximate the normal strike speed by cos(loft) and spin by the
  // product of normal and tangential speeds. The 56° has its own
  // measured transitions above. Grass and sand reduce face friction
  // more than ball speed. Fitted shots already include their own lie.
  const direct=full || pitch || splash
  const delta=direct && !wedge56 ? RAD*.55*(degrees-nominal) : 0
  const base=RAD*Math.max(8,nominal)
  const speedFactor=delta ? Math.cos(base+delta)/Math.cos(base) : 1
  const spinFactor=delta ? Math.sin(2*(base+delta))/Math.sin(2*base) : 1
  const retention=direct&&!flight ? Math.pow(lie,.75) : 1
  const strike = putt ? puttSpeed(club,power) :
    (chip ? open?11.9:11.182 : splash ? 17 : pitch ? open?25.8:24+adjustment : sheet ? sheet[0] : club.speed + 4.94*high + 4.54888386*check + adjustment) * scale * speedFactor
  // The film shows one stubbed splash and one clean one. Between them half
  // a swing moves the ball by inches. A live player takes the same shallow
  // cut of sand every time, so the carry grows evenly with the swing.
  const blast = open ? 17.2*effort**.6 : sandSpeed(effort)
  const speed = sand ? sand*blast+(1-sand)*strike : strike
  const v = new Vector3(Math.sin(heading), 0, -Math.cos(heading))
  v.multiplyScalar(speed * Math.cos(angle))
  v.y = speed * Math.sin(angle)
  // A buried ball moving with the sand picks up little spin until it
  // clears the plug. The weak filmed splash emerges at 3.43 m/s.
  const spinTransfer=sand*smooth(0,3.4,speed)+(1-sand)*spinFactor*retention
  const spinChange=flight?.rpm ? flight.mix*(flight.rpm-club.rpm) : 0
  const rpm = (chip ? open?4800:1500 : pitch&&open ? 9500 : pitch || splash ? 4700 : sheet ? sheet[2] : club.rpm+spinChange-262.58326684*check) * scale * spinTransfer
  // The ball turns about the line square to both the face and the path. The
  // less loft lies between them, the more a crooked face tips that axis, so
  // a driver curves far more than a wedge.
  const between=sheet ? 8.5+.1654*sheet[2]/sheet[0] : 34
  const tilt=open ? RAD*shape+Math.atan2(face-path,between) : RAD*(shape+axis+5.15091001*check+(face-path)*2.4)
  const wedge=full && club.index>=10 && !flight
  return { v, open, launchOffset:heading-aim, wood, high, check, chip, wedge, pitchOrSplash:pitch||splash, flight, spin: rpm * Math.PI / 30, tilt, wind, putt }
}

// The cup rim is tiny compared with a stroke. Locate the first contact
// in the preceding ballistic interval, measured backwards from its end.
// The distance to the nearest point on the rim combines the horizontal
// gap and the ball's height above the local plane of the green.
function lipContactTime(x,z,height,v,up,dt) {
  const normalSpeed=v.dot(up)
  let lo=0,hi=dt
  for(let i=0;i<16;i++){
    const t=(lo+hi)/2
    const gap=Math.max(0,CUP-Math.hypot(x-v.x*t,z-v.z*t))
    const y=height-normalSpeed*t-.5*GRAVITY*up.y*t*t
    if(gap*gap+y*y<RADIUS*RADIUS)lo=t
    else hi=t
  }
  return lo
}

// Estimate how much of a shallow rebound can clear the contact patch.
// In SI units, 0.52 m/s is a 14 mm ballistic hop, 0.68 m/s is 24 mm.
// The more compliant the surface, the longer the ball stays supported.
function normalExit(speed,lie,chip,short){
  if(lie==='Bunker'||lie==='Green'&&(short||chip))return speed*smooth(.35,.55,speed)
  if(lie==='Path')return speed*smooth(.12,.36,speed)
  if(longGrass(lie))return speed*smooth(.60,.93,speed)
  return speed*smooth(.52,.68,speed)
}

function longGrass(lie){
  return lie==='Rough'||lie==='Light Rough'
}

// Deep grass, fitted fairways and greens carry a signed spin vector
// between contacts. Keep its decay in sync with the scalar speed.
// Cut turf that a live ball dents: greens, fringes, fairways and tees.
const mown=lie=>lie==='Green'||lie==='Fringe'||lie==='Fairway'||lie==='Tee Box'
function signedSkip({film,day},lie){
  return longGrass(lie)||day&&mown(lie)||lie==='Fairway'&&film.fairwayContact || lie==='Green'&&film.greenContact
}

// On a sloping landing area a few millimetres across a mowing line
// must not turn a skipping drive into a plugged one. Blend the two
// cuts over the verge while preserving the lie for the HUD.
function verge({film,course},lie,p){
  const width=film.fairwayContact?.verge
  if(!width||lie!=='Fairway'&&!longGrass(lie))return
  const edge=course.cut(p.x,-p.z)
  const light=smooth(-width,width,edge)
  const rough=smooth(2.1-width,2.1+width,edge)
  const deep=surfaces.Rough,short=surfaces['Light Rough']
  return {
    light,support:.45*smooth(-1.12,0,edge),
    restitution:short[0]+rough*(deep[0]-short[0]),
    friction:short[1]+rough*(deep[1]-short[1]),
    traction:short[2]+rough*(deep[2]-short[2]),
    loss:short[3]+rough*(deep[3]-short[3])
  }
}

function freeFall(p,v,t){
  p.addScaledVector(v,t)
  p.y-=.5*GRAVITY*t*t
  v.y-=GRAVITY*t
}

// Each step is independent of render rate. Coordinates use Y up and -Z downrange.
// The terrain supplies the same height and lie queries used to build the mesh.
export class BallFlight {
  // Live rounds pass the day they are played on (see conditions.js). Given a
  // clock as well, the ball meets gusts, trees and the flagstick. Without
  // one it flies through the average air, as a player would plan it.
  constructor(origin, shot, course, {cup=true,day=null,clock,dice,stick=false}={}) {
    this.course = course
    // Each filmed hole has turf fitted to its own bounces. A live round
    // meets one kind of fairway and one speed of green on all eighteen.
    this.film = day ? {} : course
    this.cupEnabled = cup
    this.day = day
    this.clock = clock
    this.dice = dice
    this.stick = stick
    this.planned = !!day&&clock===undefined&&!shot.putt
    this.entry = 0
    this.crossedCup = false
    this.position = origin.clone()
    this.origin = origin.clone()
    this.launchSpeed = shot.v.length()
    this.launchSpin = shot.spin
    this.launchAngle = Math.atan2(shot.v.y,Math.hypot(shot.v.x,shot.v.z))
    // Resolve the impulse on a stationary ball into a normal push
    // and a tangential component 2 R omega / 5 per unit mass. Spin
    // axis tilt rotates that tangent around the launch direction.
    const angle=Math.atan2(shot.v.y,Math.hypot(shot.v.x,shot.v.z))
    const tangent=this.launchSpeed ? clamp(.4*RADIUS*shot.spin/this.launchSpeed,0,1) : 0
    const normal=Math.sqrt(1-tangent*tangent)
    const back=tangent*Math.cos(shot.tilt)
    const side=tangent*Math.sin(shot.tilt)
    const forward=Math.cos(angle)*normal-Math.sin(angle)*back
    this.launchYaw=(shot.launchOffset??0)+Math.atan2(side,forward)
    this.launchLoft=Math.asin(clamp(Math.sin(angle)*normal+Math.cos(angle)*back,-1,1))
    this.velocity = shot.v.clone()
    this.wind = shot.wind.clone()
    this.open = !!shot.open
    this.wood = shot.wood
    this.high = shot.high || 0
    this.check = shot.check || 0
    this.chip = shot.chip
    this.pitchOrSplash = shot.pitchOrSplash
    this.wedge = shot.wedge
    this.flight = shot.flight
    this.clockScale = this.flight?.clock ? 1+(this.flight.clock-1)*this.flight.mix : 1-.13078763*this.check
    this.spin = shot.spin
    this.tilt = shot.tilt
    this.phase = shot.putt ? 'roll' : 'flight'
    this.time = 0
    this.bounces = 0
    this.crestBounces=0
    this.lastTakeoff=undefined
    this.skipVelocity=null
    this.shear=0
    this.unloaded=0
    this.apex = origin.y
    this.carry = 0
    this.tmp = new Vector3()
    this.normal = new Vector3()
    this.events = []
    this.lip = null
    this.lie = course.surface(origin.x, origin.z)
  }

  get distance() {
    // Measure a made shot to the pin. Where it hits the liner under the
    // green shouldn't change the last distance reading or score history.
    const p=this.phase==='sink'||this.phase==='holed' ? this.course.pin : this.position
    return Math.hypot(p.x-this.origin.x,p.z-this.origin.z)
  }

  get done() {
    return this.phase === 'rest' || this.phase === 'holed' || this.phase === 'penalty'
  }

  event(type, speed = 0, time=this.time) {
    const event={type, speed, time, position:this.position.clone()}
    this.events.push(event)
    // The queue is emptied as sounds play. Marks and debris need them all.
    ;(this.log??=[]).push(event)
  }

  step() {
    if (this.done) return
    this.time += DT
    const p = this.position, v = this.velocity, c = this.course
    if (this.phase === 'sink') {
      this.drop()
      return
    }
    if (this.lip && this.phase==='roll') {
      this.crossCup(DT)
      return
    }
    // Approximate the filmed timing with slow motion in flight and
    // real-time hops. Integrate position, velocity and spin on one
    // physical clock. Events and the camera stay on the 240 Hz timeline.
    // A planned shot covers four ticks at once while it rolls in the open.
    // That lands within inches of the real roll for a fraction of the work.
    const stride=this.planned&&this.phase==='roll'&&!this.rim&&!this.unloaded&&v.lengthSq()>.16&&
      Math.hypot(p.x-c.pin.x,p.z-c.pin.z)>2?4:1
    const dt = this.bounces ? stride*DT : DT*this.clockScale
    if(stride>1)this.time+=(stride-1)*DT
    // A convex slope can drop away faster than gravity. The roll
    // velocity is tangent at the previous step. On a quadratic hill
    // the next height differs from that extrapolation by 3*a*dt²/2.
    // Release only when following the curve would pull the ball down.
    if(this.phase==='roll'&&this.bounces&&v.lengthSq()>1){
      const ahead=c.height(p.x+v.x*dt,p.z+v.z*dt)+RADIUS
      // Require at least 1.5 mm of clearance after 33 ms. Small errors
      // in the sampled normal should not start a new series of hops.
      const look=8*dt
      if(p.y+v.y*dt-ahead>1.5*GRAVITY*dt*dt&&
          p.y+v.y*look-.5*GRAVITY*look*look-c.height(p.x+v.x*look,p.z+v.z*look)>RADIUS+.0015){
        this.phase='flight'
        this.rim??=v.clone().negate()
        this.spin=this.rim.length()/RADIUS
        this.crestBounces=this.bounces
        this.unloaded=0
      }
    }
    const startY=p.y
    const from=this.day&&this.clock!==undefined?(this.from??=new Vector3()).copy(p):null
    const rolling = this.phase === 'roll'
    const skipping=this.phase==='flight'&&this.bounces>0&&!this.lip
    // The measured carry curves use end-of-step velocities. On the
    // shorter arcs integrate with the mean velocity instead. Near the
    // turf one tick of gravity can be as large as the rebound itself.
    // Resolve the initial landing on signed-spin turf too. At
    // driver speed a whole extra tick can move the impact by 10 cm.
    const approach=this.phase==='flight'&&!this.bounces
    const before=skipping||approach?(this.skipVelocity??=new Vector3()).copy(v):null
    if (this.phase === 'flight') this.air(dt)
    else this.roll(stride*DT)
    if(skipping)p.addScaledVector(before,.5*dt).addScaledVector(v,.5*dt)
    else p.addScaledVector(v,dt)
    if(from&&(this.day.obstruct(this,from)|this.stick&&this.meetStick(from)))before?.copy(v)
    this.apex = Math.max(this.apex, p.y)
    // The ocean plane is above the seabed. Stop at the instant
    // the underside of the ball touches the water.
    const y=c.height(p.x,p.z)+RADIUS
    if(!rolling&&c.coast!==0&&p.y<=c.sea+RADIUS&&y<=c.sea+RADIUS&&
        (c.surface(p.x,p.z)==='Water'||c.surface(p.x,p.z)==='Rocks')){
      const rewind=dt*clamp((c.sea+RADIUS-p.y)/Math.max(1e-8,startY-p.y))
      if(skipping)p.addScaledVector(before,-.5*rewind).addScaledVector(v,-.5*rewind)
      else p.addScaledVector(v,-rewind)
      p.y=c.sea+RADIUS
      this.lie='Water'
      this.phase='penalty'
      this.event('splash',v.length(),this.time-rewind*DT/dt)
      return
    }
    if (p.y <= y || this.phase === 'roll') {
      let residual=0
      if(skipping||approach&&signedSkip(this,c.surface(p.x,p.z))){
        // Resolve the crossing inside this tick. Measured backwards
        // from its endpoint, the normal clearance above the tangent
        // plane is -depth + down*t + dot(a,n)*t²/2. Rewind to the
        // nearer root before choosing the lie or applying friction.
        const n=c.normal(p.x,p.z,this.normal)
        const down=-n.dot(v)
        const a=before.sub(v).multiplyScalar(-1/dt)
        const depth=(y-p.y)*n.y
        const speed=Math.sqrt(Math.max(0,down*down+2*depth*a.dot(n)))
        residual=clamp(2*depth/Math.max(1e-8,down+speed),0,dt)
        p.addScaledVector(v,-residual).addScaledVector(a,.5*residual*residual)
        v.addScaledVector(a,-residual)
        const rewind=Math.exp(residual/23)
        this.spin*=rewind
        if(this.rim&&(this.crestBounces||signedSkip(this,this.lie)))this.rim.multiplyScalar(rewind)
      }
      this.lie = c.surface(p.x,p.z)
      // The contour marking the nominal coast includes dry beach
      // and exposed rock. A strike above water cannot splash.
      if(this.lie==='Water'&&c.coast&&y>c.sea+RADIUS)this.lie='Rocks'
      if (this.lie === 'Water' || this.lie === 'Rocks' || c.out?.(p.x,p.z)) {
        this.phase = 'penalty'
        this.event(this.lie === 'Water' ? 'splash' : 'out')
        return
      }
      p.y=residual?c.height(p.x,p.z)+RADIUS:y
      // There is no turf over the hole. A live ball that comes down inside
      // the rim goes straight in.
      if(this.day&&this.cupEnabled&&this.phase==='flight'&&this.lie==='Green'&&
          Math.hypot(p.x-c.pin.x,p.z-c.pin.z)<CUP-.3*RADIUS){
        if(!this.bounces){
          this.carry=Math.hypot(p.x-this.origin.x,p.z-this.origin.z)
          this.landing=p.clone()
          this.descent=Math.atan2(-v.y,Math.hypot(v.x,v.z))
        }
        this.rim=null
        this.sink()
        return
      }
      // The rewind above uses physical time. The outgoing hop and
      // its timestamp use the remaining fraction of the display tick.
      if(residual>0&&dt!==DT)residual*=DT/dt
      if(this.phase==='flight')this.bounce(this.time-residual)
      // Spend the remainder with the new velocity. Otherwise a tiny
      // change in contact time can buy a full extra tick of rollout.
      if(residual>0){
        if(this.phase==='flight'){
          p.addScaledVector(v,.5*residual)
          this.air(residual)
          p.addScaledVector(v,.5*residual)
          // A rising bank can catch a very low skip within the
          // remaining fraction of this tick. Treat it as supported
          // contact instead of starting the next step underground.
          const bottom=c.height(p.x,p.z)+RADIUS
          if(p.y<bottom){
            p.y=bottom
            const up=c.normal(p.x,p.z,this.normal)
            v.addScaledVector(up,-v.dot(up))
            this.phase='roll'
            this.shear=0
            this.lastTakeoff=undefined
          }
        }else{
          this.roll(residual)
          p.addScaledVector(v,residual)
          p.y=c.height(p.x,p.z)+RADIUS
        }
      }
      if(this.phase==='roll')this.checkCup(rolling?dt:residual)
    }
    if (this.time > 40 && !this.done) this.phase = 'rest'
  }

  air(dt=DT) {
    const wind = this.day ? this.day.at(this.position,
      this.clock===undefined ? undefined : this.clock+this.time,this.breeze??=new Vector3()) : this.wind
    const a = this.tmp.copy(this.velocity).sub(wind)
    const speed = a.length()
    const ratio = this.spin * RADIUS / Math.max(1, speed)
    let lift = Math.min(.33, 1.65 * ratio / (1 + 2.15*ratio))
    let drag = .213 + .19*Math.min(.65, ratio) + .085*(1-smooth(13,32,speed))
    if(this.open)({lift,drag}=air(speed,ratio))
    // Effective 3 wood coefficients estimated from the opening drive's
    // distance readouts and projected arc. Spin is relative to the nominal
    // spin after decay. After a bounce use the residual spin model above.
    if(this.wood && !this.bounces){
      const spin=clamp(this.spin/(3200*Math.PI/30)*Math.exp(this.time/23))
      lift=coefficient(woodLift,speed)*Math.sqrt(spin/.98)
      drag=coefficient(woodDrag,speed)
    }
    if(this.check && !this.bounces){
      const relative=this.spin*Math.exp(this.time*dt/(23*DT))/(9937.41673316*Math.PI/30)
      lift+=this.check*(coefficient(checkLift,speed,10,5)*Math.sqrt(clamp(relative))-lift)
      drag+=this.check*(coefficient(checkDrag,speed,10,5)-drag)
    }
    if(this.high && !this.bounces){
      // Fit to the 56° approach. At the apex, the high spin-to-speed
      // ratio increases both drag and lift. The independent variable
      // is airspeed, so the same coefficients also work in wind.
      const u=clamp((speed-24)/14,-1,1.5)
      const spin=clamp(this.spin*Math.exp(this.time/23)/(10200*Math.PI/30))
      lift+=this.high*(clamp(.48-.21025*u-.05292*u*u,0,.65)*Math.sqrt(spin)-lift)
      drag+=this.high*(.52293-.12392*u-drag)
    }
    if(this.flight && !this.bounces){
      const {curve,mix}=this.flight
      const u=clamp((speed-curve.center)/curve.width,-1,curve.max)
      const spin=clamp(this.spin*Math.exp(this.time*this.clockScale/23)/(curve.rpm*Math.PI/30))
      const [l,m,n]=curve.lift,[base,slope]=curve.drag
      if(curve.lift.length===4){
        // These shots pass through the same airspeed twice. The
        // tracer, reverse descent and distance readings constrain
        // different effective lift on the way up and down. The last
        // coefficient multiplies the sine of the flight path angle.
        const gradient=a.y/Math.max(1,speed)
        lift+=mix*(clamp(l+m*u+n*u*u+curve.lift[3]*gradient,0,.68)*Math.sqrt(spin)-lift)
        drag+=mix*(clamp(base+slope*u+curve.drag[2]*u*u+curve.drag[3]*gradient,.08,.68)-drag)
      }else{
        lift+=mix*(clamp(l+m*u+n*u*u,0,.6)*Math.sqrt(spin)-lift)
        drag+=mix*(base+slope*u-drag)
      }
    }
    const horizontal = Math.hypot(a.x,a.z) || 1
    const dx = a.x / horizontal, dz = a.z / horizontal
    // Spin picked up in the skip is forward roll. Its Magnus force
    // bends the next arc down. Carry the signed rim speed to touchdown.
    if(this.rim&&this.bounces&&(this.crestBounces||signedSkip(this,this.lie))){
      this.rim.multiplyScalar(Math.exp(-dt/23))
      lift*=clamp(this.rim.dot(a)/Math.max(.001,this.rim.length()*speed),-1,1)
    }
    // A gripped ball also has forward roll during the fraction
    // of a tick between a short hop and continuous contact.
    if(this.unloaded&&!this.rim)lift=-lift
    const up = Math.cos(this.tilt) * lift
    const curve = Math.sin(this.tilt) * lift * speed
    const k = AERO * speed * dt
    this.velocity.x += k * (-drag*a.x - up*a.y*dx - curve*dz)
    this.velocity.y += k * (-drag*a.y + up*horizontal) - GRAVITY*dt
    this.velocity.z += k * (-drag*a.z - up*a.y*dz + curve*dx)
    this.spin *= Math.exp(-dt / 23)
  }

  bounce(time=this.time) {
    const p=this.position, v=this.velocity
    const n=this.course.normal(p.x,p.z,this.normal)
    const impact=-n.dot(v)
    if (impact < 0) return
    if(this.lip){
      // A skip off the lip still has rolling spin. Keep the contact
      // impulse through touchdown without counting it as a new carry.
      v.addScaledVector(n,impact)
      this.rim=this.lip.rotation.cross(n).negate()
      this.grip(n,surfaces[this.lie][2]*impact)
      if(impact>.6)this.event('bounce',impact,time)
      this.lip=null
      this.phase='roll'
      return
    }
    if (!this.bounces) {
      this.carry=this.distance
      this.firstBounce=time
      // A soft chip may settle into roll below the audible bounce
      // threshold. Its carry and scout marker still end right here.
      this.landing=p.clone()
      this.descent=Math.atan2(-v.y,Math.hypot(v.x,v.z))
    }
    this.bounces++
    this.entry=impact/Math.max(.001,v.length())
    if (impact > .6) this.event('bounce',impact,time)
    if(this.day&&mown(this.lie)){
      this.pitchMark(n,impact)
      return
    }
    const [e,,mu,turfLoss=mu*.52,compression=.095]=surfaces[this.lie]
    const green=this.lie==='Green'
    const firstGreen=this.bounces===1&&green
    const border=verge(this,this.lie,p)
    const turf=(this.lie==='Fairway'||border?.light<1)&&this.film.fairwayContact
    const firm=turf?.at?.(p.x,-p.z)??turf
    const brush=border?.light??0
    const response=green&&this.film.greenContact
    const spring = firstGreen ? 1+.02593855*this.check+((this.flight?.rebound??1)-1)*(this.flight?.mix??0) : 1
    const sand=this.lie==='Bunker'
    // A steep entry displaces loose sand instead of compressing an
    // elastic surface. Resolve incidence about the local bank normal
    // so a fast, shallow strike can still skip across the bunker.
    const buried=sand?smooth(.12,.62,impact/Math.max(.001,v.length())):0
    let rebound
    if(!firm)this.shear=0
    if(firm){
      // The drives enter with rim speeds up to a quarter of the
      // incoming speed. More backspin tears the turf and absorbs
      // more of the normal and rotational energy through the skips.
      if(!this.rim)this.shear=smooth(.26,.5,this.spin*RADIUS/Math.max(1,v.length()))
      // The first, steep drive dents the bank. Shallower landings
      // recover more of the normal speed until the grass supports
      // the ball. Coefficients come from successive contact times.
      const elastic=1/(1+(impact/firm.knee)**(firm.exponent??3))
      const restitution=firm.floor+(firm.restitution-firm.floor)*elastic
      // Long blades at the verge support a ball sooner. Allow a
      // change of firmness across the same continuous cut of grass.
      const support=border?.support??0
      rebound=impact*restitution*smooth(.78+support,firm.support+support,impact)*(firm.recovery?.(p.x,-p.z)??1)
      // The filmed fairway skips carry at most 7.61 m/s back out
      // of the turf. A much steeper, faster launch can overload the
      // same grass. Blend into the compressible lie as the normal
      // load rises, sooner on a direct strike than on a grazing one.
      const overload=smooth(7.65,12.5,rebound)
      const steep=smooth(.76,.95,impact/Math.max(1,v.length()))*smooth(13,21,impact)
      const compressionLoss=1-(1-this.shear)*(1-overload)*(1-steep)
      if(compressionLoss){
        const soft=normalExit(impact*surfaces.Fairway[0]/(1+impact*compression),'Fairway')
        rebound+=compressionLoss*(Math.min(rebound,soft)-rebound)
      }
    }else if(response){
      // These greens recover more energy on each shallower
      // contact. Fade out as the turf supports the whole ball.
      const elastic=1/(1+impact/response.knee)
      const restitution=response.floor+(response.restitution-response.floor)*elastic
      rebound=impact*restitution*smooth(response.support??.23,response.recovery??.72,impact)
    }else rebound=impact*e*spring*(1-.82*buried)/(1+impact*compression)
    if(brush){
      const roughExit=normalExit(impact*border.restitution/(1+.095*impact),'Light Rough')
      rebound+=brush*(roughExit-rebound)
    }
    if(this.day)rebound*=this.day.spring(this.lie)
    // The ball is supported once the return arc lasts less than a
    // simulation tick (flight time about twice normal speed over g).
    const exit=response?.absorbShortHops ? rebound*smooth(.48,.93,rebound) :
      firm||response||brush ? rebound : normalExit(rebound,this.lie,this.chip,this.pitchOrSplash)
    // Let the surface and incident velocity decide when the ball
    // settles. Fast shots on firm turf can clear a ninth skip.
    const hop=exit>.5*GRAVITY*DT
    // Closely spaced skips share one compression of the turf. Scale
    // the second traction impulse by the time the ball was unsupported.
    const recovery=firm||response ? .062-.049*brush : .013
    const load=this.lastTakeoff===undefined?1:smooth(0,recovery,time-this.lastTakeoff)
    this.lastTakeoff=hop?time:undefined
    v.addScaledVector(n,impact)
    if(firm){
      // The first impact brakes the centre sharply. Rolling spin
      // still carries through the subsequent lower skips.
      if(!this.rim){
        const rim=this.spin*RADIUS
        this.rim=v.clone().setLength(rim-brush*Math.max(0,rim-2*v.length()))
      }
      const mark=smooth(6.2,18,impact)
      const skip=firm.scuff*(1-smooth(firm.scuffStart??1.1,firm.scuffEnd??6,impact))
      // A fast, grazing strike still shears grass even when it cannot
      // dig a pitch mark. Blend into the ordinary fairway loss so a
      // low punch cannot skim over the full landing area unbraked.
      const slide=smooth(8,16,v.length())
      const loss=firm.mark*mark+(1-mark)*(skip+(0.048-skip)*slide)
      v.multiplyScalar(Math.exp(-load*impact*loss*(1-brush)))
      if(this.shear)this.rim.multiplyScalar(Math.exp(-this.shear*load*impact*.072*(1-brush)))
    }
    if(this.wedge&&firstGreen){
      // Keep signed spin through the hops. At low spin or a glancing
      // strike, the grass damps both speeds. A steep spinning approach
      // digs a pitch mark and retains spin as the ball checks back.
      const surfaceSpeed=this.spin*RADIUS
      const spinGrip=smooth(8,15,surfaceSpeed)
      const engage=(this.high+this.check)*smooth(10,16,impact)*spinGrip
      const bite=smooth(10,19,impact)*spinGrip
      const turf=Math.exp(-impact*.054)
      this.rim=v.clone().setLength(surfaceSpeed*(engage+(1-engage)*turf))
      v.multiplyScalar(engage*(1-(.629+0.20532552302*this.check)*bite)+(1-engage)*turf)
    }
    if(sand)this.rim=null
    const rough=longGrass(this.lie)
    if(rough){
      // Keep signed spin through a shallow contact. A steep wedge
      // can lose most of its spin in long grass without biting back.
      this.rim??=v.clone().setLength(Math.min(this.spin*RADIUS,2*v.length()))
    }
    if(response){
      // Apply the friction impulse before turf drag. Once the ball
      // grips, decelerate the contact patch and the centre together.
      // Losing the sign here would brake every later skip as if the
      // ball still had backspin.
      this.rim??=v.clone().setLength(this.spin*RADIUS)
      this.grip(n,load*mu*(impact+rebound),!hop)
      const loss=response.scuff+response.mark*smooth(6.2,16,impact)
      this.dampContact(Math.exp(-load*impact*loss))
    }else if(this.rim){
      const traction=brush ?
        (1-brush)*surfaces.Fairway[2]*(.76+.13479*this.check)+brush*border.traction :
        mu*(rough?1:.76+.13479*this.check)
      this.grip(n,load*traction*(impact+rebound),!hop)
      // A skip across a change of cut still loses speed to the new
      // turf. Measured fairways and checking greens account for it above.
      if(brush)this.dampContact(Math.exp(-load*impact*border.loss*brush))
      else if(!firm&&(!green||this.crestBounces))this.dampContact(Math.exp(-load*impact*turfLoss))
    }else{
      const speed = v.length()
      // In the displaced sand the ball cannot bite and spin back
      // against a fixed contact patch as it can on a putting green.
      const grip=Math.min((speed+RADIUS*this.spin)*2/7,load*mu*(impact+rebound),sand?speed:Infinity)
      const mix=this.flight?.mix??0
      const woodLoss=0.05658145605*(1-mix)+.05842*mix
      const fairwayLoss=(this.wood?woodLoss:.048)+(this.flight?.fairway||0)*mix
      const mark=(this.flight?.green||0)*mix
      const loss=green?0.05366518118+mark:this.lie==='Fairway'?fairwayLoss:turfLoss
      const turf=Math.exp(-load*impact*loss*(this.chip?1.79600156683:1))
      v.multiplyScalar((speed-grip) * turf / Math.max(.001,speed))
      this.spin=Math.max(0,this.spin-2.5*grip/RADIUS)*.66*(1-buried)
    }
    if (hop) v.addScaledVector(n,exit)
    else {
      this.phase='roll'
      this.shear=0
      // A hop shorter than one tick rises less than 22 µm. Delay
      // turf drag for its actual duration. Even if the ball gripped
      // at impact it is still unsupported for this fraction of a tick.
      if((firm||rough||response)&&exit>0)this.unloaded=2*exit/GRAVITY
    }
  }

  // A live ball on cut turf. A hard landing dents the ground and meets
  // the front wall of its own pitch mark, so the turf pushes back along a
  // line that leans against the shot. Backspin outlives the first hop when
  // the ball skids and drags the next one to a stop, or back. See Penner,
  // "The run of a golf ball" (2001), for the leaning contact.
  pitchMark(n,impact){
    const v=this.velocity,speed=Math.max(.001,v.length())
    const [e,,mu]=surfaces[this.lie]
    const {dent,scuff}=this.day.turf(this.lie)
    const flat=(this.flat??=new Vector3()).copy(v).addScaledVector(n,impact)
    const along=flat.length()
    if(!this.rim)this.rim=along>.001?flat.clone().setLength(this.spin*RADIUS):new Vector3()
    const lean=dent*Math.min(1.8,impact/13)*2*impact*along/(speed*speed)
    const wall=(this.wall??=new Vector3()).copy(n).multiplyScalar(Math.cos(lean))
    if(along>.001)wall.addScaledVector(flat,-Math.sin(lean)/along)
    const down=-wall.dot(v)
    const back=normalExit(down*e*this.day.spring(this.lie)/(1+.095*down),this.lie,this.chip,this.pitchOrSplash)
    v.addScaledVector(wall,down)
    const pace=this.rim.length()
    this.rim.addScaledVector(wall,-this.rim.dot(wall)).setLength(pace)
    this.grip(wall,1.6*mu*(down+back),false)
    this.dampContact(Math.exp(-impact*scuff))
    v.addScaledVector(wall,back)
    const left=this.rim.length()
    this.rim.addScaledVector(n,-this.rim.dot(n)).setLength(left)
    // Shorter than a tick, the hop never leaves the grass.
    const up=v.dot(n)
    if(up>.5*GRAVITY*DT)return
    v.addScaledVector(n,-up)
    this.phase='roll'
  }

  // Leaves and timber rub off spin. A solid knock ends the measured flight,
  // and whatever is left of the ball's pace follows the general model.
  loosen(keep){
    this.spin*=keep
    this.tilt*=keep
    this.rim?.multiplyScalar(keep)
    if(keep<.5){
      this.flight=null
      this.wood=false
      this.high=this.check=0
    }
  }

  // A ball in the air against the staff. Fibreglass gives back a third.
  meetStick(from){
    const p=this.position,v=this.velocity,pin=this.course.pin,reach=STICK+RADIUS
    if(this.phase!=='flight'||p.y>pin.y+STAFF||p.y<pin.y)return false
    const dx=p.x-from.x,dz=p.z-from.z,x=from.x-pin.x,z=from.z-pin.z
    const a=dx*dx+dz*dz,b=x*dx+z*dz,c=x*x+z*z-reach*reach
    const root=b*b-a*c
    if(a<1e-12||root<0||b>=0)return false
    const t=(-b-Math.sqrt(root))/a
    if(t<0||t>1)return false
    p.lerpVectors(from,p,t)
    const nx=(p.x-pin.x)/reach,nz=(p.z-pin.z)/reach
    const into=-(v.x*nx+v.z*nz)
    v.x+=1.34*into*nx
    v.z+=1.34*into*nz
    v.multiplyScalar(.94)
    this.loosen(.4)
    this.event('stick',into)
    return true
  }

  dampContact(factor){
    this.velocity.multiplyScalar(factor)
    if(this.rim){
      this.rim.multiplyScalar(factor)
      this.spin=this.rim.length()/RADIUS
    }
  }

  grip(n,limit,release=true){
    // For a solid sphere, a tangential impulse changes the rim speed
    // by 5/2 times the change in centre velocity (I = 2 m r² / 5).
    const slip=this.tmp.copy(this.velocity).add(this.rim)
    slip.addScaledVector(n,-slip.dot(n)).multiplyScalar(2/7)
    slip.clampLength(0,limit)
    this.velocity.sub(slip)
    this.rim.addScaledVector(slip,-2.5)
    this.spin=this.rim.length()/RADIUS
    if(release && slip.length()<limit-1e-6)this.rim=null
  }

  roll(dt=DT) {
    const v=this.velocity,p=this.position
    const n=this.course.normal(p.x,p.z,this.normal)
    v.addScaledVector(n, -v.dot(n))
    if(this.unloaded){
      const free=Math.min(dt,this.unloaded)
      this.air(free)
      v.addScaledVector(n,-v.dot(n))
      dt-=free
      this.unloaded-=free
      if(!dt)return
    }
    // grip() reuses tmp, so keep the downslope force in its own vector.
    const slope = (this.slope??=new Vector3()).set(0,-GRAVITY,0).addScaledVector(n, GRAVITY*n.y)
    const border=verge(this,this.lie,p)
    const turf=this.lie==='Fairway'||border?this.film.fairwayContact:null
    const resistance=this.lie==='Green'?this.film.greenResistance:
      turf?.resistance?.(p.x,-p.z)??turf?.friction
    const base=resistance??surfaces[this.lie][1]
    // Blend the resistance of the collar before a ball rolling up
    // the shoulder reaches long grass. Keep the lie at the actual cut.
    let friction=border?base+border.light*(border.friction-base):base
    const width=this.film.greenContact?.collar
    if(width&&this.course.green&&(this.lie==='Green'||this.lie==='Fringe')){
      const edge=this.course.green(p.x,-p.z)
      const from=this.film.greenResistance??surfaces.Green[1]
      friction=from+(surfaces.Fringe[1]-from)*smooth(-width,width,edge)
    }
    if(this.day){
      friction*=this.day.drag(this.lie)
      // A ball without the pace to climb out again stays in a divot. Rolling
      // energy is seven tenths of m v².
      if(this.lie==='Fairway'&&v.lengthSq()<.19){
        const hole=this.day.divot?.(p.x,p.z)
        if(hole&&.7*v.lengthSq()<GRAVITY*hole.drop)friction*=7
      }
    }
    v.addScaledVector(slope, dt*5/7)
    if(this.rim){
      // Grass drag slows the centre before the rim has gripped, even
      // when the slide carries a ball across a change of cut.
      const grass=longGrass(this.lie)||this.lie==='Fairway'||
        this.lie==='Green'&&this.film.greenContact||this.day&&mown(this.lie)
      const grip=border?surfaces.Fairway[2]*(1-border.light)+border.traction*border.light:surfaces[this.lie][2]
      this.grip(n,grip*(grass?1:.44)*GRAVITY*dt)
      if(!grass)return
    }
    const speed=v.length()
    if(this.rim&&this.lie==='Green'){
      // The centre can stop while the ball is still spinning. Keep
      // resolving slip through the reversal until the turf grips.
      // Ease turf drag to zero below 0.52 m/s to let spin pull it back.
      v.multiplyScalar(Math.max(0,1-(friction/Math.max(.52,speed)+.013*speed)*dt))
      return
    }
    // On a steep shelf, gravity can exceed rolling resistance. A ball
    // coming uphill can reverse at the crest instead of freezing there.
    const steep=slope.lengthSq()*(25/49)>friction*friction
    if (speed <= friction*dt && steep){
      v.copy(slope).multiplyScalar(dt*5/7)
      v.setLength(Math.max(0,v.length()-friction*dt))
    }else if (speed <= friction*dt + .007 && !steep) v.set(0,0,0)
    else v.multiplyScalar(1-(friction + .013*speed*speed)*dt/speed)
  }

  sink() {
    this.phase='sink'
    this.sinkTime=this.time
    const pin=this.course.pin
    this.cupUp=this.lip?.up??this.course.normal(pin.x,pin.z,this.normal)
    this.lip=null
    this.event('cup',this.velocity.length())
  }

  // A captured ball can still roll down and around the cut edge. Keep
  // the incoming speed through the unsupported part of the opening.
  drop() {
    const p=this.position,v=this.velocity,pin=this.course.pin,up=this.cupUp
    const x=p.x-pin.x,z=p.z-pin.z,start=Math.max(1e-9,Math.hypot(x,z))
    const inward=-(x*v.x+z*v.z)/start
    const side=(x*v.z-z*v.x)/start
    freeFall(p,v,DT)
    const dx=p.x-pin.x,dz=p.z-pin.z,r=Math.hypot(dx,dz)
    const height=p.y-pin.y+(dx*up.x+dz*up.z)/up.y
    // Keep a captured dribbler at least a micron inside the edge so
    // rounding cannot leave its centre balanced exactly above the rim.
    const gap=Math.max(.000001,CUP-r)
    const d=Math.hypot(gap,Math.max(0,height))
    if(d<RADIUS){
      const nx=dx/r,nz=dz/r
      if(height>0){
        // Project back onto the rim and transport the tangent speed
        // around it. As on the green, rotation takes 2/7 of gravity's work.
        const sin=gap/d,cos=height/d
        const down=-v.dot(up)/up.y-GRAVITY*DT*2/7
        const roll=Math.max(0,inward*cos+down*sin)
        p.x=pin.x+nx*(CUP-RADIUS*sin)
        p.z=pin.z+nz*(CUP-RADIUS*sin)
        p.y=pin.y+RADIUS*cos-((p.x-pin.x)*up.x+(p.z-pin.z)*up.z)/up.y
        v.x=-nx*cos*roll-nz*side
        v.z=-nz*cos*roll+nx*side
        v.y=-sin*roll-(v.x*up.x+v.z*up.z)/up.y
      }else{
        // Below the rim the liner absorbs most of the outward speed.
        const out=Math.max(0,nx*v.x+nz*v.z)
        p.x=pin.x+nx*(CUP-RADIUS)
        p.z=pin.z+nz*(CUP-RADIUS)
        v.x-=nx*1.25*out
        v.z-=nz*1.25*out
      }
    }
    // Preserve the quarter-second scoring beat. A ball barely tipping
    // over the edge must still disappear fully before the result.
    if(this.time-this.sinkTime>=.25 && height<=-RADIUS)this.phase='holed'
    const floor=pin.y+RADIUS-.126
    if(p.y<=floor || this.done){
      p.y=Math.max(p.y,floor)
      v.set(0,0,0)
      this.spin=0
    }
  }

  checkCup(dt=DT) {
    const v=this.velocity,p=this.position,pin=this.course.pin
    const dx=p.x-pin.x,dz=p.z-pin.z,r=Math.hypot(dx,dz)
    const speed=v.length()
    if (this.cupEnabled && r < CUP + speed*dt) {
      // Trace the last rolling segment back to its first crossing. A
      // grazing putt can enter and exit entirely within one tick.
      const speed2=v.x*v.x+v.z*v.z
      const along=dx*v.x+dz*v.z
      const cross=dx*v.z-dz*v.x
      const disc=CUP*CUP*speed2-cross*cross
      if (r<CUP || (disc>0 && along>0 && along<speed2*dt)) {
        // A shallow graze can cross the opening without a lip strike.
        this.crossedCup=true
        const offset=speed2 ? Math.abs(cross)/(CUP*Math.sqrt(speed2)) : 0
        if(this.stick&&speed2&&offset*CUP<STICK+RADIUS){
          // The staff stands in the middle of the hole. A chip that would
          // have raced across gives up its pace against it and drops.
          const square=1-(offset*CUP/(STICK+RADIUS))**2
          const after=speed*Math.sqrt(1-square*(1-.34*.34))
          this.stick=false
          this.event('stick',speed*Math.sqrt(square))
          const back=v.clone().multiplyScalar(-after/speed*Math.sign(square-.2||1))
          if(after<1.5){
            v.copy(back)
            this.sink()
            return
          }
          v.copy(back)
          this.rim=null
          return
        }
        // The calibrated capture speed scales with the available chord.
        // When the centre only clears the edge by half a ball radius or
        // less, taper the energy allowance and resolve marginal lip-outs.
        const clearance=clamp((1-offset)*2*CUP/RADIUS)
        if (speed < 1.66*Math.sqrt(Math.max(0,1-offset*offset)*clearance)) {
          this.sink()
          return
        }
        const elapsed=speed2 ? clamp((along+Math.sqrt(Math.max(0,disc)))/speed2,0,dt) : 0
        const up=this.course.normal(pin.x,pin.z,new Vector3())
        p.addScaledVector(v,-elapsed)
        p.y=pin.y+RADIUS-((p.x-pin.x)*up.x+(p.z-pin.z)*up.z)/up.y
        // Carry the angular velocity times radius. A rolling ball has a
        // stationary contact point. A checking wedge can still be slipping.
        const rotation=this.rim ? this.rim.cross(up) : up.clone().cross(v)
        this.rim=null
        this.lip={up,rotation,struck:false,resolved:false}
        this.crossCup(elapsed)
        return
      }
    }
    if(!this.rim)this.spin=speed/RADIUS
    if (speed===0&&!(this.rim&&this.lie==='Green')) {
      this.rim=null
      this.spin=0
      this.phase='rest'
      this.event('rest')
    }
  }

  crossCup(dt) {
    const p=this.position,v=this.velocity,c=this.course,n=this.normal
    const {up,rotation}=this.lip
    let left=dt
    while(left>1e-10){
      const h=Math.min(left,DT/8)
      freeFall(p,v,h)
      left-=h
      const dx=p.x-c.pin.x,dz=p.z-c.pin.z,r=Math.hypot(dx,dz)
      // The cup follows the local plane of the green. The nearest rim
      // point lies along the radius, one ball radius from the centre at
      // contact. Gravity carries fast entries across the unsupported span.
      const slope=(dx*up.x+dz*up.z)/up.y
      const height=RADIUS+(p.y-c.pin.y+slope-RADIUS)*up.y
      if(height<=0 || (r<CUP && v.lengthSq()<.007**2)){
        this.sink()
        return
      }
      const gap=Math.max(0,CUP-r)
      const d=Math.hypot(gap,height)
      // Resolve fast contacts at the actual instant of impact. Project
      // only the few microns of overlap from sustained rolling contact.
      if(!this.lip.resolved && d<RADIUS-.000003){
        this.lip.resolved=true
        const back=lipContactTime(dx,dz,height,v,up,h)
        freeFall(p,v,-back)
        left+=back
        const x=p.x-c.pin.x,z=p.z-c.pin.z
        const slope=(x*up.x+z*up.z)/up.y
        const y=RADIUS+(p.y-c.pin.y+slope-RADIUS)*up.y
        n.set(x,-slope,z).setLength(Math.min(0,Math.hypot(x,z)-CUP)).addScaledVector(up,y)
      }else if(r>=CUP) {
        const lift=Math.max(0,height-RADIUS)
        p.y=c.height(p.x,p.z)+RADIUS+lift
        if(lift>.0001 || v.dot(up)>.05){
          this.phase='flight'
          freeFall(p,v,left)
        }else{
          this.lip=null
          v.addScaledVector(up,-v.dot(up))
          v.lerp(rotation.cross(up),2/7)
          p.addScaledVector(v,left)
          p.y=c.height(p.x,p.z)+RADIUS
        }
        return
      }else if(d<RADIUS)n.set(dx,-slope,dz).setLength(-gap).addScaledVector(up,height)
      else continue
      const radius=n.length()
      n.multiplyScalar(1/radius)
      p.addScaledVector(n,RADIUS-radius)
      // The cut turf yields on impact. Cancel inward normal velocity and
      // apply a friction-limited impulse at the contact point (I=2mr²/5).
      const impact=-v.dot(n)
      if(impact<=0)continue
      v.addScaledVector(n,impact)
      const friction=this.tmp.crossVectors(rotation,n).sub(v).multiplyScalar(2/7)
      friction.clampLength(0,surfaces.Green[2]*impact)
      v.add(friction)
      rotation.addScaledVector(friction.cross(n),2.5)
      if(impact<.05){
        // When supported, rolling grass contact still dissipates energy.
        const drag=this.film.greenResistance??surfaces.Green[1]
        const scale=Math.max(0,1-drag*h/Math.max(.001,v.length()))
        v.multiplyScalar(scale)
        rotation.multiplyScalar(scale)
      }
      if(!this.lip.struck && (impact>.05 || RADIUS-height>.0005)){
        this.event('lip',impact)
        this.lip.struck=true
      }
    }
  }
}

export function simulate(origin, shot, course, options) {
  const ball = new BallFlight(origin, shot, course, options)
  while (!ball.done) ball.step()
  return ball
}
