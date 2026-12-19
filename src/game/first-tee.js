import { smooth } from './physics.js'

// Distance to the edge of the opening tee. The mower runs just
// right of the shot line and rounds both corners above the bank.
export function teeMargin(x,d) {
  const u=Math.abs(x-.048-.026*d)-2.025,v=Math.abs(d-.51)-3.37
  return Math.hypot(Math.max(0,u),Math.max(0,v))+Math.min(0,Math.max(u,v))-1.08
}

export function firstTeeGrade(course,x,d,grass,edge) {
  // Level between the markers, then a raised lip of longer turf.
  const shoulder=.392*smooth(3.18,4.55,x)*(1-smooth(5,15,d))
  const swale=.16*smooth(3.23,4.85,-x)*(1-smooth(3,9,d))
  const shelf=smooth(11,20,d)*smooth(42,28,d)*smooth(5,3,Math.abs(x))
  const bank=smooth(6,11,d)*smooth(22,13,d)*smooth(1.6,3.75,-x)
  const terraces=smooth(8,14,d)*smooth(50,36,d)
  const rails=smooth(4.32,7.3,-x)+smooth(4.49,6.74,x)*smooth(20,12,x)
  let h=grass-shoulder-swale+shelf*(-.025-grass)+.18*bank-.48*rails*terraces
  if(d<5.2&&d>-3&&Math.abs(x)>1.2){
    const lip=smooth(.01,.42,edge)*smooth(1.4,.66,edge)
    h+=(x<0?.066:.024)*lip*smooth(1.2,2.4,Math.abs(x))*smooth(-3,-.7,d)*smooth(5.2,3.6,d)
  }
  // The tee overlooks a short retaining wall on the left and the
  // inside bend of the cart path on the right.
  if(x<-4.7&&d<12.2){
    const wall=smooth(4.7,6.86,-x)*smooth(10,8,-x)*smooth(3.75,6.2,d)*smooth(12.2,11.4,d)
    h+=Math.min(0,-.408-.107*smooth(8.1,11.4,d)-h)*wall
  }
  if(x>0&&d>4.09&&d<26){
    // Keep the inside of the turn low enough to see the curb from
    // the markers, then narrow the verge around the lower platform.
    const cross=x-course.path(d)
    const verge=smooth(15,10,d)+.87*smooth(11.9,8.2,d)
    const road=smooth(-2.54-.79*verge,-1.16-.98*verge,cross)*
      smooth(3.67,1.16,cross)*smooth(4.09,5.91,d)*smooth(26,20,d)
    h+=(-.389-.271*smooth(6.3,10.75,d)-.013*cross-h)*road
  }
  // The gallery stands in two shallow swales below the tee.
  const left=smooth(6.2,8.8,-x)*smooth(20,15,-x)
  const right=smooth(1.21,5.71,x)*smooth(12,7.3,x)
  h-=.46*left*smooth(10.9,14.1,d)*smooth(48,32,d)
  h+=(-1.92+.009*(d-37)-h)*right*smooth(18,30,d)*smooth(51.8,41,d)
  return h
}
