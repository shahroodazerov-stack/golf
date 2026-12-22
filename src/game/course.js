import { Vector3 } from 'three'
import { firstTeeGrade, teeMargin } from './first-tee.js'
import { firstGreen, firstApproach, firstSand, firstLip, firstCut } from './first-green.js'
import { YARD, RADIUS, smooth, clamp } from './physics.js'

// The pin yardages are the HUD readings, which differ from the signs on the tees.
// The plan is in local metres, looking down -Z from each tee. Fairway bunkers
// use station and offset from the mowing line. Greenside traps are relative to pin.
const holes = [
  // par, yards, dogleg, rise, green radii, sun bearing, starting club, coastal side
  [4,357,  66, -2, 11,16, -117,1,0],
  [5,508, -34, -8, 12,17, -141,0,0],
  [4,385,-101,  4, 11,13,   96,2,0],
  [4,345,  25, -3, 10,14, -150,0,1],
  [3,203,   0, -7,  9,15,  148,5,1],
  [5,527,  53, 16, 10,15,   78,0,1],
  [3,112,   0,-13, 10,14,  105,12,2],
  [4,413,  76, -4, 10,13, -130,1,1],
  [4,488,  21,-19.8, 11,14, -169,0,1],
  [4,437, -27,-10.7, 10,16,  -96,0,1],
  [4,384,  20, 11, 10,14,   29,0,0],
  [3,205,   0, -4, 15,11,   -9,5,0],
  [4,439,  32,  5, 10,16,    3,0,0],
  [5,529, 142, 11.27, 13,14,   -9,1,0],
  [4,398.54, -10, -6, 11,15,   -6,0,0],
  [4,393,  42, -14.47, 10,14,   71,1,0],
  [3,172,   0, -3, 20,11,  102,8,2],
  [5,502,-114, .51, 12,16, -12,0,-1],
]

const drives = [
  [[230,-18.47,8.8,9],[271,-21.81,3.73,6.04]],
  [[220,18,8,8],[246,19,6,7],[268,-38,8,7],[325,20,5,12]],
  [],
  [[164,-9,9,6],[185,18,5,14],[222,-17,9,7]],
  [],
  [],
  [],
  [],
  [],
  [[263,-22,5,11],[268,-19,4,6],[278,-19,5,6]],
  [],
  [],
  [],
  [[220,-24,4.2,5.9],[243,14.19,4.12,2.7],[247.9,19.31,1.48,1.18],[251,26.41,3.17,2.25],[256.43,31.12,4.21,4.29],[281,38.91,4.72,7.66]],
  [[249,-20,4.6,8],[261,-21,4.16,5.2],[264,-11,3.45,7.45],[274,-20,4.2,4.1],[284,-17,4.6,5.22],[291,-17,3.8,4.8],[324,19.5,4.78,6.3]],
  [],
  [],
  [[222,21,6,9],[265,23,7,6],[334,-21,4,19],[352,-23,5,21],[370,-23,4,21],[396,-22,5,18]]
]
const traps = [
  [],
  [],
  [[-15,-8,6,10],[15,6,5,9],[-5,17,10,4]],
  [],
  [],
  [[17,2,5,12],[-2,19,10,5]],
  [],
  [[-15,-6,6,8],[15,-4,5,8],[9,14,6,5],[-9,14,6,4]],
  [[-8.2,-24.3,5.87,4.86]],
  [[-13,-4,4,8],[-9,11,7,3],[.8,11,6,3],[8,8,4,5],[10,3,3,5]],
  [],
  [],
  [],
  [],
  [],
  [],
  [],
  []
]

// Local metres across and along the first approach, with the pin at zero.
// Each pair of stations defines a tapered section of the sand trap.
const sections=groups=>groups.flatMap(points=>points.slice(1).map(([x,z,r],i)=>{
  const [a,b,r0]=points[i]
  return [a,b,r0,x-a,z-b,r-r0,1/((x-a)**2+(z-b)**2)]
}))

// The three scalloped traps on the far side of the second fairway.
// Coordinates are in metres from the tee, inferred from the reverse pan.
const secondBank=sections([
  [[-9.8,259.3,1.3],[-8.4,257.8,1.8],[-5.8,259.8,1.1]],
  [[-4.7,268.7,1.27],[-6.9,269.8,1.03],[-6.1,270.7,.93],[-3.2,270.3,.79]],
  [[-3,280.6,1.2],[-6.7,281.9,1.72],[-7.63,283.4,1.43],[-6.44,288.65,1.29],[-4.17,291.38,2.36],[-1.6,294.4,1.79]],
  [[-1.14,284.08,.77],[-4.8,283.14,1.25],[-6.55,282.74,1.55]],
  [[-2.2,290.48,1.32],[-5.38,289.55,1.4]]
])

// Hole six. Metres across and along the drive. The hillside has two
// rows of sand separated by thin tongues of grass. The low camera
// shows their edges between the first bounce and the second.
const sixthBank=sections([
  [[-4.58,246.22,1.16],[-2.7,249.24,2.04],[-0.61,255.89,2.38],[-0.42,262.18,2.89]],
  [[-4.77,261.23,1.04],[-1.28,260.7,1.69]],
  [[-0.39,270.23,0.56],[0.46,272.26,1.15],[0.17,274.93,2.16],[3.38,278.04,1.04]],
  [[6.33,273.69,0.29],[7.63,277.04,0.84],[8.75,280.56,1.4],[9.84,282.68,0.61]],
  [[1.18,274.41,2.28],[5.45,277.35,2.23]],
  [[1.92,282.15,0.29],[2.83,283.93,0.41],[0.42,285.67,0.54],[2.59,286.02,0.35]],
  [[7.86,285.59,0.32],[8.84,286.93,1.21],[10.81,288.31,0.29],[11.24,293.34,0.45],[11.51,296.11,0.45]],
  [[7.16,289.48,1.0],[9.93,287.56,0.96]],
  [[7.4,294.34,0.94],[9.09,294.65,0.29],[9.57,296.22,0.37],[9.58,300.62,0.71],[11.56,298.92,0.29]]
])

// The sand beside the sixth green narrows towards both ends.
// Surveyed from the iron landing and side view of the chip.
const sixthGreenSand=sections([
  [[-12.07,-14.81,.76],[-12.98,-11.5,1.74],[-12.67,-6.4,1.86],
    [-11.38,-2.72,1.79],[-10.38,-.62,1.08],[-9.84,.68,.59]]
])

// Survey the three eleventh greenside bunkers from the scout and
// reverse views. Positive V runs uphill, past the cup.
const eleventhTraps=sections([
  [[-15.5,1.2,2.37],[-12.38,3.36,2.25],[-8.74,6.44,2.39],[-7.65,7.74,1.84]],
  [[-.45,8.87,2.6],[1.9,8.13,2.53],[4.05,7.26,2.1]],
  [[6.88,-3.85,2.33],[8.45,-6.75,2.83],[7.83,-10.02,3.1],[7.45,-12.21,3.47],
   [4.92,-14.65,3.47],[1.32,-14.26,4.43],[-1.26,-13.82,3.88]]
])

const fifteenthTraps=sections([
  [[-11.2,-20,3.25],[-11.56,-17.52,4.1],[-10.3,-13.6,3.4],[-12.24,-10.8,3.1],[-13.65,-7.3,2.1]],
  [[11.8,-4.9,2.61],[10.65,-3.42,2.98],[9.48,-.47,2.67],[7.9,.64,2.31],[6.76,.83,1.55]]
])

// The finishing hole bends left around the bay. Survey the last
// four bunkers in the approach direction, as seen from the six iron.
const eighteenthTraps=sections([
  [[-11.5,9,2.57],[-13.12,5.5,2.92],[-13.1,.8,3.1],[-12,-2.7,3.76],[-13.67,-7.65,2.61]],
  [[-12.4,-12.14,2.8],[-12.4,-17.99,3.05],[-13.6,-22.35,3.41]],
  [[10.1,9.33,2.41],[13.21,7.22,2.17],[16.1,7.7,2.69],[13.99,3.3,3.25],[14.45,.34,2.41]],
  [[14.17,-7.68,2.76],[14.31,-12.45,2.47],[15.07,-15.1,1.98]]
])

// Two separate fairway bunkers with a tongue of turf between them.
const sixteenthBank=sections([
  [[9.63,236.23,3.68],[10.72,238.9,4.47],[13.68,240.21,4.22],[16.24,240.44,4.16],[17.82,239.07,2.93]],
  [[27.18,229.12,3.54],[26.71,233.12,4.52],[31.5,233.37,3.17]]
])

const sixteenthTraps=sections([
  [[-14.2,-22,3.7],[-8,-21.1,4.5],[-4,-21.6,4.6],[.7,-22.5,4.2],[4.6,-21,3.48],[9,-20,4.1],[11,-16,3.7],[10,-11,2.4]],
  [[6.35,-31.63,2.86],[9.81,-31.17,3.57],[13.25,-28.6,3.87],[17.53,-28.1,3.15],[19,-25.1,2.6]],
  [[-11,-7.6,2.8],[-10,-6.5,3.2],[-10,-4,2.5]],
  [[-3.1,10.7,1.78],[.1,10.97,2.23],[3.4,12.3,2.45],[5.1,11,2.96],[7.14,12.54,1.62]]
])

// The two woods follow different bearings. Work in green coordinates
// for the diagonal bunkers and the shelf below the flag.
const fourteenthTraps=sections([
  [[-11.7,-20.1,3.3],[-11.8,-17.4,4.27],[-13.41,-15.73,4.8],[-14.8,-12.25,4.13],[-14.23,-9.11,3.51]],
  [[10.3,-6.1,2.45],[12.26,-3.31,3.21],[12.17,.38,2.71],[10.78,4.1,2.53],[11.78,6.22,2.26]]
])

// Three separate lips follow the right bank. Across the fairway
// the long narrow bunker turns with the gallery. Local x, station,
// half-width, half-length and lateral drift per metre.
const thirteenthBank=[
  [41.63,300.89,8.34,8.66,.045],[45.64,284.21,4.37,6.17,-.099],
  [42.87,269.04,6.27,5.51,.192],[-13.17,276.12,4.49,35.36,.161]
]
const thirteenthTraps=sections([
  [[-15.11,-4.13,3.38],[-14.12,-1.78,3.96],[-14.48,1.19,3.6],
   [-13.61,4.13,3.7],[-11.82,6.23,2.75],[-11.36,-4.95,2.83],[-9.96,-6.85,3.22]],
  [[12.72,4.12,3.32],[12.18,.72,2.53],[11.96,-1.13,2.68],[10.81,-3.26,3.15]]
])

const twelfthTraps=sections([
  [[-10.2,-9.86,2.59],[-8.22,-12.22,3.32],[-5.12,-13.53,3.75],
   [-1.44,-13.66,3.95],[2.55,-13.19,3.25],[4.04,-14.7,2.86]],
  [[8.7,12.62,1.78],[10.19,12.54,1.82],[11.39,11.65,1.61]],
  [[14.14,6.97,2.31],[16.2,2.15,2.52],[17.94,.11,1.95]]
])

const secondTraps=sections([
  [[-8,10,3.3],[-8,6,2.36],[-9.9,2.9,3.09],[-10.8,-2,3.3],
   [-9.8,-4.2,3.3],[-12.36,-7.1,3.85],[-16.2,-10.2,4.2],
   [-11.1,-10.7,3.26],[-7,-11.75,3.06],[-6.6,-15.7,2.5]],
  [[9.8,6.2,3.52],[11.9,3.9,3.28],[9.74,1.6,3.4],[10.59,-2.1,4.1],[12.67,-6.2,3.8]],
  [[6.75,-12.38,2.1],[9.37,-14.62,2.33],[13.55,-16.7,2.9]]
])

// Sections in metres traced from the ninth tee survey. The near trap
// wraps around a grassy nose. Two separate ones guard the way in.
const ninthBank=sections([
  [[-14.4,224.3,3.29],[-9.24,225.6,3.46]],
  [[-14.4,224.3,3.29],[-16.7,230.4,4.15],[-14.83,234.4,4.76],[-11.16,236.63,4.81],[-8.41,238.5,3.75]],
  [[-12.6,357.5,2.76],[-9.2,357.8,2.61],[-7.6,361.1,3.06]],
  [[-9.2,357.8,2.37],[-3.6,356.4,1.87],[.62,356.4,3.1],[4.2,355.4,2.31],[7.5,353.9,2.74]],
  [[-4.1,370.3,3.06],[-2.5,369.3,3.13],[.8,368.3,2.18],[4.5,367.3,3.4],[6.9,364.5,2.82]]
])

// From the third survey, in world metres. The kidney-shaped trap
// guards the inside corner. The others wrap around the outside bank.
const thirdBank=sections([
  [[-23.55,205.29,2.98],[-21.6,202.7,3.23],[-19.47,202.01,3.23],[-16.8,204,3.29],[-15.92,206.17,3.27]],
  [[-47.68,289.6,3.48],[-42.64,286.12,3.19],[-38.56,283.6,4.27],[-36.28,279.76,2.62],
   [-31.84,272.8,2.04],[-28.12,271.36,3.19],[-26.2,268.36,2.38]],
  [[-27.4,278.8,2.78],[-27.16,275.32,2.33],[-28.12,271.36,3.19]],
  [[-19.84,275.8,3.12],[-16.48,272.08,4.63],[-13.36,266.32,5.16],[-15.4,260.2,4.41]],
  [[-13.36,266.32,4.12],[-9.4,268.96,2.33]],
  [[-3.88,256.24,2.16],[1.32,255.42,3.21],[4.28,255.4,5.85],[10.16,253.72,3.77],[12.8,253.24,1.89]],
  [[2.6,264.76,2.21],[2.96,261.16,3.36],[4.28,255.4,5.85],[7.16,250.6,3]]
])

// Shoreline bunkers traced from the fourth scout. These stations are
// absolute metres along the landing area. The beach starts beyond the lip.
const fourthTraps=sections([
  [[-13,242,4.2],[-8,247,4.7],[-3,251,4.1]],
  [[-11.8,258,2.8],[-7.9,261,3.3]],
  [[-5.9,269,3.6],[-4,273,2.1],[-2.7,277,3.47]],
  [[3.1,288,4.32],[7.7,289,4.6],[4.1,295.7,3.8],[8,300,2.5],[10.8,303.4,3.21],[8.7,306.3,3.86],[6.54,308.7,3.38]],
  [[32.8,266,3.9],[31.4,273.3,3.4],[30.1,280.4,3.1],[30.7,285.4,3.8],[31.1,291.5,2.7]],
  [[32.8,299,2.64],[34.2,303.7,2.5],[36,309.2,1.83]],
  [[18.6,324.7,1.47],[23.5,324.4,2.25],[31.4,322.2,1.63],[37.3,321,1.94]]
])

const fifthTraps=sections([
  [[-14.5,5.1,1.76],[-11.3,4.66,2.12],[-11.7,2.43,1.69],[-10.2,1.4,2.19],[-8.75,.73,1.61]],
  [[4.25,-4.14,1.16],[5.73,-3.02,1.49]],
  [[7.53,2.97,1.33],[7.71,4.73,1.42],[8.57,6.8,1.29]],
  [[3.57,20.86,2.58],[2.47,23.33,2.1],[1.72,25.8,3.1],[3.21,27.53,2.14]]
])

// The short downhill seventh. Coordinates run back toward the tee,
// relative to the pin on the seaward edge of the putting surface.
const seventhTraps=sections([
  [[-16.1,5.8,2.33],[-14.35,5.19,2.31],[-14.6,9,3.37],[-13.8,12,1.96],[-14.45,14.1,1.23]],
  [[-11.4,-4.44,1.1],[-8.44,-5.12,1.58]],
  [[-5.64,-3.25,1.14],[-4.05,-4.34,1.37]],
  [[1,-3.26,1.13],[3.87,-1.32,1.39],[5,1.51,.86]],
  [[5.56,5.19,.89],[5.99,7.65,1.28],[5.18,8.95,.77]],
  [[5.89,12.43,2.19],[6.75,15.28,2.54],[7.12,19.5,2.68]]
])

// The two lobes of the seventeenth and the sprawling front-left sand
// complex are visible in both the crane shot and the scout from the tee.
const peninsulaGreen=sections([
  [[-19.63,-6.44,3.66],[-15.7,-6.32,5.12],[-11.3,-5.12,4.36],
    [-5.11,-1.3,4.39],[-1,1.59,5.09],[-.22,5.56,5.55]]
])
const peninsulaSand=sections([
  [[-26.38,-10.26,1.47],[-20.76,-14.06,1.12]],
  [[-15.66,-14.88,1.76],[-13.6,-13.71,1.45],[-9.57,-12.67,1.39]],
  [[-8.1,-9.06,1.43],[-8.12,-7.21,1.3]],
  [[-5.65,-5.92,1.24],[-4.62,-6.96,1.05]],
  [[1.18,-5.56,1.61],[4.09,-4.18,1.44],[6.64,-3.2,1.15]],
  [[7.51,.18,1.51],[8.62,3.53,1.97]],
  [[-26,-4.65,1.4],[-25.7,.12,1.46],[-24.7,3.15,2.65],[-22,6.1,3.61],
   [-18.33,6.46,3.7],[-14.87,4.94,3.5],[-11.63,6.05,2.33],[-9.91,9.53,2.2],[-7.33,14.31,2.81]],
  [[-21.6,7.72,3.43],[-20.57,12.57,1.66],[-19.27,16.05,2.41]],
  [[-17.38,8.83,1.94],[-14.63,15.3,1.2]],
  [[-10,6.51,1.43],[-8.49,5.02,.58]],
  [[-14.22,7.28,2.5],[-11.02,12.87,1.11]]
])

// Trunk position, height and crown width of the pine at the final dogleg.
export const closingPine=Object.freeze([16.82,236.2,13.61,11.43])

// Local green coordinates are measured from the downhill putt and the
// tower. Register that survey to the course using the 6 iron's approach.
export const GREEN_TURN=1
const ca=Math.cos(GREEN_TURN),sa=Math.sin(GREEN_TURN)
export const secondPoint=(u,v)=>[ca*u+sa*v,ca*v-sa*u]

function contourSand(traps,x,z,texture=.16){
  let best=50
  for(const [a,b,r,dx,dz,dr,inv] of traps){
    const t=clamp(((x-a)*dx+(z-b)*dz)*inv)
    const dist=Math.hypot(x-a-t*dx,z-b-t*dz)-r-t*dr
    const blend=Math.max(.72-Math.abs(dist-best),0)
    best=Math.min(dist,best)-blend*blend/2.88
  }
  return best+texture*Math.sin(x*1.62)*Math.cos(z*1.1)
}

export const scorecard = holes.map(([par,yards],i)=>({number:i+1,par,yards}))

export function random(seed) {
  return () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Left and right crossfalls on the two doglegs. Roll the shoulders
// into the existing grade before the traps and after the second shot.
function fairwayBank(x,d,offset,grade,incoming,outgoing,lip){
  if(d< -55||d>16||Math.abs(x)>32)return 0
  const blend=smooth(-55,-34,d)*smooth(16,6,d)*smooth(32,17,Math.abs(x))
  const cross=incoming+(outgoing-incoming)*smooth(-25,-9,d)
  const shoulder=1-smooth(0,12,Math.abs(d+12))
  return blend*(offset*smooth(-7,-29,d)+grade*d+cross*x+lip*shoulder)
}

// The two long woods on fourteen leave different marks on the
// lower fairway and the uphill shelf. Interpolate across the climb
// for any ball coming to ground between the two landing areas.
function climbingFairway(){
  const lower={
    floor:.387497780543258,restitution:.943884679816503,knee:3.72,support:1.86055472314854,
    mark:.0410562335038309,scuff:.0465032862849738,friction:1.2262091825286
  }
  const upper={
    floor:.385676707988368,restitution:.850748349645104,knee:3.72,support:1.4556797982385,
    mark:.0514391225189774,scuff:0.0110000857349363,friction:1.40377331805929
  }
  const climb=d=>smooth(275,410,d)
  const resistance=(x,d)=>lower.friction+climb(d)*(upper.friction-lower.friction)
  return {
    resistance,
    at(x,d){
      const t=climb(d)
      if(!t)return lower
      if(t===1)return upper
      const mix=key=>lower[key]+t*(upper[key]-lower[key])
      return {floor:mix('floor'),restitution:mix('restitution'),knee:lower.knee,
        support:mix('support'),mark:mix('mark'),scuff:mix('scuff')}
    }
  }
}

const slope=new Vector3()

// Metres before the pin over which the end of the fairway is rounded off.
const APRON=17

export class Course {
  constructor(number = 1) {
    this.number = number
    const [par,yards,turn,rise,rx,rz,bearing,club,coast] = holes[number-1]
    Object.assign(this,{par,yards,turn,rise,rx,rz,club,coast})
    // At fifteen the rounded 399 yard display precedes a 342 yard
    // drive and a remaining 56 yards to the flag.
    this.length = Math.sqrt((yards*YARD)**2-turn**2)
    this.sun = new Vector3(Math.sin(bearing*Math.PI/180),.328,-Math.cos(bearing*Math.PI/180)).normalize()
    // The inland eleventh and fourteenth have distant ocean views.
    // Keep the water plane below both tees, even on the reverse view.
    this.sea = [0,0,0,-14,-20,-17,-20,-24,-31,-18,-10,0,0,-8,0,-23,-10,-5][number-1]
    this.bunkers = [
      ...drives[number-1].map(([d,x,w,l])=>[this.center(d)+x,d,w,l]),
      ...traps[number-1].map(([x,d,w,l])=>[turn+x,this.length+d,w,l]),
    ]
    this.pin = new Vector3(turn,this.height(turn,-this.length),-this.length)
    // Scenery stands about the filmed hole, wherever today's is cut.
    this.datum = this.pin
    this.wild = false
    this.tee = new Vector3(0,this.height(0,0)+RADIUS+.033,0)
    this.wind = new Vector3(.58*Math.cos(number*4),0,1.3*Math.sin(number*2))
    if (number===1){
      this.wind.set(.1,0,-.09)
      // Three wood just right of the first trap. The shorter arcs
      // imply a tackier landing than on the exposed eighth shelf.
      this.fairwayContact={
        restitution:.870515147,floor:.411154276,knee:3.12739069,support:1.37132677,
        mark:.08041401885,scuff:.05792267055,
        resistance:(x,d)=>1.15+.161505775*smooth(299,249,d)
      }
    }
    if (number===2){
      // The descending drive meets a low shoulder and releases
      // across the slope. Fit the spring and drag from the tracer,
      // yardage display and the end of the uphill roll.
      this.fairwayContact={
        floor:0.3796347290,restitution:0.9270880174,knee:4.3010730089,
        mark:0.034509763720,scuff:0.0090010108244,support:1.626823649,
        resistance:(x,d)=>1.42048363097618-0.090020598*smooth(277,291,d)
      }
    }
    if(number===3){
      // The high three iron rolls around the left shoulder.
      this.fairwayContact={
        floor:.368119829081,restitution:.927110829294,knee:4.10666278794,
        mark:.0412613545148,scuff:.0276866102403,friction:1.80898093907,support:1.95902833404
      }
    }
    if(number===4){
      // A shallow driver into the coastal upslope.
      this.wind.set(-.55,0,.42)
      this.fairwayContact={
        floor:.330586455104,restitution:.96980606788,knee:4.16168119895,
        mark:.0304007713197,scuff:.0450880376638,friction:1.39190558272,support:1.92
      }
    }
    if (number===5) this.wind.z=.71
    if (number===6){
      this.wind.set(.12,0,-.47)
      // Inferred from the contact intervals on the approach and
      // the side view of the chip. Knee in m/s, losses in s/m.
      this.greenResistance=.66328177
      this.greenContact={
        restitution:.63844127,floor:.33987990,knee:2.05182856,
        scuff:.0703913183272896,mark:-.0211358450755568
      }
      // The long, springy release is visible between the two
      // left-hand bunkers. Speeds and rolling losses are in SI units.
      this.fairwayContact={
        restitution:0.9286510,floor:0.3679035,knee:5.0826168,support:2.35,
        mark:.03571189816,scuff:0.0648568929794503,friction:2.12058971558393
      }
    }
    if (number===7){
      this.wind.set(.04,0,1.29)
      this.sun.set(.625,.189,.76).normalize()
    }
    if (number===8){
      this.sun.set(-.88,.167,.34).normalize()
      this.wind.set(.01,0,-.32)
      // The ledge above the inlet returns a similar first skip to
      // the sixth bank. Its lower hops die away at a smaller speed.
      this.fairwayContact={
        restitution:0.944870825,floor:0.473701620,knee:2.803341303,support:1.70924745,
        mark:0.0495578155322,scuff:0.0427683334,
        // The dry strip on the exposed shelf rolls faster.
        resistance:(x,d)=>1.7181014813-1.116*smooth(225,228,d)*smooth(280,253,d)
      }
    }
    if (number===9){
      this.wind.set(-.07,0,-.97)
      // The low pitching wedge takes four shorter hops toward
      // the cup. The turf supports the ball on the final landing.
      this.greenContact={
        restitution:.70376757347939,floor:.24239505255451,knee:2.9928311573177,
        scuff:.0091522483587959,mark:.057146082262851,support:.65,recovery:.98,collar:.29
      }
      // Short grass on the dry right bank carries a succession of
      // low skips. The shallow hollow and the verge absorb them.
      const bank=(x,d)=>smooth(9,25,x)*smooth(247,263,d)*smooth(329,314,d)
      this.fairwayContact={
        restitution:0.9781912536,floor:0.2738318338,knee:5.995836692,exponent:4,support:1.04,
        mark:0.0197221347829,scuff:0.0583907327585,scuffStart:2.1,scuffEnd:10.92092593,
        verge:.54,
        recovery:(x,d)=>{
          const hollow=(d-294.400741446)/2.250288566
          return 1-.2846697907*Math.exp(-(hollow**4))-.16*(1-bank(x,d))
        },
        resistance:(x,d)=>1.15+.55*smooth(250,266,d)*smooth(309,293,d)+(0.965881373341-1.15)*bank(x,d)
      }
      this.sun.set(.19,.148,.975).normalize()
    }
    if (number===10){
      this.wind.set(-.09,0,-1.71)
      this.fairwayContact={
        floor:.49579741034616,restitution:.98699981898982,knee:4.6021600817821,exponent:4,
        mark:.05981187281857,scuff:.049599589515735,scuffEnd:8,support:2.3186317178734,
        friction:1.5310286684356
      }
      this.sun.set(.63,.196,.756).normalize()
    }
    if (number===11){
      this.wind.set(.07,0,1.37)
      this.fairwayContact={
        floor:.53103026881523,restitution:.89417204418845,knee:3.3773030398959,exponent:4,
        mark:.040067077126467,scuff:.009,support:2.1019406229749,friction:1.342981381169
      }
      this.sun.set(-.92,.211,-.287).normalize()
    }
    if (number===12){
      this.wind.set(-.037,0,-.38)
      this.sun.set(.222,.146,-1).normalize()
    }
    if(number===16){
      this.sun.set(.92,.224,-.394).normalize()
      this.wind.set(.1,0,-1.30)
      // A running wood checks on the shelf, then skips down the bank.
      // Extra rolling drag on the steep face keeps a slow shot from
      // coasting indefinitely. The bunker collar and foot yield more.
      this.fairwayContact={
        floor:.44950947400601,restitution:.97185291493944,knee:4.3304184831864,exponent:4.3749601736979,
        mark:.033739029219915,scuff:.068961857148539,support:2.6728882666572,
        verge:.6,
        resistance:(x,d)=>1.5874741945211+.39*smooth(269,280,d)*smooth(292.7,289,d),
        recovery:(x,d)=>{
          const sand=this.sand(x,d)
          const foot=1-.044492580609292*smooth(288.96730549503,294.96730549503,d)
          return foot*(.3+.7*smooth(0,1.4,sand))
        }
      }
    }
    if(number===15){
      this.sun.set(-.094,.149,-1).normalize()
      this.wind.set(0,0,-1.25)
      this.fairwayContact={
        floor:.32626619390212,restitution:.950898025668293,knee:4.72054882733362,exponent:3,
        mark:.032862786893334,scuff:.063593900731576,support:1.84,friction:1.37789746423162
      }
    }
    if(number===14){
      this.fairwayContact=climbingFairway()
      this.wind.set(.15,0,-.48)
      this.sun.set(-.273,.151,-1).normalize()
    }
    if (number===13){
      this.wind.set(.047,0,-.37)
      this.fairwayContact={
        floor:.299363114473789,restitution:.876607206888767,knee:5.52592094270708,exponent:3.66592087544721,
        mark:.0346577821019491,scuff:.0348521752550047,support:1.90118837469456,friction:1.25016389330554
      }
      this.sun.set(.048,.145,-1).normalize()
    }
    if (number===18){
      this.greenResistance=.383
      this.wind.set(-.39,0,-1.29)
      this.fairwayContact={
        floor:.366715215724687,restitution:.947647328696354,knee:4.65391601127532,exponent:2.26238983815763,
        mark:.0382702440854617,scuff:.0319108071192974,support:2.08723679601849,friction:1.77598934827874
      }
      this.sun.set(-.205,.208,-.98).normalize()
    }
    if (number===17){
      this.wind.set(0.7195533791,0,-2.5742899940)
      // The long rebound, second skip and short final hop are all
      // visible on this green. Knee is in m/s and losses in s/m.
      this.greenResistance=0.54619729022
      this.greenContact={restitution:0.56441218930,floor:0.21788349305,knee:4.50784331550,
        scuff:0.09912647498,mark:-0.02459816188,absorbShortHops:true}
    }
  }

  center(d) {
    if(this.number===18){
      const turn=d-274
      return -.011*d-.641*(turn+Math.sqrt(turn*turn+400))*.5 + .58*smooth(398,this.length,d)
    }
    if(this.number===16)return -.019*d+8*smooth(189,269,d)+40.8*smooth(244,381,d)+5*smooth(328,360,d)
    if(this.number===15)return -.031*d+1.3*smooth(279,this.length,d)
    if(this.number===14){
      const corner=d-260.55
      const bend=(corner+Math.sqrt(corner*corner+92))*.5
      return -.121*d+1.023*bend-19.6*smooth(420,472,d)+9.18*smooth(446,this.length,d)
    }
    if(this.number===13)return .047*d+13.18*smooth(289,this.length,d)
    if(this.number===11)return -2.8*smooth(90,220,d)+22.8*smooth(223,this.length,d)
    if(this.number===10)return -30.4*smooth(65,288,d)+3.4*smooth(328,this.length,d)
    if(this.number===9)return 12*smooth(106,271,d)+1.5*smooth(270,298,d)+7.5*smooth(333,this.length,d)
    if(this.number===8)return this.turn*smooth(222,this.length,d)
    const bend = this.number===1 ? .64 : this.number===6 ? .16 : this.number===8 ? .50 : .47
    const t = Math.max(0,d/this.length-bend)/(1-bend)
    return this.turn * (Math.sqrt(t*t+.008)-.08944)/.9146
  }

  width(d) {
    if(this.number===18)return 6+14.7*smooth(53,169,d)-2.21*smooth(294,375,d)-8.44*smooth(394,437,d)
    if(this.number===16)return 6.3+13.6*smooth(52,144,d)-4*smooth(204,243,d)-8.04*smooth(259,308,d)-3*smooth(313,351,d)
    if(this.number===15)return 6.5+13*smooth(60,176,d)-4*smooth(241,283,d)-8*smooth(305,354,d)
    if(this.number===14)return 6.2+12.6*smooth(90,166,d)+9.5*smooth(213,265,d)-15.1*smooth(363,438,d)-5.4*smooth(441,462,d)
    if(this.number===13)return 6.6+11.52*smooth(70,155,d)-3.24*smooth(215,256,d)+2.64*smooth(272,302,d)-11*smooth(319,372,d)
    if(this.number===4){
      const land=smooth(56,146,d)
      return 6.41+(13.3+1.54*Math.sin(.079*d))*land-11*smooth(221,291,d)
    }
    if(this.number===11)return 6.5+14.4*smooth(54,163,d)-4*smooth(221,293,d)-11*smooth(294,343,d)
    if(this.number===10)return 6.1+14.1*smooth(63,193,d)-3.23*smooth(241,321,d)-9*smooth(319,337,d)
    if(this.number===9){
      // Let the bluff crest below the tee, fall to the first cut and rise again.
      const crown=10.6*smooth(135,234,d)*smooth(308.2,274,d)
      const shoulder=5.6*smooth(326,345,d)*smooth(425,373,d)
      return 6+13.6*smooth(44,138,d)-6.9*smooth(305,323,d)-7*smooth(341,423,d)+crown+shoulder
    }
    const landing = smooth(48,132,d)
    const approach = smooth(this.length-75,this.length-8,d)
    if(this.number===1){
      const neck=smooth(87,179,d)*(1-smooth(221,267,d))
      return (5.4+landing*(11+2.3*Math.sin(.047*d)+2.1*Math.cos(.055*d))-2.1*neck)*(1-.49*approach)
    }
    return (7 + landing*(12 + Math.sin(d*.071)*2 + Math.sin(d*.033)*2.2))*(1-.58*approach)
  }

  // Positive values are inland. The eighth has a ravine cutting into the bluff.
  // Eighth fairway grass line above the diagonal shore.
  shelfEdge(x){
    return 242.3-.63*x+6.41*smooth(11,38,x)+.27*Math.sin(.5*x)
  }

  shore(x,d) {
    if(this.number===16){
      // The inlet and the pier lie beyond the left boundary of play.
      const cove=x+105-53*smooth(299,440,d)+2.8*Math.cos(.074*d)
      const bay=416-d+.32*(x+56)+2.54*Math.cos(.135*x)
      return Math.max(Math.min(cove,bay),Math.min(99-Math.abs(x-this.center(d)),this.length+70-d))
    }
    if (!this.coast) return 999
    const t = d/this.length
    const offset = x-this.center(d)
    const ripple = Math.sin(d*.153)*1.8+Math.sin(d*.52)*.64+Math.sin(x*.37)*1.35
    if (this.number===17){
      const z=this.length-d
      const tip=12.1-Math.hypot(.87*(x+10),1.05*(z+23))
      const corner=5.1*smooth(-2,-19,z)+4.89*smooth(6,24,z)
      const side=x+32.34-corner+31*smooth(17,114,z)
      const back=z+18.12-.251*x+3.54*smooth(17,36,x)
      return Math.max(tip,Math.min(side,back))+.51*ripple
    }
    if(this.number===7){
      const back=this.length-d
      const left=x+23+41*smooth(7,75,back)
      const edge=9.42+.11*back+1.3*Math.cos(.21*back)-x-13*smooth(24,94,back)
      return Math.min(left,back+6.44-.36*x,edge)+.39*ripple
    }
    if (this.coast === 2) {
      return Math.min(this.length+26-d, 26+32*smooth(.96,.3,t)-Math.abs(offset)) + ripple
    }
    let edge = 29 + 45*smooth(.75,.16,t)+5*Math.sin(d*.047)
    if (this.number===6){
      const face=37-44*smooth(282,365,d)+44*smooth(371,430,d)
      const point=this.length+25-d-.22*offset
      return Math.min(face-offset,point)+ripple*.62
    }
    if (this.number===8) {
      // The fairway ends diagonally across the near shelf. Follow
      // the inlet inland to the bend below the hospitality terrace.
      const crest=this.shelfEdge(x)+.1*Math.cos(.14*d)
      const cape=smooth(48,83,x)
      const near=2+(2.53-2.26*cape)*(crest-d-27*cape+1.6*ripple*cape)
      const bend=4.86*Math.cos(.19*x+.17*Math.sin(.21*d))+.53*Math.sin(.42*x-.3*d)
      const far=2+.37*(d-300-.284*x+1.62*Math.cos(.094*x)+.29*ripple+bend)
      const head=1.03*(-x-6.15-.016*(d-276)**2)+.32*ripple
      const inlet=Math.max(near,far,head)
      const behind=d+23-.29*x+2.1*Math.sin(x*.23)
      const width=27+83*smooth(91,161,d)-39*smooth(215,304,d)
      const forward=(width+Math.min(22,this.center(d))-x+ripple+54*smooth(331,400,d))*(1-.82*smooth(51,107,x))
      return Math.min(behind,forward,inlet)
    }
    if(this.number===18){
      // A projecting tee and a diagonal breakwater leave open water
      // directly below the first half of the drive.
      const gap=10-16.93*smooth(6,22,d)+3.62*smooth(28,67,d)+21.38*smooth(59,177,d)
      const notch=9.97*smooth(103,199,d)*smooth(263,219,d)
      const bank=gap-notch+6.8*smooth(186,249,d)-4.53*smooth(245,269,d)
      const back=34-11*smooth(226,327,d)-5*smooth(397,440,d)
      const rocks=bank+(back-bank)*smooth(273,309,d)
      const beach=offset+rocks+.37*ripple
      const corner=.833*(x-this.turn)+.554*(d-this.length)+16.75+.168*ripple
      return beach+smooth(380,426,d)*(corner-beach)
    }
    if (this.number===9){
      const rim=35.63+41*smooth(303,73,d)-4*smooth(371,439,d)-9*smooth(440,472,d)+28*smooth(464,526,d)+12*smooth(513,555,d)+17*smooth(546,612,d)
      const bluff=31*smooth(131,244,d)*smooth(321,293,d)
      const point=12.9*smooth(330,360,d)*smooth(456,431,d)+5.63*smooth(435,465,d)
      return rim+bluff+point-x+.52*ripple
    }
    if (this.number===10){
      edge=18.8+24.2*smooth(.64,.39,t)-7.13*smooth(318,352,d)+2.27*smooth(365,393,d)
      // The strip of high grass bends inland just before the
      // approach. Leave the low shelf between the cut and the sea.
      edge+=smooth(241,302,d)*(12.2-9.08*smooth(303,319,d)-3.12*smooth(319,348,d))
      edge-=28*smooth(7,66,d)*smooth(193,137,d)
      return edge-offset+.41*ripple
    }
    if (this.number===5) {
      const v=d-this.length
      edge=11.53+34*smooth(-40,-154,v)+27*smooth(19,69,v)
      return edge-x+.38*ripple
    }
    return edge - offset*this.coast + ripple
  }

  green(x,d) {
    let u=(x-this.turn)/this.rx, v=(d-this.length)/this.rz
    if(this.number===18){
      const X=x-this.turn,D=d-this.length
      const across=.833*X+.554*D,along=-.554*X+.833*D
      return 9.2*(Math.hypot((across-1.76+.04*along)/(10.13-.57*Math.sin(.54*along)),(along+.84)/12.42)-1)
    }
    if(this.number===16){
      const X=x-this.turn,D=d-this.length
      const side=.84*X-.543*D,along=.543*X+.84*D
      return 9.5*(Math.hypot((side+1.4-.095*along)/(8.63+.52*Math.sin(along*.51)),(along+5.21)/10.28)-1)
    }
    if(this.number===15){
      const along=d-this.length,across=x-this.turn
      return 10.1*(Math.hypot((across-2.16+.29*along)/(8.76-.66*Math.cos(.46*along)),(along+5.6)/10.59)-1)
        +.13*Math.sin(across+along)
    }
    if(this.number===14){
      const X=x-this.turn,D=d-this.length
      const across=.889*X-.458*D,along=.458*X+.889*D
      const width=8.63+.77*Math.cos(.38*along)
      return (Math.hypot((across+1.86-.23*along)/width,(along+4.1)/11.18)-1)*9.4
    }
    if(this.number===13){
      const X=x-this.turn,D=d-this.length
      return (Math.hypot((.989*X-.14*D+.5)/8.68,(.14*X+.989*D-1.82)/12.98)-1)*9.1+.45*Math.sin(.52*D-.14*X)
    }
    if(this.number===12){
      const X=x-this.turn,D=d-this.length
      const width=10.94-.81*Math.sin(.56*D)
      return (Math.hypot((X-4.9+.18*D)/width,(D-.3)/8.9)-1)*8.9
    }
    if(this.number===11){
      const X=x-this.turn,D=d-this.length
      const across=.88*X-.475*D,along=.475*X+.88*D
      const width=7.72-1.83*smooth(-6,3,along)+.48*Math.cos(along*.57)
      return (Math.hypot((across+3.75)/width,(along+5.73)/11.24)-1)*6.7
    }
    if(this.number===10){
      const X=x-this.turn,D=d-this.length
      return (Math.hypot((X+1.8+.14*D)/8.55,(D+1.23)/9.65)+.042*Math.sin(.41*X+.64*D)-1)*8.5
    }
    if(this.number===9){
      // The fringe is still visible behind the ball at the top
      // of its roll. Carry the putting surface over the shoulder.
      const X=x-this.turn,D=d-this.length-.84*smooth(1,4,d-this.length)
      const width=9.15-3.2*smooth(-11,2,D)
      return 8*(Math.hypot((X+.12*D)/width,(D+8.32)/12.91)+.048*Math.sin(X*.64+D*.35)-1)
    }
    if(this.number===1){
      const X=x-this.turn,D=d-this.length
      return firstGreen(.844*X-.537*D,.537*X+.844*D)
    }
    if(this.number===2){
      const X=x-this.turn,D=d-this.length
      const across=.993*X+.12*D,along=.993*D-.12*X
      const width=5.01+2.01*smooth(1,8,along)+.58*smooth(-4,-10,along)
      const center=.26+1.7*smooth(1,8,along)
      const edge=(Math.hypot((across-center)/width,(along-.23)/12.31)-1)*7
      if(along>2||edge>4)return edge
      // The front edge bends across the foot of the slope, just over
      // a metre beyond the resting ball in the overhead reverse angle.
      const left=-4.39-.333*along+.042*along*along-across
      const front=-8.13+.136*across+.086*across*across-along
      const corner=Math.max(left,front)+.25*Math.max(0,1-Math.abs(left-front))**2
      const blend=Math.max(0,1.6-Math.abs(corner-edge))
      return edge+(Math.max(0,corner-edge)+blend*blend/6.4)*smooth(2,0,along)*smooth(4,0,edge)
    }
    if(this.number===4){
      const X=x-this.turn,D=d-this.length
      const across=.957*X-.29*D,along=.29*X+.957*D
      return 8*(Math.hypot((across-.57)/8.54,(along+6.1)/12.93)+.038*Math.sin(.39*along)-1)
    }
    if(this.number===5){
      const X=x-this.turn,D=d-this.length
      const across=.939*X-.344*D,along=.344*X+.939*D
      const width=5.3+2.12*smooth(-15,-7,along)
      return (Math.hypot((across-.51-.78*Math.sin(.35*along))/width,(along+10.63)/14.9)-1)*7.7
    }
    if(this.number===6){
      const X=x-this.turn,D=d-this.length
      const across=.994*X-.11*D,along=.11*X+.994*D
      // The back of the green runs out towards the sea. The ball
      // comes to rest in the narrow first cut just beyond it.
      const front=(Math.hypot((across-.45)/8.81,(along+9.63)/13.47)+.051*Math.sin(.46*along)*Math.sin(.28*across)-1)*9.6
      const back=(Math.hypot((X-3.45)/11.86,(D+6.93)/12.78)-1)*19.1
      const lobe=1.72*smooth(-1,-5.6,X)*smooth(-5,.4,D)*smooth(5.7,2.1,D)
      return front+(back-front)*smooth(-17,0,D)-lobe
    }
    if(this.number===8){
      const X=x-this.turn,D=d-this.length
      const along=.886*D+.463*X,across=.886*X-.463*D
      const w=6.75+3.12*smooth(-7,4,along)
      return 9*(Math.hypot((across-.64-.07*along)/w,(along+1.24)/12.42)+.088*Math.sin(.38*along-.42*across)-1)
    }
    if(this.number===7){
      const z=this.length-d
      const width=6.68-2.1*smooth(5,10,z)
      return 6.32*(Math.hypot((x+2.78+.05*z)/width,(z-7.17)/8.91)-1)
    }
    if(this.number===17 && Math.abs(d-this.length)<33 && Math.abs(x)<37) {
      return contourSand(peninsulaGreen,x,this.length-d)
    }
    return (Math.hypot(u+.17*v,v)+.065*Math.sin(4*u+this.number)*Math.sin(4*v)-1)*Math.min(this.rx,this.rz)
  }

  sand(x,d) {
    let best=50
    if(this.number===18 && Math.abs(d-this.length)<36 && Math.abs(x-this.turn)<34){
      const X=x-this.turn,D=d-this.length
      best=contourSand(eighteenthTraps,.833*X+.554*D,-.554*X+.833*D)
    }
    if(this.number===16&&d>216&&d<257&&x> -4&&x<44){
      best=contourSand(sixteenthBank,x,d,.081)
    }
    if(this.number===16&&Math.abs(d-this.length)<50&&Math.abs(x-this.turn)<32){
      const X=x-this.turn,D=d-this.length
      best=contourSand(sixteenthTraps,.84*X-.543*D,.543*X+.84*D)
    }
    if(this.number===15&&Math.abs(d-this.length)<29&&Math.abs(x-this.turn)<23){
      best=contourSand(fifteenthTraps,x-this.turn,d-this.length)
    }
    if(this.number===14&&Math.abs(d-this.length)<31&&Math.abs(x-this.turn)<31){
      const u=x-this.turn,v=d-this.length
      best=contourSand(fourteenthTraps,.889*u-.458*v,.458*u+.889*v)
    }
    if(this.number===13&&d>218&&d<330){
      for(const [cx,cd,w,l,drift] of thirteenthBank){
        const bend=cx<0?.93*Math.sin(.116*(d-302)):0
        const u=(x-cx-drift*(d-cd)-bend)/w,v=(d-cd)/l
        const ripple=.147*Math.cos(4.1*u+cd)*Math.sin(6.2*v)+.086*Math.sin(9.8*u+1.4*v)
        best=Math.min(best,(Math.hypot(u,v)-1)*Math.min(w,l)+ripple)
      }
    }
    if(this.number===13 && Math.abs(d-this.length)<23 && Math.abs(x-this.turn)<23){
      best=contourSand(thirteenthTraps,x-this.turn,d-this.length)
    }
    if(this.number===12 && Math.abs(d-this.length)<25 && Math.abs(x-this.turn)<25){
      best=contourSand(twelfthTraps,x-this.turn,d-this.length)
    }
    if(this.number===11 && Math.abs(d-this.length)<26 && Math.abs(x-this.turn)<25){
      best=contourSand(eleventhTraps,x-this.turn,d-this.length)
    }
    if(this.number===1 && d>this.length-37 && Math.abs(x-this.turn)<34){
      const X=x-this.turn,D=d-this.length
      const across=.844*X-.537*D,along=.537*X+.844*D
      if(along<24 && along>-29 && Math.abs(across)<24)best=firstSand(across,along)
    }
    if(this.number===2 && Math.abs(d-this.length)<26 && Math.abs(x-this.turn)<29){
      const X=x-this.turn,D=d-this.length
      best=contourSand(secondTraps,.993*X+.12*D,.993*D-.12*X)
    }
    if(this.number===2&&d>252&&d<301&&x>-15&&x<6){
      best=contourSand(secondBank,x,d,.067)
    }
    if(this.number===9&&(d>214&&d<250&&x> -28&&x<4||d>344&&d<381&&x> -21&&x<16)){
      best=contourSand(ninthBank,x,d,.091)
    }
    if(this.number===3&&(d>194&&d<216&&x>-33&&x< -8||d>241&&d<300&&x>-57&&x<20)){
      best=contourSand(thirdBank,x,d,.087)
    }
    if(this.number===4 && d>229 && d<336 && x>-23 && x<46){
      best=contourSand(fourthTraps,x,d)
    }
    if(this.number===5 && d>this.length-34 && d<this.length+10 && x>-21 && x<15){
      best=contourSand(fifthTraps,x,this.length-d)
    }
    if(this.number===6&&d>240&&d<304&&x>-11&&x<16){
      best=contourSand(sixthBank,x,d,.092)
    }
    if(this.number===6&&d>this.length-20&&d<this.length+8&&x>this.turn-21&&x<this.turn-4){
      best=contourSand(sixthGreenSand,x-this.turn,d-this.length,.076)
    }
    if(this.number===7 && Math.abs(d-this.length)<26 && x>-23 && x<12){
      best=contourSand(seventhTraps,x,this.length-d)
    }
    if(this.number===17 && Math.abs(d-this.length)<24 && x>-34 && x<15){
      best=contourSand(peninsulaSand,x,this.length-d)
    }
    for(const [cx,cd,rx,rd] of this.bunkers) {
      if(this.number===1 && cd===230){
        // Two lobes joined at the front with a narrow grass tongue behind.
        const X=x-cx,D=d-cd
        if(Math.abs(X)>18 || Math.abs(D)>18)continue
        const along=.84*X+.54*D,across=.84*D-.54*X
        const left=Math.hypot((along+4)*1.38,across)-4.21
        const right=Math.hypot((along-5.5)*1.14,across)-4.65
        const join=Math.hypot((along-.83)*.448,across+2.19)-3.21
        const tongue=Math.hypot((along+1.3)*1.64,across-1.52)-2.52
        const scallop=Math.hypot(along-2.1,(across-3.38)*.51)-1.28
        const edge=Math.max(-scallop,-tongue,Math.min(left,right,join))
        best=Math.min(best,edge+.21*Math.sin(.9*X)*Math.cos(1.08*D))
        continue
      }
      const u=(x-cx)/rx,v=(d-cd)/rd
      if(Math.abs(u)>1.7||Math.abs(v)>1.7)continue
      const shape=Math.hypot(u+.24*v,v)+.126*Math.sin(6*v+cx)*Math.cos(4*u)+.068*Math.sin(7*u+cd)
      best=Math.min(best,(shape-1)*Math.min(rx,rd))
    }
    return best
  }

  teeEdge(x,d) {
    if(this.number===1)return teeMargin(x,d)
    if(this.number===15)return Math.hypot(x,.563*(d-1.16))-3.72
    if(this.number===3)return Math.hypot(x,.72*(d-1.26))-3.51
    return Math.max(Math.abs(x)-3.9, Math.abs(d-1.15)-4.85)
  }

  cut(x,d) {
    // The mower swings round in front of the green, so the approach ends in a
    // curve against its shoulders.
    const across=Math.abs(x-this.center(d)),wide=this.width(d),last=(d-this.length+APRON)/APRON
    const swath=last>0?wide*(Math.hypot(across/wide,last)-1):across-wide
    let edge=Math.min(this.teeEdge(x,d),Math.max(12-d,swath))
    if(this.number===13&&d>159&&d<359){
      const off=d-299
      const left=-8.8+.152*off+.014*Math.max(0,off-7)**2
      const right=35.8+.0048*off*off
      edge+=(Math.max(left-x,x-right)-edge)*smooth(159,255,d)*smooth(359,312,d)
    }
    if(this.number===10&&d>256&&d<339){
      const bend=smooth(256,295,d)*smooth(339,329,d)
      const far=-22.68+.14*(d-327)
      const lip=d-318.04+.458*(x+15.54)-.16*Math.max(0,-x-17)**2+.121*Math.max(0,x+10)**2
      const turn=Math.min(lip,x-far)-.125*Math.max(0,2-Math.abs(lip-x+far))**2
      const right=Math.max(x+2.2,turn)
      edge+=bend*(Math.max(this.center(d)-this.width(d)-x,right)-edge)
    }
    if(this.number===10&&d>189&&d<301){
      // Leave the rough in front of the drop even at the narrowest
      // point of the dogleg.
      const rim=4.62-this.shore(x,d)
      edge+=Math.max(0,rim-edge)*smooth(189,235,d)*smooth(301,272,d)
    }
    if(this.number===16&&d>178&&d<285){
      const centre=this.center(d),width=this.width(d)
      const corner=smooth(178,225,d)*smooth(285,258,d)
      const right=5.42+.0046*(d-249)**2
      edge=Math.max(centre-width-14.5*corner-x,x-centre-width+corner*(centre+width-right))
    }
    if(this.number===2&&d>147&&d<334){
      const room=smooth(147,222,d)*smooth(334,279,d)
      const centre=this.center(d),width=this.width(d)
      const left=-33-.056*(268-d)+1.42*Math.cos(.131*d)
      const rim=-9.86+1.7*Math.sin(.18*d)-2.5*smooth(256,239,d)+4.2*smooth(282,299,d)
      const shoulder=smooth(243,266,d)*smooth(332,303,d)
      const right=centre+width+(rim-centre-width)*shoulder
      edge=Math.max(centre-width+(left-centre+width)*room-x,x-right)
    }
    if(this.number===3&&d>156&&d<310){
      // The outer edge opens below the corner before turning left
      // toward the green. Keep the path outside the wider fairway.
      const right=this.center(d)+this.width(d)+15*smooth(214,256,d)*smooth(310,265,d)
      const left=this.center(d)-this.width(d)+11.5*smooth(156,200,d)*smooth(260,215,d)
      edge=Math.max(left-x,x-right)
    }
    if(this.number===9&&d>130&&d<425){
      // The inland boundary turns up the bank towards the paired bunkers.
      const toe=10.2*smooth(160,215,d)*smooth(278,244,d)
      const left=-13.1+toe+10*smooth(219,295,d)+14.9*smooth(317,357,d)
      const apron=smooth(130,203,d)*smooth(425,372,d)
      const centre=this.center(d),width=this.width(d)
      edge=Math.max(centre-width+apron*(left-centre+width)-x,x-centre-width)
    }
    if(this.number===8&&d>125&&d<305){
      const left=-20.4+1.26*Math.sin(.044*d)+7.3*smooth(207,260,d)
      const width=28.2+36*smooth(142,194,d)
      const shelf=Math.max(left-x,x-width)
      edge+=(shelf-edge)*smooth(125,185,d)*smooth(305,258,d)
    }
    if(this.number===6&&d>160&&d<395){
      const left=10.34+.134*(d-274)+.46*Math.sin(.131*d)+1.64*smooth(273,285,d)+3.8*smooth(298,318,d)
      const shoulder=smooth(161,241,d)*smooth(395,318,d)
      edge+=(Math.max(left-x,x-this.center(d)-this.width(d))-edge)*shoulder
    }
    if(this.number===1&&d>51&&d<278){
      // The mower turns on the right before the centre of the dogleg.
      const margin=this.center(d)+this.width(d)
      const neck=9.42+.18*(d-206)+.097*(d-215+Math.hypot(d-215,4))
      const inner=4.75+.034*(d-107)+.94*Math.cos(.051*d)
      const lane=margin+(inner-margin)*smooth(51,104,d)
      const right=lane+(neck-lane)*smooth(146,190,d)+(margin-neck)*smooth(251,278,d)
      edge=Math.max(this.center(d)-this.width(d)-x,x-right)
    }
    if(this.number===1&&d>189){
      const u=x-this.turn,v=d-this.length
      return firstCut(.844*u-.537*v,.537*u+.844*v,edge)
    }
    return edge
  }

  pathRadius(d) {
    return this.number===1?1.04+.46*smooth(27,42,d):1.5
  }

  path(d) {
    if(this.number===18)return 16.6+8*smooth(4,27,d)+7.06*smooth(76,143,d)
      +.58*Math.sin(.059*d)+16.4*smooth(74,111,d)*smooth(179,131,d)
      +(this.center(d)+5)*smooth(301,369,d)
    if(this.number===17)return 39+17*smooth(50,95,d)
    if(this.number===16)return this.center(d)+7.8+23*smooth(21,174,d)+8.1*smooth(160,230,d)*smooth(326,257,d)
    if(this.number===15)return this.center(d)+18.41+17.4*smooth(15,91,d)

    if(this.number===14)return this.center(d)-9-23*smooth(9,122,d)-11*smooth(205,304,d)
    if(this.number===13){
      const lane=-25.32+.16*(d-256)+20*smooth(318,412,d)
      return -11.73-12.77*smooth(9,108,d)+.67*Math.sin(.063*d)+(lane+24.5)*smooth(139,231,d)
    }
    if(this.number===11)return this.center(d)-7.7-19*smooth(9,99,d)
    if(this.number===10)return this.center(d)-6-23*smooth(2,68,d)-1.05*Math.sin(.108*d)
      -(10+10*smooth(5,40,d))*smooth(152,103,d)
    if(this.number===9)return this.center(d)-6-39*smooth(15,123,d)-29*smooth(159,299,d)*smooth(422,349,d)
    if(this.number===8){
      const lane=-12.4-31*smooth(0,14,-d)-15*smooth(7,89,d)
      return lane-11*smooth(121,194,d)+7*smooth(205,271,d)+this.center(d)*smooth(290,363,d)-4.2*smooth(244,268,d)
    }
    if(this.number===7)return -9.48-3*smooth(15,39,d)-12*smooth(35,74,d)
    if(this.number===6)return this.center(d)-42-31*smooth(95,260,d)
    if(this.number===4)return this.center(d)-6.08-28*smooth(8,68,d)+1.4*Math.sin(.067*d)
    if(this.number===3){
      const walk=7.47+.057*d+19.3*smooth(29,82,d)
      return this.center(d)+walk+64*smooth(154,242,d)*smooth(340,290,d)
    }
    if(this.number===2)return this.center(d)-5.76-24*smooth(7,66,d)-22*smooth(149,205,d)*smooth(374,289,d)-.24*Math.sin(.17*d)
    if(this.number===1){
      const back=4.73+3.37*smooth(10,-.2,d)+.21*smooth(9,18,d)
      const lane=15.25+6.41*smooth(96,197,d)+8.47*smooth(220,271,d)
      const forward=this.center(d)+5.08+(lane-5.08)*smooth(15,48,d)+.95*Math.sin(.132*d)
      const inside=1.03*smooth(9.1,13.6,d)*smooth(22,14.5,d)
      return back+(forward-back)*smooth(17,33,d)-inside
    }
    return this.center(d)+(this.coast===1 ? -1 : 1)*(6+23*smooth(2,68,d)+1.05*Math.sin(.108*d))
  }

  surface(x,z) {
    const d=-z, shore=this.shore(x,d)
    if (shore < -6) return 'Water'
    if (shore < .25) return 'Rocks'
    if (this.sand(x,d)<0) return 'Bunker'
    if (this.green(x,d)<0) return 'Green'
    if (this.green(x,d)<1.2) return this.number===6?'Light Rough':'Fringe'
    if (this.teeEdge(x,d)<0) return 'Tee Box'
    if (Math.abs(x-this.path(d)) < this.pathRadius(d) && d < this.length-28) return 'Path'
    if(this.number===15&&d>this.length&&this.green(x,d)<2.85)return 'Light Rough'
    if(this.number===6 && d>this.length && this.green(x,d)<2.38)return 'Light Rough'
    const cut=this.cut(x,d)
    if(this.wild&&cut<2.1&&this.unmown(x,z))return 'Rough'
    return cut<0 ? 'Fairway' : cut<2.1 ? 'Light Rough' : 'Rough'
  }

  // No mower climbs a bank much steeper than two in five. The picture grows
  // it out from here; live rounds, which are not on film, play it that way.
  unmown(x,z){
    return this.sand(x,-z)>2.6&&this.green(x,-z)>3&&this.normal(x,z,slope).y<.917
  }

  height(x,z) {
    const d=-z, t=d/this.length
    const u=x-this.turn, v=d-this.length
    const rough = smooth(13,60,Math.abs(x-this.center(d)))
    const teeDistance=this.teeEdge(x,d)
    const tee = smooth(0,12,teeDistance)
    const green=this.green(x,d)
    const g=smooth(0,8,green)
    const grain = Math.sin(x*.085+d*.034)+Math.cos(d*.122+x*.023)*.57 + Math.sin(x*.045-d*.051)*.81
    let rise = this.rise*smooth(.06,.97,t)
    if(this.number===6)rise=21*smooth(369,454,d)-5*smooth(.23,.42,t)
    if(this.number===8)rise=9*smooth(.02,.45,t)-13*smooth(.52,.92,t)
    const detail = .14+.86*smooth(50,140,d)
    const fairwayDip=this.number===1 ? .32*smooth(4,9,d)*smooth(45,14,d) : 0
    let surround=rise-fairwayDip+grain*(.59*detail+rough*1.4)+rough*2.4 + Math.sin(d*.032)*1.4*detail-.34*smooth(5,14,d)*smooth(105,56,d)
    if(this.number===1){
      // A bank rises on the left of the landing zone. Its first
      // shoulder surrounds the double trap and the second shelf lifts
      // the distant sand above the intervening strip of fairway.
      const shoulder=smooth(214,232,d)*smooth(252,237,d)*smooth(6.1,.4,x)*smooth(-13,-3,x)
      surround+=1.83*shoulder
      const bank=smooth(239,264,d)*smooth(309,280,d)*smooth(32,21,x)*smooth(-17,-2,x)
      const shelf=.96-.067*(x-11)+.026*(d-265)
      surround+=(shelf-surround)*bank
      // Low approach to the far trap, then an upslope under the sand.
      const trapFace=smooth(252,264,d)*smooth(291,281,d)*smooth(11,5,Math.abs(x-14))
      surround+=(.12+.041*(d-264)-surround)*trapFace
      const terrace=smooth(271,296,d)*smooth(344,321,d)*smooth(31,13,x)*smooth(-45,-13,x)
      surround+=(3.48-.041*x+.55*Math.cos(x*.17)-surround)*terrace
      const across=.844*u-.537*v,along=.537*u+.844*v
      const behind=smooth(7,15,along)*smooth(86,49,Math.abs(across))
      const slope=-3.78-.048*(along-25)+1.12*Math.sin(.093*across+.07*along)-1.28*smooth(-5,6,across)
      surround+=(slope-surround)*behind
    }
    if(this.number===2){
      const bench=smooth(252,272,d)*(1-smooth(308,356,d))*(1-smooth(17,32,Math.abs(x-this.center(d))))
      const plane=-3.38-.009*(d-271)
      surround+=(plane-surround)*bench
      // Left of the centre line, the fairway falls into a shallow
      // hollow. Its crossfall turns the ball back towards the middle.
      const hollow=smooth(236,254,d)*smooth(289,275.2520836,d)*smooth(17,7,Math.abs(x+18))
      const cross=-0.03302046676-0.05191750206*smooth(261,275.7635621,d)
      const grade=plane-1.69874710134+0.01306149051*(d-261)+cross*(x+19)
      surround+=(grade-surround)*hollow
      const shelf=smooth(235,252,d)*smooth(326,299,d)*smooth(-15.45,-10,x)*smooth(11.4,5,x)
      const sand=-4.51-.002*(d-273)-.146*smooth(-1,7,x)+.088*Math.sin(.27*x+.166*d)+.085*Math.cos(.34*(d-269))+.19*smooth(286,293,d)
      surround+=(sand-surround)*shelf
      const grove=smooth(193,249,d)*smooth(329,295,d)*smooth(11.5,32,x)
      surround+=(-4.3+.62*grain-surround)*grove
      const border=smooth(202,254,d)*smooth(295,276,d)*smooth(-25,-38,x)
      surround+=(-4.08+.33*grain-surround)*border
      const edge=smooth(55,22,Math.abs(v))*smooth(86,32,Math.abs(u))
      const bank=-8.47+.47*Math.cos(.11*u+.065*v)+.035*v+.043*Math.abs(u)
      surround+=(bank-surround)*edge
    }
    if(this.number===3){
      const view=smooth(170,207,d)*smooth(320,297,d)*smooth(99,56,Math.abs(x+80))
      const base=2.89+.62*Math.sin(.037*x+.035*d)+.52*Math.cos(.072*d)
      surround+=(base-surround)*view
      const fringes=smooth(82,36,Math.hypot(u,v))
      const bank=3.86+.86*Math.sin(.047*u+.051*v)+1.65*smooth(9,22,u)-.61*smooth(-8,-29,v)
      surround+=(bank-surround)*fringes
      const shelf=smooth(184,211,d)*smooth(295,257,d)*smooth(36,19,Math.abs(x-this.center(d)))
      const grade=3.47-.031*(d-220)
      surround+=(grade-surround)*shelf
    }
    if(this.number===4){
      const start=smooth(45,21,d)*smooth(2,8,d)
      surround+=(-.18+.1*grain-surround)*start
      const shelf=smooth(208,235,d)*smooth(306,285,d)*smooth(24,13,Math.abs(x-this.center(d)))
      const grade=-3.7-.007*(d-270)
      surround+=(grade-surround)*shelf
      const low=smooth(8,18,v)
      const ridge=-3.3+.44*Math.sin(.175*u+.115*v)+.03*v+.21*Math.cos(.43*v)
      const headland=-.5+.009*v+1.2*Math.sin(.043*v+.05*u)
      const distant=smooth(31,60,v)
      const cuts=smooth(23,30,v)*smooth(53,44,v)*smooth(20,8,Math.abs(u+7))
      const approach=ridge+(headland-ridge)*distant
      surround+=(approach-surround)*low
      surround+=(-2.56-surround)*cuts
    }
    if(this.number===5){
      const hollow=smooth(5.7,18,d)*smooth(148,102,d)
      surround-=hollow*(2.9+1.3*Math.cos(.035*d))
      const edge=smooth(68,29,Math.hypot(u,v))
      const ledge=-6.73+.26*Math.cos(.21*u+.42*v)+.004*v+.44*smooth(7,15,Math.abs(u))
      surround+=(ledge-surround)*edge
    }
    if(this.number===6){
      const lead=smooth(211,245,d)*smooth(410,383,d)
      const margin=x-this.center(d)
      const fair=-5.18+.021*(d-307)-.021*margin+.26*grain
      surround+=(fair-surround)*lead
      const headland=smooth(331,373,d)
      const wall=1.7+.073*(d-368)-.11*margin+.56*grain+.48*Math.sin(.41*x)
      surround+=(wall-surround)*headland*smooth(441,401,d)*smooth(48,24,Math.abs(margin))
      const shelf=smooth(206,248,d)*smooth(335,312,d)*smooth(25,14,Math.abs(x-this.center(d)))
      // A crossfall turns the first long skip away from the sand.
      // Farther on, the fairway pitches down towards the second shot.
      let t=(d-273)/34
      if(t<0)t=.45*Math.tanh(t/.45)
      if(t>1.04)t=1.04+.12*Math.tanh((t-1.04)/.12)
      const across=x-16-10*t
      const slope=-0.117999189+t*(0.055448301+0.016437382*t)
      const grade=-3.333995150+t*(-2.068278250+t*(3.853772908-3.649037822*t))+across*slope
      const approach=-3.72+.017*(d-246)-.076*(x-10)
      const entrance=grade+(approach-grade)*smooth(273,246,d)
      surround+=(entrance-surround)*shelf
      const climb=-4.62-.086*(x-26)+.158*(d-320)+.14*grain
      surround+=(climb-surround)*smooth(310,326,d)*smooth(406,353,d)
      // Preserve the measured crossfall through the release. From
      // the left edge the turf rises towards the hospitality ridge.
      const foot=12.43+.237*(d-273)+12*smooth(267,233,d)+9*smooth(309,336,d)
      const width=5+8*smooth(267,233,d)+6*smooth(286,300,d)+21*smooth(296,320,d)
      const bank=smooth(196,239,d)*smooth(425,385,d)*smooth(foot,foot-width,x)*smooth(-82,-49,x)
      if(bank>0){
        const face=-3.26+.176*(13-x)+.036*(d-275)
        const gallery=.63+.026*(d-268)-.022*(x+20)+.15*grain
        const ridge=5.61+.19*grain+.25*Math.sin(.057*d)
        let hill=face+(gallery-face)*smooth(-2,-18,x)
        hill+=(ridge-hill)*smooth(-20,-36,x)
        const crest=6.1+.043*(d-351)-.139*Math.max(-11,x+8)+.17*grain
        hill+=(crest-hill)*smooth(300,364,d)
        hill-=1.89*smooth(-24,-48,x)*smooth(315,355,d)
        surround+=(hill-surround)*bank
      }
      const edge=smooth(45,19,Math.hypot(u,v))
      const crown=16.04+.19*Math.sin(.21*u+.16*v)+.126*Math.sin(.24*v)
      surround+=(crown-surround)*edge
      // The gallery stands on an open shelf above the trap. The
      // next fairway drops away before the far tree line.
      if(u< -6&&v> -118){
        const terrace=16.16+.093*grain+.027*(-u-14)+.011*(-v-3)
        const hollow=16.72+.41*grain+.43*Math.cos(.26*v)
        const plateau=terrace+(hollow-terrace)*smooth(-23,-43,u)
        surround+=(plateau-surround)*smooth(-6,-16,u)*smooth(-114,-56,v)
      }
    }
    if(this.number===8){
      surround-=smooth(0,8,-d)*2.28
      surround+=.89*smooth(1,6,-d)*smooth(17,10,-d)
      const landing=smooth(145,182,d)*smooth(287,264,d)*smooth(77,21,Math.abs(x))
      const grade=9-.004*(d-200)+.008*x-.31*smooth(229,244,d)
      surround+=(grade-surround)*landing
      const bench=5.06-.038*(x+22)-.034*(d-299)+.23*grain
      const terrace=smooth(238,294,d)*smooth(406,376,d)*smooth(69,20,x)
      surround+=(bench-surround)*terrace
      const cove=smooth(268,305,d)*smooth(359,327,d)*smooth(-14,11,x)
      surround+=(-3.56-.028*x+.88*grain-surround)*cove
      const point=smooth(12,39,x)*smooth(71,129,d)*smooth(259,221,d)
      const cape=.12+.54*grain-21*smooth(74,117,x)
      const ridge=8.7*smooth(161,216,d)*smooth(78,43,x)
      surround+=(cape+ridge-surround)*point
      const green=smooth(39,20,Math.hypot(u,v))
      surround+=(-3.95+.12*grain+.16*Math.sin(.3*u+.21*v)-surround)*green
      surround-=2.63*smooth(64,14,d)*smooth(3,31,d)
      const teeCut=smooth(11,22,d)*smooth(144,91,d)*smooth(1,18,x)
      surround-=5*teeCut
      const wing=smooth(24,47,-u)*smooth(82,63,-u)*smooth(61,33,Math.abs(v))
      surround+=(-4.76+.29*grain-surround)*wing*smooth(7,46,x)
      const bank=smooth(298,338,d)*smooth(365,349,d)*smooth(58,82,x)
      surround+=(-5.8-.091*(x-82)+.22*grain-surround)*bank
    }
    if(this.number===7){
      const slope=smooth(7,80,d)
      const hill=smooth(1.5,12,-x)*smooth(64,31,d)
      const down=1.75*hill-13*slope+.34*grain+.29*Math.sin(.25*d+.23*x)
      const level=smooth(11,30,d)
      surround=down*(.34+.66*level)+hill*(1-level)
      const bank=smooth(9,67,d)*smooth(85,62,d)*smooth(0,13,-x)
      surround+=4.18*bank-.51*smooth(5,10,d)-1.25*smooth(7,21,d)*smooth(55,35,d)
      surround-=1.01*smooth(84,104,d)*smooth(9,3,Math.abs(x-4))
      surround-=1.47*smooth(66,85,d)*smooth(1,8,x)
      surround+=.36*smooth(99,106,d)*smooth(12,5,Math.abs(x))
    }
    if(this.number===17){
      const grounds=smooth(55,28,Math.hypot(u,v))
      const bank=-2.79+.22*Math.sin(.36*u+.19*v)+.09*Math.cos(.52*v)
      surround+=(bank-surround)*grounds
    }
    if(this.number===9){
      const bench=smooth(165,231,d)*smooth(411,369,d)*smooth(48,25,Math.abs(x-15))
      const ramp=(at,w)=>((d-at)+Math.hypot(d-at,w))*.5
      const grade=-7-.037*(d-263)-.160*ramp(269,2.6)+.058*ramp(291,2.4)+.063*ramp(312,2.1)+.002*(x-25)
      const crest=smooth(256,279,d)*smooth(295,279,d)
      const hollow=smooth(272,299,d)*smooth(318,299,d)
      const slope=-0.56767103841-0.0001708709695*(x-28)+0.01273167414*(d-282)-0.08124148516*crest+0.0594330602*hollow
      const bank=slope*smooth(237,256,d)*smooth(317.2,310,d)
      surround+=(grade+bank-surround)*bench
      // Raised lip between the traps and the green. Beyond the cart
      // path the stand overlooks a lower row of spectators.
      const apronSand=smooth(181,218,d)*smooth(261,245,d)*smooth(-37,-25,x)*smooth(5,-11,x)
      surround+=apronSand*(-5.97-.017*(d-230)+.11*grain-surround)
      const rise=smooth(325,354,d)*smooth(408,377,d)
      const lip=smooth(15,4,x)*smooth(-26,-14,x)
      surround+=rise*lip*(.48+.09*(d-359)+.31*Math.sin(.39*x+.22*d))
      const aisle=smooth(260,332,d)*smooth(420,366,d)*smooth(-23,-45,x)*smooth(-87,-62,x)
      surround+=aisle*(-11.7+.017*(d-343)-surround)
      const hill=smooth(-9,-23,x)*smooth(-81,-60,x)*smooth(314,344,d)*smooth(441,399,d)
      surround+=hill*(-11.71+.13*Math.sin(.43*x+.071*d)-surround)
      const coast=smooth(213,265,d)*smooth(365,312,d)*smooth(32,44,x)
      surround+=coast*(grade+.38+.26*Math.sin(.28*d)-surround)
      surround-=.92*smooth(31.6,37,x)*smooth(305,332,d)*smooth(412,377,d)
      surround+=1.75*smooth(326,361,d)*smooth(404,366,d)*smooth(-8,8,x)*smooth(43,30,x)
      const finger=smooth(312,328,d)*smooth(389,337,d)*smooth(30.68,32.4,x)*smooth(39,33,x)
      surround+=.19*finger

      const apron=smooth(44,19,Math.hypot(u,v))
      surround+=(this.rise+.15+.21*grain-surround)*apron
      const bluffShelf=smooth(451,457,d)*smooth(536,501,d)*smooth(-27,-9,x)*smooth(46,31,x)
      surround+=bluffShelf*(this.rise+.78-.046*(d-457)+.22*grain-surround)
      const overlook=smooth(444,454,d)*smooth(473,461,d)*smooth(13,7,x)
      surround+=overlook*(.92+.15*grain)
      // From the back of the gallery the next fairway slopes down
      // toward the bay. The beach below has its own lower gradient.
      const next=smooth(457,484,d)
      const roll=.41*Math.sin(.106*d+.048*x)+.27*grain
      const plateau=this.rise+1.58-.004*(d-485)-.035*x+roll
        +1.06*smooth(458,475,d)*smooth(509,481,d)*smooth(37,12,x)
      surround+=next*(plateau-surround)
      surround+=smooth(593,638,d)*(this.sea-2-surround)
      const gallery=smooth(385,412,d)*smooth(442,419,d)*smooth(4,-6,x)*smooth(-25,-12,x)
      surround+=gallery*(-17.99+.13*grain-surround)
      const ridge=smooth(414,428,d)*smooth(452,439,d)*smooth(19,10,x)*smooth(-6,3,x)
      surround+=ridge*(-18.99+.13*grain-surround)
      const shoulder=smooth(406,422,d)*smooth(431,425,d)*smooth(0,8,x)*smooth(24,14,x)
      surround+=shoulder*(-19.94+.11*grain-surround)
    }
    if(this.number===10){
      const bench=smooth(187,246,d)*smooth(371,338,d)*smooth(37,20,Math.abs(x+23))
      const ramp=(at,w)=>((d-at)+Math.hypot(d-at,w))*.5
      const grade=-4.8-.041*(d-275)-.136*ramp(281,2.8)+.116*ramp(298,3)+.035*ramp(315,2)-.022*(x+16)
      surround+=(grade-surround)*bench
      // The fairway runs off the high left shoulder towards the
      // sea. Its crossfall eases away on the flatter strip below.
      const along=d-316.1080478067181,across=x+15.543943480358127
      const bank=smooth(-94,-48,along)*smooth(22,8,along)*smooth(-53,-38,x)
      const span=across+3-.43*along
      const margin=Math.max(0,Math.abs(span)-4.2)
      const gradeWidth=across-Math.sign(span)*(margin*margin/(5+margin))
      const tilt=-.14741255300165+.12260730126854*smooth(-18,-4,along)
      surround+=bank*(-2.6294988742927*smooth(-4,-26,along)+.021638664986933*along
        +tilt*gradeWidth)
      // The cut rolls down towards the ocean. Keep the near lip
      // below the treeline and round the transition into the bank.
      const ridge=smooth(49,117,d)*smooth(269,212,d)
      const shoulder=-.59-.008*(d-100)-.047*(x+33)*smooth(90,182,d)+.34*grain
      surround+=(shoulder-surround)*ridge
      const drop=smooth(6,38,d)*smooth(222,145,d)
      surround-=drop*(1.27+1.43*smooth(50,135,d))*smooth(-22,5,x)
      const spit=smooth(-17,4,x)*smooth(90,178,d)*smooth(253,225,d)
      surround-=spit*4.93
      // Below the tee a second shelf steps down to the cove.
      const ledge=smooth(-25,-10,x)*smooth(222,246,d)*smooth(294,273,d)
      surround-=ledge*(1.64-.64*smooth(261,283,d))
      const grounds=smooth(35,17,Math.hypot(u,v))
      surround+=(this.rise+.04+.26*grain-surround)*grounds
    }
    if(this.number===11){
      const bench=smooth(147,210,d)*smooth(331,294,d)*smooth(45,22,Math.abs(x))
      const grade=7.63+.034*(d-234.2)+.004*x
      surround+=(grade-surround)*bench
      // The reverse angle shows an uphill shoulder with a shallow
      // hollow before the turf levels for the wedge. The crossfall
      // eases and reverses as the final skips turn up the slope.
      const along=d-258.5784565792254,across=x+5.65142045253963
      const bank=smooth(-70,-48,along)*smooth(22,8,along)*smooth(31,12,Math.abs(across))
      const tilt=.025588101044447-.037079526992734*smooth(-18,-4,along)
      const hollow=1-smooth(0,11,Math.abs(along+12))
      surround+=bank*smooth(0,-5,along)*(.33552671329269*smooth(-4,-26,along)+.028976612816289*along+tilt*across-.10221297898705*hollow)
      const grounds=smooth(66,23,Math.hypot(u,v))
      const backstop=smooth(4,18,v)
      const terrace=smooth(12,25,u)*smooth(28,15,Math.abs(v))
      const shelf=this.rise+.07+.015*v+.37*grain+backstop*(.32+.007*v)+.38*smooth(2,11,u)
      surround+=(shelf+(.31+this.rise-shelf)*terrace-surround)*grounds
      const runway=smooth(4,13,d)*smooth(164,73,d)
      surround+=runway*(.032*d+.5+.21*grain-surround)
      surround-=smooth(-17,-80,d)*24
    }
    if(this.number===16){
      const side=x-this.center(d)
      // The slope changes little at first, then turns sharply
      // downhill before levelling in the rough. Integrate the grade
      // so the ball can cross either shoulder without a hard seam.
      const ramp=(at,w=1.65)=>((d-at)+Math.hypot(d-at,w))*.5
      const outside=-9.98-.205*(ramp(273)-ramp(296))
      const shelf=-10.572338715182-.0028772617257979*x
        -.22899853514142*(ramp(277.54076126817,1.16)-ramp(295.4026788713,.89))
      const inside=smooth(219,246,d)*smooth(323,309,d)*smooth(29,13,Math.abs(x-5))
      const base=outside+(shelf-outside)*inside-.008*(d-262)+.003*side+.053*Math.max(0,Math.abs(side)-18)
      surround+=(base-surround)*smooth(106,242,d)
      const farBank=smooth(12,38,.543*u+.84*v)
      surround+=(this.rise+2.92+grain-surround)*farBank
      const along=.543*u+.84*v
      const hollow=.66*smooth(7,11,along)*smooth(17,11,along)
      const apron=this.rise+.012*v+.011*u+.17*grain+.24*smooth(8,16,v)-hollow
      surround+=(apron-surround)*smooth(59,25,Math.hypot(u,v))
      surround-=1.15*smooth(-62,-39,along)*smooth(-15,-27,along)
      surround+=.54*smooth(5,8,along)*smooth(11,8,along)
      surround-=.73*smooth(4,9,d)*smooth(63,18,d)
    }
    if(this.number===15){
      const side=x-this.center(d)
      const shelf=-6.95+.002*(d-284)-1.71*smooth(288,305,d)+.003*side+.21*grain*smooth(9,21,Math.abs(side))
        +.061*Math.max(0,Math.abs(side)-16)
      surround+=(shelf-surround)*smooth(101,233,d)
      const bank=this.rise+.016*u-.013*v+.88*smooth(5,12,v)+.18*grain
      // The hollow below the green exposes the left bunker
      // from the fairway. The back bank shades
      // the green without raising a second ridge across the approach.
      const left=smooth(4,-13,u)
      const approach=smooth(-6,-21,v)
      surround+=(bank-surround)*smooth(53,24,Math.hypot(u,v))
      surround-=(1.42+1.01*left)*approach*smooth(-49,-22,v)*smooth(38,23,Math.abs(u))
      surround-=.51*smooth(3,9,u)*smooth(21,14,u)*smooth(-22,-10,v)*smooth(2,-5,v)
      surround-=.55*smooth(-1,-12,u)*smooth(-24,-13,u)*smooth(-32,-20,v)*smooth(1,-12,v)
      surround-=1.36*smooth(302,318,d)*smooth(341,328,d)*smooth(-11,-23,side)
      const mound=.94*smooth(4.6,12,side)*smooth(35,21,side)
      const lawn=smooth(7,14,d)*smooth(113,48,d)
      surround+=.11*Math.max(0,side-1.85)*smooth(75,14,d)+(.31+mound)*lawn
    }
    if(this.number===14){
      const across=.889*u-.458*v,along=.458*u+.889*v
      const side=x-this.center(d)
      // The drive lands just before a dip which carries the roll
      // into the turn. The second shot climbs out toward the shelf.
      const dip=2.30567948*smooth(233,258,d)*smooth(341,268,d)
      const slope=1.61-dip+.012*(d-232)+7.42*smooth(277,442,d)+.007*side+.16*grain
      const bank=.105*Math.max(0,side-18)+.043*Math.max(0,-side-19) * smooth(165,269,d)
      surround+=(slope+bank-surround)*smooth(100,202,d)
      const platform=10.03+.037*(along+30)+1.01*smooth(-24,-14,along)
      const ridge=.098*Math.max(0,across-6)+2.28*smooth(6,23,along)
      surround+=(platform+ridge+.18*grain-surround)*smooth(63,30,Math.hypot(u,v))
      // Low shelf behind the scoring tower, rising to the right.
      const ridgeTop=10.96+.29*grain-.76*smooth(0,-11,across)+.098*Math.max(0,across+3)
      surround+=(ridgeTop-surround)*smooth(4,14,along)*smooth(63,41,Math.abs(across))
      const edge=smooth(4,-12,side)*smooth(0,22,d)*smooth(120,78,d)
      surround-=1.09*edge
      const back=smooth(-17,-39,along)*smooth(-9.7,-16,across)*smooth(-165,-117,along)
      const valley=9.42+.044*(along+33)+.13*grain+.022*across
      surround+=back*(valley-surround)
      surround-=.89*smooth(-5,-13,across)*smooth(3,14,along)*smooth(41,31,along)
      // The cart path and crowd run down the left bank into
      // the hollow. The homes on the other side follow the ridge.
      surround-=2.4*smooth(-15,-32,side)*smooth(246,279,d)*smooth(384,345,d)
      surround+=1.9*smooth(31,51,side)*smooth(275,343,d)*smooth(405,373,d)
      const grove=smooth(45,89,d)*smooth(153,111,d)
      surround-=1.93*grove*smooth(-13,-44,x)
      surround-=3.19*smooth(75,118,d)*smooth(174,128,d)*smooth(.2,-47,x)
      surround+=1.07*smooth(9,19,d)*smooth(50,24,d)*smooth(.4,6,x)
    }
    if(this.number===13){
      const side=x-this.center(d)
      const cross=.016*side+.091*Math.max(0,Math.abs(side)-15)*Math.sign(side)
      const slope=1.61+.007*(d-267)+1.25*smooth(297,357,d)+cross+.06*grain
      const stretch=smooth(171,244,d)*smooth(369,313,d)
      surround+=(slope-surround)*stretch
      // The landing sits below a shoulder between the two sets of
      // traps. The far slope turns the running ball to its left.
      const along=d-296.8678988136838,across=x-14.343729596073542
      const bank=smooth(-70,-44,along)*smooth(28,13,along)*smooth(18,9,Math.abs(across))
      const tilt=.0385353850512464+.0774620312989776*smooth(-25,-9,along)
      const width=4.16*Math.tanh((across-2.2)/4.16)
      const grade=.0157036244396997*along+tilt*width-.0786354066168258*(1-smooth(0,11,Math.abs(along+12)))
      surround+=bank*grade*smooth(0,-6,along)
      const rise=5.38+.26*grain+.082*Math.max(0,u-3)-.036*Math.max(0,-u-13)
      surround+=(rise-surround)*smooth(47,23,Math.hypot(u,v))
      surround-=smooth(3,7,d)*smooth(96,26,d)*1.73
    }
    if(this.number===12){
      const edge=smooth(43,21,Math.hypot(u,v))
      const bank=this.rise+.057+.39*grain-.59*smooth(6,13,v)-1.42*smooth(10,18,v)*smooth(8,2,u)+.37*smooth(13,19,v)
      surround+=(bank-surround)*edge
      const flat=smooth(23,11,Math.abs(u))*smooth(-23,-17,v)*smooth(-4,-9,v)
      surround+=(this.rise-.035+.003*u+.006*(v+12)-surround)*flat
      surround-=.52*smooth(3,9,d)*smooth(43,20,d)
    }
    if(this.number===18){
      // The fairway drops past the drive landing then levels out
      // before the approach. Blend the grade at each change of slope.
      const ramp=x=>.5*(x+Math.hypot(x,2))
      let bench=.1+.0027*(d-264)+.001*(x+15)
        -.109291958397*(ramp(d-270.19272622)-ramp(d-286.99950404))
        +.0746637138145*(ramp(d-292.52624926)-ramp(d-297))
      if(d>216&&d<315){
        // A bank runs beside the sea, softening near the dogleg.
        // The long first skip crosses a shallow rise into the swale.
        const side=x+14
        const w=smooth(216,246,d)*smooth(315,301,d)*smooth(24,10,Math.abs(side))
        const r=(start,b)=>.5*(d-start+Math.hypot(d-start,b))
        const slope=-.00381935483440364*(d-265)+.0482838582380675*r(273.8,1.9)
          -.0622859693816235*r(283,2.32)+.0216146859370385*r(291,1.6)
        const grade=.101874981494214-.0525844988600348*smooth(261,283,d)-.0110753198981532*smooth(284,296,d)
        const bank=-1.57000304660117+slope-.152138290318185*(1-smooth(0,8,Math.abs(d-284)))+grade*6*Math.tanh(side/6)
        bench+=w*(bank-bench)
      }
      const grade=bench+.22*grain*smooth(16,28,Math.abs(x-this.center(d)))
      surround+=(grade-surround)*smooth(172,235,d)*smooth(400,325,d)
      const side=x-this.center(d)
      const pitch=-1.62+.009*(d-323)+.047*side+.063*grain
      surround+=(pitch-surround)*smooth(299,318,d)*smooth(433,390,d)
      surround-=1.32*smooth(-3,-19,side)*smooth(296,303,d)*smooth(422,399,d)
      const green=this.rise+.012*v+.17*grain+.027*Math.max(0,u-14)
      surround+=(green-surround)*smooth(83,27,Math.hypot(u,v))
      surround+=.223*smooth(9,21,d)*smooth(82,38,d)
      const lawn=smooth(166,234,d)*smooth(328,302,d)*smooth(23-14*smooth(267,282,d),28,x)
      const height=.344+.007*(x-25)+.006*(282-d)+.091*grain
      surround+=lawn*(height-surround)
    }
    let putting = this.rise + .063*Math.sin(u*.21+this.number)*Math.cos(v*.29)
      + u*.004*Math.cos(this.number) + v*(.004+.006*Math.sin(this.number*2))
    if(this.number===18&&g<1){
      const across=.833*u+.554*v,along=-.554*u+.833*v
      putting=this.rise+.019*along+.0042*across
    }
    if(this.number===16&&g<1)putting=this.rise+.019*v+.023*u
    if(this.number===15&&g<1){
      const fall=.022*(v-1)*smooth(1.8,.5,u)*smooth(1.4,.66,v)*smooth(-5,-2,v)
      putting=this.rise+.022*v+.014*u+fall
    }
    if(this.number===14&&g<1){
      const across=.889*u-.458*v,along=.458*u+.889*v
      putting=this.rise+.007*across+.026*along
    }
    if(this.number===13 && g<1)putting=this.rise+.0023*v+.0065*u
    if(this.number===12 && g<1){
      putting=this.rise-.005*v+.003*u
    }
    if(this.number===11 && g<1){
      putting=this.rise-.011*v-.005*u
    }
    if(this.number===10 && g<1){
      putting=this.rise+.009*v-.014*u
    }
    if(this.number===9 && g<1){
      const bank=(x,w)=>.5*(x+Math.hypot(x,w))
      putting=this.rise+.045*v-.001*u+.034*bank(v-3.45,.11)-.018*bank(-v-1.5,.98)
      // The downslope beyond the cup falls toward the water. Round
      // the join with the flat shoulder so the ball can cross it in
      // either direction without a step in the surface normal.
      const shoulder=.4-u
      const fall=shoulder<-.09?0:shoulder>.09?shoulder:(shoulder+.09)**2/.36
      putting+=.011*fall*smooth(.32,3.28,-v)
        +.00205*smooth(3.55,6.1,-v)*smooth(.7,.32,u)
      // Crossfall left of the pin and a rounded high spot at the
      // top of the shoulder. A ball climbing onto it can break
      // left and hold, or run back down the face toward the pin.
      if(u<-.14&&v<2.1){
        const left=u<-.24?-u-.19:(u+.14)**2/.2
        putting+=.0050884960344364*left*smooth(2.1,-.64,v)
      }
      if(v>3.46){
        const across=u-.21,up=v-3.46
        const crest=.0016712341774614-.0031068251590252*up+.02879429276861*across
        putting+=smooth(0,.47,up)*crest*Math.exp(-across*across)
      }
    }
    if(this.number===8 && g<1){
      putting=this.rise+.012*v-.006*u
    }
    if(this.number===7 && g<1){
      putting=this.rise-.028*v-.0013*v*v+.009*u
    }
    if(this.number===6 && g<1){
      // The slope runs across the landing area and turns up
      // behind the hole. Soften the crossfall towards the front.
      const station=v< -7?-7+2*Math.tanh((v+7)*.5):v
      putting=this.rise+.01307125*v+.01191248*u+station*(.001113599*station-.002978997*u)
    }
    if(this.number===5 && g<1){
      putting=this.rise+.017*v+.002*u+.00045*u*u
    }
    if(this.number===4 && g<1){
      // The pin is on the raised back section. Putts from the approach
      // cross the upslope and turn slightly toward the water.
      const across=.957*u-.29*v,along=.29*u+.957*v
      putting=this.rise+.025*along-.003*across-.00083*across*across
    }
    if(this.number===2 && g<1){
      // A shoulder on the right side carries a missed putt away from
      // the pin. Integrating the slope keeps the surface and normals
      // continuous across the two changes in grade.
      const across=ca*u-sa*v,along=sa*u+ca*v
      const ramp=(a,k)=>Math.log1p(Math.exp(k*(a+across)))/k
      const bend=clamp(along,-3.5,3.5)
      putting=this.rise-.06903*(ramp(1.24,.5)-ramp(-6.74,7))-.00094*across
        +.01635*bend*(along-.5*bend)+.01253*along
    }
    const bunker = this.sand(x,d)
    if(this.number===12&&v<-5&&v>-22&&u>-18&&u<10){
      // The back wall of the trap is steep. The flat bottom holds the
      // first short splash and provides a level stance for the second.
      const lip=.76*smooth(.36,-.91,bunker)-.042*smooth(1.2,.17,Math.abs(bunker))
      const floor=.274*smooth(-1.51,-2.17,u)*smooth(-8,-10,v)*smooth(-17,-14,v)*smooth(.03,-.82,bunker)
      return putting*(1-g)+g*surround-lip-floor
    }
    let ground=tee*(putting*(1-g)+g*surround)
    if(this.number===10){
      const gallery=smooth(4,11,d)*smooth(41,18,d)
      ground+=gallery*(.84*smooth(-6,-14,x)-1.13*smooth(-1.2,3.6,x))
    }
    if(this.number===15&&d>225&&d<312){
      // Long slope below the gallery. The crossfall kicks a
      // downrange drive to the left before the shelf levels off.
      const side=x+4.27
      const w=smooth(225,259,d)*smooth(312,307,d)*smooth(26,10,Math.abs(side))
      const bank=-.76*(1-smooth(283,307,d))
      const grade=(.082-.016*smooth(278,304,d))*(1-smooth(294,311,d))
      const dip=.31*(smooth(288,305,d)-smooth(277,308,d))
      ground+=w*(bank+dip+9*grade*Math.tanh(side/9))
    }
    if(this.number===14){
      // A low shoulder on the inside of the turn and a stronger
      // right-to-left grade across the approach below the green.
      if(d>180&&d<260){
        const side=x+.121*d
        const w=smooth(180,218,d)*smooth(260,251,d)*smooth(30,12,Math.abs(side))
        const shoulder=-.96+.78*smooth(232,254,d)+.078*4.5*Math.tanh(side/4.5)
        ground+=w*(shoulder-.25*(1-smooth(0,13,Math.abs(d-244))))
      }
      // Lower the right shoulder into a string of small traps.
      if(x> -19.75&&x<20&&d>229&&d<273){
        const shelf=smooth(-19.75,-8,x)*smooth(20,7,x)*smooth(229,242,d)*smooth(273,258,d)
        const level=.213-.037*(d-251)+.004*x+.051*grain+.016*smooth(2,7,x)
        ground+=shelf*(level-ground)
      }
      const along=.458*u+.889*v,across=.889*u-.458*v
      if(along> -80&&along< -30.65){
        const w=smooth(-80,-53,along)*smooth(-30.65,-40,along)*smooth(22,11,Math.abs(across))
        ground+=w*(-.46+.135*5.5*Math.tanh(across/5.5)-.185*(1-smooth(0,8,Math.abs(along+46))))
      }
    }
    if(this.number===3){
      ground+=fairwayBank(x+30.918366215319,d-250.46114354034,
        -.18828749362,.00645733756989,.0851006822967,.0999195473241,-.213064855124)
      // The shoulder on the outside carries a chain of three traps.
      // Keep its slope separate from the runout of the opening iron.
      const outer=smooth(191,220,d)*smooth(322,301,d)*smooth(0,10,x+23+.81*(d-249))
      const verge=3.34+.023*(d-241)+.17*grain+.26*smooth(4,21,x)
      ground+=outer*(verge-ground)
      const shoulder=smooth(194,225,d)*smooth(276,263,d)
      const lip=2.76-.013*(d-241)+.21*grain+.77*smooth(-12,8,x)
      const bank=smooth(0,6,x+18.05+.24*(d-223))*smooth(13,-6,x)
      ground+=shoulder*bank*(lip-ground)
      const runout=smooth(251,258,d)*smooth(272,262,d)*smooth(-38,-29,x)*smooth(-11,-18,x)
      ground+=runout*(2.59+.21*grain-ground)
      const wooded=smooth(112,171,d)*smooth(214,181,d)*smooth(-37,-11,x)*smooth(101,76,x)
      const ridge=5.42+.35*grain+.045*x
      ground+=wooded*(ridge-ground)
      const opening=smooth(118,149,d)*smooth(227,205,d)*smooth(-3,9,x)*smooth(45,30,x)
      ground+=opening*(2.51+.19*grain-ground)
      const seats=smooth(194,217,d)*smooth(258,245,d)*smooth(-47,-54,x)*smooth(-96,-79,x)
      ground+=seats*(1.86-.019*(d-221)+.11*grain-ground)
    }
    if(this.number===17){
      // The gallery drops away to the right as the bank rises on the
      // clubhouse side. Keep the first pad and its ball lie level.
      ground-=.88*smooth(6,14,x)*smooth(9,29,d)*smooth(84,41,d)
      const grade=smooth(-17,-34,x)*smooth(27,46,d)*smooth(85,56,d)
      ground+=(3.56+.18*grain-ground)*grade
    }
    if(this.number===4)ground+=fairwayBank(x-14.861756890668,d-278.6560304202,
      .364556149656,.0591372826981,-.0589894809806,-.0181697988915,.0420484416608)
    // On eight the tee is near the height of the landing ledge,
    // well above the green across the ravine.
    if(this.number===8)ground+=9*smooth(163,35,d)
    if(this.number===1&&d>198){
      const across=.844*u-.537*v,along=.537*u+.844*v
      ground=firstApproach(across,along,putting,ground,green)
      if(along> -34)return ground-firstLip(bunker)
    }
    if(this.number===1&&d>251&&d<286&&x>5&&x<24){
      const shelf=smooth(251,261,d)*smooth(286,281,d)*smooth(5,9,x)*smooth(24,20,x)
      const depth=.76-.64*shelf
      return ground-depth*smooth(1.9,-1.7,bunker)+(.10-.082*shelf)*smooth(1.6,.25,Math.abs(bunker))
    }
    if(this.number===14&&d>231&&d<295&&bunker<2){
      return ground-.52*smooth(.91,-1.8,bunker)+.094*smooth(.88,.13,Math.abs(bunker))
    }
    if(this.number===13&&d>218&&d<330&&bunker<2){
      return ground-.68*smooth(1.04,-1.94,bunker)+.096*smooth(1.42,.17,Math.abs(bunker))
    }
    if(this.number===2&&d>252&&d<301&&x>-15&&x<6&&bunker<2){
      return ground-.19*smooth(.7,-1.12,bunker)+.067*smooth(.76,.06,Math.abs(bunker))
    }
    if(this.number===3&&d>194&&d<300&&bunker<2){
      return ground-.43*smooth(.96,-1.75,bunker)+.12*smooth(1.52,.12,Math.abs(bunker))
    }
    if(this.number===6&&u< -4&&v> -20&&v<8&&bunker<2){
      const shelf=smooth(-8,-14,u)
      const lip=.24+.26*shelf
      const bench=.21-.265*shelf-.135*smooth(-10,-3,v)
      return ground+bench*smooth(1.94,.55,bunker)-lip*smooth(1.28,-1.86,bunker)
        +.07*smooth(1.41,.01,Math.abs(bunker))
    }
    if(this.number===9&&d>214&&d<381&&bunker<2){
      return ground-.35*smooth(.99,-1.63,bunker)+.061*smooth(.84,.04,Math.abs(bunker))
    }
    if(this.number===6&&d>240&&d<304&&bunker<2){
      // The traps follow the slope. Leave a shallow face below a
      // raised rim so the upper edge remains exposed from the tee.
      return ground-.23*smooth(.63,-1.17,bunker)+.114*smooth(.86,.01,Math.abs(bunker))
    }
    const edge=this.shore(x,d)
    if(this.number===18&&d>114&&d<309&&x< -7){
      // Beyond the tee the outer bank falls to the lower foreshore.
      // Continue the crossfall beside the drive into the rocks.
      const cut=10*smooth(229,202,d)
      const w=smooth(114,192,d)*smooth(309,284,d)*smooth(-17+cut,-26+cut,x)
      const bank=-.45-2.12*smooth(192,265,d)+.048*(x+27)+.12*grain
      ground+=w*(bank-ground)
    }
    if(this.number===18&&edge<2){
      // A narrow shelf of sand sits above the rocks. Without the
      // lip a ball in the bunker can finish under the water plane.
      ground+=.25*smooth(315,325,d)*smooth(364,354,d)*smooth(2,1,edge)
    }
    // Roll the ground behind the front sand fingers. Their overhead
    // outline stays fixed while the raised lips vary in the reverse pan.
    if(this.number===17&&v<0&&v> -29&&x> -34&&x<4&&green>.01){
      const z=-v
      const mound=(cx,cz,w,h)=>Math.exp(-(((x-cx)/w)**2+((z-cz)/h)**2))
      const near=.38*mound(-3.8,9.5,3.3,4.9)+.38*mound(-6.8,10,3.7,5.2)
        +.28*mound(-10.5,7.1,4.8,4.7)+.52*mound(-16,4.2,4.8,4.1)
        +.31*mound(-20,2,4.3,4.1)-.28*mound(-24,2.6,3.1,3.8)
      const far=-.24*mound(-24.5,6.8,3.4,4.3)+.16*mound(-20.6,8.3,3.7,3.1)
        -.27*mound(-17.7,10.8,3.1,3.4)+.43*mound(-16,15,3.3,2.8)
        -.27*mound(-12.5,13,3.2,3.5)+.49*mound(-25.5,9.3,3.1,3.2)+.19*mound(-20,13.7,3.7,4.9)
      const lip=.21*mound(-20.8,2.6,6.2,4.2)*smooth(-1.52,1.24,bunker)
      ground+=(near+far+lip)*smooth(.01,1.81,green)*smooth(0,2.6,z)*smooth(29,24,z)*smooth(-34,-30,x)*smooth(4,1,x)
    }
    const grass = ground - .76*smooth(1.9,-1.7,bunker) + .10*smooth(1.6,.25,Math.abs(bunker))
    if(this.number===1&&d<52&&edge>2)return firstTeeGrade(this,x,d,grass,teeDistance)
    const bluff=this.number===9?smooth(449,466,d)*smooth(555,520,d):0
    if(edge>2+2*bluff)return grass
    if(this.number===4||this.number===5||this.number===9||this.number===10){
      const face=smooth(1.4+2.6*bluff,-4.8-1.8*bluff,edge)
      let beach=this.sea+1.22+.11*Math.sin(1.11*x+.27*d)-.176*(-edge-4.8)
      if(this.number===9){
        // The rocky cliff is more irregular than the waterline. Grade
        // the last part of the beach to a continuous, gently curved bay.
        const shore=64+.142*(d-461)+16*smooth(483,569,d)+1.46*Math.sin(.053*d)
        const cove=smooth(376,451,d)*smooth(644,604,d)*smooth(-7,-15,edge)
        const strand=this.sea+1.22+.057*Math.sin(.29*x+.161*d)-.075*(-edge-4.8)
        beach=strand+cove*(this.sea+.036*(shore-x)+.011*Math.sin(.216*d)-strand)
      }
      const texture=Math.sin(1.61*d+Math.sin(x))*.68+.28*Math.sin(5.6*d+3*x)
      return grass+(beach-grass)*face+texture*face*(1-face)*(3+1.43*bluff)
    }
    if(this.number===6||this.number===7){
      const face=smooth(2,-8,edge)
      const vein=Math.sin(.82*x-.34*d)+.62*Math.cos(.43*x+.69*d)+.42*Math.sin(2.53*x+.96*d)
      return grass+(this.sea-1.3-grass)*face+vein*face*(1-face)*5.71
    }
    if(this.number===8&&d>166&&d<370){
      const face=smooth(2,-6,edge)
      const shelf=smooth(284,322,d)
      const stone=Math.sin(.5*x+.86*d)+.6*Math.cos(.76*d-.47*x)+.23*Math.sin(2.4*x+1.4*d)
      const strata=Math.sin(.72*grass+.13*d+.33*x)+.36*Math.cos(1.7*x-2.26*d)
      const wall=face*(1-face)*((1.2+2.8*shelf)*stone+2.4*strata)*smooth(166,206,d)*smooth(370,354,d)
      return grass+(this.sea-1.3+.68*Math.sin(1.3*d)*Math.cos(.9*x)-grass)*face+wall
    }
    const cliff=smooth(2,-6,edge)
    return grass*(1-cliff)+cliff*(this.sea-1.3+.68*Math.sin(1.3*d)*Math.cos(.9*x))
  }

  normal(x,z,out=new Vector3()) {
    const h=.025
    return out.set(this.height(x-h,z)-this.height(x+h,z),2*h,this.height(x,z-h)-this.height(x,z+h)).normalize()
  }

  out(x,z) {
    return z>36 || -z>this.length+64 || Math.abs(x-this.center(-z))>94
  }
}
