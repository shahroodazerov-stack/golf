// How hard hands and elbows kick after the strike, for every club and power.
//
//   node tools/offline/jolts.mjs [hole] [least]
//
// Prints the largest acceleration of each joint in m/s² and when it happens,
// for strokes where one passes `least` (40 by default). A calm finish stays
// near 17. Two joints that jump together mean a jump of the club. An elbow
// alone means that a hand passed close to its shoulder.
import {readFileSync} from 'node:fs'
import {Scene,Texture,Vector3} from 'three'
import {buildPlayer,Golfer} from '../../src/render/golfer.js'
import {LiveStroke} from '../../src/render/stroke.js'
import {Footwork} from '../../src/render/footwork.js'
import {playedPose} from '../../src/render/swing.js'
import {enliven} from '../../src/render/life.js'
import {Round} from '../../src/game/round.js'

const read=name=>readFileSync(new URL('../../public/assets/'+name,import.meta.url))
const bin=read('player.bin'),asset=buildPlayer(JSON.parse(read('player.json')),bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),new Texture())
const names={handL:'left hand',handR:'right hand',lowerL:'left elbow',lowerR:'right elbow'}
const hole=Number(process.argv[2]??11),least=Number(process.argv[3]??40)

for(let club=0;club<12;club++)for(const charge of [1,.9,.8,.7,.6,.5,.4]){
  const r=new Round(hole,{seed:4}),c=r.course,d=Math.max(80,c.length-140),x=c.center(d)
  r.origin.set(x,c.height(x,-d)+.02135,-d)
  r.strokes=1
  r.prepare()
  r.changeClub(club-r.club.index)
  const actor=new Golfer(new Scene(),asset),hand=new LiveStroke(),feet=new Footwork(),rows=[]
  const step=()=>{
    r.tick(1/60)
    const h=c.height(r.origin.x,r.origin.z),pose=hand.pose(r,r.swingTime,h)??playedPose(r,r.swingTime,h,1)
    enliven(pose,r,{live:true,ball:r.ball?r.current:null,root:actor.root})
    feet.update(pose,r,h,2.2)
    actor.update(r.origin,r.aim,r.club,r.type,hand.clock(r.swingTime),r.power,h,pose,c)
    actor.root.updateMatrixWorld(true)
    rows.push({t:r.swingTime,state:r.state,at:Object.keys(names).map(n=>new Vector3().setFromMatrixPosition(actor.bones[n].matrixWorld))})
  }
  for(let i=0;i<132;i++)step()
  r.begin()
  for(let i=0;i<charge*60;i++)step()
  r.release(0,0)
  while(r.state==='swing'||r.state==='flight'&&r.swingTime<4.8)step()
  const worst=Object.values(names).map(name=>({name,much:0,t:0}))
  for(let i=1;i<rows.length-1;i++)if(rows[i].t>=1.2&&rows[i].state!=='aim')worst.forEach((w,k)=>{
    const much=rows[i+1].at[k].clone().add(rows[i-1].at[k]).addScaledVector(rows[i].at[k],-2).length()*3600
    if(much>w.much)Object.assign(w,{much,t:rows[i].t})
  })
  if(worst.some(w=>w.much>least))console.log(r.club.name.padEnd(10),charge,worst.map(w=>`${w.name} ${w.much.toFixed(0)} at ${w.t.toFixed(2)}`).join(', '))
}
