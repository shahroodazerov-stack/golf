import {
  DepthTexture, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene,
  ShaderMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderTarget
} from 'three'

// A thin lens at subject distance s maps a background point at distance d
// to a disc of radius f² |1-s/d| / (2 N (s-f)) on the sensor. Fit the
// display to a 20.25 mm tall sensor and keep the radius in viewport UVs.
export function focusRadius(fov,subject,aperture){
  const height=.02025
  const focal=.5*height/Math.tan(fov*Math.PI/360)
  const radius=focal*focal/(2*aperture*Math.max(.01,subject-focal))
  return Math.min(.018,radius/height)
}

const fragmentShader=`
  varying vec2 vUv;
  uniform sampler2D picture;
  uniform sampler2D distances;
  uniform vec2 lens;
  uniform vec2 depthTerms;

  // Inverse depth is affine in the depth buffer. A value of zero puts a
  // pixel exactly in focus and one corresponds to the far background.
  float separation(vec2 uv) {
    return depthTerms.x+texture2D(distances,uv).r*depthTerms.y;
  }
  vec3 develop(){
    float defocus=separation(vUv);
    vec3 center=texture2D(picture,vUv).rgb;
    float radius=clamp(abs(defocus),0.,1.);
    if(radius<.075)return center;
    // Uniform-area disk samples, rotated by the golden angle. Reject closer
    // samples at a silhouette to keep the cap and fingers out of the trees.
    vec2 offset=vec2(1.,0.);
    vec3 total=center;
    float weight=1.;
    for(int i=0;i<24;i++){
      float r=sqrt((float(i)+.5)/24.);
      vec2 uv=vUv+offset*lens*radius*r;
      float samplePlane=separation(uv);
      float coverage=smoothstep(.03,.14,abs(samplePlane));
      if(defocus>.0)coverage*=smoothstep(-.21,-.015,samplePlane-defocus);
      else coverage*=smoothstep(-.21,-.015,defocus-samplePlane);
      float w=coverage*(1.-.27*r*r);
      total+=texture2D(picture,uv).rgb*w;
      weight+=w;
      offset=mat2(-.737369,.675490,-.675490,-.737369)*offset;
    }
    return mix(center,total/weight,smoothstep(.075,.2,radius));
  }
  void main(){
    gl_FragColor=vec4(develop(),1.);
    #include <colorspace_fragment>
  }`

// Allocate the colour and depth surfaces only during a portrait cutaway.
// The gameplay and ball-tracking cameras retain the direct render path.
export class PortraitLens {
  constructor(){
    this.size=new Vector2()
    this.point=new Vector3()
    this.plane=new OrthographicCamera(-1,1,1,-1,0,1)
    this.scene=new Scene()
    this.uniforms={
      lens:{value:new Vector2()},depthTerms:{value:new Vector2()},
      picture:{value:null},distances:{value:null}
    }
    const material=new ShaderMaterial({
      uniforms:this.uniforms,depthTest:false,depthWrite:false,
      vertexShader:`varying vec2 vUv;
        void main(){ vUv=uv;gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader
    })
    const quad=new Mesh(new PlaneGeometry(2,2),material)
    quad.frustumCulled=false
    this.scene.add(quad)
  }
  release(){
    if(!this.target)return
    this.target.dispose()
    this.target=null
    this.uniforms.picture.value=this.uniforms.distances.value=null
  }
  render(renderer,scene,camera,head,aperture){
    const {x:w,y:h}=renderer.getDrawingBufferSize(this.size)
    if(this.target&&(this.target.width!==w||this.target.height!==h))this.release()
    if(!this.target){
      this.target=new WebGLRenderTarget(w,h,{
        depthTexture:new DepthTexture(w,h),samples:Math.min(4,renderer.capabilities.maxSamples),
        colorSpace:SRGBColorSpace,minFilter:LinearFilter,magFilter:LinearFilter
      })
      this.uniforms.picture.value=this.target.texture
      this.uniforms.distances.value=this.target.depthTexture
    }
    const subject=-head.getWorldPosition(this.point).applyMatrix4(camera.matrixWorldInverse).z
    const radius=focusRadius(camera.fov,subject,aperture)
    this.uniforms.lens.value.set(radius*h/w,radius)
    const a=subject/camera.near
    this.uniforms.depthTerms.value.set(1-a,a-subject/camera.far)
    const previous=renderer.getRenderTarget()
    renderer.setRenderTarget(this.target)
    try{
      renderer.render(scene,camera)
    }finally{
      renderer.setRenderTarget(previous)
    }
    renderer.render(this.scene,this.plane)
  }
}
