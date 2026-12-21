import {Vector3} from 'three'
import {clamp} from '../game/physics.js'
import {samplePath} from './camera-path.js'

// Read and push down the ninth green. Relative pan and tilt (radians),
// then slide, rise and travel (metres) from the eye at impact. The sun
// gives the angles while the cup and ball separate translation from pan.
const downhill=[
  [19607,-.01945,-.00024],[19664,-.01934,-.00016],
  [19680,-.01261,-.00011],[19693,-.00793,-.00007],
  [19717,-.00489,-.00004],[19737,-.00095,-.00001],
  [19755,-.00015,0],[19767.5,0,0]
]
const follow=[
  [19767.5,0,0,0,0,0],
  [19772,-.000116,.002888,-.001478,-.008051,.019684],
  [19784,-.000036,.015438,-.001054,-.010074,.061514],
  [19800,.000189,.022532,-.001759,-.008544,.069728],
  [19818,.000135,.020187,-.002375,.002356,.072801],
  [19836,-.001848,.013798,.012218,.019124,.094154],
  [19860,-.008938,.004436,.05655,.040164,.139299],
  [19885,-.017353,-.002411,.101605,.055747,.225706],
  [19920,-.030057,-.008421,.164481,.060717,.400346],
  [19957,-.04498,-.01324,.231936,.068994,.562756],
  [19963,-.046929,-.014657,.239852,.072052,.594712],
  [19975,-.049919,-.026727,.243607,.075629,.651207],
  [19984,-.051897,-.034824,.234016,.082594,.793887],
  [19996,-.054298,-.038938,.209389,.093409,1.13819],
  [20018,-.058926,-.044638,.159828,.098687,1.92248],
  [20045,-.064235,-.053104,.095033,.105659,2.86781],
  [20074,-.070265,-.063498,.025039,.131374,3.79789],
  [20094,-.074368,-.071633,-.016595,.138516,4.46843],
  [20122,-.078318,-.084874,-.089368,.151972,5.42104],
  [20145,-.079758,-.098408,-.160343,.16011,6.20198],
  [20161,-.08041,-.109654,-.192239,.143666,6.74343]
]
const uphill=[
  [20162,.01939,-.00029],[20235,.01941,-.00022],[20245,.01225,-.00013],
  [20257,.00294,-.00007],[20269,.00047,-.00005],[20289,-.00624,0],
  [20297,-.00582,.00001],[20312,-.00111,-.00002],[20323,.00107,-.00006],
  [20344,.00019,-.00008],[20391.5,0,0],[20396,-.00003,.00267],
  [20408,-.00011,.01702],[20417,.00009,.02436],[20430,.00063,.02847],
  [20442,.0016,.02873],[20465,.00453,.02621],[20480,.00726,.02374],
  [20497,.00967,.02132],[20517,.00994,.01919],[20545,.00995,.01729]
]
// The reverse angle creeps up from ankle level. The shoes move about
// twice as far as the cup relative to the distant tree line.
const reverse=[
  [20391.5,0,0,0],[20408,.003,.001,.014],[20430,.006,.005,.036],
  [20446,.008,.013,.043],[20467,.006,.034,.041],[20488,-.001,.062,.044],
  [20515,-.004,.082,.052],[20545,-.005,.099,.065]
]
const finish=[
  [20546,0,0],[20584.5,0,0],[20598,0,-.0021],[20611,0,-.0077],
  [20624,0,-.0121],[20635,0,-.0145]
]

const ray=new Vector3()

export function ninthPuttCamera(camera,r){
  const {frame,index,shot}=r.replay
  // The last two putts look up at the tower with a wider lens.
  // Preserve the pan and tilt in image space when changing lenses.
  const lens=index===31?553.983:421
  const reading=frame<shot.contact
  const path=index===31?(reading?downhill:follow):index===32?uphill:finish
  const pose=samplePath(path,clamp(frame,path[0][0],path.at(-1)[0]))
  const [,slidePan,slideTilt]=pose
  const zoom=553.983/lens
  const pan=slidePan*zoom,tilt=slideTilt*zoom
  const ball=r.origin,pin=r.course.pin
  const bearing=Math.atan2(pin.x-ball.x,ball.z-pin.z)
  const axis=bearing+(index===31?.019756:index===32?-.0274:-.01895)
  const pitch=index===31?-.032931:index===32?.03502:.0034
  camera.fov=Math.atan(180/lens)*360/Math.PI
  camera.rotation.set(pitch+(reading?tilt:0),-axis-(reading?pan:0),0,'YXZ')
  ray.set(0,-136.2/lens,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(ball).addScaledVector(ray,index===31?-4.54:-3.546)
  // Travel along the original read, even as the lens tracks the break.
  if(!reading){
    const [slide=0,rise=0,push=0]=index===32?
      samplePath(reverse,Math.min(20545,frame)).slice(1):pose.slice(3)
    const sin=Math.sin(axis),cos=Math.cos(axis)
    camera.position.x+=slide*cos+push*sin
    camera.position.z+=slide*sin-push*cos
    camera.position.y+=rise
    camera.rotation.set(pitch+tilt,-axis-pan,0)
  }
  return index!==31||frame<20066
}
