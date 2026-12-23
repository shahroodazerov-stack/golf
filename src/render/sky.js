import * as T from 'three'
import { texture } from './common.js'

// Captured skies. Each panorama holds the radiance of a real sky with its
// sun rolled to the middle column (see tools/offline/skies.py). Only the
// disc is drawn here, at the bearing the hole asks for. Elevation is the
// height of the sun in the photograph, in degrees.
const skies={
  clear:{elevation:18.33},puffs:{elevation:28.26},marine:{elevation:12.88},
  broken:{elevation:7.25},cirrus:{elevation:11.38},haze:{elevation:19.12}
}
// The round starts under a clear morning, meets the marine layer along the
// cliffs and closes with broken cloud over Carmel Bay.
const plan={
  1:'puffs',2:'clear',3:'puffs',4:'marine',5:'puffs',6:'marine',7:'marine',8:'broken',9:'broken',
  10:'marine',11:'cirrus',12:'cirrus',13:'broken',14:'cirrus',15:'clear',16:'marine',17:'marine',18:'broken'
}
export const skyFor=c=>plan[c.number]??'marine'

// Air at the coast. Extinction per metre for a visual range near 18 km,
// with a little Rayleigh scatter to cool the far hills.
export const AIR=Object.freeze([.00021,.00025,.00034])

export const sky={
  skyMap:{value:null},skySun:{value:new T.Vector3(0,.3,-1).normalize()},
  skyElevation:{value:.2},skyGain:{value:1}
}

export const skyLookup=/* glsl */`
  uniform sampler2D skyMap;
  uniform vec3 skySun;
  uniform float skyElevation;
  uniform float skyGain;
  // Slide the photographed sun to the elevation of the light. The horizon,
  // the zenith and the clouds away from the sun stay where they are.
  vec2 skyUV(vec3 d){
    float el=max(asin(clamp(d.y,-1.,1.)),.0035);
    float disc=asin(clamp(skySun.y,.03,.99));
    float e=el<disc?el*skyElevation/disc:
      skyElevation+(el-disc)*(1.5707963-skyElevation)/(1.5707963-disc);
    vec2 toward=normalize(skySun.xz);
    float az=atan(dot(d.xz,vec2(-toward.y,toward.x)),dot(d.xz,toward));
    e=mix(el,e,exp(-az*az*3.1));
    return vec2(.5+az*.15915494,1.-(1.5707963-e)/1.6689711);
  }
  vec3 skyDecode(vec3 e){return e/max(vec3(.015),1.-e);}
  vec3 skyRadiance(vec3 d,float lod){
    return skyGain*skyDecode(textureLod(skyMap,skyUV(d),lod).rgb);
  }
`

const domeShader=/* glsl */`
  varying vec3 ray;
  uniform vec3 discColor;
  ${skyLookup}
  // Four bilinear taps reconstruct a cubic B-spline. The clouds stay soft
  // under a long lens instead of breaking up into squares.
  vec3 cubicSky(vec2 uv){
    vec2 size=vec2(textureSize(skyMap,0));
    vec2 p=uv*size-.5,f=fract(p);
    p-=f;
    vec2 g=1.-f;
    vec2 w0=g*g*g/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w2=(4.-6.*g*g+3.*g*g*g)/6.,w3=f*f*f/6.;
    vec2 a=w0+w1,b=w2+w3;
    vec4 at=vec4(p-.5+w1/a,p+1.5+w3/b)/size.xyxy;
    return a.y*(a.x*textureLod(skyMap,at.xy,0.).rgb+b.x*textureLod(skyMap,at.zy,0.).rgb)+
      b.y*(a.x*textureLod(skyMap,at.xw,0.).rgb+b.x*textureLod(skyMap,at.zw,0.).rgb);
  }
  float puff(vec3 p){
    vec3 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    vec4 n=vec4(0.,57.,113.,170.)+dot(i,vec3(1.,57.,113.));
    vec4 a=fract(sin(n)*43758.5453),b=fract(sin(n+1.)*43758.5453);
    vec4 x=mix(a,b,f.x);
    return mix(mix(x.x,x.y,f.y),mix(x.z,x.w,f.y),f.z)-.5;
  }
  void main(){
    vec3 d=normalize(ray);
    // Below the grain of the photograph the edge of a cloud keeps curling.
    vec2 curl=vec2(puff(d*410.)+.55*puff(d*930.),puff(d*410.+37.)+.55*puff(d*930.+19.));
    // Clouds low over the sea are seen from the side, as flat bands.
    curl.y*=min(1.,.05+3.4*max(0.,d.y));
    vec3 col=skyGain*skyDecode(cubicSky(skyUV(d)+curl*vec2(.00052,.0019)));
    // The disc is a quarter of a degree in radius, darker at the limb.
    float r=acos(clamp(dot(d,skySun),-1.,1.))/.00465;
    float edge=1.-smoothstep(.86,1.14,r);
    col+=discColor*edge*(.55+.45*sqrt(max(0.,1.-min(1.,r*r))));
    gl_FragColor=vec4(col,1.);
  }`

let environment=null
// A panorama of the sky above sunlit grass, in the frame of the sun. The
// scene turns the filtered result, so a new bearing costs nothing.
class Environment{
  constructor(){
    this.cache=new Map()
    this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
    this.uniforms={
      skyMap:{value:null},skySun:{value:new T.Vector3()},skyElevation:{value:.2},skyGain:{value:1},
      ground:{value:new T.Color()}
    }
    const material=new T.ShaderMaterial({
      uniforms:this.uniforms,depthTest:false,depthWrite:false,
      vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:/* glsl */`
        varying vec2 at;
        uniform vec3 ground;
        ${skyLookup}
        void main(){
          float az=(at.x-.5)*6.2831853,el=(at.y-.5)*3.1415927;
          vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az));
          vec3 above=min(skyRadiance(d,3.),vec3(14.));
          vec3 below=ground+.18*skyRadiance(vec3(d.x,.02,d.z),6.)*exp(9.*d.y);
          gl_FragColor=vec4(mix(below,above,smoothstep(-.015,.015,d.y)),1.);
        }`
    })
    this.scene=new T.Scene()
    this.scene.add(new T.Mesh(new T.PlaneGeometry(2,2),material))
  }
  bake(renderer,map,elevation,sunHeight,ground){
    const height=Math.round(sunHeight*90)/90
    const key=map.uuid+':'+height+':'+ground.getHexString()
    if(this.cache.has(key))return this.cache.get(key)
    const u=this.uniforms
    u.skyMap.value=map
    u.skyElevation.value=elevation
    u.skySun.value.set(0,Math.sin(height),-Math.cos(height))
    u.ground.value.copy(ground)
    const source=new T.WebGLRenderTarget(256,128,{
      type:T.HalfFloatType,depthBuffer:false,wrapS:T.RepeatWrapping,
      mapping:T.EquirectangularReflectionMapping
    })
    source.texture.mapping=T.EquirectangularReflectionMapping
    const previous=renderer.getRenderTarget()
    renderer.setRenderTarget(source)
    renderer.render(this.scene,this.camera)
    renderer.setRenderTarget(previous)
    this.filter??=new T.PMREMGenerator(renderer)
    const target=this.filter.fromEquirectangular(source.texture)
    source.dispose()
    if(this.cache.size>9){
      const [old,value]=this.cache.entries().next().value
      value.dispose()
      this.cache.delete(old)
    }
    this.cache.set(key,target)
    return target
  }
}

export function preloadSkies(){
  for(const name of new Set(Object.values(plan)))panorama(name)
}
function panorama(name){
  const map=texture('sky-'+name+'.webp')
  map.wrapT=T.ClampToEdgeWrapping
  map.anisotropy=1
  return map
}

// Direct normal irradiance falls and reddens through the longer path of a
// low sun. Relative optical depths follow clean maritime air.
export function sunColor(height,out=new T.Color()){
  const mass=1/(Math.max(.02,height)+.15*(Math.asin(Math.max(.02,height))*57.296+3.885)**-1.253)
  return out.setRGB(Math.exp(-.062*mass),Math.exp(-.108*mass),Math.exp(-.206*mass))
}

export function skyDome(scene,c,direction){
  const name=skyFor(c)
  const disc=new T.Color()
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,fog:false,
    uniforms:{...sky,discColor:{value:disc}},
    vertexShader:/* glsl */`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:domeShader
  })
  const dome=new T.Mesh(new T.SphereGeometry(25,48,24),material)
  dome.frustumCulled=false
  dome.renderOrder=-10
  dome.name='sky'
  scene.add(dome)
  // Turf reflects about twice as much green as blue. Sand, paths and shade
  // between the blades pull the average further towards grey.
  const ground=new T.Color(.102,.12,.063)
  scene.userData.sky={name,direction,disc,ground}
  if(typeof document!=='undefined')panorama(name)
}

// Point the shared lookup at this scene before drawing it.
export function prepareSky(renderer,scene,light){
  const state=scene.userData.sky
  if(!state)return false
  const map=panorama(state.name)
  if(!map.image?.width)return false
  const direction=state.direction
  sky.skyMap.value=map
  sky.skyElevation.value=skies[state.name].elevation*Math.PI/180
  sky.skySun.value.copy(direction)
  sunColor(direction.y,state.disc).multiplyScalar(520)
  environment??=new Environment()
  const height=Math.asin(direction.y)
  const target=environment.bake(renderer,map,sky.skyElevation.value,height,state.ground)
  scene.environment=target.texture
  scene.environmentIntensity=1
  // The map is baked with the sun at -Z.
  scene.environmentRotation.y=Math.atan2(-direction.x,-direction.z)
  if(light)state.light=light
  return true
}

// Every hole shares one photographic balance: a direct beam about seven
// times the light of the dome, coloured by its path through the air.
const beam=new T.Color()
export function sunlight(light,strength=1){
  sunColor(light.userData.direction.y,beam)
  const l=.2126*beam.r+.7152*beam.g+.0722*beam.b
  light.color.copy(beam).multiplyScalar(1/l)
  light.intensity=7.4*strength
}
