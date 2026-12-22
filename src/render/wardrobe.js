// What each of the ten people in `cast.bin` wears, in their order there. The
// plain figures far away take the same cut from `hem` (trousers, shorts, skirt
// or dress) and `sleeve`. `often` weighs the choice within each sex.
export const outfits=[
  {name:'tee',hem:0,sleeve:.5,shape:-.2,often:.13,denim:true},
  {name:'jacket',hem:0,sleeve:.95,shape:-.05,often:.2,denim:true},
  {name:'polo',hem:0,sleeve:.5,shape:-.3,often:.22},
  {name:'shirt',hem:0,sleeve:.95,shape:-.1,often:.16},
  {name:'shorts',hem:1,sleeve:.5,shape:-.15,often:.12},
  {name:'sweater',hem:0,sleeve:.95,shape:-.45,often:.17},
  {name:'ponytail',woman:true,hem:0,sleeve:.5,shape:.9,often:.3,denim:true},
  {name:'skort',woman:true,hem:1,sleeve:.5,shape:.8,often:.18},
  {name:'dress',woman:true,hem:3,sleeve:.05,shape:.85,often:.12},
  {name:'blouse',woman:true,hem:0,sleeve:.95,shape:.72,often:.4}
]
// Natural heights of the two bodies, in metres.
export const stature=woman=>woman?1.7:1.83

// Pick an outfit that agrees with what the film shows of a person.
export function outfitFor({fitted,hem,sleeve},seated,detail){
  const woman=fitted??(hem>1||sleeve<.14||detail()<.37)
  const fits=o=>!!o.woman===woman && !(seated && o.hem>1) &&
    (hem===undefined || (hem===2?o.hem===1||o.hem===3:o.hem===hem)) &&
    (sleeve===undefined || sleeve<.14 || (o.sleeve>.84)===(sleeve>.84))
  let choice=outfits.filter(fits)
  if(!choice.length)choice=outfits.filter(o=>!!o.woman===woman && o.hem<2)
  let roll=detail()*choice.reduce((sum,o)=>sum+o.often,0)
  return outfits.indexOf(choice.find(o=>(roll-=o.often)<=0)??choice.at(-1))
}

// The face nearest to a known complexion, or one drawn at random. Earlier
// faces in the file are drawn a little more often.
export function faceFor(faces,tone,detail){
  const roll=detail()
  if(!tone)return Math.floor(faces.length*roll**1.35)
  const apart=f=>f.tone.reduce((sum,v,i)=>sum+Math.log(v/Math.max(.01,tone[i]))**2,0)
  return faces.map((f,i)=>[apart(f),i]).sort((a,b)=>a[0]-b[0])[Math.floor(roll*2)][1]
}
