import { Vector3 } from 'three'
import { RADIUS, clamp } from './physics.js'

// Timber and leaves in the way of the ball. The same scans that are drawn
// on screen are struck here: a branch you can see stops the ball, and a gap
// you can see lets it through.
//
// A model lists its wood as triangles and its leaves as round sprigs, both in
// units of the crown: x and z are multiplied by its width, y by its height.
const CELL=.07,TILE=14,STEP=.03
const key=(x,y,z)=>(x+64)*16384+(y+64)*128+(z+64)
const cell=v=>clamp(Math.floor(v/CELL),-60,60)

export class Timber {
  constructor({position,index,sprigs}){
    this.position=position
    this.index=index
    this.sprigs=sprigs
    this.cells=new Map()
    this.reach=0
    this.top=0
    for(let i=0;i<position.length;i+=3){
      this.reach=Math.max(this.reach,Math.hypot(position[i],position[i+2]))
      this.top=Math.max(this.top,position[i+1])
    }
    for(let i=0;i<sprigs.length;i+=4){
      this.reach=Math.max(this.reach,Math.hypot(sprigs[i],sprigs[i+2])+sprigs[i+3])
      this.top=Math.max(this.top,sprigs[i+1]+sprigs[i+3])
    }
  }

  // Sorting several thousand triangles into cells can wait until a ball
  // first flies into a tree of this kind.
  sort(){
    this.sorted=true
    const put=(low,high,kind,item)=>{
      for(let x=cell(low[0]);x<=cell(high[0]);x++)for(let y=cell(low[1]);y<=cell(high[1]);y++)for(let z=cell(low[2]);z<=cell(high[2]);z++){
        const k=key(x,y,z)
        let entry=this.cells.get(k)
        if(!entry)this.cells.set(k,entry={wood:[],leaves:[]})
        entry[kind].push(item)
      }
    }
    const {position:p,index,sprigs}=this,pad=.006
    for(let i=0;i<index.length;i+=3){
      const low=[9,9,9],high=[-9,-9,-9]
      for(let k=0;k<3;k++)for(let a=0;a<3;a++){
        const v=p[index[i+k]*3+a]
        low[a]=Math.min(low[a],v-pad)
        high[a]=Math.max(high[a],v+pad)
      }
      put(low,high,'wood',i)
    }
    for(let i=0;i<sprigs.length;i+=4){
      const r=sprigs[i+3]*1.5
      put([0,1,2].map(a=>sprigs[i+a]-r),[0,1,2].map(a=>sprigs[i+a]+r),'leaves',i)
    }
  }

  at(x,y,z){
    if(!this.sorted)this.sort()
    return this.cells.get(key(cell(x),cell(y),cell(z)))
  }
}

// Read one tree from the packed scans that the renderer draws.
export function timber(table,data){
  const position=Float32Array.from(new Int16Array(data,table.position,table.vertices*3),v=>Math.max(-1,v/32767)*1.2)
  const cluster=new Int16Array(data,table.cluster,table.clusters*12),sprigs=new Float32Array(table.clusters*4)
  for(let i=0;i<table.clusters;i++)for(let k=0;k<4;k++)sprigs[i*4+k]=cluster[i*12+k]/32767
  return new Timber({position,index:new Uint16Array(data,table.index,table.triangles*3),sprigs})
}

// Closest point to p on a triangle, by the region it projects into.
const ab=new Vector3(),ac=new Vector3(),ap=new Vector3()
export function closest(p,a,b,c,out){
  ab.subVectors(b,a)
  ac.subVectors(c,a)
  ap.subVectors(p,a)
  const d1=ab.dot(ap),d2=ac.dot(ap)
  if(d1<=0&&d2<=0)return out.copy(a)
  const d3=d1-ab.dot(ab),d4=d2-ac.dot(ab)
  if(d3>=0&&d4<=d3)return out.copy(b)
  const vc=d1*d4-d3*d2
  if(vc<=0&&d1>=0&&d3<=0)return out.copy(a).addScaledVector(ab,d1/(d1-d3||1))
  const d5=d1-ab.dot(ac),d6=d2-ac.dot(ac)
  if(d6>=0&&d5<=d6)return out.copy(c)
  const vb=d5*d2-d1*d6
  if(vb<=0&&d2>=0&&d6<=0)return out.copy(a).addScaledVector(ac,d2/(d2-d6||1))
  const va=d3*d6-d5*d4
  if(va<=0&&d4-d3>=0&&d5-d6>=0)return out.copy(b).lerp(c,(d4-d3)/((d4-d3)+(d5-d6)||1))
  const sum=1/(va+vb+vc||1)
  return out.copy(a).addScaledVector(ab,vb*sum).addScaledVector(ac,vc*sum)
}

const local=new Vector3(),heading=new Vector3(),point=new Vector3(),normal=new Vector3(),slide=new Vector3()
const corners=[new Vector3(),new Vector3(),new Vector3()]

export class Grove {
  // trees: {x,y,z,row,across,tall,yaw,side} as they were planted.
  constructor(kinds,trees){
    this.kinds=kinds
    this.tiles=new Map()
    this.trees=trees.filter(t=>kinds[t.row]).map(t=>{
      const kind=kinds[t.row]
      return {...t,kind,cos:Math.cos(t.yaw),sin:Math.sin(t.yaw),reach:kind.reach*t.across,top:kind.top*t.tall}
    })
    for(const tree of this.trees){
      const span=v=>[Math.floor((v-tree.reach-.5)/TILE),Math.floor((v+tree.reach+.5)/TILE)]
      const [x0,x1]=span(tree.x),[z0,z1]=span(tree.z)
      for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
        const k=x*4096+z
        if(!this.tiles.has(k))this.tiles.set(k,[])
        this.tiles.get(k).push(tree)
      }
    }
  }

  near(p){
    return this.tiles.get(Math.floor(p.x/TILE)*4096+Math.floor(p.z/TILE))
  }

  // Share of the wind that reaches a point behind the trees upwind of it.
  shelter(p,wind){
    const speed=Math.hypot(wind.x,wind.z)
    if(speed<.01)return 1
    let open=1
    for(const d of [4,11,22,38]){
      const at={x:p.x-wind.x/speed*d,z:p.z-wind.z/speed*d}
      let cover=0
      for(const t of this.near(at)??[]){
        const height=t.y+t.top-p.y
        if(height<=0||Math.hypot(at.x-t.x,at.z-t.z)>t.reach)continue
        cover=Math.max(cover,clamp(height/6)*Math.exp(-d/(7*height)))
      }
      open*=1-.42*cover
    }
    return open
  }

  // Follow the ball from its last position and stop it at the first timber.
  // Returns true when the path was changed.
  meet(ball,from,dice){
    const p=ball.position,v=ball.velocity
    const trees=this.near(p)
    if(!trees)return false
    let changed=false
    for(const tree of trees){
      if(p.y>tree.y+tree.top+.3||Math.hypot(p.x-tree.x,p.z-tree.z)>tree.reach+.4)continue
      const travel=from.distanceTo(p),steps=Math.max(1,Math.ceil(travel/STEP))
      heading.subVectors(p,from).multiplyScalar(1/steps)
      point.copy(from)
      for(let i=1;i<=steps;i++){
        point.add(heading)
        const hit=this.touch(tree,point,v,travel/steps,dice)
        if(!hit)continue
        changed=true
        if(hit.kind==='leaves'){
          // A handful of leaves takes some of the pace and turns the ball
          // a few degrees. It keeps flying.
          const pace=v.length()
          const keep=1-(.07+.36*dice()**2)
          const turn=pace*keep*.17
          v.multiplyScalar(keep)
          v.x+=turn*(dice()+dice()-1)
          v.y+=turn*(dice()+dice()-1)
          v.z+=turn*(dice()+dice()-1)
          ball.loosen(.72)
          ball.event('leaves',pace)
          p.copy(point)
          break
        }
        p.copy(point).addScaledVector(hit.normal,RADIUS-hit.gap)
        const into=-v.dot(hit.normal)
        if(into<=0)break
        // Bark is soft and uneven. Nearly half of the speed comes back.
        const n=hit.normal
        n.x+=.2*(dice()-.5)
        n.y+=.2*(dice()-.5)
        n.z+=.2*(dice()-.5)
        n.normalize()
        const push=Math.max(0,-v.dot(n))
        slide.copy(v).addScaledVector(n,push)
        v.copy(slide.multiplyScalar(1-Math.min(.34,.3*push/Math.max(.01,slide.length()))))
          .addScaledVector(n,push*(.36+.12*dice())/(1+push*.006))
        ball.loosen(.2)
        ball.event('wood',into)
        break
      }
    }
    return changed
  }

  // How much timber stands between two points: 0 when the way is open, and
  // nearly 1 when a trunk covers the far end from close by.
  blocked(from,to){
    const span=from.distanceTo(to),steps=Math.ceil(span/.11)
    heading.subVectors(to,from).multiplyScalar(1/steps)
    point.copy(from)
    for(let i=0;i<steps;i++){
      for(const tree of this.near(point)??[]){
        if(point.y>tree.y+tree.top||Math.hypot(point.x-tree.x,point.z-tree.z)>tree.reach+.2)continue
        if(this.touch(tree,point,heading,0,()=>1,.075)?.kind==='wood')return 1-i/steps
      }
      point.add(heading)
    }
    return 0
  }

  touch(tree,p,v,length,dice,radius=RADIUS){
    const {kind,across,tall,cos,sin,side}=tree
    const dx=p.x-tree.x,dz=p.z-tree.z
    local.set((dx*cos-dz*sin)*side,p.y-tree.y,dz*cos+dx*sin)
    const found=kind.at(local.x/across,local.y/tall,local.z/across)
    if(!found)return null
    let best=radius*radius,hit=null
    for(const i of found.wood){
      for(let k=0;k<3;k++){
        const j=kind.index[i+k]*3
        corners[k].set(kind.position[j]*across,kind.position[j+1]*tall,kind.position[j+2]*across)
      }
      closest(local,...corners,normal)
      const d=normal.distanceToSquared(local)
      if(d<best){
        best=d
        hit??={kind:'wood',normal:new Vector3()}
        hit.normal.subVectors(local,normal)
      }
    }
    if(hit){
      const n=hit.normal
      hit.gap=n.length()
      if(hit.gap<1e-6)n.copy(v).negate().normalize()
      else{
        n.multiplyScalar(1/hit.gap)
        n.set(n.x*side*cos+n.z*sin,n.y,n.z*cos-n.x*side*sin)
      }
      return hit
    }
    // Count the sprigs that overlap here. More layers, more leaves.
    const size=.94*Math.sqrt(across*tall)
    let layers=0
    for(const i of found.leaves){
      const s=kind.sprigs
      const r=s[i+3]*size
      if((local.x-s[i]*across)**2+(local.y-s[i+1]*tall)**2+(local.z-s[i+2]*across)**2<r*r)layers++
    }
    return layers&&dice()<length*.42*Math.min(3,layers)?{kind:'leaves'}:null
  }
}
