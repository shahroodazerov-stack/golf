import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random } from '../game/course.js'
import { built } from './built.js'
import { mesh } from './common.js'

// Terraces around the eleventh. Keep the houses in course space so that
// the pan, scout, approach and reverse putt see the same rooflines.
export function villa(scene,c){
  const rng=random(92341)
  const wall=0xd1ccbd,clay=0xb36b46,glass=0x222825,wood=0x402f26
  const stone=0xbeb7a3,bar=0x817a66
  function house(x,y,z,yaw,build,scale){
    const parts=[]
    const add=(geo,color,x,y,z)=>{
      const geom=geo.index?geo.toNonIndexed():geo
      if(!geom.attributes.uv)geom.setAttribute('uv',new T.Float32BufferAttribute(2*geom.attributes.position.count,2))
      geom.translate(x,y,z)
      const colors=new Float32Array(3*geom.attributes.position.count)
      const tint=new T.Color(color)
      for(let i=0;i<colors.length;i+=3)tint.toArray(colors,i)
      geom.setAttribute('color',new T.BufferAttribute(colors,3))
      parts.push(geom)
    }
    const block=(color,x,y,z,w,h,d)=>add(new T.BoxGeometry(w,h,d),color,x,y,z)
    function roof(x,y,z,w,d,h){
      const r=w/2,b=d/2,u=Math.max(.12,r-.8*b)
      const a=[-r,0,b],e=[r,0,b],f=[r,0,-b],g=[-r,0,-b]
      const i=[-u,h,0],j=[u,h,0]
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute([a,e,i,e,j,i,e,f,j,f,g,j,g,i,j,g,a,i].flat(),3))
      geo.computeVertexNormals()
      add(geo,clay,x,y,z)
      block(wood,x,y-.107,z,w,.178,d)
      block(0xc28255,x,y+h,z,u*2+.19,.16,.17)
      // Individual pantile ridges on the sun-facing side of each hip.
      for(let k=-r+.09;k<r;k+=.175){
        const length=Math.min(1,(r-Math.abs(k))/(r-u))
        const ridge=new T.CylinderGeometry(.049,.067,length*Math.hypot(b,h),5)
        ridge.rotateX(-Math.atan2(b,h))
        add(ridge,rng()<.57?0xbf8053:0xa96d52,x+k,y+h*length*.5,z+b*(1-.5*length))
      }
    }
    function pane(x,y,z,w,h,n=2){
      block(wood,x,y,z,w+.13,h+.14,.093)
      block(glass,x,y,z+.067,w,h,.047)
      for(let j=1;j<n;j++)block(bar,x+w*(j/n-.5),y,z+.106,.038,h,.04)
      for(let j=1;j<4;j++)block(bar,x,y+h*(j/4-.5),z+.104,w,.034,.04)
      block(stone,x,y-h/2-.1,z,w+.34,.11,.33)
    }
    function shrubs(x,z,width){
      block(wall,x,.02,z,width,1.08,1.18)
      block(stone,x,.59,z,width+.11,.108,1.28)
      for(let a=-width*.48;a<width*.49;a+=.33){
        const size=.32+.49*rng(),shrub=new T.IcosahedronGeometry(size,3)
        // Clumps of new growth break up the clipped outline.
        const p=shrub.attributes.position,v=new T.Vector3(),turn=size*40+a*9
        for(let i=0;i<p.count;i++){
          v.fromBufferAttribute(p,i)
          const q=v.clone().multiplyScalar(9)
          v.multiplyScalar(1+.09*Math.sin(q.x+turn)*Math.sin(q.y*1.3-turn)+.07*Math.sin(q.z*2.1+turn+q.x)*Math.sin(q.y*2.7))
          p.setXYZ(i,v.x,v.y,v.z)
        }
        shrub.computeVertexNormals()
        shrub.scale(1,.64+.57*rng(),.82)
        add(shrub,[0x47471e,0x55632b,0x303a16,0x696326][Math.floor(4*rng())],x+a,.64+.15*rng(),z+rng()*.3)
      }
    }
    build({block,roof,pane,shrubs})
    const building=mesh(scene,mergeGeometries(parts),built(new T.MeshStandardMaterial({vertexColors:true}),'STUCCO'),x,y,z)
    if(c.number===1)building.material.color.setRGB(.26,.32,.36)
    building.rotation.y=yaw
    if(scale)building.scale.set(...scale)
  }
  if(c.number===1){
    // Low, terracotta-roofed homes set into the bank left of the dogleg.
    for(const [x,d,yaw,width] of [[-19,301,-.22,21],[-3,306,.31,15],[9,315,.42,16]]){
      house(x,c.height(x,-d),-d,yaw,({block,pane,roof,shrubs})=>{
        block(wall,0,1.1,0,width,5.2,7.44)
        roof(0,3.86,0,width+1.42,8.86,1.19)
        for(let k=1.74;k<width-1;k+=2.39)pane(k-width/2,1.84,3.74,1.2,2.18)
        block(wall,width*.24,2.93,.65,1.37,5.71,1.51)
        block(clay,width*.24,5.78,.65,1.55,.16,1.66)
        block(wall,-width*.37,.76,3.01,4.92,4.18,5.42)
        roof(-width*.37,2.93,3.01,5.82,6.25,1.01)
        pane(-width*.37,1.46,5.76,2.23,1.94,3)
        shrubs(.2,7.5,width*.7)
      })
    }
    return
  }
  house(c.turn+38.15,c.rise+.35,-c.length+10.28,-1.58,({block,roof,pane,shrubs})=>{
    block(wall,0,2.35,0,30,7.7,8.3)
    block(wall,-10,3.34,-.91,9.38,7.11,9)
    roof(-10,6.93,-.91,10.71,10,1.62)
    roof(5,6.21,-.41,22.99,10.24,1.54)
    block(wall,-6.51,5.56,2.8,1.81,8.16,1.59)
    block(wood,-6.51,9.61,2.8,2.08,.28,1.83)
    block(wall,-6.51,10.15,2.8,1.99,.93,1.75)
    roof(-6.51,10.61,2.8,2.15,1.93,.48)
    for(const x of [-13.29,-11.02,-9.32,-7.65,4.97,6.4,8.2,12.19,14.01]){
      pane(x,4.81,4.16,.88,1.25)
      pane(x,1.78,4.16,.98,1.87)
    }
    // Recessed central entrance and its two-storey glazed bay.
    block(wall,-1.25,3.06,4.57,8.43,6.18,4.66)
    roof(-1.25,6.27,4.57,10.04,8.47,1.43)
    block(wood,-1.25,2.8,6.93,6.03,5.55,.24)
    pane(-1.25,1.48,7.06,3.83,2.48,6)
    pane(-1.25,4.16,7.06,2.87,1.98,5)
    for(const x of [-4.48,1.98]){
      block(wall,x,2.89,7.21,.94,6,.86)
      for(const y of [.38,5.61])block(stone,x,y,7.21,1.32,.46,1.22)
    }
    for(const x of [8.55,12.67,15.47])block(wall,x,1.95,7.71,.49,3.97,.5)
    roof(12.06,4.12,5.46,8.74,6.24,1.28)
    roof(-11.47,2.68,5.16,7.83,3.03,.81)
    block(stone,0,-.22,6.7,32.3,.56,9.7)
    for(let j=0;j<5;j++)block(stone,-1.25,-.18-.142*j,11.55+.36*j,5.1,.23,.47)
    shrubs(-9.83,10.23,9.3)
    shrubs(-4.68,12.68,4.22)
    shrubs(5.36,11.96,9.62)
    shrubs(12.12,9.51,5.48)
    block(wall,8.35,-.38,15.97,13.32,1.24,.46)
    block(wall,15.04,-.38,12.18,.45,1.24,8)
  },[.956,.87,1])
  for(const [x,d,yaw] of [[-9,41,-.32],[7,38,.23],[26,38,-.19],[38,28,-.71]]){
    house(c.turn+x,c.height(c.turn+x,-c.length-d),-c.length-d,yaw,({block,roof,pane})=>{
      block(wall,0,1,0,16,4.59,7)
      roof(0,3.38,0,17.63,8.78,1.29)
      for(let j=-7;j<7;j+=2.36)pane(j,1.68,3.55,1.48,1.82)
      block(wall,4.7,3.5,.82,1.22,3,1)
    })
  }
}
