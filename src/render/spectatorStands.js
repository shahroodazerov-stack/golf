import * as T from 'three'
import {box,mesh} from './common.js'
import {smooth} from '../game/physics.js'

// The spectators closest to the 15th green remain in view through the
// inbound pitch, reverse chip and final putt. Keep the same people there
// throughout. The setback at the centre leaves a gap behind the golfer
// for the chip camera, with continuous rows as seen from the green.
const bankStyles=[
  {shirt:0x2e459e,trousers:0xcecece,hem:1,rest:.3},
  {shirt:0x212832,trousers:0x748193,hem:0,rest:.04,cap:null},
  {shirt:0x39343a,trousers:0x7388ac,hem:0,rest:.8},
  {shirt:0x415172,trousers:0xc8b48d,hem:1,rest:.18},
  {shirt:0x185137,trousers:0x191920,hem:0,rest:.61},
  {shirt:0xf29bcd,fitted:true,hem:3,rest:.8,cap:null},
  {shirt:0x2d765a,fitted:true,hem:3,rest:.6},
  {shirt:0x264160,fitted:true,hem:3,rest:.14,cap:null},
  {shirt:0x427aa0,trousers:0x99cde2,fitted:true,hem:2,rest:.71}
]
export function backBank(c,rng){
  const fans=[]
  for(let row=0;row<3;row++){
    for(let col=0;col<44;col++){
      const u=-11.49+.671*col+.291*(row%2)+.097*(rng()-.5)
      const crest=Math.max(5.64,8.32+.335*u-.007*u*u)
      // Behind the short side the rope curves around the collar,
      // leaving space for a full rehearsal stroke from light rough.
      const clearance=2.44*smooth(4.69,.93,Math.abs(u-1.19))
      const spread=.185+.438*smooth(1.9,4.1,Math.abs(u-1.27))
      const d=c.length+crest+clearance+row*.836+rng()*spread
      const x=c.turn+u,z=-d
      if((row && rng()<(row===1?.19:.48)) || c.sand(x,d)<.85 || c.green(x,d)<1.25)continue
      if(row && fans.some(p=>(x-p.x)**2+(z-p.z)**2<.554**2))continue
      const style=row===0?bankStyles[col-13]:undefined
      fans.push({x,y:c.height(x,z),z,yaw:Math.atan2(.78-u,crest),exposure:.56+.22*rng(),style})
    }
  }
  return fans
}

// In these stands the front platform, stairs, spectator feet and seat
// supports all use the same reference point, the centre of the front rail.
export const teeSeats={tee:true,x:-.61,y:.995,z:10.19,yaw:Math.PI,rows:7,sections:[8,8],aisle:3.05,pitch:.65,rise:.418,depth:.887,rail:.796}
export function fifteenthSeats(c){
  return {x:c.turn-18.6,y:c.rise+1.3,z:-c.length+4.31,yaw:1.61,rows:5,sections:[13,14,11,10],aisle:1.36,pitch:.685,rise:.397,depth:.858,rail:1.02}
}

const saluteStyles=[
  null,
  {shirt:0xd379ab,trousers:0x262933,skin:0x825c4a,hem:0,cap:null,rest:.61,reaction:.45},
  {shirt:0x213d8f,trousers:0xcabc9e,skin:0x824d30,hem:1,rest:.82,reaction:.53},
  {shirt:0xecf4e8,trousers:0x129a82,hem:1,cap:null,rest:.8,reaction:.09},
  {shirt:0x86bdf0,trousers:0x439ada,skin:0x6d4028,hem:0,cap:0x3863a3,rest:.62,reaction:.46},
  {shirt:0x5d587c,trousers:0xd2b38a,hem:1,rest:.62,reaction:.39},
  {shirt:0x31518a,trousers:0xe6dbbb,hem:0,rest:.45},
  {shirt:0x767680,trousers:0x604945,hem:0,rest:.82}
]

function teeObserver(section,row,col,rng){
  if(section===0){
    if(!row){
      // Leave the corner of the terrace open beside the steps.
      if(!col)return
      return {seated:col!==2,style:saluteStyles[col],offset:col<6?-.118:0}
    }
    if(col<=2 && row>=5)return // Upper landing around the replay camera.
    // Stagger the heads along the outside railing in the reverse view.
    if(col===-1 || col===0 || (col===1 && row>=2)){
      const offsets=[[0,0,0],[0,.025,0],[0,.018,.049],[0,.117,.108],[0,-.062,-.11]]
      const style={height:col===1?.889:.956,reaction:rng()*.54+.064}
      if(row===4 && col===0)Object.assign(style,{shirt:0x192532,cap:0x182331,rest:.46,reaction:.33,height:.948})
      if(row===4 && col===1)Object.assign(style,{cap:0x20334f,height:.849})
      return {seated:false,style,offset:offsets[row][col+1]}
    }
    if(col===7 && row===1)return {seated:false,style:{height:.896,reaction:.48}}
  }
  if(rng()>.11)return {seated:true,style:{reaction:.04+rng()*.57}}
}

export function seatedStand(scene,fans,rng,plan,board){
  const {x,y,z,yaw,rows,sections,aisle,pitch,rise,depth,rail,tee}=plan
  const width=sections.reduce((w,n)=>w+n*pitch,aisle*(sections.length-1))
  const frame=new T.Group()
  frame.position.set(x,y,z)
  frame.rotation.y=yaw
  const ivory=0xd0d5d4,steel=0xccd6db,seat=0x2d394a,deck=0x495261
  box(frame,ivory,0,-1.55,-depth*rows*.5,width,3.05,depth*rows)
  if(tee)box(frame,ivory,-(width+pitch)*.5,-.88,-depth*(rows+2)*.5,pitch,3.05,depth*(rows-2))
  for(let row=0;row<rows;row++){
    const top=row*rise,back=-row*depth
    const extra=tee && row>=2?pitch:0
    box(frame,deck,-extra*.5,top-.262,back-depth*.5,width+extra,.51,depth+.01)
    box(frame,seat,-extra*.5,top-.087,back,width+extra,.169,.018)
    let start=-width*.5-extra
    for(let section=0;section<sections.length;section++){
      const first=extra && section===0?-1:0
      const count=sections[section],end=start+(count-first)*pitch
      const length=end-start
      // Bench cushion and recessed backrest, with an open lower section.
      box(frame,seat,start+length*.5,top+.369,back-.62,length-.038,.09,.4)
      box(frame,seat,start+length*.5,top+.615,back-.816,length-.038,.433,.056)
      box(frame,deck,start+length*.5,top+.201,back-.702,length-.038,.37,.182)
      if(section>0 && row<rows-1){
        const step=start-aisle*.5
        box(frame,deck,step,top+.095,back-depth*.75,aisle,.198,.5*depth)
        for(const i of [0,1])box(frame,0x78808a,step,top+rise*i*.5-.023,back-depth*.5*i,aisle,.053,.033)
      }
      for(const side of [-1,1]){
        const u=side===1?end-.033:start+.033
        box(frame,steel,u,top+.481,back-.31,.036,.995,.036)
        const bar=box(frame,steel,u,top+.96,back-.31,.043,.042,Math.hypot(depth,rise)+.013)
        bar.rotation.x=Math.atan(rise/depth)
      }
      for(let col=first;col<count;col++){
        const fan=tee?teeObserver(section,row,col,rng):rng()>.174 && {seated:rng()>(row>=rows-2?.39:.105)}
        if(!fan)continue
        const {seated,style,offset=0}=fan
        const u=start+(col-first+.5)*pitch+offset
        const d=back-(seated?.634:.225)
        fans.push({
          x:x+Math.cos(yaw)*u+Math.sin(yaw)*d,y:y+top,
          z:z+Math.cos(yaw)*d-Math.sin(yaw)*u,yaw,seated,style,
          exposure:tee?1.64:.57
        })
      }
      start=end+aisle
    }
  }
  for(const rear of [false,true]){
    const back=rear?-depth*rows:.012
    const top=rear?rise*(rows-1):0
    const extra=rear && tee?pitch:0
    const count=Math.ceil((width+extra)/(tee?.19:.216))
    for(let j=0;j<=count;j++)box(frame,steel,(j/count-.5)*(width+extra)-extra*.5,top+rail*.5,back,.034,rail,.032)
    for(const height of [.071,rail])box(frame,steel,-extra*.5,top+height,back,width+extra+.072,.045,.042)
  }
  const flag=mesh(scene,new T.PlaneGeometry(width-.063,1.91),board,x+.029*Math.sin(yaw),y-.975,z+.029*Math.cos(yaw))
  flag.rotation.y=yaw
  return frame
}
