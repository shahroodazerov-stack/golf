import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'
import { firstApproachGallery } from '../src/render/gallery.js'

test('the same group is visible on the bank in the chip and post-putt reverse shot',()=>{
  const r=new Round(),replay=new Replay(r)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  replay.seek(1697)
  const c=r.course
  const spectators=firstApproachGallery(c).filter(p=>p.style?.shirt)
  const project=fan=>{
    const h=c.height(fan.x,-fan.d)+1.84*fan.style.height
    const head=new Vector3(fan.x,h,-fan.d)
    for(let j=1;j<40;j++){
      const p=camera.position.clone().lerp(head,j/40)
      assert.ok(p.y>c.height(p.x,p.z))
    }
    const screen=head.project(camera)
    return [320*(1+screen.x),180*(1-screen.y)]
  }
  const at=(shirt,x,y)=>{
    const [col,row]=project(spectators.find(p=>p.style.shirt===shirt))
    assert.ok(Math.hypot(col-x,row-y)<23,`Projected (${col}, ${row})`)
  }
  cameraPose(camera,r)
  for(const fan of spectators){
    const [col,row]=project(fan)
    assert.ok(col>70 && col<280 && row>127 && row<179)
  }
  replay.seek(2498)
  cameraPose(camera,r)
  at(0xd64135,75,166)
  at(0x51534a,233,174)
  at(0xe57628,337,172)
  at(0xcf4736,572,199)
  replay.seek(2582)
  cameraPose(camera,r)
  at(0x51534a,527,260)
  at(0xe57628,590,261)
})
