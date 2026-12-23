import * as T from 'three'
import {surface,fuzz} from './needlework.js'

// The knitted collar of a polo shirt: a stand around the neck, a soft roll at
// the top and a fall that lies on the shoulders. It is one closed piece with
// the thickness of the cloth. Every point takes its bones and its recorded
// shapes from the shirt beneath, so the two move as if sewn together.
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const lerp=T.MathUtils.lerp,smooth=(a,b,t)=>T.MathUtils.smoothstep(t,a,b)

// From the opening at the front to the middle of the back, in millimetres.
const base=[[2,1503,99],[29,1527,92],[54,1547,78],[79,1563,46],
  [84,1561,11],[74,1554,-16],[45,1550,-37],[0,1549,-41]]
const top=[[34,1542,99],[47,1551,90],[66,1568,65],[80,1580,35],
  [82,1587,9],[71,1589,-17],[42,1590,-35],[0,1590,-40]]
const edge=[[76,1507,98],[90,1514,85],[102,1525,66],[111,1534,38],
  [108,1539,5],[88,1541,-34],[50,1543,-56],[0,1543,-60]]
const COLS=52,ROLL=.0026,THICK=.0021
const STAND=5,ARC=6,FALL=12,HEM=4,UNDER=8

// Even steps along a line without the corners of its few given points.
function line(points,side){
  const curve=new T.CatmullRomCurve3(points.map(([x,y,z])=>V(x,y,z).multiplyScalar(.001)))
  let at=curve.getSpacedPoints(COLS)
  for(let pass=0;pass<14;pass++)at=at.map((p,i)=>{
    if(!i)return p
    // The other half of the collar goes on behind the neck.
    const next=at[i+1]??V(-at[i-1].x,at[i-1].y,at[i-1].z)
    return p.clone().multiplyScalar(2).add(at[i-1]).add(next).multiplyScalar(.25)
  })
  for(const p of at)p.x*=side
  return at
}

// The nearest place on the shirt as it hangs in the first recorded pose.
function shirt(polo){
  const {position}=polo.attributes,{position:moves=[]}=polo.morphAttributes
  const still=moves[2],index=polo.index.array,faces=[]
  const at=i=>{
    const p=V().fromBufferAttribute(position,i)
    if(still)p.add(V().fromBufferAttribute(still,i))
    return p
  }
  for(let i=0;i<index.length;i+=3){
    const ids=[index[i],index[i+1],index[i+2]]
    if(ids.some(k=>position.getY(k)<1.43||Math.abs(position.getX(k))>.19))continue
    const face=new T.Triangle(...ids.map(at)),mid=face.getMidpoint(V())
    faces.push({ids,face,mid,wide:Math.max(face.a.distanceTo(mid),face.b.distanceTo(mid),face.c.distanceTo(mid)),out:face.getNormal(V())})
  }
  const q=V(),part=V()
  return p=>{
    let best=Infinity,found=null
    const point=V()
    for(const one of faces){
      if(p.distanceTo(one.mid)-one.wide>best)continue
      one.face.closestPointToPoint(p,q)
      const d=q.distanceTo(p)
      if(d<best){best=d;found=one;point.copy(q)}
    }
    found.face.getBarycoord(point,part)
    return {point,out:found.out,ids:found.ids,share:part.toArray()}
  }
}

export function collarShape(polo){
  const nearest=shirt(polo)
  const xyz=[],uv=[],color=[],links=[],index=[]
  const rows=STAND+ARC+FALL+HEM+UNDER
  for(const side of [-1,1]){
    const [low,high,rim]=[base,top,edge].map(points=>line(points,side))
    const first=xyz.length/3
    // The rounded roll and the fall of every column.
    const columns=high.map((f,i)=>{
      const u=i/COLS,e=rim[i].clone()
      const out=e.clone().sub(f)
      out.y=0
      out.normalize()
      // No two parts of the fall lie equally close.
      const loose=.0011*Math.sin(9*u+side)+.0008*Math.sin(23*u+2*side)
      const heart=f.clone().add(V(0,-ROLL,0)),begin=heart.clone().addScaledVector(out,ROLL)
      const drop=begin.distanceTo(e)
      const bend=begin.clone().add(V(0,-.42*drop,0)).addScaledVector(out,.12*drop+loose)
      return {heart,out,fall:Array.from({length:FALL+1},(_,j)=>{
        const t=j/FALL
        return begin.clone().multiplyScalar((1-t)**2).addScaledVector(bend,2*t*(1-t)).addScaledVector(e,t*t)
      })}
    })
    // Lay it on the shoulders. Their seam would come through a straight fall,
    // so lift the knit over it and take its neighbours along.
    let push=columns.map(({fall},i)=>fall.map((p,j)=>{
      // The points stand off a little more, over the folds of the chest.
      const room=THICK+.0026+.0034*smooth(.42,.1,i/COLS)*j/FALL
      const {point,out}=nearest(p),away=p.clone().sub(point),d=away.dot(out)
      return {out,by:j<2||Math.abs(d)<.6*away.length()?0:Math.max(0,room-d)}
    }))
    const least=push.map(row=>row.map(({by})=>by))
    for(let pass=0;pass<22;pass++)push=push.map((row,i)=>row.map((_,j)=>{
      const at=(a,b)=>push[Math.min(COLS,Math.max(0,a))][Math.min(FALL,Math.max(0,b))]
      const near=[at(i-1,j),at(i+1,j),at(i,j-1),at(i,j+1)],out=V()
      for(const one of near)out.add(one.out)
      const by=.25*near.reduce((sum,one)=>sum+one.by,0)
      // The last passes only smooth.
      return {out:out.normalize(),by:!j?0:pass<18?Math.max(least[i][j],by):by}
    }))
    columns.forEach(({fall},i)=>fall.forEach((p,j)=>p.addScaledVector(push[i][j].out,push[i][j].by)))
    // Even steps between the columns, or some of the ribs would be wider.
    const pace=.5*(high.reduce((sum,p,i)=>sum+(i?p.distanceTo(high[i-1]):0),0)+rim.reduce((sum,p,i)=>sum+(i?p.distanceTo(rim[i-1]):0),0))/COLS
    for(let i=0;i<=COLS;i++){
      const b=low[i],f=high[i],{heart,out,fall:line}=columns[i],e=line[FALL]
      const fall=t=>{
        const x=t*FALL,j=Math.min(FALL-1,Math.floor(x))
        return line[j].clone().lerp(line[j+1],x-j)
      }
      const next=columns[Math.min(COLS,i+1)].fall,prior=columns[Math.max(0,i-1)].fall
      const face=t=>{
        const j=Math.round(t*FALL)
        const slope=line[Math.min(FALL,j+1)].clone().sub(line[Math.max(0,j-1)])
        const n=slope.cross(next[j].clone().sub(prior[j])).normalize()
        return n.dot(out)+.3*n.y<0?n.negate():n
      }
      const under=[nearest(b),nearest(f),nearest(fall(.5)),nearest(e)]
      const put=(p,v,shade,place)=>{
        xyz.push(p.x,p.y,p.z)
        uv.push(i*pace,v)
        color.push(shade,shade,shade)
        links.push({under,place})
      }
      const inner=heart.clone().addScaledVector(out,-ROLL)
      for(let j=0;j<=STAND;j++){
        const t=j/STAND
        put(b.clone().lerp(inner,t),t,.42+.4*t,t)
      }
      for(let j=1;j<=ARC;j++){
        const a=Math.PI*j/ARC
        put(heart.clone().addScaledVector(out,-ROLL*Math.cos(a)).add(V(0,ROLL*Math.sin(a),0)),1,.86+.14*Math.sin(a),1)
      }
      for(let j=1;j<=FALL;j++){
        const t=j/FALL
        put(fall(t),1+t,1,1+2*t)
      }
      const last=face(1),down=e.clone().sub(fall(.96)).normalize()
      const middle=e.clone().addScaledVector(last,-.5*THICK)
      for(let j=1;j<=HEM;j++){
        const a=Math.PI*j/HEM
        put(middle.clone().addScaledVector(last,.5*THICK*Math.cos(a)).addScaledVector(down,.5*THICK*Math.sin(a)),2,lerp(1,.5,j/HEM),3)
      }
      for(let j=1;j<=UNDER;j++){
        const t=1-.94*j/UNDER
        put(fall(t).addScaledVector(face(t),-THICK),3-t,.46,1+2*t)
      }
    }
    const wide=rows+1
    const quad=(a,b,c,d)=>side>0?index.push(a,b,c,b,d,c):index.push(a,c,b,b,c,d)
    for(let i=0;i<COLS;i++)for(let j=0;j<rows;j++){
      const a=first+i*wide+j
      quad(a,a+1,a+wide,a+wide+1)
    }
    // Close the leading edge between the two faces of the fall. It has points
    // of its own, or the light would bend round it on to the face.
    const start=xyz.length/3,copy=k=>{
      xyz.push(...xyz.slice(3*k,3*k+3))
      uv.push(...uv.slice(2*k,2*k+2))
      color.push(.7,.7,.7)
      links.push(links[k])
    }
    for(let j=0;j<=UNDER;j++){
      copy(first+STAND+ARC+Math.round(FALL*j/UNDER))
      copy(first+rows-j)
      if(j)quad(start+2*j-2,start+2*j-1,start+2*j,start+2*j+1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  // Both halves meet in one face behind the neck.
  const {normal,position}=geo.attributes,n=V()
  for(let i=0;i<normal.count;i++)if(Math.abs(position.getX(i))<1e-6){
    n.fromBufferAttribute(normal,i).setX(0).normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
  }
  dress(geo,polo,links)
  return geo
}

// Bones and shapes, blended between the four places of each cross section
// that were looked up on the shirt.
function dress(geo,polo,links){
  const {position}=geo.attributes,count=position.count
  const {skinIndex,skinWeight}=polo.attributes,{position:moves=[]}=polo.morphAttributes
  const bones=new Uint8Array(4*count),weights=new Float32Array(4*count)
  const shapes=moves.map(()=>new Float32Array(3*count))
  links.forEach(({under,place},i)=>{
    const k=Math.min(2,Math.floor(place)),t=place-k,sum=new Map()
    for(const [near,part] of [[under[k],1-t],[under[k+1],t]])near.ids.forEach((id,c)=>{
      const share=part*near.share[c]
      if(!share)return
      for(let j=0;j<4;j++){
        const bone=skinIndex.getComponent(id,j)
        sum.set(bone,(sum.get(bone)??0)+share*skinWeight.getComponent(id,j))
      }
      moves.forEach((move,m)=>{for(let j=0;j<3;j++)shapes[m][3*i+j]+=share*move.getComponent(id,j)})
    })
    const most=[...sum].sort((a,b)=>b[1]-a[1]).slice(0,4),total=most.reduce((s,[,w])=>s+w,0)
    most.forEach(([bone,w],j)=>{bones[4*i+j]=bone;weights[4*i+j]=w/total})
  })
  geo.setAttribute('skinIndex',new T.BufferAttribute(bones,4))
  geo.setAttribute('skinWeight',new T.BufferAttribute(weights,4))
  if(!moves.length)return
  // It was laid on the shirt in its first pose, which is a shape of its own.
  const still=shapes[2]
  if(still)for(let i=0;i<still.length;i++)position.array[i]-=still[i]
  geo.morphTargetsRelative=true
  geo.morphAttributes.position=shapes.map(shape=>new T.BufferAttribute(shape,3))
}

// A flat knit: ribs a millimetre wide run from the roll to the edge, and the
// last few rows are knitted tighter.
export function collarMaterial(color){
  // The underside throws the shadow. The upper side would throw one on itself.
  return surface(new T.MeshStandardMaterial({color,roughness:.86,vertexColors:true,side:T.DoubleSide,shadowSide:T.BackSide}),'golfer-collar',`
    float rib=cut.x/.00125,course=cut.y*52.;
    float seen=1.-smoothstep(.13,.42,length(vec2(dFdx(rib),dFdy(rib))));
    float edging=smoothstep(1.9,1.915,cut.y)*(1.-smoothstep(2.06,2.09,cut.y));
    diffuseColor.rgb*=1.-seen*(.17*(.5+.5*cos(TAU*rib))+.05*cos(TAU*course)*cos(.5*TAU*rib));
    diffuseColor.rgb*=1.-.2*exp(-pow((cut.y-1.9)/.012,2.));
  `,'outgoingLight-=totalSpecular*.72;const float nap=.3;'+fuzz,'const float TAU=6.2831853;\n',`
    // The slope of the ribs.
    vec3 ds=dFdx(-vViewPosition),dt=dFdy(-vViewPosition),rs=cross(dt,normal),rt=cross(normal,ds);
    float det=dot(ds,rs),steep=-.00016*TAU*seen*sin(TAU*rib)*(1.-.5*edging);
    vec3 tilt=sign(det)*steep*(dFdx(rib)*rs+dFdy(rib)*rt);
    if(abs(det)>1.e-12)normal=normalize(abs(det)*normal-tilt);
  `)
}
