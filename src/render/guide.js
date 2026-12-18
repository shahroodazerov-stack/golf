import * as T from 'three'
import { cutTime } from './director.js'
import { mesh } from './common.js'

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
    let points=live?r.trail:r.line
    // The pre-shot guide is flatter than the launched ball's path.
    // Keep the endpoints on the predicted line. The live tracer always
    // follows samples straight from the flight integrator.
    if(!live&&(r.hole===18||r.hole===17||r.hole===9||r.hole===13||r.hole===15||r.hole===16&&r.type!=='Chip'||(r.hole===10||r.hole===11)&&r.lie==='Tee Box')&&r.replay&&!r.putt&&!r.scout){
      const tee=r.lie==='Tee Box'
      const carry=r.predicted.carry||r.distance
      points=points.map(point=>{
        const p=point.clone()
        const d=Math.hypot(p.x-r.origin.x,p.z-r.origin.z)
        const t=Math.min(1,d/carry)
        const chord=r.origin.y+t*(r.targetPoint.y-r.origin.y)
        const bend=(r.hole===18?(tee?.046:.037):r.hole===17?.011:r.hole===16?(tee?-.014:-.026):r.hole===15?.021:r.hole===13?(tee?.037:.013):r.hole===11?.005:tee?-.037:-.071)*d*Math.sin(Math.PI*Math.sqrt(t))
        p.y-=(r.hole===18?(tee?.408:.48):r.hole===17?.435:r.hole===16?(tee?.48:.44):r.hole===15?(tee?.8:.55):r.hole===13?(tee?.57:.24):r.hole===11?.535:tee?.36:.27)*Math.max(0,p.y-chord)
        p.x+=bend*Math.cos(r.aim)
        p.z+=bend*Math.sin(r.aim)
        return p
      })
    }
    if(!live&&r.type==='Splash'&&!r.scout){
      const carry=Math.max(1,r.predicted.carry)
      points=points.map(point=>{
        const u=Math.min(1,Math.hypot(point.x-r.origin.x,point.z-r.origin.z)/carry)
        const p=point.clone()
        p.y=r.origin.y+u*(r.targetPoint.y-r.origin.y)+1.97*4*u*(1-u)
        return p
      })
    }
    const count=Math.min(4095,points.length)
    this.mesh.visible=!(r.type==="Chip" && live && r.ball.bounces) && r.state!=='result' && !r.scout && !r.putt && count>1
    if(r.replay?.frame>=36959&&r.replay.frame<37222||r.replay?.frame>=15739&&r.replay.frame<16053||r.replay?.frame>=29385&&r.replay.frame<29428||r.replay?.frame<292||r.replay?.frame>=8312&&r.replay.frame<8634)this.mesh.visible=false
    if(!this.mesh.visible)return
    const chase=live && r.ball.time>=cutTime(r)
    const splash=r.type==='Splash'&&live
    const tail=splash&&r.replay?.highlight?Math.max(2,23-Math.floor(Math.max(0,r.ball.time-1.32)*15)):9
    const start=chase?Math.max(0,count-12):splash?Math.max(0,count-tail):0
    if(chase && r.ball.bounces>1||splash&&r.ball.phase==='roll'&&r.ball.time>2.51){
      this.mesh.visible=false
      return
    }
    let offset=0
    const dir=new T.Vector3(),eye=new T.Vector3()
    for(let j=start;j<count;j++) {
      const p=points[j]
      const f=(j-start)/Math.max(1,count-start)
      eye.subVectors(camera.position,p)
      const w=eye.length()*(chase?.00096:.0025-.0016*f)
      dir.subVectors(points[Math.min(j+1,count-1)],points[Math.max(j-1,0)]).cross(eye).setLength(w)
      for(let sign of [-1,1]){
        this.vertices.set([p.x+dir.x*sign,p.y+dir.y*sign,p.z+dir.z*sign],offset*3)
        this.colors.set([.018,.38,.67,chase?.66*f:live?.33+.38*f:.63-.43*f],offset*4)
        offset++
      }
    }
    this.geo.setDrawRange(0,(offset/2-1)*6)
    this.geo.attributes.position.needsUpdate=this.geo.attributes.color.needsUpdate=true
  }
}
