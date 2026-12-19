import {Vector3} from 'three'
import {clamp,smooth} from '../game/physics.js'
import {samplePath} from './camera-path.js'

// Camera rotation relative to the final read, measured from the trees,
// water's edge and hospitality suites. Frame, pan and tilt (radians).
const eagle=[
  [40135,.0487,0],[40152,.04985,-.00058],[40156,.04818,-.00057],
  [40167,.03223,-.00039],[40183,.01335,-.00015],[40200,.00241,0],
  [40218,.00030,0],[40239.5,0,0],[40242,-.00017,.00118],
  [40258,.00008,.01708],[40266,.00091,.02114],[40275,.00279,.02215],
  [40290,.00803,.01910],[40309,.01801,.01215],[40326,.03128,.00574],
  [40340,.04275,.00212],[40359,.05419,-.00016]
]
const birdie=[
  [40548,-.03896,-.00047],[40576,-.03869,0],[40582,-.03593,-.00029],
  [40589,-.02655,-.00027],[40607,-.01728,-.00016],[40627,-.01013,-.00007],
  [40650,-.00204,0],[40671,-.00016,0],[40692.5,0,0],[40696,.00015,.00141],
  [40712,.00027,.01879],[40722,-.00021,.02496],[40732,-.00147,.02676],
  [40752,-.00588,.02534],[40772,-.01245,.02145],[40792,-.02188,.0177],
  [40812,-.02933,.01496],[40836,-.03460,.01231],[40858,-.03651,.01061]
]
const lens=553.983
const ray=new Vector3()

export function lastGreenCamera(camera,r){
  const {index,frame,shot}=r.replay
  const first=index===64,path=first?eagle:birdie
  const [,pan,tilt]=samplePath(path,clamp(frame,path[0][0],path.at(-1)[0]))
  const pin=r.course.pin,ball=r.origin
  const axis=Math.atan2(pin.x-ball.x,ball.z-pin.z)+(first?-.05143:.04496)
  const pitch=first?-.007:.0074
  // The read orbits around the ball. Once it rolls, the operator pans
  // from the original address and slides a few centimetres into the turn.
  const reading=frame<shot.contact
  const yaw=axis+(reading?pan:0)
  camera.fov=2*Math.atan(180/lens)*180/Math.PI
  camera.rotation.set(pitch+(reading?tilt:0),-yaw,0,'YXZ')
  ray.set(0,-136.2/lens,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(ball).addScaledVector(ray,first?-4.58:-4.66)
  if(!reading){
    const settle=first?0:smooth(40768,40836,frame)
    ray.set((first?-1.16:-3.71)*pan+.061*settle,.079*settle-1.61*tilt,0).applyQuaternion(camera.quaternion)
    camera.position.add(ray)
    camera.rotation.set(pitch+(first?.973:.928)*tilt,-axis-.996*pan,0,'YXZ')
  }
}
