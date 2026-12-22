import {inSections} from './visibility.js'
import * as T from 'three'
import { smooth } from '../game/physics.js'
import { random } from '../game/course.js'
import { mesh, texture } from './common.js'
import { boulder, fractal, headland, ridgeTrees, weathered } from './stone.js'
import { plant } from './trees.js'
import { cliffs } from './cliff.js'

export function coast(scene,c,model){
  if(!c.coast)return
  cliffs(scene,c)
  if(c.number===4||c.number===5||c.number===9||c.number===10){cove(scene,c);bluffGrass(scene,c)}
  if(c.number===7||c.number===8)bluffGrass(scene,c)
  const rng=random(332*c.number)
  const mat=texture('outcrop.webp')
  mat.flipY=false
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(model.v,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(model.uv,2))
  geo.setIndex(model.f)
  geo.computeVertexNormals()
  const stones=weathered(new T.MeshStandardMaterial({map:mat}),c.sea,{scale:.31,grain:.55,relief:.6,key:'outcrop'})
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
  if(c.number===9){
    // Talus at the foot of the bluff. Fit loose blocks to the ground
    // below the cliff, leaving clear space on the beach at low tide.
    const scatter=random(924301)
    const rubble=new T.InstancedMesh(boulder(71),weathered(new T.MeshStandardMaterial(),c.sea,{scale:.8}),620)
    rubble.userData.reef=true
    rubble.castShadow=rubble.receiveShadow=true
    const color=new T.Color()
    for(let i=0;i<rubble.count;i++){
      const d=444+scatter()*142
      const inset=1.4+scatter()*6.53
      let x=38
      for(let j=0;j<4;j++)x+=c.shore(x,d)+inset
      const radius=.29+scatter()**2*1.03
      obj.position.set(x,c.height(x,-d)-.18*radius,-d)
      obj.scale.set(radius*(.67+.81*scatter()),radius*.71,radius)
      obj.rotation.set(scatter()*.7,scatter()*6.28,scatter()*.81)
      obj.updateMatrix()
      rubble.setMatrixAt(i,obj.matrix)
      rubble.setColorAt(i,color.setRGB(.196,.157,.113).multiplyScalar(.7+.7*scatter()))
    }
    scene.add(inSections(rubble))
  }
  const outcrops=new T.InstancedMesh(geo,stones,transforms.length)
  transforms.forEach((m,i)=>outcrops.setMatrixAt(i,m))
  outcrops.userData.reef=true
  outcrops.castShadow=outcrops.receiveShadow=true
  scene.add(inSections(outcrops))
  if(c.number===8){
    const island=new T.Group(),crowns=[]
    carmelBay(island,c,rng,t=>crowns.push(t))
    // The wooded strip across the bay is low on the horizon.
    island.scale.set(2.17,.75,2.17)
    island.rotation.y=-2.325
    const centre=new T.Vector3(0,c.sea,c.datum.z).multiply(island.scale).applyQuaternion(island.quaternion)
    island.position.set(c.datum.x-centre.x,c.sea-centre.y,c.datum.z-centre.z)
    scene.add(island)
    island.updateMatrixWorld()
    for(const t of crowns){
      const {x,y,z}=new T.Vector3(t.x,t.y,t.z).applyMatrix4(island.matrixWorld)
      plant(scene,{...t,x,y,z})
    }
    return
  }
  if(c.number===7)return carmelBay(scene,c,rng)
  if(c.number===17)return
  if(c.number===18){
    // The sloped revetment is below the grass lip. Follow the actual
    // shoreline and the broken top of the cliff around both bends.
    const toss=random(7398)
    const blocks=new T.InstancedMesh(boulder(1893,1),weathered(new T.MeshStandardMaterial(),c.sea,{scale:.9}),3640)
    blocks.userData.reef=true
    blocks.castShadow=blocks.receiveShadow=true
    const color=new T.Color()
    for(let i=0;i<blocks.count;i++){
      const d=i<2800?21.36+132*toss()**2.11:151+116*toss()
      const step=toss()*4.71+.16
      let x=c.center(d)
      for(let k=0;k<5;k++)x-=c.shore(x,d)+step
      const r=(.215+.34*toss())*(1.+.38*smooth(29,81,d))
      obj.position.set(x,c.height(x,-d)-.036*r,-d)
      obj.scale.set(r*(.81+.73*toss()),r*.69,r*(1.36+1.23*toss()))
      obj.rotation.set(toss()*1.81,2.6*toss(),.52+1.11*toss())
      obj.updateMatrix()
      blocks.setMatrixAt(i,obj.matrix)
      blocks.setColorAt(i,color.setRGB(.235,.218,.188).multiplyScalar(.55+.95*toss()**2))
    }
    scene.add(inSections(blocks))
    // Looking back toward the tee, the far shore is a low, dark ridge.
    const land=new T.PlaneGeometry(1590,281,245,14)
    land.rotateX(-Math.PI/2)
    const attr=land.attributes.position
    for(let i=0;i<attr.count;i++){
      const x=attr.getX(i),z=attr.getZ(i)
      const profile=5+24*Math.exp(-((x+151)**2)/34101)+1.92*Math.cos(.036*x)+3.14*rng()
      attr.setY(i,yHill(z,profile))
    }
    function yHill(z,height){
      return -3+Math.max(0,1-Math.abs(z)/118)*height
    }
    land.computeVertexNormals()
    const hill=headland(c.sea)
    const back=mesh(scene,land,hill,-101,c.sea,164,false)
    ridgeTrees(back,c.sea,420,8821,t=>plant(scene,t))
    const bluff=new T.SphereGeometry(1,96,48)
    const point=mesh(scene,bluff,hill,-237,-10.33,-535,false)
    point.scale.set(119,10.5,72)
    const spit=mesh(scene,bluff,hill,-318,-11.7,-449,false)
    spit.rotation.y=-.19
    spit.scale.set(148,12.64,35)
    ridgeTrees(point,c.sea,190,8822,t=>plant(scene,t),{low:5,tall:[6,12]})
    ridgeTrees(spit,c.sea,140,8823,t=>plant(scene,t),{low:5,tall:[6,12]})
    return
  }
  if(c.number===9)return ninthHills(scene,rng)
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
  const far=mesh(scene,land,headland(c.sea),0,c.sea,-c.length-800,false)
  far.rotation.y=c.number===5?.23:c.coast===2?.12:-.24*c.coast
}

// From the high inland view the forest continues behind the ninth
// into the next fairway. The distant slope flattens at the bay.
function ninthHills(scene,rng){
  const slopes=new T.PlaneGeometry(1,1,416,54)
  const p=slopes.attributes.position,colors=[]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)*1690-101
    const distance=(p.getY(i)+.5)*800
    const d=551+distance
    const water=Math.max(smooth(36,95,x)*smooth(804,716,d),smooth(19,54,x)*smooth(732,637,d))
    const bay=smooth(-207,89,x)
    const ridge=smooth(0,192,distance)*smooth(627,384,distance)
    const far=smooth(214,507,distance)
    const swell=6+8*Math.sin(.009*x-.52)+3*Math.sin(.023*x)
    const shoulder=18+3*Math.sin(.038*x+.019*d)
    const low=(1-bay)*shoulder+bay*(10+4*Math.sin(.023*x+.006*d))
    const river=5*smooth(417,162,x)*smooth(-586,-84,x)
    let y=-25+ridge*(low+4-river)+far*(13+swell+river)
    y+=.3*rng()+.47*Math.sin(.148*x+.26*d)-13.1*bay*smooth(97,371,distance)
    y-=smooth(657,788,distance)*80+water*33
    p.setXYZ(i,x,y,-d)
    const grain=.93+.14*rng()+.075*Math.sin(.062*x+.032*d)
    colors.push(.056*grain+.057*far,.087*grain+.048*far,.043*grain+.096*far)
  }
  slopes.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  slopes.computeVertexNormals()
  const land=mesh(scene,slopes,headland(-31),0,0,0,false)
  ridgeTrees(land,-31,620,9173,t=>plant(scene,t),{low:9,keep:p=>p.z<-690})
}

// Across the fourth green, the skyline and the near bluff move at different
// rates. A low cliff face leads up to a grass shelf, then a wooded ridge.
function cove(scene,c){
  const rng=random(86142)
  const base=c.datum
  const color=new T.Color()
  const point=new T.Vector3()
  function flank(a){
    if(c.number===10)return a>1.4?146+12*Math.sin(a*6)+5*Math.sin(a*21):305+43*Math.sin(a*5)+22*Math.sin(a*14)
    if(c.number===9)return 233+93*Math.max(0,a-.25)+32*Math.cos(a*8)
    return 146+11*Math.sin(a*7)+9*Math.cos(a*12)+3*Math.sin(a*27)
  }
  function top(a){
    if(c.number===10)return -.12+1.87*Math.sin(a*9.2)
    if(c.number===9)return -8.6+1.82*Math.sin(a*12.4)+.7*Math.sin(a*43)
    return 3.2+1.4*Math.sin(5.6*a)+.43*Math.cos(33*a)
  }
  const cols=433,rows=53
  const geometry=new T.PlaneGeometry(1,1,cols,rows)
  const pos=geometry.attributes.position
  const haze=new T.Color(.131,.157,.142)
  const tint=[],type=[],pine=new T.Color(.011,.058,.035)
  for(let row=0;row<=rows;row++){
    for(let i=0;i<=cols;i++){
      const a=c.number===10?(i<218?-.34+1.14*i/217:1.87+1.59*(i-218)/215):-.22+(c.number===9?1.34:c.number===5?.945:2.18)*i/cols
      const radius=flank(a)
      const angle=a+.002*(rng()-.5)
      const bench=row<16
      const t=Math.min(row/16,1)
      let r=radius+(t-1)*12+3.6*fractal(i*.11,t*2.6)+1.5*fractal(i*.43,t*7,3)+.12*rng()
      const beach=c.sea-3-(c.number===9||c.number===10?base.y:0)
      let y=beach+t*(top(a)-beach)+rng()*.12+.5*fractal(i*.2,row*.3,5)
      if(!bench){
        const depth=(row-16)**1.65
        r+=depth
        const ridge=Math.exp(-(((depth-253)/117)**2))
        y+=ridge*(12.3+6.61*Math.sin(2.1*a-.58)+3.8*Math.sin(8*a)+rng()*.3)+Math.sin(.054*depth)*1.65
        if(depth>360)y-=(depth-360)*.88
        color.setRGB(.09,.122,.025).lerp(pine,ridge).multiplyScalar(.85+.3*rng())
      }else{
        color.setRGB(.43,.353,.251).multiplyScalar(.46+.58*rng())
      }
      if(c.number===9){
        const beach=smooth(0,3,row)*(1-smooth(14,16,row))
        r-=5*beach
        y+=beach*(c.sea-base.y+1.17+.18*row-y)
        color.lerp(new T.Color(.69,.66,.57),beach)
        if(row>=16&&row<26){
          const ash=.11+.23*rng()
          color.setRGB(.035,.065,.019).multiplyScalar(.35+1.12*rng())
          y+=ash*8.1+1.9+1.79*Math.sin(8*a)+1.26*Math.sin(22*a)+.66*Math.sin(84*a)
          if(row===16)y-=2.2
        }
      }
      if(c.number===5||c.number===9){
        const t=Math.max(0,1-((cols-i)/34))
        y-=t*t*(12+Math.max(0,(row-16)*.84))
        r+=t*t*21
      }
      if(c.number===10){
        if(i>=218){
          // The headland slopes away from the near cliffs. A longer
          // radius opens the water between the first rocks and the sun.
          const mist=1-smooth(1.94,2.73,a)
          const depth=Math.max(0,row-16)**1.56
          const ledge=smooth(2.26,2.8,a)
          const coast=133+679*Math.exp(-2.26*(a-1.91))+.047*radius
          r=coast*(1+.042*Math.sin(18*a)+.013*Math.sin(46*a))+depth+(t-1)*11+2.6*fractal(i*.17,t*3,7)
          const shelf=8.43-1.86*ledge+1.26*Math.sin(a*7)+.41*Math.sin(a*23)
          const ridge=Math.exp(-(((depth-76)/69)**2))
          y=beach+t*(c.sea-base.y+shelf-beach)+.09*rng()
          if(!bench){
            const trees=(1.9+.6*rng())*smooth(13,52,depth)
            y+=ridge*(10.23+2.48*Math.sin(a*6)+2.64*Math.sin(a*19)+trees)
            y-=smooth(75,228,depth)*(shelf+8)
            color.setRGB(.101,.128,.045).lerp(pine,ridge).multiplyScalar(.52+.66*rng())
          }else color.setRGB(.29,.225,.143).multiplyScalar(.38+.38*rng())
          color.lerp(haze,mist*.29)
        }
        const head=smooth(2.963,2.72,a)
        const opening=head*smooth(0,i>=218?11:23,Math.abs(i-217.5)-.5)
        y=beach+(y-beach)*opening
      }
      y+=base.y
      point.set(base.x+Math.sin(angle)*r,y,base.z-Math.cos(angle)*r)
      if(c.number===10&&i>=218){
        point.x+=4
        point.z+=77
      }
      pos.setXYZ(row*(cols+1)+i,...point.toArray())
      tint.push(...color.toArray())
      type.push(bench?1:0)
    }
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  geometry.setAttribute('rockFace',new T.Float32BufferAttribute(type,1))
  geometry.computeVertexNormals()
  const land=mesh(scene,geometry,headland(c.sea),0,0,0,false)
  ridgeTrees(land,c.sea,520,5519+c.number,t=>plant(scene,t),{low:c.number===9?18:6,
    keep:p=>Math.hypot(p.x-base.x,p.z-base.z)>(c.number===10?170:175)})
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
// One stalk of a bluff clump. Near by it is drawn as three narrow, bent ones
// and far away as a single broad one, which covers as much of the picture.
// The coordinates are the stalk, the side of it and the height along it.
function stalks(){
  const xyz=[],index=[]
  for(let k=-1;k<2;k++){
    const n=xyz.length/3
    xyz.push(k,-1,0,k,1,0,k,-1,.6,k,1,.6,k,0,1)
    index.push(n,n+1,n+3,n,n+3,n+2,n+2,n+3,n+4)
  }
  xyz.push(3,-1,0,3,1,0,3,0,1)
  index.push(15,16,17)
  const upright=xyz.map((_,i)=>Number(i%3===1))
  return {position:new T.Float32BufferAttribute(xyz,3),normal:new T.Float32BufferAttribute(upright,3),index:new T.Uint16BufferAttribute(index,1),fine:27,broad:3}
}
const FIELD=16,FINE=27

function strawMaterial(ramp){
  const straw=new T.MeshLambertMaterial({side:T.DoubleSide})
  straw.customProgramCacheKey=()=>'bluff-straw'+ramp
  straw.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 root,bend;attribute vec4 tint;varying vec3 vStraw;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        vec3 transformed=root.xyz;
        {
          float k=position.x,side=position.y,t=position.z;
          if(k>2.){
            // The broad stalk has one straight edge, as it always had.
            transformed.xz+=side*bend.xy*(1.-t)+t*(bend.xy+bend.zw);
            transformed.y+=t*root.w;
          }else{
            float tall=root.w*(1.-.13*(k+1.)*tint.a);
            vec2 lean=bend.zw+root.w*.19*k*normalize(bend.xy);
            transformed.xz+=.8*k*bend.xy+side*bend.xy*mix(.2,.15,t/.6)+lean*(t<.5?0.:t<.9?.36:1.);
            transformed.y+=t*tall;
          }
          // Little light gets down between the stalks.
          vStraw=tint.rgb*(t>.9?float(${ramp[2]}):t>.5?float(${(.45*ramp[1]+.55*ramp[2]).toFixed(3)}):side<0.?float(${ramp[0]}):float(${ramp[1]}));
        }`)
    // Stalks are lit from any side, so both faces share one normal.
    shader.fragmentShader='varying vec3 vStraw;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_begin>','float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
      .replace('#include <color_fragment>','diffuseColor.rgb*=vStraw;')
  }
  return straw
}

export function bluffGrass(scene,c){
  const rng=random(4156),fields=new Map()
  const ramp=c.number===9?[.26,.58,1.24]:c.number===10?[.26,.47,1.41]:[.27,.47,1.53]
  function clump(x,d,radius,height){
    for(let j=0;j<55;j++){
      const a=rng()*6.283,s=Math.sqrt(rng())*radius
      const u=x+Math.cos(a)*s,v=d+Math.sin(a)*s
      const y=c.height(u,-v)-.048
      const h=height*(.44+.56*rng()),w=(c.number===9||c.number===10?.43:1)*(.018+rng()*.037)
      const dx=Math.cos(5*a)*w,dz=Math.sin(5*a)*w
      const dry=rng(),light=.7+rng()*.43
      let tint
      if(c.number===9){
        // The bluff grass turns from dry straw to green near the apron.
        // Its roots catch less sun over the shaded landing.
        const exposure=.11+.89*smooth(317,318.8,v)+.87*smooth(314,309,v)
        const shade=light*(.43+.19*Math.sin(.43*d)+.4*dry)*(.27+.73*exposure)
        const green=smooth(428,450,d)
        tint=[shade*(.7-.52*green),shade*(.53-.29*green),shade*(.177-.141*green)]
      }else if(c.number===10){
        const gold=dry*dry+.36*smooth(315,320,d)+.97*smooth(318,325,d)
        const shade=light*(.53+.47*smooth(320,323,d)+.39*smooth(319,314,d)+.21*Math.sin(.6*d+x))
        tint=[shade*(.025+.116*gold),shade*(.063+.093*gold),shade*(.008+.024*gold)]
      }else tint=[light*(.07+dry*.14),light*(.099+dry*.106),light*(.015+.03*dry)]
      const key=Math.floor(u/FIELD)+','+Math.floor(v/FIELD)
      if(!fields.has(key))fields.set(key,{root:[],bend:[],tint:[]})
      const f=fields.get(key)
      f.root.push(u,y,-v,h)
      f.bend.push(dx,dz,.08+h*.25*Math.cos(a),h*.16*Math.sin(a))
      f.tint.push(...tint,1+.5*Math.sin(9*a))
    }
  }
  if(c.number===7){
    for(let j=0;j<2260;j++){
      const d=2.5+70*rng(),x=-4.57+rng()*(c.path(d)+6.42)
      clump(x,d,.56,.24+.59*rng())
    }
  }
  if(c.number===10){
    for(let i=0;i<4850;i++){
      const d=i<2168?296+42*rng():265+151*rng()
      const crest=c.center(d)+c.shore(c.center(d),d)
      const x=crest-1.36-10.86*rng()
      if(c.cut(x,d)<1.01||c.sand(x,d)<1||c.shore(x,d)<1.42||c.green(x,d)<1.72)continue
      const height=.096+(.067+.163*rng())*(1+.73*Math.sin(d*2.7))
      clump(x,d,.51,height)
    }
  }
  if(c.number===9){
    // Follow the changing edge of the bluff. Leave the first cut
    // clear for the low chase and the stance in the rough.
    for(let j=0;j<1762;j++){
      const d=230+rng()*211
      let x=36+c.shore(36,d)
      x+=c.shore(x,d)
      const inward=.51+3.81*rng()+.67*Math.sin(d*.57)
      const u=x-inward
      if(c.cut(u,d)<1.47||d<326&&u<31.6)continue
      clump(u,d,.61,.21+.43*rng())
    }
    for(let j=0;j<889;j++){
      const d=448.7+11.23*rng(),u=26.64+7.2*rng()-.016*(d-453)
      if(c.shore(u,d)>1.17&&c.green(u,d)>2.3)clump(u,d,.5,.12+.26*rng())
    }
    for(let j=0;j<386;j++){
      const d=318.49+rng()*23
      const u=30.64+2.7*rng()+1.7*smooth(325,337,d)
      clump(u,d,.41,.083+.21*rng())
    }
  }
  if(c.number===8){
    for(let i=0;i<1640;i++){
      const x=-18+65*rng(),d=c.shelfEdge(x)+.069+.12*rng()
      const bank=c.shore(x,d)
      if(bank>1.2&&bank<2.24)clump(x,d,.123,.27+.36*rng())
    }
  }
  for(let j=0;j<430&&c.number!==8&&c.number!==9&&c.number!==10;j++){
    const d=(c.number===7?4:c.number===5?c.length-44:257)+j*(c.number===7?.219:.173),x=c.center(d)
    let edge=x
    while(c.shore(edge,d)>2.7&&edge<x+65)edge+=.55
    if(c.shore(edge,d)>4.5)continue
    if((c.number===5||c.number===7) && c.sand(edge,d)<1.58)continue
    if(c.number===7 && d>69)continue
    clump(edge-rng()*(c.number===5?.74:1.65),d,.62,.31+rng()*.64)
  }
  if(c.number===4)for(let j=0;j<198;j++)clump(9+j*.152,327.1+rng()*1.61,.59,.22+rng()*.36)
  const {position,normal,index,fine,broad}=stalks(),material=strawMaterial(ramp)
  for(const f of fields.values()){
    const g=new T.InstancedBufferGeometry(),box=new T.Box3(),p=new T.Vector3()
    g.setAttribute('position',position)
    g.setAttribute('normal',normal)
    g.setIndex(index)
    for(const name of ['root','bend','tint'])g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(f[name]),4))
    g.instanceCount=f.root.length/4
    for(let i=0;i<f.root.length;i+=4)box.expandByPoint(p.set(f.root[i],f.root[i+1],f.root[i+2]))
    g.boundingBox=box.expandByScalar(1.2)
    g.boundingSphere=box.getBoundingSphere(new T.Sphere())
    const field=new T.Mesh(g,material)
    field.name='bluff-grass'
    field.receiveShadow=true
    field.onBeforeRender=(renderer,scene,camera)=>{
      const {center,radius}=g.boundingSphere,near=center.distanceTo(camera.position)-.7*radius<FINE*camera.projectionMatrix.elements[5]/2.6
      g.setDrawRange(near?0:fine,near?fine:broad)
    }
    scene.add(field)
  }
}

// Low, forested ridge across the water and the narrow line of beach.
// The curved shoreline lets the two layers separate on the crane move.
function carmelBay(scene,c,rng,grow=t=>plant(scene,t)){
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
      const radius=front+depth+2.4*fractal(i*.23,j*.5)*Math.min(1,j)
      const shelf=Math.exp(-(((depth-75)/35)**2))
      const trees=j>4
      const crown=shelf*(profile+2*Math.sin(15*a)+.82*Math.cos(51*a))
      const h=j===0?-2:edge*(.26*depth/(1+depth*.12)+point+crown+(trees?.2*rng():.06*rng()))-.15-13*Math.max(0,a-.285)
      xyz.setXYZ(j*(columns+1)+i,radius*Math.sin(a),h+c.sea,c.datum.z-radius*Math.cos(a))
      if(trees)color.setRGB(.013,.032,.012).multiplyScalar(.51+1.2*rng())
      else color.copy(cliff).multiplyScalar(.69+rng()*.32)
      color.toArray(colors,3*(j*(columns+1)+i))
    }
  }
  land.computeVertexNormals()
  const ridge=mesh(scene,land,headland(c.sea),0,0,0,false)
  ridgeTrees(ridge,c.sea,460,7907,t=>grow(t),{low:3.5,tall:[6,13]})
}

// Scattered facets break up the line where the bluff meets the water.
// Each rock samples the same signed distance field as the turf.
function tideline(scene,c,rng){
  const geometry=boulder(505,1)
  const material=weathered(new T.MeshStandardMaterial(),c.sea,{scale:1.1})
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
    const x=-34+18*t*Math.cos(a),z=c.datum.z-48+9*t*Math.sin(a)
    place(x,c.sea+.01+.35*Math.sin(x*1.13+z)-.54*rng(),z,r,.18+rng()*.81)
  }
  for(let i=0;i<25000&&count<7000;i++){
    const x=-43+91*rng(),z=c.datum.z-41+78*rng()
    const edge=c.shore(x,-z)
    if(edge>3.4||edge< -8)continue
    const r=edge>0?.07+.21*rng():.13+.81*rng()
    const y=Math.max(c.sea-.64,c.height(x,z)-.13)
    place(x,y,z,r,(.38+.95*rng())*(y<c.sea+1?.53:1))
  }
  stones.count=count
  stones.castShadow=stones.receiveShadow=true
  stones.userData.reef=true
  scene.add(inSections(stones,24))
}
