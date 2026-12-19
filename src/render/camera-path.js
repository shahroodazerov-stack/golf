// Cubic Hermite path through non-uniformly spaced knots. Endpoint
// tangents use the nearest two samples. All times use the units of column 0.
export function samplePath(path,sec){
  const i=Math.max(1,path.findIndex(k=>k[0]>=sec))
  const a=path[Math.max(0,i-2)],b=path[i-1],c=path[i],d=path[Math.min(path.length-1,i+1)]
  const dt=c[0]-b[0],u=(sec-b[0])/dt
  return b.map((v,j)=>{
    const left=dt*(c[j]-a[j])/(c[0]-a[0]),right=dt*(d[j]-v)/(d[0]-b[0])
    return v+(c[j]-v)*u*u*(3-2*u)+u*(1-u)*((1-u)*left-u*right)
  })
}
