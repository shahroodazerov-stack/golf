// The square-ended hospitality block and pitched canvas suites face the
// gallery. Their open sides are visible from above the fairway as well.
export function teeHouses(building){
  const plaster=0xe5e3da,side=0x838981,frame=0x686662,shade=0x2e3742
  function suite(x,d,aw,w,top,canvas){
    const {block,plane,triangle}=building(x,d,aw)
    const half=w*.5,rear=canvas?3.6:4.1
    block(0,0,-1.38,top,w,rear*2,canvas?0xc6cbcd:plaster,side)
    const window=canvas?0x293a43:0x374451
    for(let j=-half+.29;j<half-1.4;j+=1.81){
      block(j+.83,rear,top-2.03,top-.33,1.58,.12,window,shade)
      block(j+.8,rear+.07,top-.64,top-.59,1.73,.07,frame,frame)
      block(j+.74,rear+.09,top-2.14,top-2.02,1.79,.24,plaster,side)
    }
    block(half,-.5,top-2.3,top-.31,.12,rear*1.67,shade,shade)
    for(let k=-3;k<=3;k++){
      block(half+.12,.3+.967*k,-1.17,top,.088,.074,plaster,side)
    }
    block(half+.29,0,.03,.23,.74,rear*2+.18,frame,side)
    if(!canvas){
      block(0,0,top-.11,top+.09,w+.42,rear*2+.52,plaster,plaster,0xc9cece)
      block(half-.69,rear-.11,-.7,top+.07,1.48,.37,plaster,side)
      return
    }
    for(const sign of [-1,1]){
      const a=[-half-.2,top,sign*(rear+.28)],b=[half+.2,top,sign*(rear+.28)]
      const r=[half+.2,top+.94,0],l=[-half-.2,top+.94,0]
      plane(sign===1?0xdddfdc:0x959a9c,a,b,r,l)
      triangle(0xe1e5df,[sign*(half+.2),top,rear+.28],[sign*(half+.2),top,-rear-.28],sign===1?r:l)
      block(0,sign*(rear+.25),top-.16,top,w+.49,.16,plaster,side)
    }
  }
  suite(-19.45,62.76,-.106,6.86,2.52,false)
  suite(-20.28,72.75,-.128,7.36,2.81,false)
  for(let j=0;j<5;j++)suite(-25.83-j*5.21,83.3+j*10.14,-.232,8.77,2.38,true)
  // The low club building appears through the gap behind the pale trunks.
  const {block,plane,triangle}=building(22.12,91.6,.18)
  block(0,0,-1.55,2.91,8.7,12.32,0xf1eee6,0x999d99)
  block(.64,1.9,.4,2.68,2.4,9.21,0x404745,shade)
  block(0,0,2.84,3.02,9.41,12.84,shade,frame)
  const a=[-4.8,3.02,6.49],b=[4.8,3.02,6.49],p=[4.8,3.02,-6.49],q=[-4.8,3.02,-6.49]
  const t=[0,4.56,2.8],u=[0,4.56,-2.8]
  triangle(0x373a3a,a,b,t)
  triangle(0x454a47,p,q,u)
  plane(0x454b49,a,q,u,t)
  plane(0x343636,b,p,u,t)
}
