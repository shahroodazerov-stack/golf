import {armZ,wristY} from './spectatorMotion.js'

export function readPortrait(buffer){
  const count=new DataView(buffer).getUint32(0,true)
  return {vertices:new Float32Array(buffer,4,count*5),indices:new Uint16Array(buffer,4+count*20)}
}

// Keep the exterior skin UVs. Small curved surfaces behind the eyelid
// openings and the lips close the mesh under low, sideways cameras.
export function portraitFace(surface,head,portrait,vertex,faces){
  const {vertices,indices}=portrait
  let start
  for(let i=0;i<vertices.length;i+=5){
    const id=vertex(surface.face,head,vertices[i],vertices[i+1],vertices[i+2],1,vertices[i+3],vertices[i+4])
    if(!i)start=id
  }
  for(const index of indices)faces.push(start+index)

  function lens(part,x,y,z,rx,ry,depth,angle){
    const center=vertex(part,head,x,y,z)
    const steps=14
    for(let row=1;row<=2;row++)for(let j=0;j<steps;j++){
      const theta=2*Math.PI*j/steps
      const dx=rx*row*.5*Math.cos(theta),dy=ry*row*.5*Math.sin(theta)
      const k=vertex(part,head,x+dx,y+dy,z-depth*row*row*.25+angle*dx)
      const next=j===steps-1?k+1-steps:k+1
      if(row===1)faces.push(center,k,next)
      else faces.push(k-steps,k,next,k-steps,next,next-steps)
    }
  }
  for(const s of [-1,1]){
    lens(surface.eye,.0334*s,1.7132,.1472,.0156,.0087,.008,-.31*s)
    lens(surface.glasses,.034*s,1.711,.166,.03,.019,.006,-.25*s)
  }
  lens(surface.mouth,0,1.639,.159,.0267,.006,.011,0)
}

// The palm stays aligned with the independently animated wrist. Four
// separate distal segments and a low thumb keep a readable silhouette
// as the hand turns palm-out or the two palms meet.
export function portraitHand(panel,part,hand,cx,side,cuff){
  const end=wristY-.092
  panel(part,8,[
    [end-.01,.008,.029,cx-.007*side,armZ,.7],
    [end,.016,.041,cx-.003*side,armZ],
    [wristY-.058,.024,.047,cx,armZ],
    cuff
  ],hand)
  for(let j=0;j<4;j++){
    const length=[.056,.072,.081,.071][j]
    const radius=[.0081,.0094,.0099,.0092][j]
    const z=armZ+.019*(j-1.5),tip=end-length
    const bend=(j-1.5)*.0023
    panel(part,5,[
      [tip,.002,.002,cx-.023*side,z+bend,.9],
      [tip+.009,radius*.8,radius*.76,cx-.022*side,z+bend],
      [tip+.03,radius,radius,cx-.013*side,z+bend*.6,.84],
      [end+.006,radius,radius,cx-.005*side,z]
    ],hand)
  }
  panel(part,6,[
    [wristY-.113,.003,.003,cx-.026*side,armZ+.059,.88],
    [wristY-.102,.011,.01,cx-.027*side,armZ+.055],
    [wristY-.068,.014,.017,cx-.018*side,armZ+.039],
    [wristY-.032,.012,.011,cx-.009*side,armZ+.023,.77]
  ],hand)
}
