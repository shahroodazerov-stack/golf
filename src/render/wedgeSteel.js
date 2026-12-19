import * as T from 'three'
import {panel,surface} from './needlework.js'

// A scoring iron reflects the bright sky even when its player stands in
// shade. Keep those reflections in world space as the camera tracks it.
export function polishedSteel(kind){
  const face=kind==='face'
  const material=new T.MeshStandardMaterial({color:0xc5cace,metalness:.72,roughness:face?.34:.23})
  material.userData.polished=true
  return surface(material,'lob-'+kind,face?`
    // Recover depth through the forged head from the two basis vectors
    // used by lobBlade. Keep the score lines on the striking face only.
    float depth=-.5864*(rest.x-.01706)-.81*(rest.y-1.0305-.49*rest.z);
    float rear=1.-smoothstep(-.0014,-.0002,depth);
    float iron=cut.y+.07*cut.x+.017;
    float mass=.5*(iron-sqrt(iron*iron+.000011));
    float rise=rear*(.0069+.26*mass);
    float brushed=rear*(1.-smoothstep(-.004,.003,iron));
    float ink=1.-smoothstep(.012,.078,abs(fract(cut.y/.0036)-.5));
    float scoring=ink*smoothstep(-.021,-.014,cut.x)*(1.-smoothstep(.043,.05,cut.x))
      *smoothstep(-.03,-.025,cut.y)*(1.-smoothstep(-.006,-.002,cut.y));
    diffuseColor.rgb*=1.-.58*scoring*(1.-rear)-.12*brushed;
  `:'',`
    vec3 skyRay=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
    float sky=smoothstep(-.19,.17,skyRay.y);
    float horizon=1.-smoothstep(.0,.15,abs(skyRay.y));
    vec3 reflection=mix(vec3(.058,.069,.045),vec3(.254,.314,.38),sky)+.24*horizon;
    ${face?`
      // Preserve the rounded bevel through a glint from the low sun.
      float peak=max(totalSpecular.r,max(totalSpecular.g,totalSpecular.b));
      vec3 satin=(outgoingLight-totalSpecular)*(.82-.33*rear);
      vec3 shine=totalSpecular*(.72/(1.+1.13*peak));
      vec3 silver=satin+shine+reflection*(1.-.29*rear);
      outgoingLight=silver*mix(vec3(1.),vec3(.32,.39,.47),brushed);
    `:kind==='shaft'?`
      outgoingLight=(outgoingLight+reflection)*(.33+.67*sky);
    `:'outgoingLight+=reflection;'}
    ${kind==='hosel'?`
      float ferrule=1.-smoothstep(.16,.165,cut.y);
      float ring=1.-smoothstep(.008,.013,abs(cut.y-.12));
      outgoingLight*=1.-.95*ferrule*(1.-ring);
    `:''}
  `,'',face?`
    // A convex back puts a travelling reflection along the muscle of
    // the wedge while the leading edge and impact surface remain true.
    vec3 xDir=dFdx(-vViewPosition),yDir=dFdy(-vViewPosition);
    vec3 row=cross(yDir,normal),col=cross(normal,xDir);
    float area=dot(xDir,row);
    vec3 slope=sign(area)*(dFdx(rise)*row+dFdy(rise)*col);
    if(abs(area)>1.e-12)normal=normalize(abs(area)*normal-slope);
  `:'')
}

// Sweep a round sole up towards the toe. The 60° striking face accounts
// for the shaft and root scale of the chip pose. Its rolled leading edge
// meets the lower hemisphere of the ball without cutting into the green.
export function lobBlade(){
  const profile=new T.Shape()
  profile.moveTo(-.024,-.006)
  profile.lineTo(-.022,-.024)
  profile.quadraticCurveTo(.006,-.039,.044,-.048)
  profile.quadraticCurveTo(.062,-.051,.064,-.027)
  profile.quadraticCurveTo(.066,-.007,.056,-.002)
  profile.quadraticCurveTo(.039,.001,0,0)
  profile.quadraticCurveTo(-.021,.001,-.024,-.006)
  profile.closePath()
  const blade=new T.ExtrudeGeometry(profile,{
    depth:.005,bevelThickness:.0016,bevelSize:.0022,bevelSegments:3,curveSegments:7
  })
  const p=blade.attributes.position,uv=blade.attributes.uv
  for(let i=0;i<p.count;i++){
    const z=p.getX(i)-.009,v=p.getY(i),w=p.getZ(i)
    uv.setXY(i,z,v)
    const toe=.49*z
    const t=v+.006*T.MathUtils.smoothstep(w,-.0016,.0066)*T.MathUtils.smoothstep(v,-.012,.001)
    p.setXYZ(i,.01706-.81*t-.5864*w,1.0305+.5864*t-.81*w+toe,z)
  }
  blade.computeVertexNormals()
  return blade
}

// The flared ferrule blends into a curved hosel. Hide the lower end
// inside the blade. The first millimetres of the socket grip the shaft.
export function lobHosel(offset){
  const V=(x,y,z)=>new T.Vector3(x,y,z)
  const path=new T.CatmullRomCurve3([
    V(0,.921,0),V(.001,.931,-.001).addScaledVector(offset,.08),
    V(.014,.961,-.018).addScaledVector(offset,.64),
    V(.023,.989,-.024).add(offset),V(.026,1.008,-.025).add(offset)
  ])
  const count=28,points=path.getSpacedPoints(count)
  const {normals,binormals}=path.computeFrenetFrames(count,false)
  return panel(20,count,(u,v)=>{
    const i=Math.round(v*count),a=u*2*Math.PI
    const r=(.0053+.0026*v)*T.MathUtils.smoothstep(v,-.016,.058)*
      (1-T.MathUtils.smoothstep(v,.93,1.014))
    const p=points[i].clone().addScaledVector(normals[i],r*Math.cos(a))
      .addScaledVector(binormals[i],r*Math.sin(a))
    return [p.x,p.y,p.z]
  })
}
