import * as T from 'three'

// Folds recorded from a cloth simulation (tools/offline/drape.mjs). Each key
// pose has a shape for the vertices and a map of normals in bind space. The
// current pose decides how much of each recording the garment wears.

const turn=x=>x-Math.round(x)
const TAU=Math.PI*2

// Cylindrical charts over the bind pose, the same in the baker and in GLSL.
// A chart returns its angle, its height and how much of the surface it owns.
const sleeve=side=>([x,y,z])=>{
  const dx=x*side-.197251,dy=y-1.457957
  const d=.65765*dx-.753324*dy,u=.753324*dx+.65765*dy
  return [turn(Math.atan2(z-.018,u)/TAU),(d+.12)/.36,x*side-.132]
}
const leg=side=>([x,y,z])=>{
  const axis=side*(.219-.109*y)
  return [turn(Math.atan2(x-axis,z-.02)/TAU),y/.96,Math.min(.95-y,x*side+.012)]
}
export const charts={
  polo:[
    {area:[0,0,.5,1],project:([x,y,z])=>[turn(Math.atan2(x,z-.024)/TAU),(y-1.0)/.57,.218-Math.abs(x)]},
    {area:[.5,0,.25,1],project:sleeve(1)},
    {area:[.75,0,.25,1],project:sleeve(-1)}
  ],
  pants:[
    {area:[0,0,.5,1],project:([x,y,z])=>[turn(Math.atan2(x,z-.02)/TAU),(y-.7)/.37,y-.835]},
    {area:[.5,0,.25,1],project:leg(1)},
    {area:[.75,0,.25,1],project:leg(-1)}
  ]
}

// Where the arms and hips are, seen from the chest. These few numbers are
// enough to tell the recorded poses apart.
const q=new T.Quaternion(),v=new T.Vector3()
export function describe(bones){
  const out=[]
  q.copy(bones.torso.quaternion).invert()
  for(const side of ['L','R']){
    v.copy(bones['lower'+side].position).sub(bones['upper'+side].position).normalize().applyQuaternion(q)
    out.push(v.x,v.y,v.z)
  }
  // The shaft of the hips from the chest: twist and forward bend.
  q.multiply(bones.pelvis.quaternion)
  v.set(1,0,0).applyQuaternion(q)
  out.push(v.z)
  v.set(0,1,0).applyQuaternion(q)
  out.push(v.z)
  for(const side of ['L','R']){
    q.copy(bones.pelvis.quaternion).invert()
    v.copy(bones['shin'+side].position).sub(bones['thigh'+side].position).normalize().applyQuaternion(q)
    out.push(v.z)
  }
  return out
}

const layout=/* glsl */`
  const float TURN=6.283185307;
  float unwind(vec2 p){return atan(p.x,p.y)/TURN;}
  // Angle and height in one chart, with derivatives that ignore the seam.
  struct Chart{vec2 at,dx,dy;};
  Chart chart(float a,float v,vec2 area){
    float b=fract(a);
    vec2 da=vec2(dFdx(a),dFdy(a)),db=vec2(dFdx(b),dFdy(b));
    vec2 d=vec2(abs(da.x)<abs(db.x)?da.x:db.x,abs(da.y)<abs(db.y)?da.y:db.y);
    // Keep the filter inside its own strip of the map.
    float edge=.0012/area.y;
    return Chart(vec2(area.x+clamp(b,edge,1.-edge)*area.y,v),vec2(d.x*area.y,dFdx(v)),vec2(d.y*area.y,dFdy(v)));
  }
  vec4 worn(sampler2DArray map,float wear[POSES],Chart c){
    vec4 sum=vec4(0.);
    for(int i=0;i<POSES;i++)if(wear[i]>.004)sum+=wear[i]*textureGrad(map,vec3(c.at,float(i)),c.dx,c.dy);
    return sum;
  }
`
const charted={
  polo:/* glsl */`
    vec4 folds(sampler2DArray map,float wear[POSES],vec3 p){
      float side=p.x<0.?-1.:1.;
      vec2 s=vec2(p.x*side-.197251,p.y-1.457957);
      float d=dot(s,vec2(.65765,-.753324)),u=dot(s,vec2(.753324,.65765));
      Chart body=chart(unwind(vec2(p.x,p.z-.024)),(p.y-1.)/.57,vec2(0.,.5));
      Chart arm=chart(unwind(vec2(p.z-.018,u)),(d+.12)/.36,vec2(side>0.?.5:.75,.25));
      float sleeve=smoothstep(.155,.196,abs(p.x));
      vec4 a=worn(map,wear,body),b=worn(map,wear,arm);
      return mix(a,b,sleeve);
    }`,
  pants:/* glsl */`
    vec4 folds(sampler2DArray map,float wear[POSES],vec3 p){
      float side=p.x<0.?-1.:1.;
      float axis=side*(.219-.109*p.y);
      Chart seat=chart(unwind(vec2(p.x,p.z-.02)),(p.y-.7)/.37,vec2(0.,.5));
      Chart leg=chart(unwind(vec2(p.x-axis,p.z-.02)),p.y/.96,vec2(side>0.?.5:.75,.25));
      vec4 a=worn(map,wear,seat),b=worn(map,wear,leg);
      // Below the crotch the body's chart sees the inside of one thigh
      // through the outside of the other. Leave it before it gets there.
      float low=mix(.862,.9,smoothstep(.05,.1,abs(p.x)));
      vec4 all=mix(b,a,smoothstep(low,low+.045,p.y));
      // Where the legs meet, the cloth lay double and neither chart is clean.
      float fork=(1.-smoothstep(.02,.06,abs(p.x)))*smoothstep(.74,.8,p.y)*(1.-smoothstep(.862,.9,p.y));
      return mix(all,vec4(vec3(128./255.),1.),fork);
    }`
}

// The functions a garment's shader needs, and the line that applies them.
export function drapeCode(part,poses){
  return `#define POSES ${poses}\nuniform sampler2DArray drapeMap;\nuniform float wear[POSES];\n`+layout+charted[part]
}

// How much each recording shows for the current bones. The nearest pose
// dominates, and the weights always add up to one.
export function wearing(poses,now,out,sharp=2.6){
  let total=0
  for(let i=0;i<poses.length;i++){
    let d=.004
    for(let j=0;j<now.length;j++)d+=(poses[i].pose[j]-now[j])**2
    out[i]=d**-sharp
    total+=out[i]
  }
  for(let i=0;i<poses.length;i++)out[i]/=total
  return out
}

// Offsets of the drawn vertices for every key pose, in tenths of a
// millimetre. The map holds the matching normals, so these leave them alone.
export function recordedShapes(geometry,index,data){
  const shapes=new Int16Array(data)
  let at=0
  for(const [part,{vertices,poses}] of Object.entries(index)){
    const geo=geometry[part],count=geo.attributes.position.count
    if(count!==vertices)throw new Error('The recorded '+part+' does not fit this golfer')
    geo.morphTargetsRelative=true
    const {position=[],normal=[]}=geo.morphAttributes
    const still=new T.BufferAttribute(new Float32Array(3*count),3)
    for(let i=0;i<poses.length;i++){
      const move=new Float32Array(3*count)
      for(let k=0;k<move.length;k++)move[k]=shapes[at++]*1e-4
      position.push(new T.BufferAttribute(move,3))
      normal.push(still)
    }
    geo.morphAttributes.position=position
    geo.morphAttributes.normal=normal
  }
}
