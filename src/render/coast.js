import {cullInstances} from './visibility.js'
import * as T from 'three'
import { smooth } from '../game/physics.js'
import { random } from '../game/course.js'
import { mesh, texture } from './common.js'

export function coast(scene,c,model){
  if(!c.coast)return
  if(c.number===4||c.number===5||c.number===9||c.number===10){cove(scene,c);verge(scene,c)}
  if(c.number===7||c.number===8)verge(scene,c)
  const rng=random(332*c.number)
  const mat=texture('outcrop.webp')
  mat.flipY=false
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(model.v,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(model.uv,2))
  geo.setIndex(model.f)
  geo.computeVertexNormals()
  const stones=new T.MeshStandardMaterial({map:mat,roughness:.78})
  if(c.number===17||c.number===7||c.number===8)stones.color.setScalar(.47)
  const transforms=[]
  const obj=new T.Object3D()
  const reef=(x,d,w,h,angle)=>{
    obj.position.set(x,c.sea-.32,-d)
    obj.scale.set(w,h,w)
    obj.rotation.y=angle
    obj.updateMatrix()
    transforms.push(obj.matrix.clone())
  }
  for(let side of c.coast===2?[-1,1]:[c.coast]){
    for(let d=0;d<c.length+10;d+=23+rng()*17){
      let x=c.center(d)
      for(let k=0;k<130&&c.shore(x,d)>-9;k++)x+=side
      if(c.number===8){
        if(d<219||d>302)reef(x+2,d,.25,.62,rng())
        continue
      }
      if(c.number===18){
        if(d<200)reef(x-1,d,.24,.39,rng())
        continue
      }
      reef(x+side*rng()*6,d,.32+rng()*.27,.5+rng()*.83,1.55+rng()*.41)
    }
  }
  if(c.number===7){
    for(let j=0;j<18;j++)reef(18+9*rng(),c.length+9+31*rng(),.12+.2*rng(),.31+.84*rng(),6.28*rng())
  }else if(c.coast===2&&c.number!==17){
    for(let j=0;j<6;j++)reef(c.turn+60*rng()-30,c.length+35+rng()*15,.36+rng()*.24,.44+rng()*.65,rng()*2)
  }
  if(c.number===17){
    if(c.aerial)tideline(scene,c,rng)
    for(let i=0;i<34;i++){
      const a=rng()*6.283,r=7+5*rng()
      if(c.aerial)reef(-34+r*Math.sin(a),c.length+48+.73*r*Math.cos(a),.19+rng()*.16,.57+rng()*.91,a)
      else reef(-34+r*Math.sin(a),c.length+36+r*Math.cos(a),.27+rng()*.27,.32+rng()*.53,a)
    }
  }
  const outcrops=new T.InstancedMesh(geo,stones,transforms.length)
  transforms.forEach((m,i)=>outcrops.setMatrixAt(i,m))
  cullInstances(outcrops)
  scene.add(outcrops)
  if(c.number===8){
    const island=new T.Group()
    carmelBay(island,c,rng)
    // The wooded strip across the bay is low on the horizon.
    island.scale.set(2.17,.75,2.17)
    island.rotation.y=-2.325
    const centre=new T.Vector3(0,c.sea,c.pin.z).multiply(island.scale).applyQuaternion(island.quaternion)
    island.position.set(c.pin.x-centre.x,c.sea-centre.y,c.pin.z-centre.z)
    scene.add(island)
    return
  }
  if(c.number===7)return carmelBay(scene,c,rng)
  if(c.number===17)return
  if(c.number===18){
    // Looking back toward the tee, the far shore is a low, dark ridge.
    const land=new T.PlaneGeometry(1590,281,245,14)
    land.rotateX(-Math.PI/2)
    const attr=land.attributes.position
    for(let i=0;i<attr.count;i++){
      const x=attr.getX(i),z=attr.getZ(i)
      const profile=7+28*Math.exp(-((x+151)**2)/34101)+3*Math.cos(.036*x)+1.57*rng()
      attr.setY(i,yHill(z,profile))
    }
    function yHill(z,height){
      return -3+Math.max(0,1-Math.abs(z)/118)*height
    }
    land.computeVertexNormals()
    mesh(scene,land,new T.MeshLambertMaterial({color:0x273923}),-101,c.sea,164,false)
    const bluff=new T.SphereGeometry(1,64,18)
    const point=mesh(scene,bluff,0x2e3721,-237,-10.33,-535,false)
    point.scale.set(119,10.5,72)
    const spit=mesh(scene,bluff,0x263222,-318,-11.7,-449,false)
    spit.rotation.y=-.19
    spit.scale.set(148,12.64,35)
    return
  }
  // Far headland around Monterey Bay. Fade to the atmospheric horizon.
  const land=new T.PlaneGeometry(3100,360,260,18)
  land.rotateX(-Math.PI/2)
  const p=land.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)
    const y=Math.max(0,1-Math.abs(z)/170)*(28+Math.sin(x*.022)*5+Math.cos(x*.006)*17+3*rng())
    p.setY(i,y-5)
  }
  land.computeVertexNormals()
  const headland=mesh(scene,land,new T.MeshLambertMaterial({color:0x314329}),0,c.sea,-c.length-800,false)
  headland.rotation.y=c.number===5?.23:c.coast===2?.12:-.24*c.coast
}

// Across the fourth green, the skyline and the near bluff move at different
// rates. A low cliff face leads up to a grass shelf, then a wooded ridge.
function cove(scene,c){
  const rng=random(86142)
  const base=c.pin
  const stone=texture('rock.webp',false),grass=texture('turf.webp',false)
  const color=new T.Color()
  const point=new T.Vector3()
  function flank(a){
    if(c.number===10)return a>1.4?146+12*Math.sin(a*6)+5*Math.sin(a*21):305+43*Math.sin(a*5)+22*Math.sin(a*14)
    if(c.number===9)return 216+120*Math.max(0,a-.25)+23*Math.cos(a*8)
    return 146+11*Math.sin(a*7)+9*Math.cos(a*12)+3*Math.sin(a*27)
  }
  function top(a){
    if(c.number===10)return -.12+1.87*Math.sin(a*9.2)
    if(c.number===9)return .39+1.18*Math.sin(a*12.4)
    return 3.2+1.4*Math.sin(5.6*a)+.43*Math.cos(33*a)
  }
  const cols=433,rows=53
  const geometry=new T.PlaneGeometry(1,1,cols,rows)
  const pos=geometry.attributes.position
  const tint=[],type=[],pine=new T.Color(.011,.058,.035)
  for(let row=0;row<=rows;row++){
    for(let i=0;i<=cols;i++){
      const a=c.number===10?(i<218?-.34+1.14*i/217:1.88+1.53*(i-218)/215):-.22+(c.number===9?1.34:c.number===5?.945:2.18)*i/cols
      const radius=flank(a)
      const angle=a+.002*(rng()-.5)
      const bench=row<16
      const t=Math.min(row/16,1)
      let r=radius+(t-1)*12+1.92*Math.sin(i*.49)+1.33*rng()
      const beach=c.sea-3-(c.number===9||c.number===10?base.y:0)
      let y=beach+t*(top(a)-beach)+rng()*.82
      if(!bench){
        const depth=(row-16)**1.65
        r+=depth
        const ridge=Math.exp(-(((depth-253)/117)**2))
        y+=ridge*(12.3+6.61*Math.sin(2.1*a-.58)+3.8*Math.sin(8*a)+rng()*1.71)+Math.sin(.054*depth)*1.65
        if(depth>360)y-=(depth-360)*.88
        color.setRGB(.09,.122,.025).lerp(pine,ridge).multiplyScalar(.85+.3*rng())
      }else{
        color.setRGB(.43,.353,.251).multiplyScalar(.46+.58*rng())
      }
      if(c.number===9){
        const beach=smooth(0,8,row)*(1-smooth(8,13,row))
        r-=9*beach
        y+=beach*(c.sea-base.y+.74-y)
        color.lerp(new T.Color(.67,.59,.51),beach)
        if(row>19&&row<25){
          const ash=.11+.23*rng()
          color.setRGB(.085,.144,.073).multiplyScalar(.62+rng())
          y+=ash*9.1
        }
      }
      if(c.number===5||c.number===9){
        const t=Math.max(0,1-((cols-i)/34))
        y-=t*t*(12+Math.max(0,(row-16)*.84))
        r+=t*t*21
      }
      if(c.number===10){
        const opening=smooth(0,23,Math.abs(i-217.5)-.5)
        y=beach+(y-beach)*opening
      }
      y+=base.y
      point.set(base.x+Math.sin(angle)*r,y,base.z-Math.cos(angle)*r)
      pos.setXYZ(row*(cols+1)+i,...point.toArray())
      tint.push(...color.toArray())
      type.push(bench?1:0)
    }
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  geometry.setAttribute('rockFace',new T.Float32BufferAttribute(type,1))
  geometry.computeVertexNormals()
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  mat.onBeforeCompile=s=>{
    s.uniforms.stone={value:stone}
    s.uniforms.grass={value:grass}
    s.vertexShader='attribute float rockFace; varying vec4 region;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      region=vec4(position,rockFace);
    `)
    s.fragmentShader='uniform sampler2D stone,grass; varying vec4 region;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 uv=vec2(region.x*.41+region.z,region.y);
      vec3 rock=texture2D(stone,uv*vec2(.107,.067)).rgb;
      float seam=texture2D(stone,uv*.032+.38).g;
      float grain=texture2D(stone,uv*.213).r;
      vec3 normal=normalize(cross(dFdx(region.xyz),dFdy(region.xyz)));
      float ridge=normal.x*.45+normal.y*.3;
      float cliff=clamp(.69+ridge+2.3*(rock.g-.371)+1.8*(seam-.38)+1.4*(grain-.45),.17,1.35);
      float forest=texture2D(grass,region.xz*.053).g;
      float canopy=texture2D(grass,region.xz*.035).g;
      float shade=mix(.78+forest+canopy*.72,cliff,region.w);
      float noise=texture2D(stone,region.xz*.081).r;
      shade*=1.+2.27*(noise-.42)*(1.-region.w);
      diffuseColor.rgb*=shade;
    `)
  }
  mesh(scene,geometry,mat,0,0,0,false)
  if(c.number===9||c.number===10)return
  for(const [a,width] of c.number===5?[[.57,6],[.18,9]]:[[.84,7],[1.337,7],[1.388,6],[.241,9]]){
    const r=flank(a)+7
    const x=base.x+Math.sin(a)*r,z=base.z-Math.cos(a)*r
    const y=base.y+top(a)
    const wall=mesh(scene,new T.BoxGeometry(width,3.16,6),0xe4e5dc,x,y+1.97,z,false)
    wall.rotation.y=-a
    const roof=mesh(scene,new T.BoxGeometry(width+.48,.42,6.21),0x353938,x,y+3.66,z,false)
    roof.rotation.y=-a
    for(const side of [-1,1]){
      const window=mesh(scene,new T.BoxGeometry(width*.32,1.57,.12),0x364139,
        x+side*width*.22*Math.cos(a)-Math.sin(a)*3.06,y+2.16,z+side*width*.22*Math.sin(a)+3.06*Math.cos(a),false)
      window.rotation.y=-a
    }
  }
}

// Tall, broken tufts along the sand cap. One draw call, with the roots
// embedded in the same surface as the ball collision model.
function verge(scene,c){
  const rng=random(4156),xyz=[],color=[],indices=[]
  function clump(x,d,radius,height){
    for(let j=0;j<55;j++){
      const a=rng()*6.283,s=Math.sqrt(rng())*radius
      let u=x+Math.cos(a)*s
      const v=d+Math.sin(a)*s
      // Tall clumps start beyond the mown shoulder. The ball crosses
      // the first cut here while the camera is still low on the bank.
      if(c.number===9)u+=smooth(256,287,v)*smooth(363,331,v)*Math.max(0,32-u)*.86
      const y=c.height(u,-v)-.048
      const h=height*(.44+.56*rng()),w=(c.number===9?.43:1)*(.018+rng()*.037)
      const dx=Math.cos(5*a)*w,dz=Math.sin(5*a)*w
      const idx=xyz.length/3
      xyz.push(u-dx,y,-v-dz,u+dx,y,-v+dz,u+dx+.08+h*.25*Math.cos(a),y+h,-v+dz+.16*h*Math.sin(a))
      const dry=rng(),light=.7+rng()*.43
      for(const value of [.27,.47,1.53])color.push(light*value*(.07+dry*.14),light*value*(.099+dry*.106),light*value*(.015+.03*dry))
      indices.push(idx,idx+1,idx+2)
    }
  }
  if(c.number===7){
    for(let j=0;j<2260;j++){
      const d=2.5+70*rng(),x=-4.57+rng()*(c.path(d)+6.42)
      clump(x,d,.56,.24+.59*rng())
    }
  }
  if(c.number===10){
    for(let i=0;i<1914;i++){
      const d=278+139*rng(),x=c.center(d)+c.width(d)+1.44+3.74*rng()
      if(c.sand(x,d)>1&&c.shore(x,d)>1.68&&c.green(x,d)>1.72)clump(x,d,.44,.078+.142*rng())
    }
  }
  if(c.number===9){
    for(let j=0;j<888;j++){
      const d=301+rng()*151
      clump(30.58+.53*Math.cos(.23*d)+rng()*2.5-4.8*smooth(385,446,d),d,.45,.16+.25*rng())
    }
  }
  if(c.number===8){
    for(let i=0;i<1640;i++){
      const x=-18+65*rng(),d=c.shelfEdge(x)+.069+.12*rng()
      const bank=c.shore(x,d)
      if(bank>1.2&&bank<2.24)clump(x,d,.123,.27+.36*rng())
    }
  }
  for(let j=0;j<430&&c.number!==8;j++){
    const d=(c.number===7?4:c.number===5?c.length-44:257)+j*(c.number===7?.219:.173),x=c.center(d)
    let edge=x
    while(c.shore(edge,d)>2.7&&edge<x+65)edge+=.55
    if(c.shore(edge,d)>4.5)continue
    if((c.number===5||c.number===7) && c.sand(edge,d)<1.58)continue
    if(c.number===7 && d>69)continue
    clump(edge-rng()*(c.number===5?.74:1.65),d,.62,.31+rng()*.64)
  }
  if(c.number===4)for(let j=0;j<198;j++)clump(9+j*.152,327.1+rng()*1.61,.59,.22+rng()*.36)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(color,3))
  geometry.setIndex(indices)
  mesh(scene,geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),0,0,0,false)
}

// Low, forested ridge across the water and the narrow line of beach.
// The curved shoreline lets the two layers separate on the crane move.
function carmelBay(scene,c,rng){
  const columns=520,rows=45
  const land=new T.PlaneGeometry(1,1,columns,rows)
  const xyz=land.attributes.position
  const colors=new Float32Array(xyz.count*3),color=new T.Color(),cliff=new T.Color(.33,.28,.196)
  for(let i=0;i<=columns;i++){
    const a=i/columns*1.67-1.27
    const front=263+33*Math.sin(4*a)+22*Math.cos(11*a)+8*Math.sin(26*a)
    const profile=17*Math.exp(-(((a+.31)/.36)**2))+10*Math.exp(-(((a+.81)/.16)**2))
    const point=3*Math.exp(-(((a-.14)/.047)**2))
    const edge=Math.min(1,Math.max(0,(.313-a)*19))
    for(let j=0;j<=rows;j++){
      const depth=j<5?j*1.5:7.5+(j-5)*3.3
      const radius=front+depth+rng()*.72
      const shelf=Math.exp(-(((depth-75)/35)**2))
      const trees=j>4
      const crown=shelf*(profile+2*Math.sin(15*a)+.82*Math.cos(51*a))
      const h=j===0?-2:edge*(.26*depth/(1+depth*.12)+point+crown+(trees?rng()*1.13:.12*rng()))-.15-13*Math.max(0,a-.285)
      xyz.setXYZ(j*(columns+1)+i,radius*Math.sin(a),h+c.sea,c.pin.z-radius*Math.cos(a))
      if(trees)color.setRGB(.013,.032,.012).multiplyScalar(.51+1.2*rng())
      else color.copy(cliff).multiplyScalar(.69+rng()*.32)
      color.toArray(colors,3*(j*(columns+1)+i))
    }
  }
  land.setAttribute('color',new T.BufferAttribute(colors,3))
  const material=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})
  mesh(scene,land,material,0,0,0,false)
}

// Scattered facets break up the line where the bluff meets the water.
// Each rock samples the same signed distance field as the turf.
function tideline(scene,c,rng){
  const geometry=new T.IcosahedronGeometry(1,0)
  const material=new T.MeshLambertMaterial({flatShading:true})
  const stones=new T.InstancedMesh(geometry,material,7000)
  const rock=new T.Object3D(),colour=new T.Color()
  let count=0
  function place(x,y,z,r,albedo){
    rock.position.set(x,y,z)
    rock.scale.set(r,(.32+.55*rng())*r,(.47+.82*rng())*r)
    rock.rotation.set(.54*rng(),.82+.4*rng(),rng()-.5)
    rock.updateMatrix()
    stones.setMatrixAt(count,rock.matrix)
    stones.setColorAt(count++,colour.setRGB(.32,.267,.201).multiplyScalar(albedo))
  }
  for(let i=0;i<2700;i++){
    const a=rng()*2*Math.PI,t=.52+.61*rng(),r=.118+.77*rng()**2
    const x=-34+18*t*Math.cos(a),z=c.pin.z-48+9*t*Math.sin(a)
    place(x,c.sea+.01+.35*Math.sin(x*1.13+z)-.54*rng(),z,r,.18+rng()*.81)
  }
  for(let i=0;i<25000&&count<7000;i++){
    const x=-43+91*rng(),z=c.pin.z-41+78*rng()
    const edge=c.shore(x,-z)
    if(edge>3.4||edge< -8)continue
    const r=edge>0?.07+.21*rng():.13+.81*rng()
    const y=Math.max(c.sea-.64,c.height(x,z)-.13)
    place(x,y,z,r,(.38+.95*rng())*(y<c.sea+1?.53:1))
  }
  stones.count=count
  stones.castShadow=stones.receiveShadow=true
  scene.add(stones)
}
