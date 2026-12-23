import * as T from 'three'
import { random } from '../game/course.js'
import { RADIUS, smooth } from '../game/physics.js'
import { divots, turfLight, underfoot } from './ground.js'
import { SCARS } from './debris.js'
import { insideTriangles } from './shade.js'

// Single blades of grass around the lens. The ground is drawn once from
// above into a small map (height, blade length, colour, sunlight) and three
// rings of patches read it back, so every blade stands on the surface the
// ball rolls over, in the colour and at the cut of the turf beneath it.
const SPAN=76,TEXELS=1024
const rings=[
  // patch size, patches across, blades per patch, joints, reach, width
  {size:.46,across:16,blades:1050,joints:2,reach:3.4,width:1},
  {size:1.25,across:18,blades:1300,joints:2,reach:10.4,width:1.6},
  {size:3.6,across:18,blades:1150,joints:1,reach:32,width:3.1},
  // The lens stands well back from the player. Where the shoes and the ball
  // rest the turf is planted as thick as it grows.
  {size:.55,across:14,blades:2700,joints:1,reach:3.4,width:1.05,close:true}
]
export const fieldTiers={low:0,medium:.45,high:1,ultra:1.6}

export function patch(blades,joints,seed){
  const rand=random(seed),rows=joints+1
  const points=joints*2+1
  const root=new Float32Array(blades*points*2),dice=new Float32Array(blades*points*4),blade=new Float32Array(blades*points*2)
  const index=[]
  for(let i=0;i<blades;i++){
    const x=rand(),z=rand(),d=[rand(),rand(),rand(),rand()]
    for(let k=0;k<points;k++){
      const v=i*points+k,row=Math.floor(k/2),tip=k===points-1
      root.set([x,z],v*2)
      dice.set(d,v*4)
      blade.set([tip?0:k%2?1:-1,row/(rows-1)],v*2)
      if(k>=2&&!tip&&k%2===1)index.push(v-3,v-2,v,v-3,v,v-1)
      if(tip)index.push(v-2,v-1,v)
    }
  }
  const geometry=new T.InstancedBufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(blades*points*3),3))
  geometry.setAttribute('normal',new T.BufferAttribute(new Float32Array(blades*points*3).fill(.577),3))
  geometry.setAttribute('root',new T.BufferAttribute(root,2))
  geometry.setAttribute('dice',new T.BufferAttribute(dice,4))
  geometry.setAttribute('blade',new T.BufferAttribute(blade,2))
  geometry.setIndex(blades*points>65535?new T.Uint32BufferAttribute(index,1):new T.Uint16BufferAttribute(index,1))
  geometry.userData={perBlade:joints===1?3:9}
  return geometry
}

const mapHead=/* glsl */`
  layout(location=1) out highp vec4 fieldForm;
`

const vertexHead=/* glsl */`
  attribute vec4 cell;
  attribute vec2 root;
  attribute vec4 dice;
  attribute vec2 blade;
  uniform highp sampler2D fieldTone,fieldForm;
  uniform vec4 fieldFit;
  uniform vec3 ring;
  uniform vec4 thicket;
  ${underfoot}
  ${divots}
  uniform float clock,pixel;
  uniform vec3 ball;
  uniform vec2 breeze;
  uniform vec4 scars[${SCARS}];
  varying vec3 vTone;
  varying vec4 vLeaf;
  varying vec3 vAt;
  varying vec3 vLean;
  vec4 form(vec2 uv){
    vec2 p=uv*fieldFit.w-.5;
    ivec2 a=ivec2(floor(p));
    vec2 f=p-vec2(a);
    vec4 nw=texelFetch(fieldForm,a,0),ne=texelFetch(fieldForm,a+ivec2(1,0),0);
    vec4 sw=texelFetch(fieldForm,a+ivec2(0,1),0),se=texelFetch(fieldForm,a+ivec2(1,1),0);
    vec4 here=mix(mix(nw,ne,f.x),mix(sw,se,f.x),f.y);
    // Turf ends at a lip. Without this the last leaves shrink to crumbs.
    float full=max(max(nw.y,ne.y),max(sw.y,se.y));
    if(min(min(nw.y,ne.y),min(sw.y,se.y))<.002)here.y=here.y<.5*full?0.:full;
    return here;
  }
`
const vertexBody=/* glsl */`
  vec2 spot=root-.5;
  spot=cell.w<.5?spot:cell.w<1.5?vec2(-spot.y,spot.x):cell.w<2.5?-spot:vec2(spot.y,-spot.x);
  spot=(spot+.5)*cell.z+cell.xy;
  vec2 fieldUv=vec2((spot.x-fieldFit.x)*fieldFit.z,1.-(spot.y-fieldFit.y)*fieldFit.z);
  vec3 stand=vec3(spot.x,0.,spot.y);
  float t=blade.y,tall=0.,range=distance(cameraPosition.xz,spot);
  vec3 leafNormal=vec3(0.,1.,0.),transformed=vec3(0.,-1e4,0.);
  vTone=vec3(0.);vLeaf=vec4(0.);vLean=vec3(0.);
  if(all(greaterThan(fieldUv,vec2(.004)))&&all(lessThan(fieldUv,vec2(.996)))){
    vec4 shape=form(fieldUv);
    vec4 tone=texture2D(fieldTone,fieldUv);
    stand.y=shape.x;
    float uneven=.52+.78*dice.x*dice.x+.2*dice.y;
    tall=shape.y*uneven;
    // Longer stalks carry a few seed heads above the rest.
    tall*=1.+.55*step(.93,dice.z)*smoothstep(.03,.08,shape.y);
    if(ring.z>.5){
      // Thin out from the feet, so that the thick turf has no edge.
      float lot=fract(dice.w*13.7+dice.z*3.1),end=ring.x*mix(.32,1.,lot);
      tall*=1.-smoothstep(end*.86,end,distance(spot,thicket.xy));
      // On the greens the scan is finer than a blade. Long grass needs fewer.
      tall*=step(.0062,shape.y)*step(fract(lot*7.7),mix(1.,.2,smoothstep(.016,.05,shape.y)));
    }else tall*=1.-smoothstep(ring.x*.74,ring.x,range+ring.x*.12*(dice.w-.5));
    // Shoes press the leaves flat and push the ones around them outwards.
    vec3 shoe=underfoot(spot);
    tall*=smoothstep(-.012,.002,shoe.x);
    // Give way to the ball, then lean back over it.
    float aside=distance(spot,ball.xz);
    tall*=mix(1.,smoothstep(.012,.062,aside),step(abs(stand.y-ball.y),.09));
    // Nothing stands in a divot or under a pitch mark.
    for(int i=0;i<${SCARS};i++){
      vec4 s=scars[i];
      vec2 d=spot-s.xy;
      if(s.w<0.)tall*=smoothstep(.6,1.2,length(d)/-s.w);
      else if(s.w>0.){
        vec2 along=vec2(sin(s.z),-cos(s.z));
        float u=dot(d,along)/s.w;
        tall*=1.-step(-.05,u)*step(u,1.04)*(1.-smoothstep(.019,.03,abs(dot(d,vec2(-along.y,along.x)))));
      }
    }
    // Nor in the divots of the field, though some are half grown over.
    if(shape.y>.0078&&shape.y<.02&&tall>.0013){
      vec4 d=divotAt(spot,vec2(.004,0.),vec2(0.,.004));
      tall*=1.-d.x*step(d.y*.8-.1,dice.w);
    }
    if(tall>.0013){
      vLeaf.z=smoothstep(.012,.05,shape.y);
      float a=dice.y*6.2831853,wide=mix(.00105,.0023,smoothstep(.004,.06,shape.y))*(.6+.8*dice.z);
      wide=max(wide*ring.y,range*pixel*.72)*step(shape.y*.02,tall);
      if(ring.z>.5)wide*=thicket.w;
      vec2 face=vec2(cos(a),sin(a));
      // Long grass grows in tufts: neighbours lean the same way and part from
      // the next tuft.
      vec2 tuft=vec2(sin(spot.x*43.+2.3*sin(spot.y*29.)+1.7),sin(spot.y*47.+2.1*sin(spot.x*31.+.6)))+
        .6*vec2(sin(spot.y*17.+1.9*sin(spot.x*11.)),sin(spot.x*19.+1.7*sin(spot.y*13.)));
      vec2 tip=vec2(cos(dice.w*6.2831853),sin(dice.w*6.2831853))*(.22+.5*dice.x)*mix(1.,.72,vLeaf.z)+tuft*.34*vLeaf.z+shape.zw*.55+shoe.yz*.8*(1.-smoothstep(0.,.03,shoe.x));
      float gust=.5+.5*sin(clock*1.3+dot(spot,normalize(breeze+1e-4))*-.55+dice.w*.8);
      float stir=smoothstep(.025,.12,shape.y);
      tip+=breeze*(.25+.75*gust)*stir*(.075+.03*sin(clock*7.+dice.z*40.));
      float bend=length(tip);
      transformed=stand+vec3(tip.x,0.,tip.y)*tall*t*t+vec3(0.,tall*t*(1.-.26*bend*t),0.);
      transformed.xz+=vec2(-face.y,face.x)*blade.x*wide*(1.-.72*t*t);
      transformed.y-=.0012;
      vec3 flat1=vec3(face.x,0.,face.y);
      float towards=dot(flat1,cameraPosition-transformed)<0.?-1.:1.;
      // A leaf is folded along its middle, so that its halves differ.
      leafNormal=normalize(vec3(0.,1.05,0.)+flat1*towards*.72+vec3(tip.x,0.,tip.y)*.5*t+vec3(-face.y,0.,face.x)*blade.x*.42);
      vec3 old=vec3(.155,.129,.069)*(.5+dot(tone.rgb,vec3(3.2)));
      vTone=mix(tone.rgb*vec3(1.+.32*(dice.z-.5),1.+.1*(dice.x-.5),1.-.3*(dice.z-.5)),old,step(.9,dice.w)*mix(.2,.62,smoothstep(.01,.03,shape.y)));
      vLean=vec3(shape.zw,1.-.8*exp(-max(0.,shoe.x)/.035)*(1.-.35*t));
      vLeaf=vec4(t,tone.a,smoothstep(.003,.05,shape.y),dice.z);
      if(ring.z>.5){
        // Single leaves catch the light where the eye can part them. Make up
        // for the shade that they throw on the thatch.
        float parted=smoothstep(1.6,4.,tall/(range*pixel));
        vLeaf.z=max(vLeaf.z,.42*parted);
        vTone*=mix(vec3(1.03,1.03,1.08),vec3(1.16,1.17,1.36)*(1.+.34*(dice.x+dice.w-1.)),parted);
      }
    }
  }
  vAt=transformed;
`

export class GrassField{
  constructor(renderer,tier='high'){
    this.density=fieldTiers[tier]??1
    if(!this.density)return
    this.renderer=renderer
    this.target=new T.WebGLRenderTarget(TEXELS,TEXELS,{
      count:2,type:T.HalfFloatType,depthBuffer:true,minFilter:T.LinearFilter,magFilter:T.LinearFilter
    })
    this.target.textures[1].type=T.FloatType
    this.target.textures[1].minFilter=this.target.textures[1].magFilter=T.NearestFilter
    this.lens=new T.OrthographicCamera(-SPAN/2,SPAN/2,SPAN/2,-SPAN/2,0,500)
    this.lens.up.set(0,0,-1)
    this.center=new T.Vector2(1e9,0)
    this.uniforms={
      fieldTone:{value:this.target.textures[0]},fieldForm:{value:this.target.textures[1]},fieldFit:{value:new T.Vector4()},
      clock:{value:0},pixel:{value:.001},ball:{value:new T.Vector3()},ballSize:{value:RADIUS},breeze:{value:new T.Vector2(.3,.2)},
      lightDir:{value:new T.Vector3()},scars:{value:Array.from({length:SCARS},()=>new T.Vector4(0,0,0,0))},
      turf:{value:null},cup:{value:new T.Vector3()},wear:{value:new T.Vector4()},
      soles:{value:[]},thicket:{value:new T.Vector4(0,0,1,0)}
    }
    this.frustum=new T.Frustum()
    this.projection=new T.Matrix4()
    this.sphere=new T.Sphere()
    this.group=new T.Group()
    this.group.name='grass'
    this.rings=rings.map((spec,i)=>this.ring(spec,i))
  }

  ring(spec,i){
    const thick=Math.min(1,this.density),blades=Math.round(spec.blades*Math.max(1,this.density))
    const geometry=patch(blades,spec.joints,8117+i*977)
    const drawn=Math.round(blades*thick)
    geometry.setDrawRange(0,drawn*geometry.userData.perBlade)
    const cells=new T.InstancedBufferAttribute(new Float32Array(spec.across**2*4),4).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('cell',cells)
    geometry.instanceCount=0
    const material=new T.MeshLambertMaterial({side:T.DoubleSide})
    material.userData.canopy=false
    material.customProgramCacheKey=()=>'grass'
    const own={ring:{value:new T.Vector3(spec.reach,spec.width/Math.sqrt(thick),Number(!!spec.close))}}
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.uniforms,own)
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+vertexHead)
        .replace('#include <beginnormal_vertex>',vertexBody+'vec3 objectNormal=leafNormal;')
        .replace('#include <begin_vertex>','')
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 vTone;
        varying vec4 vLeaf;
        varying vec3 vAt;
        varying vec3 vLean;
        uniform vec3 lightDir,ball;
        uniform float ballSize;
        ${turfLight}`)
        .replace('#include <map_fragment>','diffuseColor.rgb=vTone*mix(1.,mix(.5,1.5,vLeaf.x),vLeaf.z*.85+.15);')
        .replace('#include <normal_fragment_begin>','float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
        .replace('#include <lights_fragment_end>',`
          #include <lights_fragment_end>
          vec3 toEye=normalize(cameraPosition-vAt);
          vec3 beam=directLight.color*vLeaf.y;
          // The ball lies among the leaves and shades those behind it.
          vec3 gap=ball-vAt;
          float travel=dot(gap,lightDir),blur=.0026+.011*travel;
          if(travel>0.&&travel<.6)beam*=smoothstep(ballSize-blur,ballSize+blur,length(gap-lightDir*travel));
          vec3 leafUp=normalize(normal*mat3(viewMatrix));
          // A leaf is thin. The side away from the sun shows the light that
          // comes through, yellower than what the other side sends back.
          vec2 sunward=normalize(lightDir.xz);
          float turned=min(0.,dot(leafUp.xz,sunward));
          leafUp.xz-=2.*turned*sunward;
          diffuseColor.rgb*=mix(vec3(1.),vec3(1.12,1.04,.6),smoothstep(0.,.3,-turned));
          // A mown sward lights as one surface. Taller leaves turn on their own.
          vec3 n=normalize(mix(vec3(0.,1.,0.),leafUp,.2+.8*vLeaf.z));
          vec3 sward=turfRadiance(diffuseColor.rgb,n,vec3(0.,1.,0.),toEye,lightDir,vLean.xy,1.);
          float through=pow(max(0.,-dot(toEye,lightDir)),3.);
          sward+=RECIPROCAL_PI*vLeaf.x*vLeaf.z*(diffuseColor.rgb*vec3(1.5,1.3,.42)*through*.45+
            vec3(.9,1.,.8)*pow(max(0.,dot(normalize(lightDir+toEye),leafUp)),34.)*.035);
          reflectedLight.directDiffuse=beam*sward*mix(1.,mix(.6,1.,vLeaf.x),vLeaf.z);
          reflectedLight.indirectDiffuse*=vLean.z*mix(1.,mix(.5,1.05,vLeaf.x),.25+.75*vLeaf.z);`)
      insideTriangles(shader)
    }
    const mesh=new T.Mesh(geometry,material)
    mesh.frustumCulled=false
    mesh.receiveShadow=true
    mesh.renderOrder=2
    this.group.add(mesh)
    return {spec,geometry,cells,mesh,own,blades,thick,levels:new Map()}
  }

  // Plant a share of the blades. The rest grow a little wider to cover.
  thin(share){
    for(const {spec,geometry,own,blades,thick} of this.rings??[]){
      geometry.setDrawRange(0,Math.round(blades*thick*share)*geometry.userData.perBlade)
      own.ring.value.y=spec.width/Math.sqrt(thick*share)
    }
  }

  // Draw the ground from above in terms of what grows on it.
  survey(ground,x,z){
    const {renderer,lens}=this,{mesh,state,code,name}=ground
    if(this.name!==name){
      this.name=name
      this.material?.dispose()
      this.material=new T.ShaderMaterial({
        uniforms:{...state},vertexShader:`attribute vec4 zones;attribute vec2 bank;attribute vec2 lane;
          varying vec4 vAreas;varying vec2 vShore;varying vec2 vLane;varying vec3 vTerrain;varying vec3 vRise;
          void main(){vAreas=zones;vShore=bank;vLane=lane;vTerrain=position;vRise=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:mapHead+`
          #define SURVEY
          varying vec4 vAreas;varying vec2 vShore;varying vec2 vLane;varying vec3 vTerrain;varying vec3 vRise;
          uniform sampler2D shade;
          uniform vec2 shadeSize,shadeOffset;
          ${code}
          void main(){
            Ground g=groundAt(vTerrain,normalize(vRise),vAreas,vShore,vLane);
            vec2 uv=(vTerrain.xz-shadeOffset)/shadeSize;
            gl_FragColor=vec4(mix(g.albedo,g.leaf.rgb,smoothstep(0.,.2,g.leaf.a)),texture2D(shade,vec2(uv.x,1.-uv.y)).r);
            fieldForm=vec4(vTerrain.y,g.tall*step(.4,g.grass)*step(.056,length(vTerrain.xz-cup.xz)),g.lean);
          }`
      })
    }
    this.center.set(x,z)
    lens.position.set(x,250,z)
    lens.lookAt(x,0,z)
    const output=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate,material=mesh.material
    renderer.shadowMap.autoUpdate=false
    mesh.material=this.material
    renderer.setRenderTarget(this.target)
    renderer.setClearColor(0,0)
    renderer.clear()
    renderer.render(mesh,lens)
    renderer.setClearColor(0,1)
    mesh.material=material
    renderer.setRenderTarget(output)
    renderer.shadowMap.autoUpdate=shadows
    this.uniforms.fieldFit.value.set(x-SPAN/2,z-SPAN/2,1/SPAN,TEXELS)
  }

  update(scene,camera,{height,time,ball,direction,wind,fresh}){
    const ground=scene.userData.ground
    if(!this.density||!ground)return
    if(this.group.parent!==scene)scene.add(this.group)
    // Seen from a crane or through a long lens blades are below a pixel.
    const surface=ground.course.height(camera.position.x,camera.position.z)
    const lift=camera.position.y-surface
    this.group.visible=lift<14&&lift>-2
    ground.state.fieldReach.value=this.group.visible?rings[2].reach:0
    if(!this.group.visible)return
    // Keep more of the map in front of the lens than behind it.
    const ahead=this.projection.copy(camera.matrixWorld).elements
    const fx=-ahead[8],fz=-ahead[10],flat=Math.hypot(fx,fz)||1
    const x=Math.round(camera.position.x+fx/flat*4),z=Math.round(camera.position.z+fz/flat*4)
    if(fresh||this.ground!==ground||Math.hypot(x-this.center.x,z-this.center.y)>3.4){
      if(this.ground!==ground)for(const ring of this.rings)ring.levels.clear()
      this.ground=ground
      this.survey(ground,x,z)
    }
    const u=this.uniforms
    u.clock.value=time
    u.pixel.value=2*Math.tan(camera.fov*Math.PI/360)/height
    u.ball.value.copy(ball)
    u.ballSize.value=ground.state.ballSize.value
    u.scars.value=ground.state.scars.value
    u.soles.value=ground.state.soles.value
    for(const key of ['turf','cup','wear'])u[key].value=ground.state[key].value
    // Plant thickly around the player's feet, if they are close enough for
    // a blade to matter, and otherwise around a ball at rest.
    const [left,right]=u.soles.value,feet=u.thicket.value,close=rings.at(-1)
    if(left.x<9e4&&right.x<9e4)feet.set((left.x+right.x)/2,(left.y+right.y)/2,close.reach,1)
    else if(left.x<9e4||right.x<9e4)feet.set(Math.min(left.x,right.x),left.x<right.x?left.y:right.y,close.reach,1)
    else feet.set(ball.x,ball.z,close.reach,Number(Math.abs(ball.y-ground.course.height(ball.x,ball.z))<.2))
    const sight=Math.hypot(feet.x-camera.position.x,feet.y-camera.position.z,lift)
    feet.w*=1-smooth(.0075,.0115,sight*u.pixel.value)
    ground.state.thicket.value.copy(feet)
    u.lightDir.value.copy(direction)
    if(wind)u.breeze.value.copy(wind)
    this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.projection)
    this.rings.forEach((ring,i)=>{
      const {size,across,reach,close}=ring.spec,inner=i&&!close?rings[i-1].reach*.62:0
      if(close&&feet.w<.01){ring.mesh.visible=false;return}
      const eye=close?{x:feet.x,z:feet.y}:camera.position
      const cx=Math.round(eye.x/size),cz=Math.round(eye.z/size)
      const array=ring.cells.array
      let count=0
      for(let a=-across/2;a<across/2;a++)for(let b=-across/2;b<across/2;b++){
        const px=(cx+a)*size,pz=(cz+b)*size
        const mx=px+size/2,mz=pz+size/2,range=Math.hypot(mx-eye.x,mz-eye.z)
        if(range-size*.71>reach||range+size*.71<inner)continue
        // The ground under a cell never changes. Ask for it once.
        const key=(cx+a)*8192+cz+b
        let level=ring.levels.get(key)
        if(level===undefined)ring.levels.set(key,level=ground.course.height(mx,mz))
        this.sphere.center.set(mx,level+.05,mz)
        this.sphere.radius=size*.78+.12
        if(!this.frustum.intersectsSphere(this.sphere))continue
        const turn=Math.abs(Math.imul(cx+a,73856093)^Math.imul(cz+b,19349663))%4
        array.set([px,pz,size,turn],count*4)
        count++
      }
      ring.geometry.instanceCount=count
      ring.mesh.visible=count>0
      ring.cells.needsUpdate=true
    })
  }

  detach(){
    this.group?.removeFromParent()
  }
}
