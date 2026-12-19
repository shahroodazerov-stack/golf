// The small groups beside the left bunker appear both in the wide chip
// and in the long-lens reaction across the cup. Use their positions in
// the first-green survey so the same shirts stay together as we pan.
const corner=[
  [-9.31,12.15,.913,0x97d1de,{trousers:0x7cbade,cap:0x477dbd,hem:1,rest:.22}],
  [-9.19,12.75,1.061,0x385175,{trousers:0xd9bb8d,cap:0x344768,hem:1,fitted:false,rest:.91,reaction:.04}],
  [-8.64,13.14,.91,0xeeeef1,{trousers:0x594682,rest:.31}],
  [-15.53,25.93,.906,0xb4392d,{rest:.13,skin:0x9c6045}],
  [-14.72,25.66,.872,0xc6beb5,{cap:0x334356,reaction:.93}],
  [-13.94,26.08,.947,0xd64135,{skin:0x8b523b,cap:null,rest:.48,reaction:.52}],
  [-13.77,26.94,.902,0x1c202b,{cap:0xf2ddcf,rest:.42}],
  [-13.09,27.59,.876,0xeeaeb4,{trousers:0x283141,rest:.12}],
  [-11.57,26.15,.905,0x51534a,{sleeve:.06,fitted:true,rest:.34,reaction:.08,cap:null,skin:0xefc5a5}],
  [-11.09,27.68,.949,0x242a35,{rest:.57,reaction:.96}],
  [-10.15,26.27,.931,0xe57628,{trousers:0x334157,cap:null,rest:.1,reaction:.44}],
  [-10.36,27.66,.877,0x8952a6,{fitted:true,cap:0xced5d7,rest:.96}],
  [-9.31,28.25,.908,0x525866,{rest:.56}],
  [-7.57,29.15,.945,0xcf4736,{sleeve:.95,trousers:0x4a4959,cap:0xe7e0d5,rest:.16,reaction:.09}],
  [-6.58,29.88,.907,0xe9e6df,{trousers:0x595581}],
  [-5.83,29.46,.903,0xa6a037,{cap:0x999ba1}],
  [-4.78,29.4,.931,0x5d6585,{trousers:0x324164}],
  [-3.85,29.51,.921,0xdfddd4,{cap:0x263a4a}],
  [-2.87,29.47,.94,0x994236,{cap:null}],
  [-2.2,29.17,.91,0x3b5d72,{trousers:0xabc0ad}],
  [-1.33,28.89,.944,0x724f31,{rest:.19}]
]

export function cornerGallery(c){
  return corner.map(([a,b,height,shirt,outfit])=>{
    const x=c.turn+.844*a+.537*b,d=c.length-.537*a+.844*b
    const yaw=Math.atan2(c.turn-x,d-c.length)
    return {x,d,yaw,style:{height,shirt,...outfit}}
  })
}
