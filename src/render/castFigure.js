import * as T from 'three'
import {clamp,smooth} from '../game/physics.js'

export const castBones=17
const pelvis=8,twist={1:15,[-1]:16},leg={1:9,[-1]:12}

// The people of `cast.bin` are bound with their arms held out. This turns
// their joints into the frame that `spectatorMotion.js` poses, where the arms
// hang, and adds what the plain figures lack: hips that shift over one leg,
// knees that bend over planted shoes, and a forearm that rolls with the hand.
export function castFigure(joints){
  const v=a=>new T.Vector3(...a),side=(p,s)=>v(p).multiply(new T.Vector3(s,1,1))
  const S=joints.shoulder,upper=v(joints.elbow).distanceTo(v(S)),lower=v(joints.wrist).distanceTo(v(joints.elbow))
  const shoulderX=S[0],shoulderY=S[1],armZ=S[2],elbowY=shoulderY-upper,wristY=elbowY-lower
  const bind=Array.from({length:castBones},()=>new T.Matrix4()),posed=bind.map(()=>new T.Matrix4())
  const y=v(S),z=v(S),x=v(S),hinge=v(S),axis=v(S),pole=v(S)

  // A limb frame: y runs up the bone and x is the hinge of the joint.
  function frame(out,from,to,right,at){
    y.subVectors(from,to).normalize()
    z.crossVectors(right,y).normalize()
    x.crossVectors(y,z)
    return out.makeBasis(x,y,z).setPosition(at??from)
  }
  function hingeOf(a,b,c,fallback){
    axis.subVectors(c,a).normalize()
    if(fallback)pole.copy(fallback)
    else pole.subVectors(b,a)
    pole.addScaledVector(axis,-axis.dot(pole)).normalize()
    return hinge.crossVectors(axis,pole).normalize()
  }
  const native=new T.Matrix4(),rest=new T.Matrix4()
  for(const s of [1,-1]){
    const first=s>0?2:5,a=side(S,s),b=side(joints.elbow,s),c=side(joints.wrist,s),k=side(joints.knuckle,s)
    const right=hingeOf(a,b,c).clone()
    const unbind=(bone,at,h)=>bind[bone].copy(rest.makeTranslation(s*shoulderX,h,armZ)).multiply(native.invert())
    frame(native,a,b,right);unbind(first,a,shoulderY)
    frame(native,b,c,right);unbind(first+1,b,elbowY)
    // The thumb leads: it is the local z of the hand.
    y.subVectors(c,k).normalize()
    z.copy(side(joints.thumb,s));z.addScaledVector(y,-z.dot(y)).normalize()
    native.makeBasis(x.crossVectors(y,z),y,z).setPosition(c);unbind(first+2,c,wristY)
  }

  const hip=v(joints.hip),knee=v(joints.knee),ankle=v(joints.ankle)
  const thigh=hip.distanceTo(knee),shin=knee.distanceTo(ankle)
  const splay=Math.atan2(joints.toe[0]-joints.ankle[0],joints.toe[2]-joints.ankle[2])
  const legs={}
  for(const s of [1,-1]){
    const a=side(joints.hip,s),b=side(joints.knee,s),c=side(joints.ankle,s)
    const right=hingeOf(a,b,c,new T.Vector3(s*Math.sin(splay),0,Math.cos(splay))).clone()
    legs[s]={hip:a,ankle:c,thigh:frame(new T.Matrix4(),a,b,right).invert(),shin:frame(new T.Matrix4(),b,c,right).invert()}
  }
  const root=new T.Matrix4(),turn=new T.Matrix4(),out=new T.Matrix4(),angles=new T.Euler(0,0,0,'YXZ')
  const from=v(S),to=v(S),bend=v(S),middle=v(S),shift=v(S)

  function stand(chest,store,phase,posture,sway){
    const seated=posture>=2,stance=seated?posture-3:posture,support=stance<0?-1:1
    const load=seated?0:smooth(.14,.94,Math.abs(stance))
    const spread=.088+.03*(1+phase)*.5+.022*(1-load),L=thigh+shin-.004
    // Feet stay where they were put. The hips drift over them.
    const foot=(s,p)=>{
      const free=s!==support?load:0
      if(seated)return p.set(s*(.12+.02*phase+.03*stance),ankle.y,hip.z+thigh+.03*s*stance-.02-.05*Math.abs(phase))
      return p.set(s*(spread+.05*free),ankle.y,hip.z-.03+.05*s*phase+.085*free)
    }
    const lean=seated?-.16:.02*phase
    shift.set(support*(.062*load)+.006*sway,0,seated?-.02:0)
    root.makeRotationFromEuler(angles.set(lean,seated?0:.09*phase*(1-load),support*load*.075))
    if(seated)shift.y=.525-hip.y
    else{
      // Come down until the loaded leg is all but straight.
      to.set(support*hip.x,0,0).applyMatrix4(root)
      foot(support,from)
      const dx=to.x+shift.x-from.x,dz=hip.z+to.z-from.z
      shift.y=Math.min(0,ankle.y+Math.sqrt(Math.max(.1,(L*.997)**2-dx*dx-dz*dz))-hip.y-to.y)
    }
    from.set(0,hip.y,hip.z).applyMatrix4(root)
    root.setPosition(shift.x-from.x,hip.y+shift.y-from.y,hip.z+shift.z-from.z)
    store(pelvis,out.copy(root))
    // The trunk rides on the hips and straightens over them.
    chest.elements[12]+=shift.x+support*load*.012
    chest.elements[13]+=shift.y
    chest.elements[14]+=shift.z
    for(const s of [1,-1]){
      const l=legs[s],first=leg[s],yaw=seated?.13:.13+.09*Math.abs(phase)+(s!==support?.2*load:0)
      from.copy(l.hip).applyMatrix4(root)
      foot(s,to)
      axis.subVectors(to,from)
      const reach=clamp(axis.length(),Math.abs(thigh-shin)+.01,L)
      axis.normalize()
      to.copy(from).addScaledVector(axis,reach)
      pole.set(s*Math.sin(yaw),seated?1.5:0,Math.cos(yaw))
      pole.addScaledVector(axis,-axis.dot(pole)).normalize()
      hinge.crossVectors(axis,pole).normalize()
      const along=(thigh*thigh-shin*shin+reach*reach)/(2*reach)
      middle.copy(from).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,thigh*thigh-along*along)))
      bend.copy(hinge)
      store(first,frame(out,from,middle,bend).multiply(l.thigh))
      store(first+1,frame(out,middle,to,bend).multiply(l.shin))
      turn.makeRotationY(s*(yaw-splay))
      from.copy(l.ankle).applyMatrix4(turn)
      store(first+2,out.copy(turn).setPosition(to.x-from.x,to.y-from.y,to.z-from.z))
    }
  }

  // Share the roll between the elbow and the hand, as the two bones of a
  // forearm do. A single bone would wring the wrist like a cloth.
  const q=new T.Quaternion(),h=new T.Quaternion(),w=new T.Quaternion(),far=v(S),near=v(S)
  function roll(store){
    for(const s of [1,-1]){
      const first=s>0?2:5,arm=posed[first+1],hand=posed[first+2]
      near.copy(side(joints.elbow,s));far.copy(side(joints.wrist,s))
      axis.subVectors(far,near).normalize()
      q.setFromRotationMatrix(arm);h.setFromRotationMatrix(hand)
      w.copy(q).invert().multiply(h)
      const along=w.x*axis.x+w.y*axis.y+w.z*axis.z,sign=w.w<0?-1:1
      const angle=2*Math.atan2(along*sign,w.w*sign)
      turn.makeRotationAxis(axis,.55*angle)
      from.copy(far).applyMatrix4(turn)
      turn.setPosition(far.x-from.x,far.y-from.y,far.z-from.z)
      store(twist[s],out.multiplyMatrices(arm,turn))
    }
  }
  return {shoulderX,shoulderY,armZ,elbowY,wristY,bones:castBones,neck:joints.neck,waist:joints.waist[1],
    reach:shoulderY/1.458,bind,posed,stand,roll}
}
