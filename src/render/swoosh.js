import * as T from 'three'
import { clamp, smooth } from '../game/physics.js'
import { playedPose } from './swing.js'

// Near the ball the head of a driver covers half a metre while the shutter
// is open. Fill the arc between its last position and this one, as thin as
// a moving head would look on film.
const ROWS=14,SHUTTER=1/75

export class Swoosh{
  constructor(scene){
    const geometry=new T.BufferGeometry()
    this.points=new Float32Array((ROWS+1)*3*3)
    this.tones=new Float32Array((ROWS+1)*3*4)
    geometry.setAttribute('position',new T.BufferAttribute(this.points,3).setUsage(T.DynamicDrawUsage))
    geometry.setAttribute('color',new T.BufferAttribute(this.tones,4).setUsage(T.DynamicDrawUsage))
    const index=[]
    for(let i=0;i<ROWS;i++)for(let k=0;k<2;k++){
      const a=i*3+k,b=a+3
      index.push(a,b,a+1,a+1,b,b+1)
    }
    geometry.setIndex(index)
    this.mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide}))
    this.mesh.frustumCulled=false
    this.mesh.visible=false
    this.mesh.name='swoosh'
    scene.add(this.mesh)
    this.head=new T.Vector3()
    this.hand=new T.Vector3()
    this.box=new T.Box3()
  }

  // Middle of the club head in the club's own frame.
  center(golfer){
    if(this.index===golfer.index)return this.local
    this.index=golfer.index
    // The holder runs down the shaft, so the head is its last few inches.
    const points=[],v=new T.Vector3()
    let far=0
    for(const part of golfer.club.children){
      const data=part.geometry?.attributes.position
      if(!data||!part.visible)continue
      part.updateMatrix()
      for(let i=0;i<data.count;i+=3){
        points.push(v.fromBufferAttribute(data,i).applyMatrix4(part.matrix).clone())
        far=Math.max(far,v.y)
      }
    }
    this.box.makeEmpty().expandByPoint(v.set(0,far,0))
    for(const point of points)if(point.y>far-.07)this.box.expandByPoint(point)
    return this.local=this.box.getCenter(new T.Vector3())
  }

  update(r,golfer,time,ground,shown,camera,clock=t=>t){
    this.mesh.visible=false
    if(!shown||r.putt||time<-.24||time>.42)return
    const root=golfer.root
    root.updateMatrixWorld(true)
    const head=this.head.copy(this.center(golfer)).applyMatrix4(golfer.club.matrixWorld)
    this.hand.setFromMatrixPosition(golfer.club.matrixWorld)
    const place=t=>{
      const p=playedPose(r,clock(t),ground)
      const reach=Math.hypot(...p.shaft.toArray())||1
      const length=(p.shaftLength??1)/reach
      const at=p.shaft.clone().multiplyScalar(length).add(p.grip)
      at.z-=p.reach
      return at
    }
    const now=place(time),samples=[now]
    let sweep=0
    for(let i=1;i<=ROWS;i++){
      samples.push(place(time-SHUTTER*i/ROWS))
      sweep+=samples[i].distanceTo(samples[i-1])
    }
    const speed=sweep/SHUTTER
    if(speed<9)return
    const wood=golfer.index<2,width=wood?.1:.062
    // The eye keeps more of a streak than its share of the exposure.
    const cover=clamp(2.1*width/sweep,.1,.6)*smooth(9,20,speed)*(wood?.85:.7)
    const tone=wood?[.05,.055,.07]:[.42,.44,.47]
    const axis=new T.Vector3(),eye=new T.Vector3()
    const arc=samples.map(at=>new T.Vector3().subVectors(at,now).multiply(root.scale).applyQuaternion(root.quaternion).add(head))
    arc.forEach((v,i)=>{
      // A blurred ball of metal is as wide from every side.
      axis.subVectors(arc[Math.max(0,i-1)],arc[Math.min(ROWS,i+1)])
      axis.cross(eye.subVectors(camera.position,v)).normalize()
      const f=i/ROWS,half=wood?.056:.038
      for(let k=0;k<3;k++){
        const n=i*3+k,s=(k-1)*half
        this.points.set([v.x+axis.x*s,v.y+axis.y*s,v.z+axis.z*s],n*3)
        this.tones.set([...tone,k===1?cover*(1-f)**.7:0],n*4)
      }
    })
    const g=this.mesh.geometry
    g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true
    this.mesh.visible=true
  }
}
