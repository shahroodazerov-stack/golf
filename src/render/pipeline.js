import * as T from 'three'
import { sky, skyLookup, prepareSky, AIR } from './sky.js'
import { World } from './world.js'
import { focusRadius } from './focus.js'

// The scene is drawn once into a linear, multisampled HDR surface. The
// passes below add what a lens and a sensor would: occlusion where surfaces
// meet, air between the camera and the hills, defocus, the smear of a pan,
// glare from bright sources and a photographic response to exposure.
const quad=/* glsl */`
  varying vec2 at;
  void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}`

const depthLookup=/* glsl */`
  uniform sampler2D depths;
  uniform mat4 unproject;
  uniform vec2 range;
  float viewDepth(float z){
    // Distance along the optical axis from the perspective depth buffer.
    return range.x*range.y/(range.y-z*(range.y-range.x));
  }
  vec3 viewPoint(vec2 uv,float z){
    vec4 p=unproject*vec4(vec3(uv,z)*2.-1.,1.);
    return p.xyz/p.w;
  }`

// Horizon occlusion around each point and a short march toward the sun.
// The second channel grounds shoes, the ball and blades of grass at a scale
// the shadow map cannot resolve.
const occlusion=/* glsl */`
  varying vec2 at;
  ${depthLookup}
  uniform mat4 projection;
  uniform vec3 sunView;
  uniform float sunHeight;
  uniform vec2 pixel;
  uniform float tall;
  float noise(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  vec3 pointAt(vec2 uv){return viewPoint(uv,texture2D(depths,uv).r);}
  void main(){
    float z=texture2D(depths,at).r;
    if(z>=1.){gl_FragColor=vec4(1.);return;}
    vec3 p=viewPoint(at,z);
    vec3 l=p-pointAt(at-vec2(pixel.x,0.)),r=pointAt(at+vec2(pixel.x,0.))-p;
    vec3 d=p-pointAt(at-vec2(0.,pixel.y)),u=pointAt(at+vec2(0.,pixel.y))-p;
    vec3 dx=abs(l.z)<abs(r.z)?l:r,dy=abs(d.z)<abs(u.z)?d:u;
    vec3 n=normalize(cross(dx,dy));
    vec3 v=normalize(-p);
    // A blade narrower than a pixel has no side to measure.
    float thread=max(min(l.z,-r.z),min(d.z,-u.z))/-p.z;
    float solid=1.-smoothstep(.02,.05,thread);
    if(solid<=0.){gl_FragColor=vec4(1.);return;}
    float grain=noise(gl_FragCoord.xy);
    float jitter=noise(gl_FragCoord.xy+vec2(37.,17.));
    // Half a metre of reach up close. A stand of trees gathers shade over
    // a larger volume, so let the radius grow with distance.
    float radius=.42+.021*-p.z;
    float span=clamp(radius*projection[1][1]*.5/-p.z,0.,.16);
    float open=0.;
    for(int i=0;i<SLICES;i++){
      float a=(float(i)+grain)*3.14159265/float(SLICES);
      vec2 dir=vec2(cos(a)*pixel.x/pixel.y,sin(a))*span;
      vec3 axis=vec3(cos(a),sin(a),0.);
      vec3 ortho=axis-dot(axis,v)*v;
      vec3 side=normalize(cross(axis,v));
      vec3 flat_=n-side*dot(n,side);
      float len=length(flat_);
      float cosN=clamp(dot(flat_,v)/max(len,1e-4),-1.,1.);
      float gamma=sign(dot(ortho,flat_))*acos(cosN);
      float cosA=-1.,cosB=-1.;
      for(int j=0;j<STEPS;j++){
        float s=(float(j)+jitter)/float(STEPS);
        s=s*s+pixel.y*1.4/max(span,1e-4);
        vec3 da=pointAt(at+dir*s)-p,db=pointAt(at-dir*s)-p;
        float la=length(da),lb=length(db);
        float fa=clamp(1.-la/radius*.92,0.,1.),fb=clamp(1.-lb/radius*.92,0.,1.);
        // The ground is made of flat triangles. The neighbour of a facet in
        // a hollow rises a few degrees above it and must not shade it.
        fa*=smoothstep(.05,.26,dot(da,n)/la);
        fb*=smoothstep(.05,.26,dot(db,n)/lb);
        cosA=max(cosA,mix(-1.,dot(da/la,v),fa));
        cosB=max(cosB,mix(-1.,dot(db/lb,v),fb));
      }
      float ha=gamma+min(acos(clamp(cosA,-1.,1.))-gamma,1.5707963);
      float hb=gamma+max(-acos(clamp(cosB,-1.,1.))-gamma,-1.5707963);
      open+=len*.25*((cosN+2.*ha*sin(gamma)-cos(2.*ha-gamma))+(cosN+2.*hb*sin(gamma)-cos(2.*hb-gamma)));
    }
    open/=float(SLICES);
    float sunlit=1.;
    float reach=.16+.012*-p.z;
    // A side turned from the sun has no direct light to lose, and one that
    // it only grazes has little. The facets of a bank would show there.
    float lit=smoothstep(.16,.76,dot(n,sunView)/sunHeight);
    if(-p.z<34.&&lit>0.){
      float bias=.0012*-p.z;
      for(int j=0;j<CONTACT;j++){
        float s=(float(j)+.35+.65*jitter)/float(CONTACT);
        vec3 q=p+n*bias*.6+sunView*reach*s*s;
        vec4 c=projection*vec4(q,1.);
        vec2 uv=c.xy/c.w*.5+.5;
        if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)break;
        float gap=pointAt(uv).z-q.z;
        if(gap>bias&&gap<.045+.008*-p.z){sunlit=s*.55;break;}
      }
      sunlit=mix(1.,sunlit,lit*(1.-smoothstep(16.,34.,-p.z)));
    }
    gl_FragColor=vec4(mix(1.,clamp(open,0.,1.),solid),mix(1.,sunlit,solid),0.,1.);
  }`

const smoothOcclusion=/* glsl */`
  varying vec2 at;
  uniform sampler2D source;
  uniform vec2 pixel;
  ${depthLookup}
  void main(){
    float z=viewDepth(texture2D(depths,at).r);
    // A lone blade shares its depth with no neighbour and keeps its own shade.
    vec2 total=texture2D(source,at).rg*.01;
    float weight=.01;
    for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){
      vec2 uv=at+(vec2(x,y)+.5)*pixel;
      float w=exp(-abs(viewDepth(texture2D(depths,uv).r)-z)*22./z);
      total+=texture2D(source,uv).rg*w;
      weight+=w;
    }
    gl_FragColor=vec4(total/weight,0.,1.);
  }`

// Combine the lit scene with occlusion and the air in front of it.
const air=/* glsl */`
  varying vec2 at;
  uniform sampler2D picture;
  uniform sampler2D contact;
  uniform mat4 cameraWorld;
  uniform vec3 extinction;
  uniform float occlude;
  uniform float haze;
  ${depthLookup}
  ${skyLookup}
  // Henyey and Greenstein's lobe for sea haze, up to a factor.
  float forward(float c){return pow(1.49-1.4*c,-1.5);}
  void main(){
    vec3 col=texture2D(picture,at).rgb;
    float z=texture2D(depths,at).r;
    if(z<1.){
      vec3 p=viewPoint(at,z);
      if(occlude>0.){
        vec2 o=texture2D(contact,at).rg;
        float lum=dot(col,vec3(.2126,.7152,.0722));
        // Direct light is not occluded by the surrounding hemisphere.
        // Brighter pixels are mostly direct, dim ones mostly ambient.
        float ambient=mix(1.,o.r,occlude*mix(1.,.38,smoothstep(.12,.9,lum)));
        // Colour bleeds back between surfaces, warming deep creases.
        vec3 tint=clamp(col/max(lum,.001),0.,1.6);
        vec3 bounce=mix(vec3(ambient),pow(vec3(ambient),1.25-.35*tint),.6);
        col*=bounce*mix(1.,.38+.62*o.g,occlude*smoothstep(.02,.12,lum));
      }
      if(haze>0.){
        float d=length(p);
        vec3 dir=normalize(mat3(cameraWorld)*(p/d));
        float toward=max(0.,dot(dir,skySun));
        vec3 T_=exp(-extinction*haze*d);
        vec3 level=vec3(dir.x,max(.012,dir.y),dir.z);
        vec3 far=skyRadiance(level,5.);
        // The horizon under a low sun glows because it is close to the sun.
        // Air in front of the ground below is not, and scatters far less.
        float near1=forward(dot(normalize(level),skySun)),here=forward(dot(dir,skySun));
        far*=mix(1.,min(1.,here/near1),.85);
        // Droplets scatter forward. The haze glows around the sun.
        far*=.74+.5*pow(toward,9.);
        col=col*T_+far*(1.-T_);
      }
    }
    gl_FragColor=vec4(min(col,vec3(600.)),1.);
  }`

// The aperture blurs by depth. The alpha channel tells how many samples
// reached the pixel.
const lensShader=/* glsl */`
  varying vec2 at;
  uniform sampler2D picture;
  uniform vec2 lens;
  uniform vec2 depthTerms;
  ${depthLookup}
  float separation(vec2 uv){return depthTerms.x+texture2D(depths,uv).r*depthTerms.y;}
  float noise(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  void main(){
    vec3 col=texture2D(picture,at).rgb;
    float own=separation(at),radius=clamp(abs(own),0.,1.);
    vec3 total=col;
    float weight=1.,reached=0.;
    float turn=6.2831853*noise(gl_FragCoord.xy);
    vec2 offset=vec2(cos(turn),sin(turn));
    for(int i=0;i<TAPS;i++){
      float r=sqrt((float(i)+.5)/float(TAPS));
      vec2 uv=at+offset*lens*max(radius,.04)*r;
      float plane=separation(uv);
      float spread=clamp(abs(plane),0.,1.);
      // Take a sample when its own disc is wide enough to reach here.
      // A sharp foreground never leaks into the soft background.
      float reach=smoothstep(r*radius-.12,r*radius+.02,spread);
      if(plane<=own)reach*=smoothstep(.03,.12,spread);
      vec3 s=texture2D(picture,uv).rgb;
      // Bright points hold their energy as they open into discs.
      float w=reach*(1.+.35*min(6.,max(s.r,max(s.g,s.b))));
      total+=s*w;
      weight+=w;
      reached+=reach;
      offset=mat2(-.737369,.675490,-.675490,-.737369)*offset;
    }
    gl_FragColor=vec4(mix(col,total/weight,smoothstep(.03,.12,radius)),(reached+.5)/(float(TAPS)+.5));
  }`

// Neighbours sampled the disc at other angles. Any nine of them together
// cover it evenly, so their mean turns the grain into a smooth disc. A pan
// then smears the picture by its motion across the exposure.
const settleShader=/* glsl */`
  varying vec2 at;
  uniform sampler2D picture;
  uniform vec2 lens;
  uniform vec2 depthTerms;
  uniform float defocus;
  uniform float shutter;
  uniform mat4 reproject;
  uniform vec2 pixel;
  ${depthLookup}
  float separation(vec2 uv){return depthTerms.x+texture2D(depths,uv).r*depthTerms.y;}
  float noise(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  void main(){
    vec4 here=texture2D(picture,at);
    vec3 col=here.rgb;
    if(shutter>0.){
      float z=texture2D(depths,at).r;
      vec4 before=reproject*vec4(vec3(at,z)*2.-1.,1.);
      vec2 move=(at-(before.xy/before.w*.5+.5))*shutter;
      float far=length(move/pixel);
      if(far>1.2){
        move*=min(1.,72./far);
        vec3 total=vec3(0.);
        float jitter=noise(gl_FragCoord.xy+11.);
        for(int i=0;i<10;i++)total+=texture2D(picture,at-move*((float(i)+jitter)/10.-.5)).rgb;
        gl_FragColor=vec4(total/10.,1.);
        return;
      }
    }
    if(defocus>0.){
      float own=separation(at),radius=clamp(abs(own),0.,1.),wide=radius*lens.y/pixel.y;
      float share=smoothstep(1.,2.5,wide);
      vec3 total=vec3(0.),top=vec3(0.);
      float weight=0.,behind=0.;
      for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
        vec2 uv=at+vec2(float(i),float(j))*pixel;
        vec4 s=texture2D(picture,uv);
        float plane=separation(uv);
        float w=s.a*smoothstep(.45,.8,clamp(abs(plane),0.,1.)/max(radius,.001));
        total+=s.rgb*w;
        weight+=w;
        if(i!=0||j!=0)top=max(top,s.rgb);
        behind=max(behind,plane-own);
      }
      // The outline of a sharp subject holds a share of what was behind it
      // before the blur. A glint of sky there would stand out as a dot.
      if(behind>.2)col=min(col,top);
      if(weight>0.)col=mix(col,total/weight,share);
    }
    gl_FragColor=vec4(col,1.);
  }`

const down=/* glsl */`
  varying vec2 at;
  uniform sampler2D picture;
  uniform vec2 pixel;
  uniform float first;
  vec3 tap(vec2 o){return min(texture2D(picture,at+o*pixel).rgb,vec3(480.));}
  float karis(vec3 c){return 1./(1.+max(c.r,max(c.g,c.b)));}
  void main(){
    vec3 a=tap(vec2(-2.,2.)),b=tap(vec2(0.,2.)),c=tap(vec2(2.,2.));
    vec3 d=tap(vec2(-2.,0.)),e=tap(vec2(0.)),f=tap(vec2(2.,0.));
    vec3 g=tap(vec2(-2.,-2.)),h=tap(vec2(0.,-2.)),i=tap(vec2(2.,-2.));
    vec3 j=tap(vec2(-1.,1.)),k=tap(vec2(1.,1.)),l=tap(vec2(-1.,-1.)),m=tap(vec2(1.,-1.));
    vec3 col;
    if(first>.5){
      // Weight each group by its brightness so a glint two pixels wide
      // does not flicker on and off across the pyramid.
      vec3 p=(j+k+l+m)*.25,q=(a+b+d+e)*.25,r=(b+c+e+f)*.25,s=(d+e+g+h)*.25,t=(e+f+h+i)*.25;
      float wp=.5*karis(p),wq=.125*karis(q),wr=.125*karis(r),ws=.125*karis(s),wt=.125*karis(t);
      col=(p*wp+q*wq+r*wr+s*ws+t*wt)/(wp+wq+wr+ws+wt);
    }else col=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125;
    gl_FragColor=vec4(max(col,vec3(0.)),1.);
  }`
const up=/* glsl */`
  varying vec2 at;
  uniform sampler2D picture;
  uniform sampler2D detail;
  uniform vec2 pixel;
  uniform float spread;
  vec3 tap(float x,float y){return texture2D(picture,at+vec2(x,y)*pixel).rgb;}
  void main(){
    vec3 wide=tap(0.,0.)*4.+(tap(-1.,0.)+tap(1.,0.)+tap(0.,-1.)+tap(0.,1.))*2.+
      tap(-1.,-1.)+tap(1.,-1.)+tap(-1.,1.)+tap(1.,1.);
    gl_FragColor=vec4(mix(texture2D(detail,at).rgb,wide/16.,spread),1.);
  }`

// Meter for the middle of the frame. The pupil opens slowly and stops
// down quickly, within a stop and a half of the nominal exposure.
const meter=/* glsl */`
  uniform sampler2D picture;
  uniform sampler2D previous;
  uniform float rate;
  uniform vec2 dt;
  void main(){
    float total=0.,weight=0.;
    for(int y=0;y<9;y++)for(int x=0;x<16;x++){
      vec2 uv=(vec2(x,y)+.5)/vec2(16.,9.);
      float w=exp(-3.1*dot(uv-vec2(.5,.42),uv-vec2(.5,.42)));
      float l=dot(texture2D(picture,uv).rgb,vec3(.2126,.7152,.0722));
      total+=w*log(clamp(l,.012,6.));
      weight+=w;
    }
    float target=total/weight;
    float before=texture2D(previous,vec2(.5)).r;
    float k=rate<0.?1.:1.-exp(-dt.x*(target>before?3.4:1.3));
    gl_FragColor=vec4(mix(before,target,k),0.,0.,1.);
  }`

const shaftShader=/* glsl */`
  varying vec2 at;
  uniform sampler2D picture;
  uniform sampler2D depths;
  uniform vec2 disc;
  uniform float aspect;
  float noise(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  void main(){
    // Light reaching the lens through gaps in the branches. March toward
    // the disc and count how much of the bright sky is unobstructed.
    vec2 step_=(disc-at)/float(SHAFTS)*.92;
    vec2 uv=at+step_*noise(gl_FragCoord.xy);
    float light=0.,decay=1.;
    for(int i=0;i<SHAFTS;i++){
      vec2 q=clamp(uv,vec2(.002),vec2(.998));
      float open=step(1.,texture2D(depths,q).r);
      float near=length((q-disc)*vec2(aspect,1.));
      light+=open*decay*exp(-near*4.2);
      decay*=.965;
      uv+=step_;
    }
    gl_FragColor=vec4(vec3(light/float(SHAFTS)),1.);
  }`

const develop=/* glsl */`
  varying vec2 at;
  uniform sampler2D picture;
  uniform sampler2D glare;
  uniform sampler2D exposureMap;
  uniform sampler2D shafts;
  uniform vec3 shaftColor;
  uniform float shaftGain;
  uniform vec2 pixel;
  uniform float time;
  uniform float bloom;
  uniform float compensation;
  uniform float automatic;
  // AgX by Troy Sobotka, in the polynomial form by Benjamin Wrensch.
  vec3 agx(vec3 c){
    const mat3 inset=mat3(.842479062253094,.0423282422610123,.0423756549057051,
      .0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
    c=log2(max(inset*c,vec3(1e-10)));
    c=clamp((c+12.47393)/16.5,0.,1.);
    vec3 c2=c*c,c4=c2*c2;
    c=15.5*c4*c2-40.14*c4*c+31.96*c4-6.868*c2*c+.4298*c2+.1191*c-.00232;
    // The look: a firmer toe and the saturation of slide film.
    float l=dot(c,vec3(.2126,.7152,.0722));
    c=pow(max(c,vec3(0.)),vec3(1.16,1.15,1.17));
    c=max(vec3(0.),l+1.27*(c-l));
    const mat3 outset=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,
      -.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
    return clamp(outset*c,0.,1.);
  }
  float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  void main(){
    vec2 centre=at-.5;
    float field=dot(centre,centre);
    // Lateral colour of a zoom lens: a third of a pixel in the corners.
    vec2 fringe=centre*field*min(pixel.y*3.,.0024);
    vec3 col=vec3(texture2D(picture,at+fringe).r,texture2D(picture,at).g,texture2D(picture,at-fringe).b);
    // Restore the acutance lost to resolving and defocus.
    vec3 soft=texture2D(picture,at+vec2(pixel.x,0.)).rgb+texture2D(picture,at-vec2(pixel.x,0.)).rgb+
      texture2D(picture,at+vec2(0.,pixel.y)).rgb+texture2D(picture,at-vec2(0.,pixel.y)).rgb;
    vec3 log_=log2(col+.02),mean=log2(soft*.25+.02);
    col=max(vec3(0.),exp2(log_+clamp(log_-mean,-.5,.24)*.42)-.02);
    col=mix(col,texture2D(glare,at).rgb,bloom);
    if(shaftGain>0.){
      // Every texel started its march at another point. Average a whole
      // round of them or the grain lies on dark cloth like dust.
      vec2 texel=1./vec2(textureSize(shafts,0));
      float beams=0.;
      for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)beams+=texture2D(shafts,at+vec2(i,j)*texel*1.7).r;
      col+=shaftColor*shaftGain*beams/9.;
    }
    float metered=texture2D(exposureMap,vec2(.5)).r;
    float stops=clamp(-1.46-metered,-1.5,1.5);
    col*=1.13*compensation*exp2(automatic*stops*.62*1.442695);
    col*=1.-.42*field*field*4.-.2*field;
    col=agx(col);
    // Photosite noise is strongest in the shadows and gone in the whites.
    float grain=hash(gl_FragCoord.xy+fract(time*7.13)*vec2(941.,617.))-.5;
    float l=dot(col,vec3(.299,.587,.114));
    col+=grain*(.022*(1.-l)*sqrt(l+.02)+.0039);
    gl_FragColor=vec4(col,l);
  }`

// Tone mapped edges can still step where a bright sky meets a dark branch.
const finish=/* glsl */`
  varying vec2 at;
  uniform sampler2D picture;
  uniform vec2 pixel;
  void main(){
    vec4 m=texture2D(picture,at);
    float n=texture2D(picture,at+vec2(0.,pixel.y)).a,s=texture2D(picture,at-vec2(0.,pixel.y)).a;
    float e=texture2D(picture,at+vec2(pixel.x,0.)).a,w=texture2D(picture,at-vec2(pixel.x,0.)).a;
    float hi=max(m.a,max(max(n,s),max(e,w))),lo=min(m.a,min(min(n,s),min(e,w)));
    vec3 col=m.rgb;
    if(hi-lo>max(.045,hi*.14)){
      float ne=texture2D(picture,at+pixel).a,sw=texture2D(picture,at-pixel).a;
      float nw=texture2D(picture,at+vec2(-pixel.x,pixel.y)).a,se=texture2D(picture,at+vec2(pixel.x,-pixel.y)).a;
      vec2 dir=vec2(-((nw+ne)-(sw+se))-2.*(n-s),((nw+sw)-(ne+se))+2.*(w-e));
      dir*=1./(min(abs(dir.x),abs(dir.y))+max((nw+ne+sw+se)*.03125,.0078));
      dir=clamp(dir,-4.,4.)*pixel;
      vec4 back=texture2D(picture,at-dir*.1667),fore=texture2D(picture,at+dir*.1667);
      vec3 a=.5*(back.rgb+fore.rgb);
      vec3 b=a*.5+.25*(texture2D(picture,at-dir*.5).rgb+texture2D(picture,at+dir*.5).rgb);
      float lb=dot(b,vec3(.299,.587,.114));
      // An edge runs on in at least one direction. Where the light falls off
      // both ways there is only a point, such as a gap in the leaves, and
      // smoothing its sides would leave a cross.
      float point=max(0.,m.a-max(back.a,fore.a))/(hi-lo);
      col=mix(lb<lo||lb>hi?a:b,col,smoothstep(.06,.24,point));
    }
    gl_FragColor=vec4(col,1.);
  }`

export const tiers={
  low:{samples:0,occlusion:0,contact:0,slices:1,steps:3,taps:16,shafts:0,scale:.8,ratio:1},
  medium:{samples:2,occlusion:.5,contact:6,slices:1,steps:4,taps:24,shafts:14,scale:1,ratio:1.25},
  high:{samples:4,occlusion:.5,contact:9,slices:2,steps:4,taps:32,shafts:22,scale:1,ratio:1.65},
  ultra:{samples:4,occlusion:1,contact:12,slices:2,steps:6,taps:48,shafts:32,scale:1,ratio:2}
}

const LEVELS=6

export class Pipeline{
  constructor(renderer,tier='high'){
    this.renderer=renderer
    this.tier=tiers[tier]??tiers.high
    this.size=new T.Vector2()
    this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
    this.scene=new T.Scene()
    this.quad=new T.Mesh(new T.PlaneGeometry(2,2))
    this.quad.frustumCulled=false
    this.scene.add(this.quad)
    this.previous=new T.Matrix4()
    this.current=new T.Matrix4()
    this.lastPosition=new T.Vector3()
    this.lastRotation=new T.Quaternion()
    this.point=new T.Vector3()
    this.passes=[]
    this.world=new World(renderer,tier)
    const depth={depths:{value:null},unproject:{value:new T.Matrix4()},range:{value:new T.Vector2(.04,3000)}}
    this.depth=depth
    const q=this.tier
    this.occlusionPass=this.pass(occlusion,{...depth,projection:{value:new T.Matrix4()},
      sunView:{value:new T.Vector3()},sunHeight:{value:1},pixel:{value:new T.Vector2()}},{SLICES:q.slices,STEPS:q.steps,CONTACT:Math.max(1,q.contact)})
    this.smoothPass=this.pass(smoothOcclusion,{...depth,source:{value:null},pixel:{value:new T.Vector2()}})
    this.airPass=this.pass(air,{...depth,...sky,picture:{value:null},contact:{value:null},cameraWorld:{value:new T.Matrix4()},
      extinction:{value:new T.Vector3(...AIR)},occlude:{value:0},haze:{value:1}})
    const optics={lens:{value:new T.Vector2()},depthTerms:{value:new T.Vector2()}}
    this.lensPass=this.pass(lensShader,{...depth,...optics,picture:{value:null}},{TAPS:q.taps})
    this.settlePass=this.pass(settleShader,{...depth,...optics,picture:{value:null},
      defocus:{value:0},shutter:{value:0},reproject:{value:new T.Matrix4()},pixel:{value:new T.Vector2()}})
    this.downPass=this.pass(down,{picture:{value:null},pixel:{value:new T.Vector2()},first:{value:0}})
    this.upPass=this.pass(up,{picture:{value:null},detail:{value:null},pixel:{value:new T.Vector2()},spread:{value:.6}})
    this.meterPass=this.pass(meter,{picture:{value:null},previous:{value:null},rate:{value:-1},dt:{value:new T.Vector2()}})
    this.shaftPass=this.pass(shaftShader,{...depth,picture:{value:null},disc:{value:new T.Vector2()},aspect:{value:1}},{SHAFTS:Math.max(1,q.shafts)})
    this.developPass=this.pass(develop,{picture:{value:null},glare:{value:null},exposureMap:{value:null},shafts:{value:null},
      shaftColor:{value:new T.Color()},shaftGain:{value:0},pixel:{value:new T.Vector2()},time:{value:0},bloom:{value:.045},
      compensation:{value:1},automatic:{value:1}})
    this.finishPass=this.pass(finish,{picture:{value:null},pixel:{value:new T.Vector2()}})
    this.exposures=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false}))
    this.black=new T.DataTexture(new Uint8Array(4),1,1)
    this.black.needsUpdate=true
  }

  // Trade detail for time while running. The shaders stay as compiled.
  adapt({scale,samples,occlusion,shafts,grass,canopy}){
    const base=this.base??=this.tier
    this.tier={...base,scale:base.scale*scale,samples:Math.min(base.samples,samples),
      occlusion:Math.min(base.occlusion,occlusion),shafts:shafts?base.shafts:0}
    this.world.samples=canopy
    this.world.field.thin(grass)
    this.releaseTargets()
  }

  pass(fragmentShader,uniforms,defines={}){
    const material=new T.ShaderMaterial({uniforms,defines,vertexShader:quad,fragmentShader,depthTest:false,depthWrite:false,toneMapped:false})
    this.passes.push(material)
    return material
  }

  draw(material,target){
    this.quad.material=material
    this.renderer.setRenderTarget(target)
    this.renderer.render(this.scene,this.camera)
  }

  allocate(width,height){
    if(this.width===width&&this.height===height)return
    this.releaseTargets()
    this.width=width
    this.height=height
    const q=this.tier,half=T.HalfFloatType
    const make=(w,h,type=half,options={})=>new T.WebGLRenderTarget(Math.max(1,Math.round(w)),Math.max(1,Math.round(h)),
      {type,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter,...options})
    const depthTexture=new T.DepthTexture(width,height,T.UnsignedIntType)
    this.hdr=make(width,height,half,{depthBuffer:true,depthTexture,samples:Math.min(q.samples,this.renderer.capabilities.maxSamples)})
    this.lit=make(width,height)
    this.lensed=make(width,height)
    this.film=make(width,height,T.UnsignedByteType)
    if(q.occlusion){
      this.ao=make(width*q.occlusion,height*q.occlusion,T.UnsignedByteType)
      this.aoSmooth=make(width*q.occlusion,height*q.occlusion,T.UnsignedByteType)
    }
    if(q.shafts)this.shaft=make(width/4,height/4,T.UnsignedByteType)
    this.pyramid=[]
    this.expand=[]
    for(let i=0,w=width,h=height;i<LEVELS;i++){
      w/=2;h/=2
      this.pyramid.push(make(w,h))
      if(i<LEVELS-1)this.expand.push(make(w,h))
    }
    this.settled=false
  }

  releaseTargets(){
    for(const target of [this.hdr,this.lit,this.lensed,this.film,this.ao,this.aoSmooth,this.shaft,...(this.pyramid??[]),...(this.expand??[])]){
      target?.depthTexture?.dispose()
      target?.dispose()
    }
    this.ao=this.aoSmooth=this.shaft=null
    this.width=0
  }

  // focus: {object, aperture}. dt: seconds since the last frame, or
  // undefined for a still, which meters and exposes without any history.
  render(scene,camera,{light,focus,dt,time=0,exposure=1,haze=1,automatic=1,shutter=.5,ball,wind}={}){
    const renderer=this.renderer,q=this.tier
    const output=renderer.getRenderTarget()
    const {x:w,y:h}=renderer.getDrawingBufferSize(this.size)
    this.allocate(Math.round(w*q.scale),Math.round(h*q.scale))
    const outdoors=prepareSky(renderer,scene,light)
    camera.updateMatrixWorld()
    this.world.prepare(scene,camera,{light,time,height:this.height,ball,wind})
    const tone=renderer.toneMapping
    renderer.toneMapping=T.NoToneMapping
    renderer.setRenderTarget(this.hdr)
    renderer.clear()
    renderer.render(scene,camera)
    this.calls=renderer.info.render.calls
    this.triangles=renderer.info.render.triangles
    const shadows=renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate=false

    const {width,height}=this
    const depth=this.depth
    depth.depths.value=this.hdr.depthTexture
    depth.unproject.value.copy(camera.projectionMatrixInverse)
    depth.range.value.set(camera.near,camera.far)

    // A cut starts a new exposure. A pan keeps the last one.
    this.current.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const jump=!this.settled||dt===undefined||camera.position.distanceTo(this.lastPosition)>Math.max(3,110*dt)||
      camera.quaternion.angleTo(this.lastRotation)>Math.max(.16,3.4*dt)

    let picture=this.hdr.texture
    const lit=this.airPass.uniforms
    lit.occlude.value=0
    if(q.occlusion){
      const u=this.occlusionPass.uniforms
      u.projection.value.copy(camera.projectionMatrix)
      u.pixel.value.set(1/this.ao.width,1/this.ao.height)
      const sun=light?.userData.direction??this.point.set(0,1,0)
      u.sunHeight.value=Math.max(.05,sun.y)
      u.sunView.value.copy(sun).transformDirection(camera.matrixWorldInverse)
      this.draw(this.occlusionPass,this.ao)
      this.smoothPass.uniforms.source.value=this.ao.texture
      this.smoothPass.uniforms.pixel.value.set(1/this.ao.width,1/this.ao.height)
      this.draw(this.smoothPass,this.aoSmooth)
      lit.contact.value=this.aoSmooth.texture
      lit.occlude.value=.92
    }
    lit.picture.value=picture
    lit.cameraWorld.value.copy(camera.matrixWorld)
    lit.haze.value=outdoors?haze:0
    this.draw(this.airPass,this.lit)
    picture=this.lit.texture

    const l=this.settlePass.uniforms
    l.defocus.value=0
    l.shutter.value=0
    if(focus){
      const subject=focus.distance??-focus.object.getWorldPosition(this.point).applyMatrix4(camera.matrixWorldInverse).z
      const radius=focusRadius(camera.fov,subject,focus.aperture)
      if(radius*height>.6){
        l.lens.value.set(radius*height/width,radius)
        const a=subject/camera.near
        l.depthTerms.value.set(1-a,a-subject/camera.far)
        l.defocus.value=1
      }
    }
    if(!jump&&dt>0){
      l.shutter.value=shutter*Math.min(1.5,1/60/dt*2)
      l.reproject.value.multiplyMatrices(this.previous,camera.matrixWorld).multiply(camera.projectionMatrixInverse)
    }
    // The two passes hand the picture back and forth between two buffers.
    let spare=this.lensed
    if(l.defocus.value){
      this.lensPass.uniforms.picture.value=picture
      this.draw(this.lensPass,this.lensed)
      picture=this.lensed.texture
      spare=this.lit
    }
    if(l.defocus.value||l.shutter.value){
      l.picture.value=picture
      l.pixel.value.set(1/width,1/height)
      this.draw(this.settlePass,spare)
      picture=spare.texture
    }

    let source=picture
    const d=this.downPass.uniforms
    for(let i=0;i<LEVELS;i++){
      d.picture.value=source
      d.pixel.value.set(1/(i?this.pyramid[i-1].width:width),1/(i?this.pyramid[i-1].height:height))
      d.first.value=Number(!i)
      this.draw(this.downPass,this.pyramid[i])
      source=this.pyramid[i].texture
    }
    const e=this.meterPass.uniforms
    e.picture.value=this.pyramid[3].texture
    e.previous.value=this.exposures[0].texture
    e.rate.value=jump?-1:1
    e.dt.value.set(dt??0,0)
    this.draw(this.meterPass,this.exposures[1])
    this.exposures.reverse()

    const x=this.upPass.uniforms
    for(let i=LEVELS-2;i>=0;i--){
      x.picture.value=source
      x.detail.value=this.pyramid[i].texture
      const from=i===LEVELS-2?this.pyramid[LEVELS-1]:this.expand[i+1]
      x.pixel.value.set(1/from.width,1/from.height)
      this.draw(this.upPass,this.expand[i])
      source=this.expand[i].texture
    }

    const v=this.developPass.uniforms
    v.shaftGain.value=0
    v.shafts.value=this.black
    if(outdoors&&q.shafts){
      const s=this.point.copy(light.userData.direction).transformDirection(camera.matrixWorldInverse)
      const facing=-s.z
      if(facing>.25){
        const disc=this.shaftPass.uniforms.disc.value
        disc.set(s.x/facing*camera.projectionMatrix.elements[0],s.y/facing*camera.projectionMatrix.elements[5]).multiplyScalar(.5).addScalar(.5)
        const outside=Math.max(Math.abs(disc.x-.5),Math.abs(disc.y-.5))
        const gain=1-T.MathUtils.smoothstep(outside,.5,1.05)
        if(gain>0){
          this.shaftPass.uniforms.aspect.value=width/height
          this.draw(this.shaftPass,this.shaft)
          v.shafts.value=this.shaft.texture
          v.shaftGain.value=.52*gain
          v.shaftColor.value.copy(scene.userData.sky.disc).multiplyScalar(1/520)
        }
      }
    }
    v.picture.value=picture
    v.glare.value=source
    v.exposureMap.value=this.exposures[0].texture
    v.pixel.value.set(1/width,1/height)
    v.time.value=dt===undefined?0:time
    v.compensation.value=exposure
    v.automatic.value=automatic
    this.draw(this.developPass,this.film)
    this.finishPass.uniforms.picture.value=this.film.texture
    this.finishPass.uniforms.pixel.value.set(1/width,1/height)
    this.draw(this.finishPass,output)

    renderer.shadowMap.autoUpdate=shadows
    renderer.toneMapping=tone
    renderer.setRenderTarget(output)
    this.previous.copy(this.current)
    this.lastPosition.copy(camera.position)
    this.lastRotation.copy(camera.quaternion)
    this.settled=dt!==undefined
  }

  dispose(){
    this.releaseTargets()
    for(const material of this.passes)material.dispose()
    for(const target of this.exposures)target.dispose()
    this.quad.geometry.dispose()
    this.black.dispose()
  }
}
