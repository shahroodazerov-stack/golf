import * as T from 'three'
import { smooth,YARD,RADIUS } from '../game/physics.js'
import { cutTime, reverseView } from './director.js'
import { mesh } from './common.js'

// The first view starts with the cursor on a seven-yard chip straight
// at the hole. The player changes both carry and aim while surveying.
// Only the preview uses this arc. The flight and live guides use the
// integrator's samples at the selected power.
function chipPreview(r){
  const initial=r.replay.frame<1817
  const axis=initial?Math.atan2(r.course.pin.x-r.origin.x,r.origin.z-r.course.pin.z):r.aim
  const distance=(initial?7:12)*YARD
  const target=r.origin.clone().addScaledVector(new T.Vector3(Math.sin(axis),0,-Math.cos(axis)),distance)
  target.y=r.course.height(target.x,target.z)+RADIUS
  const height=initial?.82:1.55
  return Array.from({length:25},(_,j)=>{
    const t=j/24
    const p=r.origin.clone().lerp(target,t)
    p.y+=height*4*t*(1-t)
    return p
  })
}

export class Tracer {
  constructor(scene) {
    const geo=new T.BufferGeometry()
    this.vertices=new Float32Array(8192*3)
    this.colors=new Float32Array(8192*4)
    geo.setAttribute('position',new T.BufferAttribute(this.vertices,3).setUsage(T.DynamicDrawUsage))
    geo.setAttribute('color',new T.BufferAttribute(this.colors,4).setUsage(T.DynamicDrawUsage))
    const indices=[]
    for(let i=0;i<8190;i+=2)indices.push(i,i+1,i+2,i+2,i+1,i+3)
    geo.setIndex(indices)
    this.mesh=mesh(scene,geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false}),0,0,0,false)
    this.mesh.frustumCulled=false
    this.mesh.material.forceSinglePass=true
    this.geo=geo
  }
  update(r,camera) {
    const live=!!r.ball
    const preview=!live&&r.replay?.index===2&&!r.scout
    let points=live?r.trail:preview?chipPreview(r):r.line
    // The pre-shot guide is flatter than the launched ball's path.
    // Keep the endpoints on the predicted line. The live tracer always
    // follows samples straight from the flight integrator.
    const wedge=r.hole===9&&r.club?.index===9&&r.type==='Full'
    if(!live&&(r.hole===18&&r.lie!=='Tee Box'||r.hole===9&&r.lie==='Tee Box'||r.hole===13||r.hole===15||r.hole===16&&r.type!=='Chip'||(r.hole===10||r.hole===11)&&r.lie==='Tee Box')&&r.replay&&!r.putt&&!r.scout){
      const tee=r.lie==='Tee Box'
      const carry=r.predicted.carry||r.distance
      points=points.map(point=>{
        const p=point.clone()
        const d=Math.hypot(p.x-r.origin.x,p.z-r.origin.z)
        const t=Math.min(1,d/carry)
        const chord=r.origin.y+t*(r.targetPoint.y-r.origin.y)
        const bend=(r.hole===18?.037:r.hole===16?(tee?-.014:-.026):r.hole===15?(tee?-.004:-.011):r.hole===13?(tee?-.019:.013):r.hole===11?.005:-.037)*d*Math.sin(Math.PI*Math.sqrt(t))
        p.y-=(r.hole===18?.48:r.hole===16?(tee?.48:.44):r.hole===15?(tee?.014:r.type==='Chip'?.55:.12):r.hole===13?(tee?.89:.24):r.hole===11?.535:.36)*Math.max(0,p.y-chord)
        p.x+=bend*Math.cos(r.aim)
        p.z+=bend*Math.sin(r.aim)
        return p
      })
    }
    if(!live&&r.replay&&r.type==='Splash'&&!r.scout){
      const carry=Math.max(1,r.predicted.carry)
      points=points.map(point=>{
        const u=Math.min(1,Math.hypot(point.x-r.origin.x,point.z-r.origin.z)/carry)
        const p=point.clone()
        p.y=r.origin.y+u*(r.targetPoint.y-r.origin.y)+1.97*4*u*(1-u)
        return p
      })
    }
    // Live aim displays the real flight through first contact. Include
    // the fractional landing point between two 20 Hz samples, and keep
    // the bounces and run-out for the simulation after the shot.
    if(!live&&(!r.replay||wedge)&&r.predicted.landing&&!r.putt){
      points=points.slice(0,Math.max(1,Math.ceil(20*r.predicted.firstBounce)))
      points.push(r.targetPoint)
    }
    const chase=live && r.ball.time>=cutTime(r)
    const bank=chase&&r.hole===6&&r.club?.index===0
    // On the reverse nine-iron cut the bright ribbon carries
    // through the first rebound and fades around the second.
    const green=chase&&r.hole===17&&reverseView(r)&&!r.replay?.highlight
    const reverse=chase&&r.hole!==17&&reverseView(r)
    // On fifteen the cyan tracer follows the first high return,
    // then disappears while the ball comes back down to the grass.
    const crossing=reverse&&r.hole===15
    if(chase){
      // The reverse tracer fades at the pitch mark. Leave the ball
      // free to rebound away from the end of the line.
      if(reverse&&!crossing&&r.ball.landing){
        const stop=points.lastIndexOf(r.ball.landing)+1
        points=points.slice(Math.max(0,stop-64),stop)
      }else{
        // Include the ball itself between the trail's distance samples.
        points=points.slice(crossing?-49:reverse?-64:green?-40:bank?-37:-12)
        if(r.ball.position&&points.at(-1)?.distanceToSquared(r.ball.position)>1e-8)points.push(r.ball.position)
      }
    }
    const count=Math.min(4095,points.length)
    this.mesh.visible=!(r.type==="Chip" && live && r.ball.bounces) && r.state!=='result' && !r.scout && !r.putt && count>1
    if(r.replay?.frame>=36959&&r.replay.frame<37222||r.replay?.frame>=15739&&r.replay.frame<16053||r.replay?.frame<292||r.replay?.frame>=8312&&r.replay.frame<8634)this.mesh.visible=false
    const lob=r.hole===16&&r.club?.index===12&&r.type==='Full'
    if((r.hole===17||wedge||lob||r.hole===15&&r.type==='Pitch')&&r.state==='swing'&&r.swingTime>-.03)this.mesh.visible=false
    if(!this.mesh.visible)return
    const age=live&&r.ball.bounces?r.ball.time-r.ball.firstBounce:0
    // The short blue tail fades on the descent to the fairway.
    // Clear the pitch mark before the first skip.
    const bankDrive=chase&&(r.hole===9||r.hole===13)&&r.club?.index===0&&r.lie==='Tee Box'&&r.predicted.firstBounce!=null
    const wood=chase&&r.hole===16&&r.club.index===1&&r.lie==='Tee Box'
    const crossingLight=crossing?smooth(-.53,-.17,r.ball.time-r.predicted.firstBounce):0
    const fade=crossing?smooth(.81,1.25,age):reverse&&(r.hole===14||r.hole===18)?smooth(.08,.37,age):wood?smooth(.12,.57,age):bankDrive?smooth(-1.04,-.78,r.ball.time-r.predicted.firstBounce):green?smooth(.64,1.36,age):reverse?smooth(.28,1.72,age):bank?smooth(.58,.95,age):0
    const splash=r.type==='Splash'&&live
    const tail=splash&&r.replay?.highlight?Math.max(2,23-Math.floor(Math.max(0,r.ball.time-1.32)*15)):9
    const start=!chase&&splash?Math.max(0,count-tail):0
    if(fade===1||chase&&!green&&!reverse&&r.ball.bounces>1||splash&&r.ball.phase==='roll'&&r.ball.time>2.51){
      this.mesh.visible=false
      return
    }
    let offset=0
    const dir=new T.Vector3(),eye=new T.Vector3()
    const full=!chase&&r.type==='Full'
    const afterImpact=live?smooth(0,1.8,r.ball.time):0
    const teeReplay=live && r.hole===17 && r.replay?.highlight?.scene==='retake' &&
      !r.replay.alternate && r.replay.frame<38233
    for(let j=start;j<count;j++) {
      const p=points[j]
      const f=(j-start)/Math.max(1,count-start)
      eye.subVectors(camera.position,p)
      // Taper with optical distance. An index along the trail would
      // change the apparent width of a fixed segment as the ball flies.
      const depth=eye.length()
      const near=full?1-smooth(6,72,depth):0
      const close=green?smooth(26,13,depth):0
      const w=depth*(crossing?.00189:green?.0011+.0013*close:teeReplay?.00056+.00044*near:full?.00068+.00225*near:reverse?.00158:bank?.00242:chase?.00096:.0025-.0016*f)
      let alpha=chase?.66*f*(1-fade):live?.33+.38*f:.63-.43*f
      if(crossing)alpha=(.21+.44*f)*smooth(.14,.44,f)*(1-fade)*crossingLight
      else if(reverse)alpha*=r.hole===14||r.hole===18?.44:.74
      if(green)alpha=(.2+.36*close)*smooth(.08,.57,f)*smooth(35,23,depth)*(1-fade)
      if(preview){
        const fno=r.replay.frame
        const fading=fno<1817?1-smooth(1698,1705,fno):smooth(1817,1825,fno)*(1-smooth(1855,1857,fno))
        alpha*=fading*(fno<1817?1:.53)
      }
      if(full){
        // The prediction fades beyond the apex. The live ribbon fades
        // back from the tee and retains its colour against the sky.
        alpha=live?(.5+.24*near)*(1-afterImpact*(1-smooth(3,12,depth))):
          (.23+.33*near)*(1-smooth(.16,.49,f))
      }
      // The reverse angle shows the full arc against a pale sky. Keep
      // the fine line centred on the same samples as the live drive.
      if(!live&&r.hole===14&&r.club.index===1&&r.state==='swing'){
        alpha*=1-smooth(-.116,0,r.swingTime)
      }
      if(!live&&r.replay&&r.hole===15){
        if(r.type==='Chip')alpha*=.31
        if(r.type==='Pitch')alpha*=.79*(1-smooth(.07,.31,f))
        if(r.lie==='Tee Box')alpha*=.84
      }
      if(teeReplay)alpha=.072+.105*smooth(16,56,depth)
      dir.subVectors(points[Math.min(j+1,count-1)],points[Math.max(j-1,0)]).cross(eye).setLength(w)
      for(let sign of [-1,1]){
        this.vertices.set([p.x+dir.x*sign,p.y+dir.y*sign,p.z+dir.z*sign],offset*3)
        this.colors.set(crossing?[.007,.154+.084*f,.219+.18*f,alpha]:full?[.007,.157+.134*near,.225+.238*near,alpha]:
          [.018,.38,.67,alpha],offset*4)
        offset++
      }
    }
    this.geo.setDrawRange(0,(offset/2-1)*6)
    this.geo.attributes.position.needsUpdate=this.geo.attributes.color.needsUpdate=true
  }
}
