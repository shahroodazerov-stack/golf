import * as T from 'three'
import { random } from '../game/course.js'
import { smooth } from '../game/physics.js'
import { texture } from './common.js'

const up=new T.Vector3(0,1,0)
const v=(x,y,z)=>new T.Vector3(x,y,z)
const tau=2*Math.PI

// A small stand shares one bark draw and one leaf draw. Grow the larger
// branches first, so reducing sprig density never changes the silhouette.
// The same models are used to bake the distant trees (tools/offline/woods.html).
export function canopy(seed){
  const rng=random(seed),sprigs=random(seed+129701),twigs=random(seed+7584)
  const stems=[],tips=[]
  const dummy=new T.Object3D()
  function bough(a,b,r,light){
    const axis=b.clone().sub(a)
    dummy.position.copy(a).lerp(b,.5)
    dummy.scale.set(r,axis.length()+r*.71,r)
    dummy.quaternion.setFromUnitVectors(up,axis.normalize())
    dummy.updateMatrix()
    stems.push([dummy.matrix.clone(),light])
  }

  // Orient each spray around a terminal branch. Shaded leaves pick up cool
  // skylight. Tips on the upper, sunward side transmit warm light.
  function spray(p,width,height,count,sun,tint){
    for(let j=0;j<count;j++){
      const angle=tau*sprigs(),pitch=2*sprigs()-1
      const r=(.31+.72*sprigs())*Math.sqrt(1-pitch*pitch)
      const dx=Math.cos(angle)*r,dz=Math.sin(angle)*r
      const size=Math.sqrt(width*height)*(.58+.53*sprigs())
      dummy.position.set(p.x+width*dx,p.y+height*pitch*.83,p.z+width*dz)
      dummy.rotation.set(-.61+1.72*sprigs(),angle,-1.06+2.12*sprigs(),'YXZ')
      dummy.scale.set(size*1.13,size,1)
      dummy.updateMatrix()
      const diffuse=smooth(-.57,.8,.86*pitch-.65*dx+.27*dz)
      const light=(.038+1.2*sun*diffuse)*(.54+.96*sprigs())
      const warm=.67+.33*smooth(.022,.21,light)
      const color=new T.Color().setRGB(light*tint*warm,light,light*(.31+.34*sprigs())+.004)
      tips.push([dummy.matrix.clone(),color])
    }
  }

  function oak(root,h,w,{light=1,tint=1.2,density=63,slender=1,mature=false}={}){
    const twist=rng()*tau,thick=h*.034*slender
    const stem=t=>v(root.x+.022*w*Math.sin(7*t)*Math.cos(twist),
      root.y+t*h,root.z+.032*w*Math.sin(5*t)*Math.sin(twist))
    let previous=stem(-.023)
    const bark=mature?.017:.061+.053*light
    for(let j=1;j<=9;j++){
      const next=stem(j*.084)
      bough(previous,next,thick*(1.1-.096*j),bark*(.46+.72*rng()))
      previous=next
    }
    // Long low limbs turn back up towards the light. Shorter high
    // branches form the wind-thinned top, with clear gaps below the crown.
    for(let j=0;j<12;j++){
      const level=j/11
      const az=twist+2.39996*j+.47*rng()
      const axis=v(Math.cos(az),0,Math.sin(az))
      const side=v(-axis.z,0,axis.x)
      const reach=w*(.342-(mature?.173:.253)*level+.046*rng())
      const base=stem((mature?.075:.133)+.43*level+.043*rng())
      const knee=base.clone().addScaledVector(axis,reach*.45)
      knee.y+=h*(.079+.121*rng())
      const fork=knee.clone().addScaledVector(side,reach*(.34*rng()-.17))
        .addScaledVector(axis,reach*.28)
      fork.y=root.y+h*((mature?.209:.294)+.432*level+.123*rng())
      const radius=thick*(.49-.31*level)
      const knuckle=base.clone().lerp(knee,.47).addScaledVector(side,w*(.049*rng()-.026))
      knuckle.y+=h*(.074*rng()-.026)
      bough(base,knuckle,radius*1.23,bark*.79)
      bough(knuckle,knee,radius,bark*.92)
      bough(knee,fork,radius*.68,bark)
      for(let k=-1;k<=1;k++){
        const tip=fork.clone().addScaledVector(axis,reach*(.28+.14*rng()-.09*Math.abs(k)))
          .addScaledVector(side,w*(k*.089+rng()*.04-.02))
        tip.y+=h*(.062+.081*rng()+(k===0?.052:0))
        const bend=fork.clone().lerp(tip,.55).addScaledVector(side,.02*w*(rng()-.5))
        bend.y-=.036*h
        bough(fork,bend,radius*.45,bark)
        bough(bend,tip,radius*.28,bark*1.3)
        const size=w*(.082+.048*rng())
        const lightLine=(tip.y-root.y)/h-(mature?.076:.17)*axis.x+.084*axis.z
        const line=mature?.497:.374
        const sun=light*(.026+smooth(line,.803,lightLine)*(.55+.58*rng()))
        if(mature){
          const spur=knee.clone().lerp(tip,.71).addScaledVector(side,w*(.12*rng()-.06))
          spur.y-=h*.057
          bough(knee,spur,radius*.3,bark)
          spray(spur,size*.75,h*.066,23,.025+.31*sun,tint)
          // A fork under the crown is visible against the lit bank. Keep
          // the thinner twigs and outer foliage open to glimpses of sky.
          const start=knuckle.clone().lerp(knee,twigs())
          const middle=start.clone().lerp(spur,.5)
            .addScaledVector(side,(twigs()-.5)*.16*w)
          middle.y-=h*(.014+.047*twigs())
          bough(start,middle,radius*.49,bark*.87)
          for(let sign of [-1,1]){
            const end=spur.clone().addScaledVector(side,w*sign*(.028+.091*twigs()))
              .addScaledVector(axis,w*(.018+.097*twigs()))
            end.y+=h*(.138*twigs()-.092)
            const elbow=middle.clone().lerp(end,.58).addScaledVector(side,w*(twigs()-.5)*.061)
            elbow.y+=h*(.014-.063*twigs())
            bough(middle,elbow,radius*.235,bark)
            bough(elbow,end,radius*.13,bark)
            spray(end,size*.56,h*.078,14,.027+.31*sun,tint)
          }
        }
        spray(tip,size,h*(.071+.057*rng()),density,sun,tint*(.93+.16*rng()))
      }
    }
  }

  // An older, bifurcating oak beside the houses. The trunk and first
  // forks occupy much of the picture through the long lens.
  function forkedOak(root){
    const point=(x,y,z)=>root.clone().add(v(x,y,z))
    const a=point(.02,-.16,.02),b=point(-.018,.66,-.019),c=point(.03,1.47,.028)
    bough(a,b,.385,.39)
    bough(b,c,.372,.34)
    for(const sign of [-1,1]){
      const d=point(.08*sign,2.06,sign*.488)
      const e=point(-.146*sign,2.8,sign*.85)
      const f=point(-.28*sign,3.58,sign*1.27)
      bough(c,d,.29,.31)
      bough(d,e,.237,.37)
      bough(e,f,.198,.32)
      for(let i=0;i<8;i++){
        const t=tau*(i+.32*twigs())/8
        const start=i<3?e:f
        const axis=v(Math.sin(t),0,Math.cos(t))
        const m=start.clone().addScaledVector(axis,.64+.34*twigs())
        m.y+=.67+.84*twigs()
        bough(start,m,.119+.026*twigs(),.41)
        for(const side of [-1,1]){
          const tip=m.clone().addScaledVector(axis,1.03+.59*twigs())
          tip.z+=side*.82
          tip.y+=.55+1.86*twigs()
          const bend=m.clone().lerp(tip,.58)
          bend.x+=.24*side
          bend.y-=.24
          bough(m,bend,.082,.45)
          bough(bend,tip,.049,.49)
          spray(tip,1.31,1.12,39,.47+.47*twigs(),1.08)
          if(i<3)spray(m,.77,.81,35,.32,.94)
        }
      }
    }
    for(let j=0;j<11;j++){
      const t=tau*j/11
      spray(point(-1.29-1.83*twigs(),3.64+.68*twigs(),2.02*Math.sin(t)),
        .81,.95,27,.86+.68*twigs(),1.18)
    }
  }

  // Smooth pale trunks in the sun behind the tee. The stems fork well
  // below the first leaves. Their twisting silhouettes are visible even
  // through the long lens on the opposite side of the fairway.
  function sycamore(root,h,w){
    const point=(x,y,z)=>root.clone().add(v(x*w,y*h,z*w))
    const axis=twigs()*tau,lean=(twigs()-.5)*.09
    const trunk=t=>point(lean*t+.024*Math.sin(9*t),t,.023*Math.sin(12*t))
    const radius=h*(.018+.006*twigs())
    let previous=trunk(-.026)
    for(let i=1;i<9;i++){
      const next=trunk(i*.086)
      bough(previous,next,radius*(1.18-.112*i),.82+.34*twigs())
      previous=next
    }
    for(let j=0;j<10;j++){
      const k=j/9
      const a=axis+j*2.39996+twigs()*.38
      const direction=v(Math.cos(a),0,Math.sin(a))
      const side=v(direction.z,0,-direction.x)
      const reach=w*(.324+.089*twigs()-.205*k)
      const start=trunk(.17+.379*k+.057*twigs())
      const elbow=start.clone().addScaledVector(direction,reach*.38)
        .addScaledVector(side,.09*reach*(twigs()-.5))
      elbow.y+=h*(.046+.112*twigs())
      const knee=elbow.clone().addScaledVector(direction,reach*.23)
      knee.y+=h*(.04+.114*twigs())
      const branch=radius*(.575-.34*k)
      bough(start,elbow,branch,.76+.28*twigs())
      bough(elbow,knee,.77*branch,.62+.38*twigs())
      for(const i of [-1,0,1]){
        const end=knee.clone().addScaledVector(side,(i*.106+.056*(twigs()-.5))*w)
          .addScaledVector(direction,reach*(.25+.187*twigs()))
        end.y+=h*(.059+.113*twigs()+(i===0?.074:0))
        const fork=knee.clone().lerp(end,.53).addScaledVector(side,.051*w*(twigs()-.5))
        fork.y-=h*twigs()*.045
        bough(knee,fork,.414*branch,.62+.21*twigs())
        bough(fork,end,.219*branch,.55+.26*twigs())
        const width=w*(.105+.036*twigs())
        const sun=.627+.71*twigs()-.29*direction.z
        spray(end,width,h*(.073+.063*twigs()),34,sun,1.32)
        if(i!==0)spray(fork,width*.68,h*.068,17,.54*sun,1.23)
      }
    }
  }

  function pine(root,h,w,{light=1,tint=.98,density=42,clear=0}={}){
    const twist=tau*rng(),lean=w*(rng()-.5)*.12
    const stem=t=>v(root.x+t*lean,root.y+t*h,root.z+.023*w*Math.sin(t*6))
    let previous=stem(-.026)
    for(let j=0;j<10;j++){
      const t=.056+j*.095+clear*(1-j/9)
      const next=stem(t)
      bough(previous,next,h*(.023-.021*t),.14*light)
      previous=next
      for(let i=0;i<4;i++){
        const az=twist+j*1.89+i*1.571+1.07*rng()
        const spread=w*(.223+.125*rng())*(1-.91*t*t)
        const tip=next.clone().add(v(spread*Math.cos(az),h*(-.036+.153*rng()),spread*Math.sin(az)))
        bough(next,tip,h*(.006-.005*t),.092*light)
        const sun=light*(.295+.53*t-.21*Math.cos(az)+.22*Math.sin(az))
        spray(tip,w*(.161-.08*t*t),h*(.109+.036*rng()),density,sun,tint)
      }
    }
  }

  function finish(scene,{shadow=true,clip=.21}={}){
    const wood=new T.InstancedMesh(new T.CylinderGeometry(.72,1,1,7,1,true),
      new T.MeshLambertMaterial({map:texture('bark.webp')}),stems.length)
    const color=new T.Color()
    stems.forEach(([matrix,light],i)=>{
      wood.setMatrixAt(i,matrix)
      wood.setColorAt(i,color.setRGB(light,light,light))
    })
    wood.castShadow=wood.receiveShadow=shadow
    const leaf=new T.MeshBasicMaterial({map:texture('oak.webp',true,false),
      side:T.DoubleSide,alphaTest:clip})
    if(scene.userData.chipExposure)leaf.onBeforeCompile=shader=>{
      shader.uniforms.chipExposure=scene.userData.chipExposure
      shader.vertexShader='uniform float chipExposure;\n'+shader.vertexShader.replace(
        '#include <color_vertex>', '#include <color_vertex>\n vColor.rgb*=.59+.41*chipExposure;')
    }
    const crown=new T.InstancedMesh(new T.PlaneGeometry(1,1),leaf,tips.length)
    tips.forEach(([matrix,color],i)=>{
      crown.setMatrixAt(i,matrix)
      crown.setColorAt(i,color)
    })
    crown.castShadow=shadow
    scene.add(wood,crown)
    return {wood,crown}
  }
  return {oak,forkedOak,sycamore,pine,spray,bough,finish}
}
