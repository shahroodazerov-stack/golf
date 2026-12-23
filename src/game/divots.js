// Divots that the field has left in mown turf. The ground shader paints them
// and a live ball can come to rest in one, so both work from the same numbers.
// The shader counts in single precision, and so does the copy here.
const {fround:f}=Math
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const fract=x=>f(x-Math.floor(x))

// Where the field has played from this week: how far the drives finish, how
// wide they spread, how often a second shot is laid up, and whether irons are
// hit from the tee.
export function wearOf(c){
  if(c.par===3)return [0,1,0,1]
  // Drives are laid up short of a cliff or a bunker that crosses the hole.
  const mown=d=>c.surface(c.center(d),-d)==='Fairway'
  let drive=Math.min(258,c.length-72)
  while(drive>200&&![-20,-10,0,10,20].every(d=>mown(drive+d)))drive-=5
  return [drive,c.par===5?42:34,c.par===5?.85:.3,0]
}

// Three numbers from 0 to 1 for a square metre.
function lots(x,y){
  let a=fract(f(f(x)*f(.1031))),b=fract(f(f(y)*f(.1030))),c=fract(f(f(x)*f(.0973)))
  const d=f(f(a*f(b+f(33.33)))+f(f(b*f(a+f(33.33)))+f(c*f(c+f(33.33)))))
  a=f(a+d);b=f(b+d);c=f(c+d)
  return [fract(f(f(a+b)*c)),fract(f(f(a+c)*b)),fract(f(f(b+c)*a))]
}
function patches(x,y){
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,s=u*u*(3-2*u),t=v*v*(3-2*v)
  const at=(a,b)=>lots(i+a,j+b)[0]
  return (at(0,0)*(1-s)+at(1,0)*s)*(1-t)+(at(0,1)*(1-s)+at(1,1)*s)*t
}

// The same in the shader. Share of square metres with a divot in them.
export const fieldCode=/* glsl */`
  vec3 lots(vec2 p){
    vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yxz+33.33);
    return fract((h.xxy+h.yzz)*h.zyx);
  }
  float patches(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(lots(i).x,lots(i+vec2(1.,0.)).x,f.x),mix(lots(i+vec2(0.,1.)).x,lots(i+1.).x,f.x),f.y);
  }
  float struck(vec2 q){
    float r=distance(q,cup.xz),d=(-q.y-wear.x)/wear.y,l=(r-86.)/24.;
    float often=.05+.8*exp(-d*d)+wear.z*.55*exp(-l*l)+.2*smoothstep(44.,24.,r);
    // On a short hole they lie in rows behind and before today's markers.
    if(wear.w>.5)often=.05*smoothstep(60.,30.,r)+.95*smoothstep(1.5,2.4,length(q))*smoothstep(9.,5.,abs(q.y))*smoothstep(4.4,2.6,abs(q.x));
    // They lie in herds a few metres across.
    float herd=.65*patches(q*.31+211.3)+.35*patches(q*.83+97.7);
    return often*mix(.22,1.,max(smoothstep(.44,.6,herd),.4*wear.w));
  }
`

// Asks for the divot at a point of a hole: what became of it, how old it is
// from 0 to 1, and how far down a ball drops, in metres.
export function divotField(c){
  const wear=wearOf(c),{pin}=c
  function struck(x,y){
    const r=Math.hypot(x-pin.x,y-pin.z),d=(-y-wear[0])/wear[1],l=(r-86)/24
    let often=.05+.8*Math.exp(-d*d)+wear[2]*.55*Math.exp(-l*l)+.2*smooth(44,24,r)
    if(wear[3])often=.05*smooth(60,30,r)+.95*smooth(1.5,2.4,Math.hypot(x,y))*smooth(9,5,Math.abs(y))*smooth(4.4,2.6,Math.abs(x))
    const herd=.65*patches(x*.31+211.3,y*.31+211.3)+.35*patches(x*.83+97.7,y*.83+97.7)
    return often*(.22+.78*Math.max(smooth(.44,.6,herd),.4*wear[3]))
  }
  return (x,y)=>{
    const often=struck(x,y)
    if(often<.012)return null
    for(let j=0;j<2;j++)for(let i=0;i<2;i++){
      const cx=Math.floor(x-.5)+i,cy=Math.floor(y-.5)+j,h=lots(cx+113,cy+113)
      if(h[2]>often)continue
      const dx=x-cx-.5-(h[0]-.5)*.86,dy=y-cy-.5-(h[1]-.5)*.86
      if(dx*dx+dy*dy>.02)continue
      const k=lots(cx-59,cy-59),turn=(k[0]-.5)*.5,far=Math.hypot(pin.x-cx,pin.z-cy)
      const ax=(pin.x-cx)/far,ay=(pin.z-cy)/far,cos=Math.cos(turn),sin=Math.sin(turn)
      // A column-major matrix in the shader.
      const ux=cos*ax-sin*ay,uy=sin*ax+cos*ay,size=.72+.48*k[1]
      const u=(dx*ux+dy*uy)/(.088*size),v=(dy*ux-dx*uy)/(.024*size)
      if(Math.abs(u)>.92||Math.abs(v)>.8*(1-.45*u*u))continue
      const kind=k[2]<=.66?'filled':k[2]<.9?'old':'open'
      return {kind,age:fract(k[2]*7.13),drop:{filled:.005,old:.004,open:.013}[kind]}
    }
    return null
  }
}
