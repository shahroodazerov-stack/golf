import * as T from 'three'
import {clamp,smooth} from '../game/physics.js'

// Both meshes share a bind pose. Each arm hangs along -Y, with the
// wrist at the centre of the cuff. Lengths and pivots are in metres.
export const shoulderX=.193, shoulderY=1.458, armZ=.019
export const elbowY=1.154, wristY=.884
export const seatDrop=.408
// Resting poses besides those between 0 and 1.
export const rests={pockets:1.1,cup:1.2,reading:1.3,binoculars:1.4}
export const spectatorsPerRow=16, texelsPerPose=3*8
const plain={shoulderX,shoulderY,armZ,elbowY,wristY,bones:8,neck:[0,1.568,.021],waist:.99,reach:1}

// Solve once per visible spectator. A row-major affine transform takes
// three RGBA texels. Bone 0 is the chest, 1 the
// head, and 2–4 and 5–7 are upper arm, forearm and palm on either side.
// A `figure` from `castFigure.js` has its own proportions and more bones: it
// adds the pelvis, both legs and a second forearm bone that shares the roll.
export function spectatorMotion(mesh,time,cheer,figure=plain){
  const {shoulderX,shoulderY,armZ,elbowY,wristY,neck,waist,reach:size}=figure
  const upper=shoulderY-elbowY, lower=elbowY-wristY
  const width=spectatorsPerRow*3*figure.bones
  const height=Math.ceil(mesh.count/spectatorsPerRow)
  const poses=new Float32Array(width*height*4)
  const texture=new T.DataTexture(poses,width,height,T.RGBAFormat,T.FloatType)
  const v=()=>new T.Vector3()
  const shoulder=v(),elbow=v(),wrist=v(),pole=v(),fingers=v(),palm=v()
  const axis=v(),u=v(),x=v(),y=v(),z=v(),temp=v(),target=v()
  const hips=v(),untwist=new T.Matrix4(),gaze=new T.Matrix4()
  const chest=new T.Matrix4(),joint=new T.Matrix4(),inverse=new T.Matrix4()
  const angles=new T.Euler(0,0,0,'YXZ')
  const motion=mesh.geometry.attributes.motion.array
  const wardrobe=mesh.geometry.attributes.wardrobe.array
  const actors=mesh.instanceMatrix.array
  let offset=0,start=0

  function store(bone,matrix){
    if(figure.bind)matrix=figure.posed[bone].multiplyMatrices(matrix,figure.bind[bone])
    const m=matrix.elements
    offset=start+bone*12
    for(let r=0;r<3;r++){
      poses[offset++]=m[r]
      poses[offset++]=m[r+4]
      poses[offset++]=m[r+8]
      poses[offset++]=m[r+12]
    }
  }

  // The hinge axis is common to both arm segments. Their sleeve rings
  // meet at the elbow even when the hand travels above the shoulder.
  function segment(bone,point,bindY,direction,right){
    y.copy(direction).normalize().negate()
    z.crossVectors(right,y).normalize()
    x.crossVectors(y,z)
    joint.makeBasis(x,y,z)
    temp.set(shoulder.x,bindY,armZ).applyMatrix4(joint)
    joint.setPosition(temp.subVectors(point,temp))
    store(bone,joint.premultiply(chest))
  }

  function arm(side,phase,stance,gesture,pace,energy,sway,seated){
    const s=side,first=s>0?2:5
    shoulder.set(s*shoulderX,shoulderY,armZ)
    pole.set(s*.54,-1,-.44)
    palm.set(1,0,0)
    const free=stance>1&&s<0&&phase>0
    if(stance===rests.pockets || stance<rests.binoculars && free){
      // The hand itself disappears in the cloth.
      wrist.set(s*.197,.985+.012*s*phase,.045)
      pole.set(s*1.1,-.2,-.9)
      fingers.set(-s*.2,-1,.16)
      palm.set(.5,0,s*.86)
      // Trousers do not turn with the chest.
      wrist.multiplyScalar(size).add(hips).applyMatrix4(untwist.copy(chest).invert()).divideScalar(size)
      fingers.transformDirection(untwist)
      palm.transformDirection(untwist)
    }else if(stance===rests.cup && s>0){
      wrist.set(.135+.04*phase,1.12+.05*pace+.004*sway,.262)
      pole.set(.5,-1,-.35)
      fingers.set(-.42,.12,1)
    }else if(stance===rests.reading && (s>0||phase<=-.3)){
      wrist.set(s>0?.075:-.05,1.2,.3)
      pole.set(s*.62,-1,-.2)
      fingers.set(-s*.24,.86,.5)
    }else if(stance===rests.binoculars){
      wrist.set(s*.088,1.6,.2)
      pole.set(s*1.1,-1,.1)
      fingers.set(-s*.3,1,.16)
      palm.set(.7,0,-s*.7)
      wrist.multiplyScalar(size).applyMatrix4(gaze).divideScalar(size)
      fingers.transformDirection(gaze)
      palm.transformDirection(gaze)
    }else if(stance>1){
      wrist.set(s*(.245+.009*sway),.916+.009*s*phase,.09+.016*sway)
      pole.set(s*.17,-.04,-1)
      fingers.set(-s*.11,-1,.09)
    }else if(stance<.26){
      // Arms folded, one hand cradling the opposite upper arm.
      wrist.set(-s*.03,1.311+s*.053,.218)
      pole.set(s*.99,-1,.14)
      fingers.set(-s,.12,-.49)
      palm.set(0,0,s)
    }else if(seated && stance<=.93){
      // Rest both palms on the lap or leave one arm supported by a knee.
      const apart=stance>.52 && (s*phase>0 || stance>.73)
      wrist.set(s*(apart?.159:.058),1.117+.017*s*phase,apart?.314:.252)
      pole.set(s*.41,-.94,-.61)
      fingers.set(-s*(apart?.22:.47),-.28,1)
      palm.set(0,s,0)
    }else if(stance<.44){
      // Hands loosely clasped just below the belt.
      wrist.set(s*.073,.999+s*.016,.231)
      fingers.set(-s*.69,-.76,-.12)
    }else if(stance<.59 || (stance<.72 && s*phase<0)){
      wrist.set(s*.203,1.066,.055)
      pole.set(s*1.4,-.15,-.47)
      fingers.set(-s*.14,-1,.39)
    }else if(stance>=.72 && stance<.805){
      // Loosely hold the opposite wrist behind the back.
      wrist.set(s*.078,1.031+s*.019,-.174)
      pole.set(s*.68,-1,-.55)
      fingers.set(-s*.85,-.47,.1)
    }else if(stance>=.805 && stance<.859 && s*phase>0){
      // Shield the eyes while looking for the ball.
      wrist.set(s*.17,1.757+.008*sway,.222)
      pole.set(s*1.46,-.45,-.29)
      fingers.set(-s,.036,-.078)
      palm.set(0,s,0)
    }else if(stance>.93){
      // Hold the phone still even while those nearby applaud.
      wrist.set(s*.065,1.478,.406)
      fingers.set(-s*.28,.91,.22)
    }else{
      wrist.set(s*(.245+.009*sway),.916+.009*s*phase,.112+.016*sway)
      pole.set(s*.17,-.04,-1)
      fingers.set(-s*.11,-1,.09)
    }

    // The gallery already eases its response over 600 ms. Vary the
    // onset without applying another steep ease inside that interval.
    const high=gesture>.69
    let amount=high
      ?clamp((energy-.035-.148*pace)/.803)
      :clamp((energy-.012-.097*pace)/(.423+.167*pace))
    const rear=!seated && stance>=.72 && stance<.805
    if(rear)amount=high?energy:clamp((energy-.01*pace)/.64)
    if(stance>.93 && stance!==rests.pockets || gesture<.17)amount=0
    if(gesture>.76 && amount>0){
      // A wave, a single raised arm, or both hands up for a big finish.
      if(gesture<.89 && s*phase<0)amount=0
      const wave=Math.sin(time.value*(5.2+pace*2.1)+Math.PI*phase+s*.62)
      wrist.lerp(temp.set(s*(.364+.108*wave),1.934+.049*wave,.198),amount)
      fingers.lerp(temp.set(s*.27*wave,1,.17),amount)
    }else if(amount>0){
      // Brief palm contact, then a slower opening. Each person keeps one
      // cadence for both hands. The opposite wrist is slightly staggered.
      const overhead=gesture>.69
      const beat=(time.value*(2.37+pace*1.29)+phase+.038*sway)*Math.PI
      const open=Math.max(0,Math.abs(Math.sin(beat))*1.09-.09)
      const spread=.031+(.087+.058*pace)*open
      const lift=overhead?1.938:1.254+.17*pace+.023*Math.sin(phase*2+time.value*3)
      wrist.lerp(temp.set(s*spread,lift+.013*s+.022*open,overhead?.155:.388+.025*open),amount)
      fingers.lerp(temp.set(-s*.091,.92,overhead?.11:.42),amount)
    }
    if(amount>0){
      const arc=amount*(1-amount)
      // The rear clasp needs a wider path to clear the waistband.
      if(rear)wrist.x+=s*1.1*arc
      wrist.z+=(high?1.16:.67)*arc
      fingers.z+=2.7*arc
      pole.lerp(temp.set(s*(high?1.18:.58),-.91,-.47),amount)
      palm.lerp(temp.set(1,0,0),amount)
    }

    // Law of cosines with a pole outside the ribcage. Project requests
    // onto the reach sphere before solving so the forearm never stretches.
    if(size!==1)wrist.multiplyScalar(size)
    axis.subVectors(wrist,shoulder)
    const reach=axis.length()
    const distance=clamp(reach,.13,upper+lower-.002)
    axis.multiplyScalar(1/reach)
    wrist.copy(shoulder).addScaledVector(axis,distance)
    pole.addScaledVector(axis,-axis.dot(pole)).normalize()
    const along=(upper*upper-lower*lower+distance*distance)/(2*distance)
    elbow.copy(shoulder).addScaledVector(axis,along)
      .addScaledVector(pole,Math.sqrt(upper*upper-along*along))
    u.crossVectors(axis,pole).normalize()
    segment(first,shoulder,shoulderY,temp.subVectors(elbow,shoulder),u)
    segment(first+1,elbow,elbowY,temp.subVectors(wrist,elbow),u)
    segment(first+2,wrist,wristY,fingers,palm)
  }

  function pose(i,t,energy,watch){
    const j=i*4,a=i*16
    const phase=motion[j],gesture=motion[j+2],pace=motion[j+3]
    // A 32-bit float holds 1.2 only nearly.
    const stance=motion[j+1]>1?Math.round(motion[j+1]*10)/10:motion[j+1]
    const seated=wardrobe[j+1]>=2
    start=i*figure.bones*12
    const slow=Math.PI*phase+t*(.64+.54*pace)
    const sway=Math.sin(slow)
    let yaw=0,pitch=.03
    if(stance===rests.reading)pitch=.5+.05*phase
    else if(watch){
      const dx=target.x-actors[a+12],dz=target.z-actors[a+14]
      const dy=target.y-actors[a+13]-(seated?1.69-seatDrop:1.69)*actors[a+5]
      const range=Math.max(.1,Math.sqrt(dx*dx+dz*dz))
      const scale=1/Math.sqrt(actors[a]**2+actors[a+2]**2)
      const right=(dx*actors[a]+dz*actors[a+2])*scale
      const front=(dx*actors[a+8]+dz*actors[a+10])*scale
      // Avoid a sudden left/right flip as a ball passes behind the ropes.
      yaw=Math.atan2(right,Math.max(front,.17*range))*smooth(-1,-.52,front/range)
      pitch=clamp(-Math.atan2(dy,range),-.62,.43)
    }
    const glance=.157*sway*smooth(.74,1,Math.cos((.42+.29*stance)*t+Math.PI*phase))
    const lean=.025+.029*phase+.023*Math.cos(.87*slow)+(seated?.134*stance-.046:0)
    chest.makeRotationFromEuler(angles.set(lean,.232*yaw+.041*sway,.039*phase+.028*sway))
    temp.set(0,waist,0).applyMatrix4(chest).negate()
    temp.y+=waist+.005*Math.sin(2.1*slow)+.014*energy*Math.sin(6*t+phase)
    chest.setPosition(temp)
    hips.setFromMatrixPosition(chest).negate()
    figure.stand?.(chest,store,phase,wardrobe[j+1],sway)
    hips.add(temp.setFromMatrixPosition(chest))
    store(0,chest)
    joint.makeRotationFromEuler(angles.set(pitch-lean+.034*sway,.63*yaw+glance,.051*sway))
    temp.fromArray(neck).applyMatrix4(joint).negate()
    temp.y+=neck[1]
    temp.z+=neck[2]
    joint.setPosition(temp)
    gaze.copy(joint)
    store(1,joint.premultiply(chest))
    arm(1,phase,stance,gesture,pace,energy,sway,seated)
    arm(-1,phase,stance,gesture,pace,energy,sway,seated)
    figure.roll?.(store)
  }

  // cullInstances compacts attributes in its frustum test. Evaluate that
  // exact subset after the test, before either the shadow or colour pass.
  let lastTime,lastEnergy,lastVersion,lastWatch,turn=0
  const previous=v()
  function update(){
    const focus=cheer.target?.value
    if(focus)target.copy(focus).applyMatrix4(inverse.copy(mesh.matrixWorld).invert())
    const elapsed=time.value-lastTime,known=lastVersion===mesh.instanceMatrix.version
    if(lastTime===time.value && lastEnergy===cheer.value &&
      lastVersion===mesh.instanceMatrix.version && lastWatch===!!focus && previous.equals(target))return
    lastTime=time.value
    lastEnergy=cheer.value
    lastVersion=mesh.instanceMatrix.version
    lastWatch=!!focus
    previous.copy(target)
    // In a running game a large crowd takes turns. Each person moves on
    // every other frame, which nobody can tell among a hundred of them.
    // After a cut or a jump in time everyone is posed at once.
    const step=known&&elapsed>0&&elapsed<.03&&mesh.count>60?2:1
    turn=(turn+1)%step
    for(let i=turn;i<mesh.count;i+=step){
      pose(i,lastTime,lastEnergy,focus)
    }
    texture.needsUpdate=true
  }
  mesh.onBeforeRender=update
  if(mesh.castShadow)mesh.onBeforeShadow=update
  mesh.addEventListener('dispose',()=>texture.dispose())
  return texture
}
