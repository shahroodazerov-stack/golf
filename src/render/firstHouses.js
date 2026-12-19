import * as T from 'three'
import { greenPoint } from './woodland.js'

// Slate roofs sit above the shaded hedge. The houses on the
// adjacent hole are in direct sun. Batch all walls, windows and roof
// planes into one opaque draw, including the faces seen in a reverse view.
export function firstHouses(scene,c) {
  const positions=[],colors=[]
  function building(x,station,angle){
    const y=c.height(x,-station)
    const cs=Math.cos(angle),sn=Math.sin(angle)
    function triangle(rgb,a,b,e){
      const color=new T.Color(rgb)
      for(const [dx,dy,dz] of [a,b,e]){
        positions.push(x+cs*dx-sn*dz,y+dy,-station+cs*dz+sn*dx)
        colors.push(color.r,color.g,color.b)
      }
    }
    function plane(rgb,a,b,e,f){
      triangle(rgb,a,b,e)
      triangle(rgb,e,f,a)
    }
    function block(x,z,bottom,top,width,depth,front,side,cap=side){
      const l=x-width/2,r=x+width/2,f=z+depth/2,b=z-depth/2
      const a=[l,top,f],p=[r,top,f],q=[r,top,b],s=[l,top,b]
      plane(front,[l,bottom,f],[r,bottom,f],p,a)
      plane(side,[r,bottom,f],[r,bottom,b],q,p)
      plane(side,[r,bottom,b],[l,bottom,b],s,q)
      plane(side,[l,bottom,b],[l,bottom,f],a,s)
      plane(cap,a,p,q,s)
    }
    return {y,plane,triangle,block}
  }

  function terrace(){
    const {y,plane,block}=building(16.2,313.08,-Math.PI/2)
    // Plaster return and three tall windows on the shaded end of the
    // terracotta villa. Facing east, this wall catches cool skylight.
    const eaves=5.32-y
    block(0,0,-2.2,eaves,10,6,0x536777,0x4b555d)
    block(-2.94,1.17,-2.2,eaves,4.23,5.42,0x94abb5,0x607483)
    block(-2.94,1.17,eaves-.1,eaves,4.83,6.19,0x564238,0x3b3a32)
    for(let k=0;k<27;k++){
      const l=-5.36+.18*k
      const top=k%3===0?0xb5835f:0xc09371
      plane(top,[l,eaves,4.27],[l+.18,eaves,4.27],
        [l+.18,eaves+1.16,1.17],[l,eaves+1.16,1.17])
      block(l+.06,4.24,eaves-.029,eaves+.051,.09,.11,0x8c5b47,top)
    }
    for(const dx of [-4.43,-3.12,-1.77]){
      block(dx,3.89,eaves-2.64,eaves-.94,.55,.08,0x263742,0x1d2e32)
      block(dx,3.935,eaves-2.54,eaves-1.04,.382,.03,0xc4d2d4,0x758994)
    }
  }

  function house(u,v,turn,w,d,h,lit=false){
    const {triangle,plane,block}=building(...greenPoint(c,u,v),.566+turn)
    const wall=lit?0xe4e0d2:0x4d5654
    const side=lit?0xa39f90:0x252f2a
    const roof=lit?0xc9c0b6:0x272f3d
    const hip=lit?0xe8d9c6:0x182330
    function wing(x,z,width,depth,top){
      block(x,z,-2.7,top,width,depth,wall,side)
      const l=x-width/2-.47,r=x+width/2+.47,f=z+depth/2+.43,b=z-depth/2-.43
      const a=[l,top,f],p=[r,top,f],q=[r,top,b],s=[l,top,b]
      const peak=top+.208*depth
      const t=[l+depth*.36,peak,z],u=[r-depth*.36,peak,z]
      plane(roof,a,p,u,t)
      plane(hip,s,q,u,t)
      triangle(hip,a,t,s)
      triangle(roof,p,q,u)
      block(x,z,top-.19,top,width+.86,depth+.81,0x2c2924,0x252120)
      for(let dx=-width*.5+1.65;dx<width*.5-1;dx+=2.49){
        block(x+dx,f-.42,top-2.58,top-.53,1.42,.1,0x192022,0x313730)
        block(x+dx,f-.32,top-2.63,top-2.52,1.69,.19,wall,wall)
      }
    }
    wing(0,0,w,d,h)
    wing(.24*w,.37*d,w*.41,.83*d,h-.9)
    block(-.21*w,.12*d,h,h+3.07,1.12,1.32,wall,side)
    block(-.21*w,.12*d,h+2.95,h+3.21,1.29,1.52,0x525355,0x3c4041)
  }
  terrace()
  house(-40.84,10.37,-.39,16.37,9.6,7.96)
  house(-46.25,33.31,.08,15.55,9.9,8.46)
  house(-37.4,51.2,-.5,14.7,8.3,7.46)
  house(-16,124,-.69,8.2,5.3,3.42,true)
  house(14.6,148,-.27,8.68,5.91,4.57,true)
  house(19,160,.19,10.4,6.2,4.12,true)
  house(87,83,-.78,8.6,6,2.86,true)
  house(105,179,.22,11.6,7.9,4.18,true)
  house(35,161,-.6,9.4,6.8,4.37,true)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  scene.add(new T.Mesh(geometry,material))
}
