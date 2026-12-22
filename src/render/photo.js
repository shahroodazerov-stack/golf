import * as T from 'three'
import { clamp } from '../game/physics.js'

// Walk around a frozen moment. The camera keeps a hand's breadth above the
// ground and the round waits where it was.
export class PhotoMode {
  constructor(game){
    this.game=game
    this.on=false
    this.keys=new Set()
    this.at=new T.Vector3()
    this.look=new T.Euler(0,0,0,'YXZ')
    this.move=new T.Vector3()
    const canvas=game.renderer.domElement
    canvas.addEventListener('pointerdown',e=>{
      if(!this.on)return
      canvas.setPointerCapture(e.pointerId)
      this.drag=[e.clientX,e.clientY]
    })
    canvas.addEventListener('pointermove',e=>{
      if(!this.on||!this.drag)return
      const gain=this.fov/canvas.clientHeight*Math.PI/180
      this.look.y+=(e.clientX-this.drag[0])*gain
      this.look.x=clamp(this.look.x+(e.clientY-this.drag[1])*gain,-1.5,1.5)
      this.drag=[e.clientX,e.clientY]
    })
    for(const name of ['pointerup','pointercancel'])canvas.addEventListener(name,()=>{this.drag=null})
    canvas.addEventListener('wheel',e=>{
      if(this.on)this.fov=clamp(this.fov*Math.exp(e.deltaY*.0012),8,85)
    },{passive:true})
    this.eye=(camera,course)=>{
      camera.position.copy(this.at)
      const floor=course.height(this.at.x,this.at.z)+.09
      if(camera.position.y<floor)camera.position.y=this.at.y=floor
      camera.quaternion.setFromEuler(this.look)
      camera.fov=this.fov
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    }
  }

  toggle(){
    this.on=!this.on
    const {game}=this,{camera}=game
    document.querySelector('#game').classList.toggle('photo',this.on)
    if(this.on){
      this.at.copy(camera.position)
      this.look.setFromQuaternion(camera.quaternion)
      this.look.z=0
      this.fov=camera.fov
      game.eye=this.eye
    }else game.eye=null
    this.keys.clear()
    this.drag=null
  }

  // Returns true when the key was meant for the camera.
  key(e,down){
    if(!this.on)return false
    if(down)this.keys.add(e.code)
    else this.keys.delete(e.code)
    if(down&&e.code==='Enter')this.save()
    return true
  }

  update(dt){
    const axis=(a,b)=>Number(this.keys.has(a))-Number(this.keys.has(b))
    this.move.set(axis('KeyD','KeyA')+axis('ArrowRight','ArrowLeft'),axis('KeyE','KeyQ'),axis('KeyS','KeyW')+axis('ArrowDown','ArrowUp'))
    if(!this.move.lengthSq())return
    const rise=this.move.y
    this.move.setY(0).applyEuler(this.look)
    this.move.y+=rise
    this.at.addScaledVector(this.move,dt*(this.keys.has('ShiftLeft')?14:2.6))
  }

  save(){
    this.game.draw()
    this.game.renderer.domElement.toBlob(blob=>{
      if(!blob)return
      const a=document.createElement('a')
      a.href=URL.createObjectURL(blob)
      a.download='pebble-beach-'+this.game.round.hole+'.png'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    },'image/png')
  }
}
