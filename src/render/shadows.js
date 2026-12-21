import { Vector3 } from 'three'
import { smooth } from '../game/physics.js'
import { updateLight } from './landscape.js'

const flagSunNinth=new Vector3(.184,.296,.926).normalize()
const approachSun=new Vector3(-.905,.269,.329).normalize()
const chipSun=new Vector3(-.794,.296,.531).normalize()
const flagSun=new Vector3(-.902,.285,.323).normalize()

export function onPeninsulaTee(r){
  const frame=r.replay?.frame
  return r.hole===17&&r.lie==='Tee Box'&&!r.scout&&(!r.replay||frame>=36959&&frame<37570||
    r.replay.highlight?.scene==='retake'&&frame<38233)
}

export function teeAdaptation(r){
  return r.replay?.highlight?.scene==='retake'?1:smooth(-.1,1.71,r.swingTime??-1)
}

// The sun's direction depends on where the hole bends. Its shadow camera
// follows the visible subject, even when the broadcast leaves the player
// a hundred metres behind. Never move the shadow map with the airborne ball.
export function courseLight(light,r,cue,player){
  const {course:c,hole,origin,scout,replay}=r, frame=replay?.frame
  const nearPin=hole===17&&(scout||frame>=37570&&frame<37694||!replay&&!player&&r.ball&&r.current.distanceTo(c.pin)<48)
    ||hole===16&&(scout||frame>=35474)
    ||hole===15&&(scout||frame>=33030&&frame<33444||!replay&&r.current.distanceTo(c.pin)<15)
    ||replay?.index===5&&(frame>=4010||scout)
    ||hole===5&&(scout||r.ball?.distance>134)
  const focus=nearPin||cue?.name?c.pin:origin
  updateLight(light,c,focus,r)
  const direction=light.userData.direction
  if(hole===1){
    const approach=smooth(170,112,r.distance)
    // The cap's shadow at address and the pole's shadow on the green
    // determine nearly the same bearing. Keep the lower, backlit sun
    // for the reverse putt angle.
    if(r.putt){
      // The reverse lens sees the sun just above the right villa. Match
      // its bearing to the disc at (512,64) when the putter settles.
      direction.set(-.76672,.19871,.61045).normalize()
      light.position.copy(direction).multiplyScalar(72).add(light.target.position)
    }else if(approach>0){
      const green=!player||r.distance<26
      const slope=direction.y
      direction.lerp(r.type==='Chip'?chipSun:green?flagSun:approachSun,approach).normalize()
      if(green)light.target.position.copy(c.pin)
      // Preserve irradiance on the level green as the sun rises.
      light.intensity*=1+(slope/direction.y-1)*smooth(62,28,r.distance)
      light.position.copy(direction).multiplyScalar(72).add(light.target.position)
    }
  }
  if(hole===9&&!player&&!r.putt){
    const green=smooth(47,12,(scout?r.targetPoint:r.current).distanceTo(c.pin))
    if(green>0){
      direction.lerp(flagSunNinth,green).normalize()
      light.target.position.lerp(c.pin,green)
      light.position.copy(direction).multiplyScalar(72).add(light.target.position)
    }
  }
  if(hole===3&&player&&r.lie==='Tee Box'){
    // The front rail is in open shade under the trees beside the tee.
    direction.set(-.74,.321,-.622).normalize()
    light.intensity=4.86
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
  }
  if(hole===17){
    const tee=player&&onPeninsulaTee(r)
    // Keep the same low sun on the far bank, even for a live miss
    // short of the green that enters the tripod view later.
    const follow=nearPin||!replay&&!player
    if(tee||follow){
      direction.set(1,.212,-.066).normalize()
      light.position.copy(direction).multiplyScalar(72).add(light.target.position)
    }
    const stop=tee?teeAdaptation(r):0
    const transmission=1-.48*stop
    light.intensity=tee?8.92*transmission:follow?8.31:6.7
    light.shadow.radius=tee?3.1:1.45
    if(light.userData.fill)light.userData.fill.intensity=tee?.53*transmission:follow?.92:1.12
    if(light.userData.teeStop)light.userData.teeStop.value=stop
  }
  const bank=(hole===2||hole===3)&&!player&&!!r.ball&&r.lie==='Tee Box'&&r.club.index===c.club
  if(light.userData.veil){
    // The reverse sky includes the halo. Scatter over the foreground
    // alone so the disc stays distinct against the clouds.
    light.userData.veil.uniforms.onBank.value=bank
    light.userData.veil.depthTest=bank
  }
  if(bank){
    // At the cut the low disc sits just above the right canopy.
    if(hole===2){
      direction.set(-.221,.181,.958).normalize()
      light.intensity=9.38
    }
    light.target.position.copy(r.predicted.position)
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
  }
  if(hole===15&&r.type==='Chip'){
    direction.set(.483,.35,-1).normalize()
    light.intensity=6.29
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
  }else if(hole===15&&r.putt){
    direction.set(-.29,.302,-1).normalize()
    light.intensity=6.14
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
  }else if(hole===15&&nearPin){
    direction.set(-.114,.249,-1).normalize()
    // The lens opens as the camera settles over the rough.
    const settle=r.state==='result'?smooth(.24,2.28,r.elapsed):0
    light.intensity=6.22+2.77*settle
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
  }
  const span=cue?.name==='lastGreen'?31:hole===15&&nearPin?24:11
  const lens=light.shadow.camera
  if(lens.top!==span){
    Object.assign(lens,{top:span,left:-span,bottom:-span,right:span})
    lens.updateProjectionMatrix()
  }
  return bank
}
