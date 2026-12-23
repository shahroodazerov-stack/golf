import * as T from 'three'

// The sun as seen from anywhere on the hole. Every tree is drawn once from
// the direction of the light into a depth map that covers the whole hole.
// The penumbra widens with the distance to whatever is in the way, as it
// does under a disc half a degree across.
export const canopyUniforms={
  canopyMap:{value:null},canopyMatrix:{value:new T.Matrix4()},canopyFit:{value:new T.Vector4()}
}

export const canopyShade=/* glsl */`
  uniform highp sampler2D canopyMap;
  uniform mat4 canopyMatrix;
  uniform vec4 canopyFit;
  float canopySun(vec3 world,float turn){
    if(canopyFit.z<=0.)return 1.;
    vec3 at=(canopyMatrix*vec4(world,1.)).xyz*.5+.5;
    if(any(lessThan(at,vec3(.001)))||any(greaterThan(at,vec3(.999))))return 1.;
    float bias=.35/canopyFit.z,gap=0.,hits=0.;
    for(int i=0;i<6;i++){
      float r=.56*sqrt((float(i)+.5)/6.),a=float(i)*2.39996323+turn;
      float d=textureLod(canopyMap,at.xy+vec2(cos(a),sin(a))*r*canopyFit.xy,0.).r;
      if(d<at.z-bias){gap+=at.z-d;hits+=1.;}
    }
    if(hits<.5)return 1.;
    float blur=max(canopyFit.w,gap/hits*canopyFit.z*.00465),open=0.;
    for(int i=0;i<CANOPY_TAPS;i++){
      float r=blur*sqrt((float(i)+.5)/float(CANOPY_TAPS)),a=float(i)*2.39996323+turn;
      float d=textureLod(canopyMap,at.xy+vec2(cos(a),sin(a))*r*canopyFit.xy,0.).r;
      open+=step(at.z-bias,d);
    }
    return open/float(CANOPY_TAPS);
  }
  // The same light without noise, for smooth things like skin and cloth where
  // turning the samples from pixel to pixel would print a pattern of dots.
  // Every tap blends four comparisons, so it varies steadily across a texel.
  float canopyTap(vec2 uv,float z){
    vec2 p=uv*vec2(textureSize(canopyMap,0))-.5,f=fract(p);
    ivec2 i=ivec2(floor(p));
    f=f*f*(3.-2.*f);
    vec4 d=vec4(texelFetch(canopyMap,i,0).r,texelFetch(canopyMap,i+ivec2(1,0),0).r,
      texelFetch(canopyMap,i+ivec2(0,1),0).r,texelFetch(canopyMap,i+1,0).r);
    d=step(vec4(z),d);
    return mix(mix(d.x,d.y,f.x),mix(d.z,d.w,f.x),f.y);
  }
  float canopySmooth(vec3 world){
    if(canopyFit.z<=0.)return 1.;
    vec3 at=(canopyMatrix*vec4(world,1.)).xyz*.5+.5;
    if(any(lessThan(at,vec3(.001)))||any(greaterThan(at,vec3(.999))))return 1.;
    float bias=.35/canopyFit.z,gap=0.,hits=.001;
    for(int i=0;i<6;i++){
      float r=.56*sqrt((float(i)+.5)/6.),a=float(i)*2.39996323;
      float d=textureLod(canopyMap,at.xy+vec2(cos(a),sin(a))*r*canopyFit.xy,0.).r;
      float hit=smoothstep(bias,3.*bias,at.z-d);
      gap+=hit*(at.z-d);hits+=hit;
    }
    float blur=max(canopyFit.w*1.6,gap/hits*canopyFit.z*.00465),open=0.;
    for(int i=0;i<9;i++){
      float r=blur*sqrt((float(i)+.5)/9.),a=float(i)*2.39996323;
      open+=canopyTap(at.xy+vec2(cos(a),sin(a))*r*canopyFit.xy,at.z-bias);
    }
    return open/9.;
  }
`

const right=new T.Vector3(),up=new T.Vector3(),corner=new T.Vector3()

// Everything built stands in the same map as the trees, so that a house at the
// far end throws its shadow as well. Walls are moved half a metre down the
// light. The map is too coarse to tell a lit wall from its own shadow.
export function structureCaster(scene){
  const toSun={value:new T.Vector3()},stage=new T.Scene()
  const material=new T.ShaderMaterial({uniforms:{toSun},side:T.DoubleSide,colorWrite:false,
    vertexShader:'uniform vec3 toSun;void main(){vec4 p=modelMatrix*vec4(position,1.);p.xyz-=.5*toSun;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:'void main(){gl_FragColor=vec4(1.);}'})
  scene.updateMatrixWorld(true)
  scene.traverse(object=>{
    if(!object.isMesh||object.isInstancedMesh||!object.visible)return
    if(!/^built-/.test(object.material.customProgramCacheKey?.()??''))return
    const caster=new T.Mesh(object.geometry,material)
    caster.matrixAutoUpdate=false
    caster.matrix.copy(object.matrixWorld)
    caster.frustumCulled=false
    stage.add(caster)
  })
  stage.matrixWorldAutoUpdate=false
  stage.updateMatrixWorld(true)
  return {count:stage.children.length,cast(renderer,camera,direction){
    toSun.value.copy(direction)
    renderer.autoClear=false
    renderer.render(stage,camera)
    renderer.autoClear=true
  },dispose:()=>material.dispose()}
}

// Every spectator as a flat outline that faces the sun, in metres for somebody
// of 1.83 m. The map has room for a head, a trunk and two legs, no more. The
// outline stands in the middle of the body, so nobody shades their own chest.
const outline=[[[-.075,1.6],[.075,1.6],[.1,1.7],[.06,1.83],[-.06,1.83],[-.1,1.7]],
  [[-.2,.86],[.2,.86],[.27,1.12],[.225,1.47],[.06,1.61],[-.06,1.61],[-.225,1.47],[-.27,1.12]],
  [[-.19,0],[-.07,0],[-.015,.87],[-.2,.87]],[[.07,0],[.19,0],[.2,.87],[.015,.87]]]
export function crowdCaster(scene){
  const list=[],at=new T.Vector3()
  scene.updateMatrixWorld(true)
  scene.traverse(object=>{
    const {crowd}=object.userData
    for(const p of crowd??[]){
      at.set(p.x,p.y-p.drop,p.z).applyMatrix4(object.matrixWorld)
      list.push(at.x,at.y,at.z,p.tall/1.83)
    }
  })
  const corners=[]
  for(const part of outline)for(let i=2;i<part.length;i++)for(const [x,y] of [part[0],part[i-1],part[i]])corners.push(x,y,0)
  const geometry=new T.InstancedBufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(corners,3))
  geometry.setAttribute('person',new T.InstancedBufferAttribute(new Float32Array(list),4))
  geometry.instanceCount=list.length/4
  const toSun={value:new T.Vector3()},stage=new T.Scene()
  const material=new T.ShaderMaterial({uniforms:{toSun},side:T.DoubleSide,colorWrite:false,
    vertexShader:`uniform vec3 toSun;attribute vec4 person;
      void main(){
        vec2 across=normalize(vec2(toSun.z,-toSun.x));
        vec3 p=person.xyz+person.w*vec3(across.x*position.x,position.y,across.y*position.x);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:'void main(){gl_FragColor=vec4(1.);}'})
  const crowd=new T.Mesh(geometry,material)
  crowd.frustumCulled=false
  stage.add(crowd)
  return {count:geometry.instanceCount,cast(renderer,camera,direction){
    if(!geometry.instanceCount)return
    toSun.value.copy(direction)
    renderer.autoClear=false
    renderer.render(stage,camera)
    renderer.autoClear=true
  },dispose(){
    geometry.dispose()
    material.dispose()
  }}
}

export class CanopyMap{
  constructor(course,detail=1){
    this.detail=detail
    this.direction=new T.Vector3()
    this.lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
    const reach=Math.max(105,Math.abs(course.turn)+92)
    this.box=new T.Box3(
      new T.Vector3(Math.min(course.turn,0)-reach*.92,-14,-course.length-72),
      new T.Vector3(Math.max(course.turn,0)+reach*.92,38,48)
    )
  }

  // Returns true when the map changed.
  update(renderer,casters,direction){
    if(this.target&&direction.angleTo(this.direction)<.0045)return false
    this.direction.copy(direction)
    right.set(direction.z,0,-direction.x).normalize()
    up.crossVectors(direction,right)
    const low=new T.Vector3(1e9,1e9,1e9),high=low.clone().negate()
    for(let i=0;i<8;i++){
      corner.set(i&1?this.box.max.x:this.box.min.x,i&2?this.box.max.y:this.box.min.y,i&4?this.box.max.z:this.box.min.z)
      const at=[corner.dot(right),corner.dot(up),corner.dot(direction)]
      low.set(Math.min(low.x,at[0]),Math.min(low.y,at[1]),Math.min(low.z,at[2]))
      high.set(Math.max(high.x,at[0]),Math.max(high.y,at[1]),Math.max(high.z,at[2]))
    }
    const width=high.x-low.x,height=high.y-low.y
    const long=Math.round(4096*this.detail),short=Math.round(2048*this.detail)
    const [w,h]=width>=height?[long,short]:[short,long]
    if(this.target?.width!==w||this.target?.height!==h){
      this.target?.depthTexture.dispose()
      this.target?.dispose()
      const depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType)
      depthTexture.minFilter=depthTexture.magFilter=T.NearestFilter
      this.target=new T.WebGLRenderTarget(w,h,{type:T.UnsignedByteType,format:T.RedFormat,depthTexture})
    }
    const camera=this.lens,range=high.z-low.z+80
    Object.assign(camera,{left:-width/2,right:width/2,top:height/2,bottom:-height/2,near:0,far:range})
    camera.position.set(0,0,0).addScaledVector(right,(low.x+high.x)/2).addScaledVector(up,(low.y+high.y)/2)
      .addScaledVector(direction,high.z+40)
    camera.matrixAutoUpdate=false
    camera.matrix.makeBasis(right,up,direction).setPosition(camera.position)
    camera.matrixWorld.copy(camera.matrix)
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
    camera.updateProjectionMatrix()
    camera.matrixWorldAutoUpdate=false

    const shadows=renderer.shadowMap.autoUpdate,output=renderer.getRenderTarget()
    renderer.shadowMap.autoUpdate=false
    renderer.setRenderTarget(this.target)
    renderer.clear()
    for(const caster of casters)caster(renderer,camera,direction)
    renderer.setRenderTarget(output)
    renderer.shadowMap.autoUpdate=shadows

    this.matrix=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    // Texture space per metre, depth of the box, and the finest blur.
    this.fit=new T.Vector4(1/width,1/height,range,.62*Math.max(width/w,height/h))
    return true
  }

  // Point the shared lookup at this scene.
  apply(){
    canopyUniforms.canopyMap.value=this.target.depthTexture
    canopyUniforms.canopyMatrix.value.copy(this.matrix)
    canopyUniforms.canopyFit.value.copy(this.fit)
  }

  dispose(){
    this.target?.depthTexture.dispose()
    this.target?.dispose()
    this.target=null
    canopyUniforms.canopyFit.value.z=0
  }
}

// Turf ends in a lip above the sand, in metres. It is cut with a blade and
// far too narrow for the grid, so the grid leaves it out.
export const LIP=.085

// Sunlight on the ground, seen from above. Baking it leaves a single filtered
// lookup for the turf and the blades standing in it. The ground shades itself
// too: a point is followed towards the sun across a map of heights. Under a
// low sun most of a bunker lies in the shade of its own bank.
export class GroundLight{
  constructor(size,offset,painted,detail=1){
    this.size=size
    this.offset=offset
    this.uniforms={...canopyUniforms,painted:{value:painted},paintSize:{value:size},paintOffset:{value:offset}}
    const w=Math.min(2048,Math.round(size.x/.19*detail)),h=Math.min(4096,Math.round(size.y/.21*detail))
    this.target=new T.WebGLRenderTarget(w,h,{
      depthBuffer:true,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,anisotropy:8
    })
    this.lens=new T.OrthographicCamera(-size.x/2,size.x/2,size.y/2,-size.y/2,0,400)
    this.lens.position.set(offset.x+size.x/2,200,offset.y+size.y/2)
    this.lens.up.set(0,0,-1)
    this.lens.lookAt(this.lens.position.x,0,this.lens.position.z)
    this.relief=new T.ShaderMaterial({
      side:T.DoubleSide,
      vertexShader:`attribute vec4 zones;varying float high;
        void main(){
          vec4 at=modelMatrix*vec4(position,1.);
          high=at.y+${LIP}*smoothstep(-.12,.12,zones.z);
          gl_Position=projectionMatrix*viewMatrix*at;
        }`,
      fragmentShader:'varying float high;void main(){gl_FragColor=vec4(high,0.,0.,1.);}'
    })
    this.uniforms.heights={value:null}
    this.uniforms.toSun={value:new T.Vector3(0,1,0)}
    this.material=new T.ShaderMaterial({
      uniforms:this.uniforms,side:T.DoubleSide,defines:{CANOPY_TAPS:18},
      vertexShader:'varying vec3 at;void main(){at=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}',
      fragmentShader:/* glsl */`
        varying vec3 at;
        uniform sampler2D painted;
        uniform vec2 paintSize,paintOffset;
        uniform highp sampler2D heights;
        uniform vec3 toSun;
        ${canopyShade}
        float reliefSun(vec2 uv){
          float flat1=max(1e-3,length(toSun.xz)),rise=toSun.y/flat1;
          vec2 along=toSun.xz/flat1/paintSize;
          along.y=-along.y;
          float own=texture2D(heights,uv).r+.012,open=1.,s=.24;
          for(int i=0;i<24;i++){
            float block=texture2D(heights,uv+along*s).r;
            // The disc of the sun is half a degree across.
            open=min(open,.5+(own+rise*s-block)/(.03+.011*s));
            s*=1.24;
          }
          return smoothstep(0.,1.,open);
        }
        void main(){
          vec2 uv=(at.xz-paintOffset)/paintSize;
          float turn=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*6.2831853;
          float crowd=texture2D(painted,vec2(uv.x,1.-uv.y)).r;
          float sun=canopySun(at+vec3(0.,.03,0.),turn);
          gl_FragColor=vec4(sun*crowd*reliefSun(vec2(uv.x,1.-uv.y)),crowd,0.,1.);
        }`
    })
  }

  bake(renderer,ground,direction){
    this.uniforms.toSun.value.copy(direction)
    const shadows=renderer.shadowMap.autoUpdate,output=renderer.getRenderTarget(),material=ground.material
    renderer.shadowMap.autoUpdate=false
    // Half floats would round a height to the nearest inch.
    const type=renderer.extensions.has('OES_texture_float_linear')&&renderer.extensions.has('EXT_color_buffer_float')?T.FloatType:T.HalfFloatType
    const heights=new T.WebGLRenderTarget(this.target.width,this.target.height,{type,format:T.RedFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
    renderer.setRenderTarget(heights)
    renderer.setClearColor(0,1)
    renderer.clear()
    ground.material=this.relief
    renderer.render(ground,this.lens)
    this.uniforms.heights.value=heights.texture
    ground.material=this.material
    renderer.setRenderTarget(this.target)
    renderer.setClearColor(0xffffff,1)
    renderer.clear()
    renderer.render(ground,this.lens)
    renderer.setClearColor(0,1)
    renderer.setRenderTarget(output)
    ground.material=material
    renderer.shadowMap.autoUpdate=shadows
    this.uniforms.heights.value=null
    heights.dispose()
  }

  dispose(){
    this.target.dispose()
    this.relief.dispose()
    this.material.dispose()
  }
}

// Let every lit material in a scene see the tree map. The lights of a shader
// library material are compiled in, so the test goes in front of them.
let patched=false
// Multisampling shades a pixel at its middle even where the triangle covers
// only a corner of it. On a limb seen edge-on the values there are guesses
// from far around the back, which dots every outline with dark and bright
// pixels. Centroid inputs are taken from a point inside the triangle.
export function insideTriangles(shader){
  shader.vertexShader='#undef varying\n#define varying centroid out\n'+shader.vertexShader
  shader.fragmentShader='#undef varying\n#define varying centroid in\n'+shader.fragmentShader
}
export function underCanopy(scene){
  if(!patched){
    patched=true
    T.ShaderChunk.lights_fragment_begin=T.ShaderChunk.lights_fragment_begin.replace(
      'IncidentLight directLight;',`IncidentLight directLight;
      #ifdef UNDER_CANOPY
        vec3 canopyWorld=cameraPosition-vViewPosition*mat3(viewMatrix);
        float canopyOpen=canopySmooth(canopyWorld);
      #endif`).replace(/getDirectionalLightInfo\( directionalLight, directLight \);/,`$&
        #ifdef UNDER_CANOPY
          directLight.color*=canopyOpen;
        #endif`)
    // A chrome shaft mirrors the sun a hundred times brighter than white
    // paint. One sample of that fills a whole pixel, so stop just above
    // display white. A limb that turns away within a pixel has a rim of light
    // too thin to be hit by every sample. It prints as a row of dots, so
    // keep it near the tone of the surface.
    T.ShaderChunk.opaque_fragment=`
      #ifdef UNDER_CANOPY
        float brightest=3.6;
        #if defined( STANDARD ) && ! defined( FLAT_SHADED )
          vec3 limb=normalize(vNormal);
          float turning=length(fwidth(limb)),edgeOn=abs(dot(limb,normalize(vViewPosition)));
          brightest=mix(brightest,.36,smoothstep(.05,.24,turning)*(1.-smoothstep(.16,.52,edgeOn)));
        #endif
        outgoingLight*=min(1.,brightest/max(max(outgoingLight.r,outgoingLight.g),max(outgoingLight.b,1e-4)));
      #endif
      `+T.ShaderChunk.opaque_fragment
    // Front and back of a limb meet along its outline. There a sample of the
    // back can win, and turned to face the lens it takes the light of the
    // opposite side. Only surfaces truly seen from behind are turned.
    T.ShaderChunk.normal_fragment_begin=T.ShaderChunk.normal_fragment_begin.replace(
      'float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;',`$&
      #if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
        if(!gl_FrontFacing&&dot(normalize(vNormal),normalize(vViewPosition))>-.3)faceDirection=1.;
      #endif`)
  }
  const seen=new Set()
  scene.traverse(object=>{
    for(const material of [object.material].flat()){
      if(!material||seen.has(material)||material.userData.canopy===false)continue
      seen.add(material)
      if(!(material.isMeshStandardMaterial||material.isMeshLambertMaterial||material.isMeshPhongMaterial))continue
      if(material.userData.canopy)continue
      material.userData.canopy=true
      const compile=material.onBeforeCompile
      const key=Object.hasOwn(material,'customProgramCacheKey')?material.customProgramCacheKey:()=>compile.toString()
      material.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer)
        Object.assign(shader.uniforms,canopyUniforms)
        shader.fragmentShader='#define UNDER_CANOPY\n#define CANOPY_TAPS 6\n'+shader.fragmentShader.replace('#include <common>','#include <common>\n'+canopyShade)
        insideTriangles(shader)
      }
      material.customProgramCacheKey=function(){return key.call(this)+'|canopy'}
      material.needsUpdate=true
    }
  })
}
