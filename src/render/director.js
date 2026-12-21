import { lastGreenCamera } from './last-green.js'
import { samplePath } from './camera-path.js'
import { firstChipCamera, firstPuttCamera } from './first-short-game.js'
import { Vector3 } from 'three'
import { firstReactionCamera, isFirstReaction } from './first-reactions.js'
import { GREEN_TURN } from '../game/course.js'
import { aceCamera, finishCamera, turnCamera, pumpCamera, saluteCamera, pitchReactionCamera } from './turn.js'
import { grandstandCamera, highlightCamera } from './highlight.js'
import { openingCamera, fourthCamera } from './opening.js'
import { clamp, smooth } from '../game/physics.js'

const v=(...args)=>new Vector3(...args)
// Opening fairway. Match the two trap rims and the parallax of the oak
// and roof as the camera drops behind the ball. Frames from first bounce,
// downward tilt, pan from initial heading, and depth along the optical axis.
const descent=[
  [-45,0.38454,-0.00781,19.9032],
  [-39,0.48346,-0.00712,20.6898],
  [-30,0.55369,0.00293,21.8993],
  [-21,0.57142,0.00625,22.1353],
  [-12,0.59749,-0.00518,21.2487],
  [-6,0.61594,-0.02305,20.3241],
  [0,0.62874,-0.04131,19.2970],
  [5,0.62231,-0.04268,17.2326],
  [10,0.59465,-0.03254,15.7624],
  [15,0.54972,-0.02379,15.2071],
  [20,0.49238,-0.01157,14.7624],
  [25,0.42582,0.00676,14.1767],
  [30,0.35786,0.02573,13.5967],
  [35,0.30612,0.03473,13.0604],
  [40,0.27009,0.04420,12.5286],
  [45,0.24700,0.05102,11.9526],
  [51,0.23114,0.05690,11.2716],
  [58,0.22139,0.06473,10.5603],
  [66,0.21512,0.07429,9.8258],
  [76,0.21140,0.08566,9.0601],
  [91,0.20953,0.10314,8.1342],
  [106,0.20549,0.11576,6.9145],
  [121,0.20368,0.12586,6.1159],
  [136,0.20209,0.13257,5.4748],
  [151,0.19961,0.13620,4.8950],
  [166,0.19933,0.13889,4.7397],
  [181,0.19900,0.13909,4.6785],
  [196,0.19895,0.13974,4.6694],
]

// Chase camera fitted to the first fairway landing. The coordinates describe
// framing relative to the moving ball, in seconds from first ground contact.
// Time, horizontal setback, elevation, screen X/Y in 640x360, pan relative to aim.
const follow=[
  [-2.3,47,20,320,241,-.01],
  [-1.5,35,21.2,320,232,-.01],
  [-.83,22,22,320,201,-.013],
  [-.17,14.7,26,320,200,-.013],
  [0,13.8,25,320,203,-.013],
  [.5,11.8,19,333,146,0],
  [.86,11.6,8.2,342,168,.017],
  [1.17,11.4,3.9,350,188,.029],
  [1.83,10,2.45,369,220,.071],
  [2.5,9.3,2.55,387,232,.106],
  [3.17,9,2.78,393,244,.127],
  [3.83,8.6,3.02,385,257,.15],
  [4.5,8.1,3.24,368,270,.176],
  [5.2,7.5,3.35,341,278,.19],
  [6,7.3,3.38,320,278,.2]
]
// The wedge stays in the air through a much steeper descent, then checks
// and rolls back. The landing camera swings around to the player's right.
const approach=[
  [-1.65,24,25,320,244,-.21],
  [-1.04,19,26,321,232,-.21],
  [-.55,14,25,321,221,-.225],
  [-.045,11,20,321,215,-.25],
  [.45,8,8.2,318,218,-.28],
  [.95,7.25,3.45,300,268,-.32],
  [1.45,7.1,3.02,286,287,-.34],
  [2.45,7.25,3.13,286,292,-.317],
  [3.45,7.8,3.2,315,292,-.30],
  [4.1,8,3.3,320,290,-.29]
]


// The background peaks before the player lowers his hands. Parallax
// against the tee markers and sign reveals the crane lift at the finish.
// Frames after contact, pan, tilt, lift and distance along the aim line.
const firstDrive=[
  [0,0,0,0,0],[1.875,.0001,.0009,0,0],
  [6.875,.003,.0135,.0018,-.0026],[11.875,.0088,.0357,.0036,-.006],
  [16.875,.0139,.0535,.0036,-.008],[21.875,.0168,.0644,.004,-.0084],
  [31.875,.0191,.0752,.004,-.013],[41.875,.0193,.0804,.003,-.016],
  [61.875,.0175,.0851,.005,-.028],[71.875,.016,.0855,.016,-.031],
  [81.875,.0142,.085,.034,-.026],[101.875,.0102,.0792,.084,-.01],
  [121.875,.0073,.0709,.131,.0165],[141.875,.0047,.0598,.174,.0454],
  [161,.0025,.047,.208,.076]
]

// First approach. The broadcast widens the field of view
// through the rise and tightens again as the ball falls. Frame relative
// to impact, optical pitch, yaw relative to aim, focal length, then
// forward, vertical and lateral camera travel in metres.
const checkingFade=[
  [0,-.045,.02165,554,0,0,0],
  [4.75,-0.033896,0.023166,550.21,0,-.004,0],
  [9.75,0.000133,0.014752,544.98,.003,-.02,0],
  [13.75,0.036214,0.003143,536.52,.026,-.028,0],
  [19.75,0.082949,-0.011781,518.72,.11,-.02,0],
  [24.75,0.110185,-0.020798,501.85,.2,-.005,0],
  [30.75,0.135273,-0.027772,490.02,.273,.011,0],
  [39.75,0.159926,-0.033036,484.38,.336,.019,-.004],
  [54.75,0.184303,-0.034354,480.23,.368,.026,-.009],
  [70.75,0.192307,-0.029891,482.38,.379,.046,-.012],
  [82.75,0.191609,-0.023249,485.58,.387,.071,-.013],
  [98.75,0.179580,-0.012892,490.94,.4,.106,-.013],
  [116.75,0.157082,-0.004868,495.79,.423,.145,-.012],
  [132.75,0.129926,-0.003638,500.17,.49,.182,-.009],
  [148.75,0.085837,-0.009026,486.17,.67,.238,0],
]

// The first survey rises almost vertically before it accelerates over
// the gallery. Time and attitude estimated from 571 feature tracks.
// Frame, station, altitude, downward tilt, bearing, focal length and
// target label row at the reference height of 360 pixels.
const survey=[
  // Follow the rail and stool through the lift, joining the bunker track at 378.
  [342,-4.287,1.341,0.04035,0.03391,552.69,161],
  [343,-4.239,1.376,0.03574,0.03401,551.60,163],
  [346,-4.138,1.750,0.02234,0.03421,549.08,171],
  [350,-3.990,2.482,0.00705,0.03422,547.00,183],
  [354,-3.815,3.319,-0.00377,0.03411,543.54,192],
  [356,-3.365,3.701,-0.00847,0.03411,540.40,195],
  [358,-2.567,4.092,-0.01250,0.03421,536.26,197],
  [359,-2.008,4.338,-0.01376,0.03429,534.32,198],
  [362,0.799,5.802,-0.01310,0.03466,526.69,199],
  [366,8.818,9.363,-0.00239,0.03486,513.66,199],
  [370,22.768,13.459,0.01333,0.03411,500.12,197],
  [374,41.361,16.600,0.02958,0.03295,489.53,196],
  [378,60.870,18.293,0.04643,0.03202,486.61,195],
  [385,96.978,19.768,0.08001,0.03026,490.53,199],
  [392,131.489,20.040,0.11618,0.02338,495.33,210],
  [397,151.652,20.235,0.15042,0.02154,499.02,224],
  [402,166.805,20.317,0.20093,0.02016,498.28,238],
  [407,176.177,20.503,0.28206,0.01820,497.64,240],
  [412,179.372,20.600,0.35210,0.01700,500.17,223],
  [416,179.866,20.684,0.36567,0.01752,499.24,215],
  [421,179.126,20.75,0.36950,0.01559,498.68,216],
  [428,178.859,20.758,0.37464,0.01841,503.49,216],
  [438,178.519,20.738,0.38914,0.00835,496.94,216],
  [448,178.088,20.734,0.39149,0.00028,490.26,215],
]

export function openingSurvey(frame){
  return samplePath(survey,clamp(frame,342,448))
}

// First approach. The lift starts while the guide is still visible.
// The camera backs away from the ball before moving over the gallery.
// Frame, distance along the shot, height, tilt, yaw, focal length,
// then target and pin label rows in the 640 × 360 recording.
const wedgeSurvey=[
  [942,-4.550,1.466,.04500,.02165,554.00,158,80],
  [945,-5.000,1.765,.03200,.02000,511.17,163,85],
  [949,-6.647,2.670,.00279,.01900,514.05,178,100],
  [954,-8.051,4.173,-.01100,.01700,514.60,194,116],
  [960,-7.685,6.077,-.01258,.01300,513.97,203,125],
  [966,-3.456,7.924,.00843,.00790,512.28,204,126],
  [973,6.558,9.584,.04245,.00179,507.52,202,124],
  [979,17.936,10.543,.07522,-.00327,503.59,201,123],
  [985,31.010,11.151,.11064,-.00394,498.73,204,126],
  [991,43.702,11.569,.15202,-.00471,493.85,211,133],
  [997,54.360,11.892,.20496,-.00556,490.45,224,146],
  [1002,60.762,12.129,.26347,-.00591,489.60,232,154],
  [1006,64.046,12.287,.31851,-.00613,490.42,232,145],
  [1010,65.725,12.405,.36744,-.00769,493.29,225,129],
  [1014,66.275,12.481,.39269,-.00952,494.77,217,117],
  [1017,66.287,12.523,.39400,-.01081,495.09,215,114],
  [1021,66.287,12.523,.39400,-.01085,495.28,215,114]
]

// Horizontal travel of the flag as the aim shifts left. Pivot about
// the ball so the close sand trap travels further than the far gallery.
const wedgeAim=[
  [1093,0],[1098,-3],[1099,-3],[1123,-3],[1124,-3],[1129,3],[1137,17],[1149,36],
  [1157,46],[1160,48],[1161,48],[1213,48],[1214,48],[1220,55],[1221,55],[1273,55]
]

export function approachSurvey(frame){
  const [,station,altitude,tilt,yaw,focal,targetRow,pinRow]=samplePath(wedgeSurvey,clamp(frame,942,1021))
  const shift=samplePath(wedgeAim,clamp(frame,1093,1273))[1]
  const pinColumn=319+7*smooth(953,1017,frame)+shift
  const turn=.038*(1-smooth(954,1002,frame))-.000786*shift
  return {station,altitude,tilt,yaw,focal,targetRow,pinRow,pinColumn,turn}
}

// Reverse angle from the far side of the second cup. During the long roll
// the operator cranes down, then looks straight down and turns with the break.
// Near vertical, the orientation comes from the shadow and turf rotation.
// Ball velocity alone loses the bearing as the putt slows to a stop.
// Frame, yaw, pitch, optical depth (metres), ball X/Y (640 x 360).
const downhill=[
  [4776,-1.024,-.018,8.26,320,238],
  [4785,-1.055,-.024,7.73,316,242],
  [4815,-1.156,-.044,5.75,316,254],
  [4860,-1.311,-.066,4.14,316,276],
  [4920,-1.57,-.192,3.98,319,306],
  [4950,-1.588,-.238,3.60,320,321],
  [5010,-1.499,-.351,2.83,322.1,346.3],
  [5040,-1.47,-.441,2.62,322.3,353.2],
  [5055,-1.424,-.496,2.54,322.7,353.2],
  [5064,-1.392,-.534,2.51,322.8,352.2],
  [5077,-1.276,-.646,2.46,323,348.1],
  [5100,-1.082,-.879,2.39,323.4,336.3],
  [5130,-.827,-1.143,2.33,324.2,311.9],
  [5145,-.647,-1.247,2.30,324.3,299.6],
  [5160,-.428,-1.331,2.29,324.2,289.9],
  [5175,-.167,-1.398,2.28,324.2,284.3],
  [5190,.066,-1.449,2.27,324,284.2],
  [5205,.235,-1.508,2.26,323.9,288.3],
  [5220,.376,-1.55,2.26,323.6,293.3],
  [5235,.487,-1.567,2.26,323.2,297.4],
  [5250,.556,-1.57,2.27,321.9,300.8],
  [5265,.581,-1.57,2.28,321.2,303.8],
  [5283,.584,-1.57,2.29,320.8,305.3],
  [5305,.584,-1.57,2.29,320.8,305.3]
]
function puttingCamera(camera,r){
  if(r.replay.index===64)return trackingCamera(camera,r,eighteenthPutt,v(9.78018,2.21047,3.61484),521.5)
  const [,yaw,pitch,depth,x,y]=samplePath(downhill,Math.min(5305,r.replay.frame))
  camera.rotation.set(pitch,-yaw-GREEN_TURN,0)
  const focal=180/Math.tan(camera.fov*Math.PI/360)
  const ray=v((x-320)/focal,(180-y)/focal,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(r.current).addScaledVector(ray,-depth)
}

// The iron is filmed from behind the cup. The first pan starts in the sky,
// turns through the low sun, and settles with the pin left of the ball.
const reverseIron=[
  [4010,3.101,.424],[4020,3.125,.398],[4035,3.18,.334],
  [4050,3.293,.172],[4060,3.395,-.06],[4065,3.437,-.089],
  [4095,3.589,-.1],[4110,3.658,-.109],[4140,3.784,-.124],
  [4185,3.921,-.129],[4200,3.945,-.129],[4245,3.968,-.133]
]

function ironCamera(camera,r){
  const [,pan,pitch]=samplePath(reverseIron,clamp(r.replay.frame,4010,4245))
  camera.fov=43.16
  camera.position.copy(r.course.pin).add(v(5.44,2.32,-7.2))
  camera.rotation.set(pitch,-pan,0)
}

// On the two long landings the background moves in opposite directions.
// Each row holds frame, pan relative to the flight line, pitch, optical
// depth and the ball's measured screen coordinates.
const secondDrive=[
  [3330,2.68,.213,58,320,192],[3345,2.68,.187,49,320,189],
  [3360,2.68,.125,42,320,189],[3375,2.68,.009,36,320,203],
  [3390,2.674,-.11,30,320,196],[3420,2.65,-.114,24,319,200],
  [3450,2.59,-.124,19,316,211],[3480,2.47,-.139,15,314,225],
  [3510,2.29,-.142,12.4,313,242],[3540,2.12,-.152,11,315,251],
  [3555,2.065,-.156,10.6,316,254],[3585,2.03,-.156,10.4,320,254]
]
const thirdDrive=[
  [6801,-2.71,.208,53,320,190],[6810,-2.71,.196,49,320,190],
  [6825,-2.714,.156,41,320,194],[6840,-2.72,.087,34,320,198],
  [6855,-2.73,-.06,26,320,201],[6870,-2.722,-.08,23,320,200],
  [6900,-2.692,-.078,19,320,202],[6930,-2.62,-.08,16,323,214],
  [6945,-2.565,-.081,14.4,325,224],[6960,-2.48,-.084,13,327,233],
  [6975,-2.38,-.086,12,328,240],[6990,-2.275,-.091,11.4,329,247],
  [7005,-2.174,-.093,11.1,328,251],[7020,-2.09,-.097,10.9,326,254],
  [7035,-2.02,-.099,10.8,324,255],[7050,-1.97,-.101,10.65,322,255],
  [7075,-1.946,-.103,10.55,320,256]
]
const thirdWedge=[
  [7452,2.46,.441,9.4,148,533],[7470,2.426,.394,9.36,163,512],
  [7485,2.34,.263,9.27,202,455],[7494,2.22,.06,9.1,266,337],
  [7500,2.154,-.078,9.04,305,266],[7515,2.079,-.096,9.01,346,255],
  [7530,1.995,-.109,8.98,390,250],[7545,1.965,-.111,8.96,405,249],
  [7575,1.959,-.115,8.96,408,247]
]

const fourthDrive=[
  [8988,-2.55,.223,51,320,186],[9000,-2.525,.206,45,320,186],
  [9015,-2.48,.15,37,321,192],[9030,-2.416,.037,28,322,203],
  [9045,-2.36,-.079,23,322,205],[9075,-2.286,-.084,18,324,217],
  [9105,-2.204,-.091,14,327,232],[9135,-2.105,-.1,12,329,246],
  [9165,-2.008,-.105,11,326,253],[9195,-1.95,-.109,10.69,321,256],
  [9210,-1.945,-.109,10.67,320,256]
]
// Solve from the apparent flag height and separation of cup and ball
// during the descending crane move. The pin is the optical anchor here.
const fourthPitch=[
  [9503,.211,-.485,43.38,334,181],[9510,.207,-.470,39.84,334,159],
  [9525,.172,-.439,36.71,335,114],[9540,.116,-.373,32.78,343,128],
  [9555,.079,-.314,29.56,350,142],[9570,.031,-.285,27.43,356,154],
  [9585,-.006,-.250,25.09,362,164],[9600,-.056,-.234,23.55,368,171],
  [9615,-.085,-.218,21.79,372,177],[9630,-.113,-.204,20.64,375,182],
  [9645,-.149,-.197,19.92,380,186],[9660,-.177,-.187,19.26,385,189]
]

// In the fifth-hole crane move the camera overtakes the descending ball
// and drops almost to head height. Track the flag throughout the move.
const fifthIron=[
  [11048,-.134,-.533,79.28,348,193],[11055,-.118,-.578,69.23,341,174],
  [11070,-.094,-.641,55.60,325,143],[11085,-.11,-.66,47.01,316,127],
  [11100,-.184,-.686,35.27,311,99],[11115,-.212,-.373,25.68,305,101],
  [11130,-.253,-.307,17.48,294,149],[11145,-.281,-.229,14.36,280,184],
  [11160,-.31,-.236,12.88,266,202],[11175,-.337,-.238,11.69,250,216],
  [11190,-.35,-.235,10.68,231,229],[11205,-.346,-.23,9.71,210,243],
  [11220,-.324,-.221,8.79,187,257],[11235,-.296,-.216,7.95,164,270],
  [11250,-.234,-.21,7.21,143,281],[11265,-.179,-.205,6.72,127,291],
  [11280,-.154,-.2,6.47,117,296],[11295,-.143,-.2,6.42,113,299]
]
// The camera swings from the incoming drive to a low view uphill. The
// heading changes most quickly as the ball runs past the camera operator.
const sixthDrive=[
  [12240,-2.74,.345,55,320,196],[12255,-2.702,.324,43,322,203],
  [12270,-2.63,.293,31,330,210],[12285,-2.47,.221,19,339,225],
  [12293,-2.32,.011,13.5,342,246],[12300,-2.155,-.112,10.8,344,225],
  [12315,-1.79,-.134,7.9,357,219],[12330,-1.27,-.128,7.2,372,206],
  [12345,-.83,-.092,7.7,356,246],[12360,-.52,-.079,9.6,338,251],
  [12375,-.33,-.065,11.9,331,247],[12390,-.224,-.054,14.5,327,245],
  [12405,-.15,-.052,16.7,323,244],[12420,-.094,-.051,18.9,320,243],
  [12435,-.055,-.05,20.9,320,243],[12450,-.024,-.05,22.4,320,242],
  [12480,.02,-.05,25.2,320,241],[12510,.041,-.05,26.7,320,240],
  [12535,.048,-.05,27.1,320,240]
]
const sixthIron=[
  [12929,-2.77,.24,12.07,486,378],[12930,-2.768,.238,12.1,481,371],
  [12945,-2.722,.2,12.5,458,351],[12960,-2.621,.049,13.6,414,287],
  [12975,-2.513,-.075,14.2,371,234],[12990,-2.43,-.091,14.3,338,229],
  [13005,-2.334,-.099,14.3,300,227],[13020,-2.267,-.091,14.2,272,227],
  [13035,-2.203,-.092,14.1,247,227],[13050,-2.14,-.093,13.9,222,227],
  [13065,-2.091,-.094,13.7,201,227],[13080,-2.061,-.097,13.6,189,227],
  [13095,-2.06,-.097,13.55,189,227]
]

// The camera beside the back bunker stays on its tripod. Pan with
// the wedge, then ease to a stop with the flag on the right.
const seventhPan=[
  [14711,-3.028,.435],[14715,-3.018,.413],[14730,-2.99,.356],
  [14745,-2.951,.233],[14750,-2.923,.158],[14754,-2.891,.068],
  [14757,-2.872,-.018],[14760,-2.858,-.056],[14766,-2.852,-.069],
  [14775,-2.839,-.070],[14790,-2.828,-.070],[14835,-2.828,-.070]
]

function seventhWedge(camera,r){
  const [,yaw,pitch]=samplePath(seventhPan,clamp(r.replay.frame,14711,14835))
  camera.fov=2*Math.atan(180/520)*180/Math.PI
  camera.position.copy(r.course.pin).add(v(4.91,2.06,-6.47))
  camera.rotation.set(pitch,-yaw,0)
}

const eighthDrive=[
  [16384,.114,-.673,43.44,320,180],[16395,.119,-.724,34.22,320,185],
  [16410,.107,-.841,22.44,320,197],[16418,.093,-.856,16.73,321,204],
  [16425,.076,-.662,13.85,323,194],[16440,.052,-.316,11.13,325,194],
  [16455,.038,-.242,9.52,326,202],[16470,.029,-.217,8.3,327,213],
  [16485,.023,-.206,7.72,327,224],[16500,.017,-.196,7.25,327,231],
  [16515,.014,-.19,6.83,327,237],[16530,.011,-.186,6.45,327,241],
  [16560,.009,-.177,6.12,324,247],[16590,.008,-.175,5.98,320,247]
]
const eighthPan=[
  [17050,3.382,.767],[17055,3.365,.756],[17070,3.3,.695],
  [17085,3.193,.543],[17096,3.064,.328],[17100,3.034,.174],
  [17105,2.942,.003],[17109,2.916,-.064],[17115,2.875,-.091],
  [17130,2.835,-.082],[17145,2.809,-.082],[17160,2.794,-.082],
  [17175,2.786,-.082],[17190,2.784,-.082]
]
function eighthIron(camera,r){
  const [,yaw,pitch]=samplePath(eighthPan,clamp(r.replay.frame,17050,17190))
  camera.fov=2*Math.atan(180/520)*180/Math.PI
  camera.position.copy(r.course.pin).add(v(-3.94,2.39,-9.61))
  camera.rotation.set(pitch,-yaw,0)
}

// The ball runs away to camera right on the ninth, then disappears into
// the long grass. The wedge chase passes close behind the flagstick.
const ninthDrive=[
  [18448,-.044,-.525,48,321,216],[18450,-.041,-.551,46,322,219],
  [18465,-.032,-.697,34.4,321,195],[18480,-.025,-.823,24.9,321,199],
  [18495,-.028,-.909,17.5,321,199],[18510,-.034,-.832,14.4,322,161],
  [18525,-.039,-.49,12.6,327,119],[18540,-.044,-.301,11.3,333,186],
  [18555,-.042,-.237,10.64,353,186],[18570,-.04,-.197,10.2,365,202],
  [18585,-.037,-.191,10.1,373,220],[18600,-.033,-.19,9.97,382,229],
  [18615,-.029,-.188,9.79,392,226],[18630,-.022,-.186,9.4,402,235],
  [18660,-.013,-.184,9.3,422,241],[18690,-.002,-.181,9.21,437,238],
  [18720,.011,-.179,8.99,447,240],[18735,.019,-.178,8.63,445,241],
  [18750,.027,-.177,8.36,433,247],[18765,.034,-.173,8.25,422,250],
  [18780,.039,-.171,8.18,414,253],[18810,.044,-.171,8.1,409,254]
]
const ninthWedge=[
  [19193,.019,-.52,37.41,320,207],[19200,.021,-.55,32,320,202],
  [19215,.019,-.677,23.42,320,202],[19228,.014,-.823,17.45,321,205],
  [19235,.006,-.791,15.1,322,183],[19245,-.004,-.585,11.91,322,152],
  [19260,.048,-.284,8.67,322,205],[19275,.079,-.217,6.98,323,233],
  [19290,0.098,-0.199,7.12,322,239],[19305,0.098,-0.213,6.73,321,245],
  [19320,0.094,-0.219,6.46,320,254],[19335,0.083,-0.236,6.25,320,262],
  [19350,0.062,-0.247,6.14,320,268],[19365,0.049,-0.268,5.87,320,275],
  [19395,0.041,-0.283,5.52,320,280],[19410,0.042,-0.275,5.58,320,282],
  [19440,0.059,-0.21,5.93,320,286],[19485,0.1031,-0.169,5.7,320,291],
  [19530,0.1134,-0.163,5.84,320,289],[19590,0.1074,-0.164,5.93,320,286]
]

// The operator looks back up the tenth. Pan and pitch come from the
// motion of the trees and shoreline, which stay visible through the turn.
const tenthDrive=[
  [21529,2.795,.354],[21540,2.806,.346],[21555,2.857,.3],
  [21570,2.92,.222],[21580,2.972,.121],[21585,2.993,.108],
  [21600,3.016,.105],[21615,3.036,.108],[21630,3.057,.108],
  [21645,3.062,.108],[21660,3.059,.103],[21675,3.047,.1],
  [21690,3.024,.095],[21705,2.983,.09],[21720,2.923,.08],
  [21735,2.839,.073],[21750,2.73,.057],[21765,2.569,.042],
  [21780,2.384,.025],[21795,2.189,.012],[21810,2.017,.002],
  [21825,1.878,-.006],[21840,1.787,-.013],[21855,1.726,-.018],
  [21870,1.693,-.021],[21885,1.681,-.021]
]
const eleventhDrive=[
  [23359,3.1722,.3323],[23370,3.1812,.2844],[23385,3.1984,.1365],
  [23394,3.213,-.005],[23400,3.2242,-.0094],[23415,3.2424,-.015],
  [23430,3.2677,-.0174],[23445,3.2987,-.0185],[23460,3.3315,-.0231],
  [23475,3.3746,-.0278],[23490,3.4285,-.0268],[23505,3.4874,-.0232],
  [23520,3.5535,-.0281],[23535,3.6119,-.0305],[23550,3.6544,-.0337],
  [23565,3.6687,-.0334],[23595,3.6687,-.0334]
]

// The iron comes toward the operator on the back edge of the green.
// Pan through the descent and arrest the move as it embeds in the sand.
const twelfthIron=[
  [25519,3.09,.368],[25530,3.073,.321],[25545,3.041,.221],
  [25560,3.002,.058],[25566,2.979,-.047],[25571,2.958,-.133],
  [25575,2.948,-.152],[25590,2.947,-.155],[25622,2.947,-.155]
]

// Surveyed cup and tip positions in the replay constrain the zoom at
// each instant. The original scoring camera dollies instead.
const bunkerZoom=[
  [26282,0.4711,-0.0743,545],[26330,0.4711,-0.0743,545],[26340,0.4682,-0.0213,549],
  [26355,0.4458,0.0576,579],[26370,0.3913,0.0363,746],[26385,0.3674,0.0319,873],
  [26400,0.3532,0.0231,1007],[26415,0.3454,0.0128,1156],[26430,0.3397,0.0056,1290],
  [26445,0.3346,0.0004,1408],[26460,0.3307,-0.0028,1490],[26475,0.3269,-0.0043,1534],
  [26490,0.3229,-0.0051,1556],[26511,0.3209,-0.0053,1564]
]

function bunkerCamera(camera,r){
  if(r.replay.alternate){
    const t=smooth(0,154,r.replay.highlight.age)
    camera.position.copy(r.course.pin).add(v(7-2*t,3.17,9+6*t))
    camera.lookAt(r.current)
    camera.fov=34-18*t
    return
  }
  const [,yaw,pitch,focal]=samplePath(bunkerZoom,Math.max(26330,r.replay.frame))
  camera.position.copy(r.course.pin).add(v(-5.26628,.97854,16.29442))
  camera.rotation.set(pitch,-yaw,0)
  camera.fov=2*Math.atan(180/focal)*180/Math.PI
}

// High view between the bunkers, then a low push alongside the rolling
// ball. The drift to camera left reverses before the end of the shot.
const thirteenthDrive=[
  [27283,.047,-.544,44.3,320,225],[27285,.047,-.559,43.1,320,223],
  [27300,.045,-.66,36.2,319,216],[27315,.046,-.78,32.9,319,205],
  [27330,.047,-.917,26.6,319,197],[27345,.047,-.856,17.9,318,170],
  [27360,.05,-.493,14.5,328,181],[27375,.03,-.279,12.8,294,192],
  [27390,.016,-.21,12,273,205],[27405,.008,-.176,11.3,259,221],
  [27420,.009,-.173,10.7,254,226],[27435,.006,-.17,10.2,248,229],
  [27450,.002,-.167,9.95,248,233],[27465,.002,-.165,9.72,251,238],
  [27480,.002,-.164,9.41,259,246],[27495,.002,-.161,9.12,271,257],
  [27510,.002,-.16,8.96,283,266],[27525,.002,-.16,8.64,298,271],
  [27540,.002,-.16,8.47,312,276],[27555,.002,-.16,8.41,318,278],
  [27572,.002,-.16,8.41,320,278]
]
const thirteenthWedge=[
  [27905,.197,-.579,31.83,296,222],[27915,.203,-.646,31.44,295,186],
  [27930,.2,-.73,29.33,297,136],[27945,.203,-.793,24.64,295,92],
  [27960,.196,-.6,16.78,286,94],[27975,.176,-.342,13.03,280,155],
  [27990,.163,-.225,12.03,280,187],[28005,.158,-.239,11.33,280,194],
  [28020,.16,-.239,11.14,281,200],[28035,.165,-.244,11.10,281,201],
  [28060,.165,-.244,11.10,281,201]
]

// Two reverse angles look back along the descending woods. Ground
// positions are relative to the pin. The first lens is wider and lower.
// The operator pans through nearly 150 degrees as the drive crosses
// the camera. Keep a continuous bearing across the whole arc.
// The shot on sixteen starts with an aerial above the right traps,
// descends to the mowing line, then follows the ball down the slope.
const sixteenthDrive=[
  [34921,.134,-.476,52,320,235],[34935,.129,-.521,46,320,226],
  [34950,.127,-.552,39,320,215],[34965,.127,-.601,35,320,210],
  [34980,.135,-.619,31,320,204],[34995,.138,-.534,26,323,161],
  [35010,.141,-.399,22,324,158],[35025,.148,-.255,19,325,169],
  [35040,.16,-.195,17.1,316,183],[35055,.172,-.182,16.5,313,192],
  [35085,.197,-.174,15.4,309,209],[35115,.204,-.184,13.6,305,222],
  [35145,.204,-.102,10.4,309,241],[35160,.212,-.079,8.7,316,268],
  [35175,.213,-.056,7.82,320,278],[35193,.213,-.056,7.82,320,278]
]
const sixteenthWedge=[
  [35474,0.6041,-0.8591,8.336,319.9,210.7],[35490,0.6174,-0.8918,11.625,319.7,206.9],
  [35505,0.6055,-0.7670,12.243,318.7,210.7],[35520,0.6939,-0.3831,10.458,313.5,203.8],
  [35535,0.8123,-0.1858,9.755,308.7,222.4],[35550,0.8466,-0.2101,8.321,304.2,238.6],
  [35565,0.8009,-0.1929,7.616,303.1,249.2],[35580,0.7701,-0.2078,7.006,306.8,253.2],
  [35595,0.7292,-0.1983,6.596,314.0,262.6],[35610,0.7080,-0.1993,6.138,317.8,271.1],
  [35625,.704,-.219,5.86,320,275],[35640,.702,-.247,5.36,320,278],
  [35692,.702,-.247,5.36,320,278]
]
const sixteenthChip=[
  [35935,.912,-.068,10.76,345,241],[35940,.925,-.069,10.73,339,239],
  [35955,.963,-.074,10.66,320,237],[35970,.998,-.081,10.63,302,232],
  [35985,1.026,-.087,10.57,287,228],[36000,1.048,-.092,10.51,276,225],
  [36030,1.076,-.097,10.46,262,223],[36060,1.088,-.099,10.4,256,222],
  [36127,1.088,-.099,10.4,256,222]
]
function sixteenthGreen(camera,r){
  const t=(r.replay.frame-34260)/195
  const f=762,x=441-55*t,depth=12.5+.63*t
  camera.rotation.set(-.002,-(-2.665+.069*t),0,'YXZ')
  camera.fov=2*Math.atan(180/f)*180/Math.PI
  const ray=v((x-320)/f,-91/f,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(r.course.pin).addScaledVector(ray,-depth)
}

const fifteenthDrive=[
  [32412,-2.99,.492],[32415,-2.984,.492],[32430,-2.922,.478],[32445,-2.815,.401],
  [32460,-2.592,.151],[32466,-2.462,.038],[32475,-2.24,.014],[32490,-1.79,-.006],
  [32505,-1.387,-.017],[32520,-1.068,-.026],[32535,-.844,-.029],[32550,-.693,-.032],
  [32565,-.593,-.034],[32580,-.522,-.032],[32595,-.472,-.031],[32610,-.437,-.029],
  [32625,-.414,-.028],[32640,-.399,-.027],[32655,-.393,-.026],[32685,-.39,-.026]
]

// Flight over the flag, with a descending camera which follows the
// run toward the gallery. Depth and framing refer to the ball.
const fifteenthPitch=[
  [33030,-.05,-.839,8.97,320,242],[33045,-.045,-.94,11.6,319,232],
  [33060,-.061,-.735,11.18,319,225],[33068,-.064,-.551,11.76,319,202],
  [33075,-.067,-.343,12.15,319,195],[33090,-.068,-.223,10.76,319,228],
  [33105,-.068,-.202,9.62,318,242],[33120,-.068,-.19,8.41,317,249],
  [33135,-.069,-.187,7.88,317,255],[33150,-.071,-.184,7.46,315,261],
  [33165,-.072,-.181,7.18,313,265],[33180,-.074,-.179,6.97,310,270],
  [33195,-.075,-.177,6.81,308,275],[33225,-.079,-.175,6.68,306,279],
  [33270,-.085,-.173,6.61,305,280],[33345,-.108,-.173,6.57,307,280],
  [33443,-.155,-.173,6.52,311,280]
]
const fifteenthChip=[
  [33879,-.728,-.061],[33885,-.734,-.064],[33900,-.779,-.071],
  [33915,-.822,-.079],[33930,-.86,-.085],[33945,-.892,-.092],
  [33960,-.92,-.099],[33975,-.94,-.104],[33990,-.953,-.107],
  [34005,-.965,-.11],[34020,-.967,-.11],[34052,-.967,-.11]
]

const fourteenthDrive=[
  [29590,2.827,.34],[29595,2.81545,.32348],[29610,2.77864,.26040],
  [29625,2.72996,.14847],[29640,2.66962,.00611],[29655,2.63857,.00389],
  [29670,2.60466,-.00066],[29685,2.56981,-.012],[29700,2.53225,-.02453],
  [29715,2.49148,-.03542],[29730,2.44772,-.05073],[29745,2.40186,-.05279],
  [29760,2.3557,-.04782],[29775,2.31194,-.04237],[29790,2.27154,-.0365],
  [29805,2.23952,-.03379],[29820,2.21724,-.02708],[29835,2.20761,-.02535],
  [29845,2.20392,-.02535]
]
const fourteenthWood=[
  [30204,3.596,.246],[30210,3.57639,.21404],[30225,3.52008,.10038],
  [30240,3.44533,-.05037],[30255,3.38558,-.05311],[30270,3.34841,-.06703],
  [30285,3.31553,-.06573],[30300,3.27379,-.06502],[30315,3.23223,-.05352],
  [30330,3.19631,-.04448],[30345,3.16392,-.03237],[30360,3.13854,-.02299],
  [30375,3.12152,-.01276],[30390,3.11403,-.00744],[30405,3.11592,-.00558]
]
const fourteenthPitch=[
  [30687,0.371,-0.356,21.94,350,191],[30690,0.370,-0.382,21.76,349,181],
  [30705,0.328,-0.390,22.18,349,139],[30720,0.341,-0.388,22.39,344,140],
  [30735,0.391,-0.346,21.73,337,157],[30750,0.465,-0.325,21.41,327,170],
  [30765,0.559,-0.312,20.81,316,179],[30780,0.638,-0.296,20.50,307,186],
  [30795,0.744,-0.289,20.15,295,192],[30810,0.819,-0.296,19.54,285,193],
  [30825,0.863,-0.295,18.40,276,194],[30840,0.880,-0.292,17.55,269,194],
  [30855,0.892,-0.301,16.45,262,193],[30870,0.905,-0.321,16.05,258,193],
  [30885,0.890,-0.336,14.98,255,191],[30900,0.879,-0.336,13.97,252,190],
  [30915,0.885,-0.330,13.58,249,190],[30930,0.882,-0.321,13.13,247,189],
  [30945,0.891,-0.319,13.04,245,189],[30975,0.891,-0.319,13.04,245,189]
]

// The reverse view holds on the player as the lens zooms in from the cup.
function coastalPutt(camera,r){
  const t=smooth(31051,31339,r.replay.frame)
  const focal=847+396*t
  camera.fov=2*Math.atan(180/focal)*180/Math.PI
  camera.rotation.set(-.042-.044*t,-3.789,0,'YXZ')
  const ray=v((17*t-1)/focal,(-108-8*t)/focal,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(r.course.pin).addScaledVector(ray,-9.16)
}

function trackingCamera(camera,r,path,position,focal){
  const [,yaw,pitch]=samplePath(path,clamp(r.replay.frame,path[0][0],path.at(-1)[0]))
  camera.fov=2*Math.atan(180/focal)*180/Math.PI
  camera.position.copy(r.course.pin).add(position)
  camera.rotation.set(pitch,-yaw,0)
}

const eleventhWedge=[
  [23959,3.304,.623,5.91,29,667],[23970,3.275,.558,6.35,42,631],
  [23985,3.227,.369,6.71,68,557],[24000,3.174,.004,6.79,103,396],
  [24008,3.151,-.092,7.53,144,306],[24015,3.16,-.113,7.95,180,274],
  [24030,3.241,-.088,8.24,213,265],[24045,3.252,-.075,8.38,226,262],
  [24060,3.228,-.081,8.34,221,263],[24075,3.196,-.085,8.31,215,264],
  [24106,3.167,-.094,8.22,210,265],[24136,3.167,-.094,8.22,210,265]
]

// Ease the lens in from the bunker. Keeping the cup fixed vertically
// makes the change of scale visible in the player's stance and shadow.
function eleventhGreen(camera,r,frame){
  const villa=frame<23029
  const t=villa?(frame-22755)/240:smooth(24194,24423,frame)
  const focal=villa?698:1310
  const depth=villa?33.1-.48*t:17.92-2.11*t
  const x=villa?254-34*t:274-19*t
  const y=villa?246:261
  camera.fov=2*Math.atan(180/focal)*180/Math.PI
  camera.rotation.set(villa?-.028:-.312-.026*t,villa?-1.465-.306*t:-3.122,0)
  const ray=v((x-320)/focal,(180-y)/focal,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(r.course.pin).addScaledVector(ray,-depth)
}
const tenthWedge=[
  [22235,-.178,-.67,37.21,348,147],[22245,-.193,-.783,27.48,351,149],
  [22260,-.198,-.86,21.7,350,153],[22270,-.19,-.787,16.8,352,155],
  [22275,-.176,-.675,14.74,356,152],[22290,-.17,-.312,9.63,373,200],
  [22305,-.156,-.193,7.19,387,252],[22320,-.151,-.162,6.37,394,279],
  [22335,-.15,-.156,5.86,398,288],[22365,-.15,-.156,5.84,398,288]
]

function landingCamera(camera,r,path){
  const frame=clamp(r.replay.frame,path[0][0],path.at(-1)[0])
  const [,yaw,pitch,depth,x,y]=samplePath(path,frame)
  const approach=path===sixteenthChip||path===fourteenthPitch||path===thirteenthWedge||path===eleventhWedge||path===tenthWedge||path===thirdWedge||path===fourthPitch||path===fifthIron||path===sixthIron
  const sixteenth=path===sixteenthWedge||path===sixteenthChip||path===sixteenthDrive
  camera.fov=sixteenth||path===fifteenthPitch?2*Math.atan(180/520)*180/Math.PI:path===fourteenthPitch?2*Math.atan(180/510)*180/Math.PI:path===thirteenthWedge?2*Math.atan(180/502)*180/Math.PI:path===eleventhWedge?2*Math.atan(180/520)*180/Math.PI:path===sixthIron?50.13:path===fourthPitch?39.598:path===tenthWedge?43.16:approach?36:43.16
  camera.rotation.set(pitch,-yaw-(approach||path===fifteenthPitch||sixteenth?0:r.aim),0)
  const focal=180/Math.tan(camera.fov*Math.PI/360)
  const ray=v((x-320)/focal,(180-y)/focal,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(approach?r.course.pin:r.current).addScaledVector(ray,-depth)
  const p=camera.position
  p.y=Math.max(p.y,r.course.height(p.x,p.z)+.86)
}

// From just behind and right of the cup. The fixed tripod follows the
// descent, brakes near the first bounce and settles on the flagstick.
const seventeenthIron=[
  [37570,3.29724,.51416],[37575,3.30953,.50915],[37590,3.35299,.46711],
  [37605,3.44099,.31372],[37610,3.48625,.23679],[37614,3.53431,.15795],
  [37617,3.59136,.05996],[37620,3.62380,.0031],[37625,3.64994,-.01135],
  [37634,3.69166,-.02018],[37645,3.75239,-.01797],[37650,3.78012,-.0109],
  [37665,3.82823,-.01526],[37680,3.86198,-.01633],[37694,3.86571,-.01633]
]

// Reverse angles on eighteen. Use a separate tripod on the fairway,
// behind the cup and on the inland side for the downhill putt.
const eighteenthDrive=[
  [39213,2.951735,0.208061],[39225,2.932654,0.186012],[39240,2.899493,0.142668],
  [39255,2.858695,0.048051],[39259,2.849667,0.021896],[39261,2.845889,0.004493],
  [39264,2.839232,-0.010703],[39270,2.828473,-0.013100],[39285,2.801955,-0.015999],
  [39300,2.774429,-0.021987],[39315,2.747944,-0.027560],[39345,2.678906,-0.037392],
  [39375,2.600135,-0.035600],[39405,2.511137,-0.022954],[39435,2.445927,-0.009073],
  [39465,2.421812,-0.006695],[39506,2.421812,-0.006695]
]
const eighteenthIron=[
  [39863,2.774345,0.376956],[39870,2.797667,0.353554],[39885,2.868457,0.267205],
  [39900,3.004971,0.087665],[39906,3.080069,-0.038866],[39909,3.102492,-0.068291],
  [39912,3.123611,-0.092963],[39915,3.141428,-0.105853],[39930,3.199305,-0.112377],
  [39945,3.249202,-0.116009],[39960,3.294410,-0.114876],[39975,3.339457,-0.114498],
  [39990,3.379731,-0.114728],[40005,3.420805,-0.115534],[40020,3.452264,-0.117721],
  [40050,3.495057,-0.120015],[40080,3.503416,-0.120556],[40120,3.503416,-0.120556]
]
const eighteenthPutt=[
  [40360,-1.299832,-.126173],[40365,-1.310216,-.125942],[40371,-1.329604,-.127805],
  [40380,-1.359691,-.130013],[40395,-1.407692,-.134246],[40410,-1.453421,-.138435],
  [40425,-1.495264,-.141286],[40440,-1.532661,-.143907],[40455,-1.564854,-.146055],
  [40470,-1.591385,-.147991],[40484,-1.609938,-.149170],[40498,-1.622411,-.150082],
  [40510,-1.628426,-.150458],[40516,-1.629015,-.150521],[40543,-1.629059,-.150517]
]

// The floating camera dives behind the wedge, levels at the second
// bounce and eases to a stop during the backspin. Frame, downward tilt,
// pan from the pin bearing, optical depth in metres, focal length and
// ball projection in the 640 × 360 shot. The ball stays on its live path.
const wedgeLanding=[
  [1469,0.43436,-0.10869,18.710,536.0,320.4,237.6],
  [1471,0.46486,-0.10788,18.543,534.2,324,248.2],
  [1474,0.52849,-0.10333,18.291,531.5,326.6,250.6],
  [1479,0.63458,-0.09507,17.824,528.1,327.1,239.1],
  [1484,0.70156,-0.08783,17.315,525.2,326.3,230.3],
  [1489,0.73783,-0.08141,16.766,522.8,325.2,225.8],
  [1494,0.75872,-0.07605,16.176,520.2,324.2,223.6],
  [1499,0.77175,-0.07174,15.548,517.3,323.1,221.5],
  [1504,0.78528,-0.07017,14.862,513.7,322.5,219.7],
  [1509,0.79626,-0.07226,14.090,509.5,321.6,217.7],
  [1514,0.80571,-0.07967,13.119,505.5,320.4,213.8],
  [1516,0.80338,-0.08167,12.551,504.6,320.4,213.3],
  [1520,0.74661,-0.08208,10.785,504.6,321.8,209.3],
  [1522,0.70560,-0.08206,9.957,504.6,322.6,208.4],
  [1525,0.63407,-0.08232,8.949,504.2,323.7,209.1],
  [1528,0.55533,-0.08029,8.159,503.3,325.1,212.4],
  [1531,0.48327,-0.07932,7.647,501.5,326.1,221.1],
  [1534,0.42308,-0.07926,7.357,499.2,327.1,236.4],
  [1537,0.37740,-0.08073,7.142,496.4,327.0,255.2],
  [1540,0.33271,-0.08546,6.885,493.2,321.2,256.0],
  [1543,0.29891,-0.09148,6.612,489.7,315.8,261.3],
  [1546,0.27292,-0.09782,6.335,486.1,310.8,270.4],
  [1550,0.24597,-0.10777,5.985,481.8,299.2,277.2],
  [1560,0.20955,-0.12048,5.204,475.4,285.0,286.7],
  [1570,0.19460,-0.12536,4.577,474.0,283.8,291.0],
  [1580,0.18824,-0.13028,4.455,475.8,288.2,293.4],
  [1590,0.18485,-0.13453,4.424,478.1,294.4,294.8],
  [1600,0.18257,-0.13776,4.428,480.1,301.1,295.4],
  [1610,0.18109,-0.13976,4.424,481.4,307.3,296.3],
  [1620,0.18013,-0.14138,4.467,482.3,313.1,295.3],
  [1630,0.17924,-0.14258,4.545,483.1,317.6,292.1],
  [1640,0.17849,-0.14337,4.660,483.9,320.7,286.6],
  [1650,0.17796,-0.14404,4.771,484.4,320.1,281.4],
  [1660,0.17773,-0.14426,4.775,484.4,319.9,279.1],
  [1675,0.17763,-0.14441,4.777,484.3,319.8,278.2]
]

// Separate the inertia of the camera from the instantaneous reversal
// of velocity at turf contact. Blend the 20 Hz forecast with a uniform
// cubic B-spline. This has no effect on the physical ball or its trail.
function wedgeFocus(out,r,frame){
  const time=r.replay?(frame-r.replay.shot.contact)/30:r.ball.time
  const t=time*20,i=Math.floor(t),u=t-i
  const line=r.line
  if(i<2||i+3>=line.length)return out.copy(r.current)
  const weights=[(1-u)**3,4-6*u*u+3*u**3,1+3*u+3*u*u-3*u**3,u**3]
  // Average neighbouring samples on both sides of the first bounce.
  // The weights sum to one and preserve linear travel.
  const blur=.21*(1-smooth(1,6,Math.abs(frame-1516.375)))
  out.set(0,0,0)
  for(let j=0;j<4;j++){
    const w=weights[j]/6
    out.addScaledVector(line[i+j-2],w*blur)
      .addScaledVector(line[i+j-1],w*(1-2*blur))
      .addScaledVector(line[i+j],w*blur)
  }
  return out.lerp(r.current,smooth(line.length-6,line.length-3,t))
}

function followWedge(camera,r,frame){
  const [,tilt,pan,depth,focal,x,y]=samplePath(wedgeLanding,clamp(frame,1469,1675))
  const azimuth=r.aim-(r.replay?.shot.offset??0)+pan
  camera.fov=2*Math.atan(180/focal)*180/Math.PI
  camera.rotation.set(-tilt,-azimuth,0)
  const ray=v((x-320)*Math.min(1,camera.aspect)/focal,(180-y)/focal,-1)
  wedgeFocus(camera.position,r,frame).addScaledVector(ray.applyQuaternion(camera.quaternion),-depth)
  const p=camera.position
  p.y=Math.max(p.y,r.course.height(p.x,p.z)+.85)
}

function chase(camera,r,elapsed){
  if(r.replay?.index===62)return trackingCamera(camera,r,eighteenthDrive,v(85.93706,1.04708,133.35836),511)
  if(r.replay?.index===63)return trackingCamera(camera,r,eighteenthIron,v(1.38007,3.44798,-17.55801),520)
  if(r.replay?.index===61)return trackingCamera(camera,r,seventeenthIron,v(6.73461,1.54341,-7.48696),520)
  const shot=r.replay?.index
  if(shot===1)return followWedge(camera,r,r.replay.frame)
  if(!r.replay&&r.hole===1&&r.ball.check>.5&&r.predicted.firstBounce>2.5){
    return followWedge(camera,r,1516.375+(elapsed-r.predicted.firstBounce)*30)
  }
  if(shot===4)return landingCamera(camera,r,secondDrive)
  if(shot===5)return ironCamera(camera,r)
  if(shot===10)return landingCamera(camera,r,thirdDrive)
  if(shot===11)return landingCamera(camera,r,thirdWedge)
  if(shot===13)return landingCamera(camera,r,fourthDrive)
  if(shot===14)return landingCamera(camera,r,fourthPitch)
  if(shot===17)return landingCamera(camera,r,fifthIron)
  if(shot===19)return landingCamera(camera,r,sixthDrive)
  if(shot===20)return landingCamera(camera,r,sixthIron)
  if(shot===22)return seventhWedge(camera,r)
  if(shot===57)return landingCamera(camera,r,sixteenthDrive)
  if(shot===58)return landingCamera(camera,r,sixteenthWedge)
  if(shot===59)return landingCamera(camera,r,sixteenthChip)
  if(shot===53)return trackingCamera(camera,r,fifteenthDrive,v(11.6,.81,76.53),460)
  if(shot===54)return landingCamera(camera,r,fifteenthPitch)
  if(shot===55)return trackingCamera(camera,r,fifteenthChip,v(5.1,1.65,4.87),472)
  if(shot===48)return trackingCamera(camera,r,fourteenthDrive,v(-188.43,-7.888,190.828),417.35)
  if(shot===49)return trackingCamera(camera,r,fourteenthWood,v(-14.274,3.187,-.89),528.53)
  if(shot===50)return landingCamera(camera,r,fourteenthPitch)
  if(shot===44)return landingCamera(camera,r,thirteenthDrive)
  if(shot===45)return landingCamera(camera,r,thirteenthWedge)
  if(shot===41)return trackingCamera(camera,r,twelfthIron,v(-5.534,2.992,-8.613),520)
  if(shot===37)return trackingCamera(camera,r,eleventhDrive,v(-22.6123,-1.499,86.759),541.4933)
  if(shot===38)return landingCamera(camera,r,eleventhWedge)
  if(shot===34)return trackingCamera(camera,r,tenthDrive,v(5.707,2.868,82),395.39)
  if(shot===35)return landingCamera(camera,r,tenthWedge)
  if(shot===29)return landingCamera(camera,r,ninthDrive)
  if(shot===30)return landingCamera(camera,r,ninthWedge)
  if(shot===25)return landingCamera(camera,r,eighthDrive)
  if(shot===26)return eighthIron(camera,r)
  const wedge=r.ball.high>.5||r.ball.check>.5
  const path=wedge?approach:follow
  const bounce=r.ball.firstBounce??r.predicted.firstBounce??r.predicted.time
  const sec=clamp(elapsed-bounce,path[0][0],path.at(-1)[0])
  const [,back,height,x,y,pan]=samplePath(path,sec)
  if(r.hole===1&&r.lie==='Tee Box'&&r.club.index===1&&!wedge){
    const [,tilt,yaw,depth]=samplePath(descent,clamp(30*sec,-45,196))
    const focal=534.49
    camera.fov=2*Math.atan(180/focal)*180/Math.PI
    camera.rotation.set(-tilt,-r.aim-yaw,0)
    const ray=v((x-320)*Math.min(1,camera.aspect)/focal,(180-y)/focal,-1)
    camera.position.copy(r.current).addScaledVector(ray.applyQuaternion(camera.quaternion),-depth)
    const p=camera.position
    p.y=Math.max(p.y,r.course.height(p.x,p.z)+.85)
    return
  }
  const scale=wedge?1:clamp(r.distance/180,.58,1)
  const ball=r.current
  camera.fov=34.4+1.6*smooth(-1.5,-.1,sec)
  // Offset the camera along the inverse projection ray through the target
  // pixel. A moving ball can then travel across the frame during touchdown.
  const focal=180/Math.tan(camera.fov*Math.PI/360)
  const alpha=Math.atan2(height,back)
  camera.rotation.set(Math.atan2(y-180,focal)-alpha,-r.aim-pan,0)
  const ray=v((x-320)*Math.min(1,camera.aspect)/focal,(180-y)/focal,-1)
  ray.applyQuaternion(camera.quaternion).setLength(scale*Math.hypot(back,height))
  camera.position.copy(ball).sub(ray)
  const p=camera.position
  p.y=Math.max(p.y,r.course.height(p.x,p.z)+.85)
}

export function cutTime(r){
  if(r.replay){
    const {cut,contact}=r.replay.shot
    return cut ? (cut-contact)/30-1e-8 : Infinity
  }
  if(r.hole===1&&r.predicted.check>.5&&r.predicted.firstBounce>2.5){
    return r.predicted.firstBounce-(1516.375-1469)/30
  }
  return Math.min(5.35,(r.predicted.firstBounce??r.predicted.time)*.78,r.distance*.036)
}

// Pan from the large bunker on the inland side of the fourth green
// toward the next tee. Orbit the pin while using the measured pixel path.
function fourthGreen(camera,c,frame){
  const t=(frame-8040)/180
  const x=247+43*t-23*t*t,y=182+26*t
  const focal=892,depth=40.84-5.31*t
  camera.fov=2*Math.atan(180/focal)*180/Math.PI
  camera.rotation.set(-.076+.021*t, -1.093+.222*t,0,'YXZ')
  const ray=v((x-320)/focal,(180-y)/focal,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(c.pin).addScaledVector(ray,-depth)
}

export function bluffCamera(camera,c,frame){
  const t=(frame-10485)/180
  const yaw=.54+.084*t
  const focal=810,depth=40-4.2*t
  const anchor=c.pin.clone().add(v(-5.6,.28,-9.6))
  camera.fov=2*Math.atan(180/focal)*180/Math.PI
  camera.rotation.set(.026,-yaw,0,'YXZ')
  const ray=v((-153-53*t)/focal,-71/focal,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(anchor).addScaledVector(ray,-depth)
}

function seventhTee(camera,frame){
  // Rise above the split rail behind the tee to reveal the bunkers.
  const t=clamp((frame-13974)/279)
  const move=t*(.58+.42*t)
  camera.fov=2*Math.atan(180/696)*180/Math.PI
  camera.position.set(-3.02+7.37*move,2.65+4.62*t,19.47-.87*t)
  camera.rotation.set(-.031-.185*t,.242*t-.081,0,'YXZ')
}

export function cameraPose(camera,round) {
  const r=round,c=r.course,aim=r.aim,p=r.origin
  const axis=aim+(r.replay?.index===58?-.021:r.replay?.index===59?.005:r.replay?.index===45?-.031:r.replay?.index===7?.19:r.replay?.index===18?-.053:r.replay?.index===24?-.141:r.replay?.index===23?.032:r.replay?.index===22?-.021:0)
  const forward=v(Math.sin(axis),0,-Math.cos(axis)),right=v(-forward.z,0,forward.x)
  const t=r.ball?.time??0
  const elapsed=t+(r.state==='result'?r.elapsed:0)
  const portrait=Math.max(1,1.47/camera.aspect)
  const pitchShot=r.type==='Pitch'
  const chip=r.type==='Chip',wedge=r.club.index===11||r.type==='Full'&&r.club.index===12
  const distance=r.putt?4.5:chip||wedge?4.55:4.34
  const fov=36
  const pitch=-.045+smooth(0,1.04,t)*(r.putt?.017:wedge||pitchShot?.161:chip?.056:.071)+.008*smooth(1,4,t)
  const height=c.height(p.x,p.z)
  const at=(point,along,across,up)=>point.clone().addScaledVector(forward,along).addScaledVector(right,across).add(v(0,up,0))
  const framing=(position,look,angle)=>{
    camera.position.copy(position)
    camera.lookAt(look)
    camera.fov=angle
  }
  const tee=at(p,-distance*portrait,-.094,0)
  tee.y=height+(c.number===7?1.22:1.34)
  camera.position.copy(tee)
  camera.rotation.order='YXZ'
  const pan=(wedge?.055:.012)*smooth(.1,1.1,t)
  const ironPan=c.number===17?.086*smooth(.33,1.38,t)-.049*smooth(1.6,3.81,t):0
  camera.rotation.set(pitch+ironPan+(c.number===7?.028:c.number===8&&!r.putt?.007:0),-axis-.02165+pan,0)
  if(c.number===1&&r.lie==='Tee Box'&&r.club.index===1&&t>0&&t<cutTime(r)){
    const [,pan,tilt,lift,push]=samplePath(firstDrive,t*30)
    camera.rotation.set(-.045+tilt,-axis-.02165+pan,0)
    camera.position.addScaledVector(forward,push)
    camera.position.y+=lift
  }
  if(c.number===18&&r.replay&&(!r.putt||r.tapIn)){
    const shift=r.tapIn?0:r.replay.index===63?.014:.007
    camera.rotation.y-=shift
    camera.position.sub(p).applyAxisAngle(v(0,1,0),-shift).add(p)
    const tilt=r.putt?.036:r.lie!=='Tee Box'?.056:.048
    camera.rotation.x+=tilt-.041*smooth(.11,1.1,t)
    camera.position.y-=tilt*4.24
    tee.copy(camera.position)
  }
  if(c.number===15&&r.replay){
    const shift=r.putt?-.08:chip?.067:pitchShot?-.046:0
    camera.rotation.y-=shift
    camera.position.sub(p).applyAxisAngle(v(0,1,0),-shift).add(p)
    if(!chip){
      const lift=pitchShot?.073:r.putt?.037:.051
      camera.position.y-=lift*4.36
      camera.rotation.x+=lift
      if(pitchShot)camera.rotation.x-=.034*smooth(.1,1,t)
    }
    if(chip){
      camera.position.y-=.019
      camera.rotation.x-=.015*smooth(.2,1.4,t)
    }
  }
  if(c.number===14&&r.replay){
    const shift=[-.019,-.048,-.034,-.067,-.353][r.replay.index-48]??0
    camera.rotation.y-=shift
    camera.position.sub(p).applyAxisAngle(v(0,1,0),-shift).add(p)
    if(pitchShot){
      camera.position.y-=.046
      camera.rotation.x-=.081*smooth(.1,1,t)
    }
  }
  if(r.replay?.index===46||r.replay?.index===47){
    const shift=r.replay.index===46?.062:-.1
    camera.rotation.y-=shift
    camera.position.sub(p).applyAxisAngle(v(0,1,0),-shift).add(p)
    camera.rotation.x+=.009
  }
  if(r.replay?.index===41){
    camera.position.addScaledVector(forward,-.19)
    camera.rotation.x+=.009
  }
  if(r.replay?.index===31){
    camera.rotation.x+=.049
    camera.position.y-=.208
  }
  if(c.number===9&&!r.putt){
    camera.position.y-=r.strokes&&r.lie!=='Tee Box'?.12:.02
    if(r.lie==='Rough')camera.position.addScaledVector(forward,-.34)
  }
  if(r.replay?.index===39){
    const change=.039+.102*smooth(24440,24493,r.replay.frame)
    camera.rotation.y-=change
    camera.position.sub(p).applyAxisAngle(v(0,1,0),-change).add(p)
    camera.position.addScaledVector(forward,.39*smooth(.65,5.21,t))
  }
  const splash=r.type==='Splash'&&r.lie==='Bunker'
  if(splash){
    const short=r.predicted.distance<2
    const pan=short?.65*smooth(.21,.93,elapsed):smooth(.08,1,t)*(1-smooth(1.04,1.79,t))
    const move=short?0:smooth(.75,3.95,t)
    camera.position.copy(at(p,(-4.48+4.78*move)*portrait,-.088,.56+1.02*move))
    camera.rotation.set(.116+.077*pan-.111*move-.027*smooth(3.93,6.34,elapsed),-axis-.019+.021*move,0)
    tee.copy(camera.position)
  }
  camera.fov=fov
  if(r.replay?.index===64||r.replay?.index===65)lastGreenCamera(camera,r)
  if(r.ball?.check>.5&&t<cutTime(r)){
    const [,pitch,yaw,focal,push,lift,slide]=samplePath(checkingFade,Math.min(t*30,checkingFade.at(-1)[0]))
    camera.position.addScaledVector(forward,push).addScaledVector(right,slide)
    camera.position.y+=lift
    camera.rotation.set(pitch,-axis-yaw,0)
    camera.fov=2*Math.atan(180/focal)*180/Math.PI
  }
  let showPlayer=true
  if(r.replay?.highlight && r.replay.highlight.scene!=='wipe'){
    if(r.hole===17)grandstandCamera(camera,r)
    else if(splash)bunkerCamera(camera,r)
    else highlightCamera(camera,r,r.replay.highlight)
  }else if(isFirstReaction(r.replay?.frame)){
    firstReactionCamera(camera,r,r.replay.frame)
  }else if(r.replay?.index===2){
    showPlayer=firstChipCamera(camera,c,r.replay.frame)
  }else if(r.replay?.index===3){
    firstPuttCamera(camera,r,r.replay.frame)
  }else if(r.replay?.frame>=41520){
    const t=(r.replay.frame-41520)/305
    camera.position.copy(c.pin).add(v(-9.76+5.4*t,4.85+.39*t,18.74-.19*t))
    camera.lookAt(c.pin.clone().add(v(1.96-.73*t,.31,-8.6+2*t)))
    camera.fov=45.21
    showPlayer=false
  }else if(r.replay?.frame>=38541&&r.replay.frame<38854){
    const u=(r.replay.frame-38550)/240
    const x=223+123*u+23*u*u,y=190+16*u
    camera.fov=2*Math.atan(180/526)*180/Math.PI
    camera.rotation.set(-.087-.026*u,.151-.021*u,0)
    const ray=v((x-320)/526,(180-y)/526,-1).applyQuaternion(camera.quaternion)
    camera.position.set(c.pin.x+22.3,c.height(c.pin.x+22.3,c.pin.z-2.2),c.pin.z-2.2)
    camera.position.addScaledVector(ray,-40.4+8.5*u)
    showPlayer=false
  }else if(r.replay?.frame>=37694&&r.replay.frame<37922){
    aceCamera(camera,r,r.replay.frame)
  }else if(r.replay?.frame>=36959&&r.replay.frame<37222){
    const t=clamp((r.replay.frame-36959)/263)
    camera.position.set(.92+.16*t,6.25-.12*t,14.96-1.53*t)
    camera.rotation.set(-.219-.018*t,.064+.02*t,0)
    camera.fov=2*Math.atan(180/707)*180/Math.PI
  }else if(r.replay?.frame>=36372&&r.replay.frame<36605){
    finishCamera(camera,r,r.replay.frame)
  }else if(r.replay?.frame>=34227&&r.replay.frame<34522){
    sixteenthGreen(camera,r)
    showPlayer=false
  }else if(r.replay?.frame>=33444&&r.replay.frame<33656){
    pitchReactionCamera(camera,r,r.replay.frame-33444)
  }else if(r.replay?.frame>=31018&&r.replay.frame<31296){
    coastalPutt(camera,r)
  }else if(r.replay?.frame>=28625&&r.replay.frame<28899){
    saluteCamera(camera,r,r.replay.frame-28625)
  }else if(r.replay?.frame>=28048&&r.replay.frame<28199){
    pumpCamera(camera,r,22374+(r.replay.frame-28048))
  }else if(r.replay?.frame>=22729&&r.replay.frame<23029){
    eleventhGreen(camera,r,r.replay.frame)
    showPlayer=false
  }else if(r.replay?.frame>=24143&&r.replay.frame<24422){
    eleventhGreen(camera,r,r.replay.frame)
  }else if(r.replay?.frame>=22374&&r.replay.frame<22521){
    pumpCamera(camera,r,r.replay.frame)
  }else if(r.replay?.frame>=20635&&r.replay.frame<20832){
    turnCamera(camera,r,r.replay.frame)
  }else if(r.replay?.frame<292){
    openingCamera(camera,r.replay.frame)
  }else if(r.replay?.frame>=8010&&r.replay.frame<8312){
    fourthGreen(camera,c,r.replay.frame)
    showPlayer=false
  }else if(r.replay?.frame>=8312&&r.replay.frame<8634){
    fourthCamera(camera,r.replay.frame)
  }else if(r.replay?.frame>=10376&&r.replay.frame<10679){
    bluffCamera(camera,c,r.replay.frame)
    showPlayer=false
  }else if(r.replay?.frame>=13974&&r.replay.frame<14292){
    seventhTee(camera,r.replay.frame)
    showPlayer=false
  }else if(r.replay?.frame>=15739&&r.replay.frame<16053){
    const t=smooth(15747,16078,r.replay.frame)
    camera.position.set(2.47+1.64*t,1.11+.42*t,-5.86-4.59*t)
    camera.rotation.set(-.042,2.744+.029*t,0)
    camera.fov=2*Math.atan(180/1050)*180/Math.PI
  }else if(r.replay?.frame>=17209&&r.replay.frame<17365){
    const t=smooth(17198,17317,r.replay.frame)
    camera.position.copy(c.pin).add(v(-.43+1.37*t,.974,5.56-4.17*t).applyAxisAngle(v(0,1,0),1.24))
    camera.rotation.set(.006,1.24-.151+.297*t,0)
    camera.fov=2*Math.atan(180/1177)*180/Math.PI
  }else if(r.scout&&r.address&&r.replay?.index===0){
    // The film returns to the tee one frame before the survey HUD clears.
    if(r.replay.frame<450){
      const [,station,altitude,tilt,bearing,focal]=openingSurvey(r.replay.frame)
      camera.position.set(.033*station,altitude,-station)
      camera.rotation.set(-tilt,-bearing,0)
      camera.fov=2*Math.atan(180/focal)*180/Math.PI
      showPlayer=r.replay.frame<352
    }
  }else if(r.replay?.index===1&&r.address&&r.replay.frame<1273){
    const frame=r.replay.frame
    const {station,altitude,tilt,yaw,focal,turn:surveyTurn}=approachSurvey(frame)
    // The survey is measured from the flag, before the player aims left.
    const turn=surveyTurn-r.replay.shot.offset
    const side=-.094+.038*smooth(943,962,frame)-.028*smooth(962,980,frame)
    camera.position.copy(at(p,station,side,0)).sub(p).applyAxisAngle(v(0,1,0),-turn).add(p)
    camera.position.y=altitude
    camera.rotation.set(-tilt,-axis-yaw-turn,0)
    camera.fov=2*Math.atan(180/focal)*180/Math.PI
    showPlayer=frame<955
  }else if(r.scout && r.address){
    const center=r.targetPoint
    const span=clamp(r.distance*.27,4,32)
    const pos=at(center,-span*1.3,0,span*.81)
    pos.y=Math.max(pos.y,c.height(pos.x,pos.z)+3)
    const initial=camera.quaternion.clone()
    const dolly=[48,49,53,57,61,62,63].includes(r.replay?.index)
    const age=r.replay ? r.replay.frame-r.replay.shot.scout[0] : 0
    const progress=r.replay ? smooth(0,chip?73:66,age) : 1
    const tilt=dolly ? smooth(33,68,age) : progress
    if(r.replay?.index===62){
      framing(at(center,-47.9,1.61,26.7),at(center,5.26,.46,0),39.54)
    }else if(r.replay?.index===63){
      framing(at(c.pin,-35.84,1.68,22.13),at(c.pin,2.16,.75,0),39.43)
    }else if(r.replay?.index===61){
      framing(at(c.pin,-33.5,1.22,19.13),at(c.pin,-2.21,-1.54,0),39.4)
    }else if(r.replay?.index===57){
      framing(at(center,-53.1,-2.11,27.53),at(center,12.8,1.31,0),39.6)
    }else if(r.replay?.index===58){
      framing(at(c.pin,-24.8,.75,10.66),at(c.pin,-5.7,.047,0),39.4)
    }else if(r.replay?.index===53){
      framing(at(center,-51,-4.75,24.8),at(center,10.7,1.93,0),39.5)
    }else if(r.replay?.index===54){
      framing(at(c.pin,-13.61,1.98,8.5),at(c.pin,-1.6,-.224,0),39.5)
    }else if(r.replay?.index===48){
      framing(at(center,-58.42,.05,31.2),at(center,9.5,-.5,0),39.5)
    }else if(r.replay?.index===49){
      framing(at(center,-46.4,-.6,25.7),at(center,8.6,-4.74,0),39.5)
    }else if(r.replay?.index===50){
      framing(at(c.pin,-16.41,-1.91,7.77),at(c.pin,-3.8,.41,0),39.48)
    }else if(r.replay?.index===44){
      framing(at(center,-56.2,.35,31),at(center,5.47,1.2,0),38.5)
    }else if(r.replay?.index===45){
      framing(at(c.pin,-30.4,.17,16.1),at(c.pin,1.46,0,0),39.5)
    }else if(r.replay?.index===41){
      framing(at(c.pin,-41.76,-5.4,25.4),at(c.pin,1.03,-1.15,0),39.3)
    }else if(r.replay?.index===42){
      framing(at(c.pin,-11.18,-1.18,5.41),at(c.pin,4.21,.27,0),39.3)
    }else if(r.replay?.index===37){
      framing(at(center,-48,-2.4,22.6),at(center,10.2,1.9,0),40.12)
    }else if(r.replay?.index===38){
      framing(at(c.pin,-32,-3.7,18.32),at(c.pin,-.45,1.19,0),40.53)
    }else if(r.replay?.index===34){
      framing(at(center,-48,2,24.62),at(center,11,.17,0),41.7)
    }else if(r.replay?.index===35){
      framing(at(c.pin,-25.69,1.62,14.73),at(c.pin,-1,-.31,0),39.3)
    }else if(r.replay?.index===29){
      framing(at(center,-47,-2.49,29.6),at(center,10,1.28,0),40)
    }else if(r.replay?.index===30){
      framing(at(c.pin,-28,-1.62,16.14),at(c.pin,-1.2,0,0),38.6)
    }else if(r.replay?.index===25){
      framing(at(center,-36,-4.81,19.86),at(center,11,2.76,0),39.38)
    }else if(r.replay?.index===26){
      framing(at(c.pin,-29,-2.66,17.6),at(c.pin,1.8,-.5,0),39.15)
    }else if(r.replay?.index===22){
      camera.fov=39.16
      camera.rotation.set(-.468,.024,0)
      const ray=v(17/506,-10/506,-1).applyQuaternion(camera.quaternion)
      camera.position.copy(c.pin).addScaledVector(ray,-32.4)
    }else if(chip || wedge || pitchShot){
      const front=chip?9.6:pitchShot?15.25:23
      const dest=at(center,-front,0,chip?5.25:pitchShot?10:15)
      framing(dest,at(center,chip?1:pitchShot?2.9:5.1,0,0),chip?40:42)
    }else if(r.replay?.index===17){
      camera.fov=39.16
      camera.rotation.set(-.446,.061,0)
      const ray=v(12/506,-5/506,-1).applyQuaternion(camera.quaternion)
      camera.position.copy(c.pin).addScaledVector(ray,-52)
    }else if(r.replay?.index===20){
      framing(at(c.pin,-36,-1.4,17.1),at(c.pin,4.4,-1.4,0),38.7)
    }else if(r.replay?.index===19){
      framing(at(center,-43,0,21.6),at(center,9,0,0),39)
    }else if(r.replay?.index===13){
      framing(at(center,-42,0,25),at(center,6,.18,0),40)
    }else if(r.replay?.index===5){
      const dest=at(c.pin,-42,-1.1,21.5)
      framing(dest,at(c.pin,0,-1.1,0),39.6)
    }else framing(pos,at(center,span*.32,0,0),43)
    const elevation=tee.y+(camera.position.y-tee.y)*progress
    camera.position.lerp(tee,1-(dolly?progress*progress:progress))
    camera.position.y=elevation
    camera.quaternion.slerp(initial,1-tilt)
    camera.fov=fov+(camera.fov-fov)*progress
    showPlayer=progress<(chip?.72:.05)
  }else if(r.ball){
    const ball=r.ball.position
    if(splash&&r.replay){
      showPlayer=r.replay.index===42||r.replay.frame<26059
    }else if(r.replay?.index===31){
      const push=smooth(19983,20087,r.replay.frame)
      camera.position.addScaledVector(forward,6.28*push)
      camera.position.y-=.19*push
      camera.rotation.x-=.014*push
      showPlayer=r.replay.frame<20065
    }else if(r.putt && r.replay && t>=cutTime(r)){
      puttingCamera(camera,r)
      showPlayer=r.replay.frame<5070
    }else if(r.putt && t>.44 && !r.replay){
      const d=clamp(r.distance*.56,1.65,4.1)
      const behind=at(ball,-d,d*.48,1.19)
      behind.y=Math.max(behind.y,c.height(behind.x,behind.z)+.9)
      framing(behind,at(ball,.54,0,.18),36)
      showPlayer=false
    }else if(!r.putt && t>=cutTime(r)){
      chase(camera,r,elapsed)
      showPlayer=r.replay?.index===55||r.replay?.index===59
    }
  }
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return showPlayer
}

export function toScreen(point,camera){
  const v=point.clone().project(camera)
  return {x:(v.x+1)*50,y:(1-v.y)*50,inFront:v.z<1}
}
