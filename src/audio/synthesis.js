// Procedural PCM at the same analysis rate as the uploaded soundtrack.
// Only the spectral peaks and approximate envelopes inform these voices.
import { random } from '../game/course.js'

export const rate=24000
const tau=2*Math.PI
const sample=t=>Math.round(rate*t)
const fade=t=>Math.min(1,Math.max(0,t))

// Two-pole bandpass driven by uncorrelated noise. A higher Q yields the
// narrow whistling components of a swing or a distant crowd.
function band(rng,hz,q){
  const w=tau*hz/rate,a=Math.sin(w)/(2*q)
  const b=2*Math.cos(w)/(1+a),c=(a-1)/(1+a),gain=Math.sqrt(a)/(1+a)
  let in1=0,in2=0,y1=0,y2=0
  return ()=>{
    const n=rng()*2-1
    const y=gain*(n-in2)+b*y1+c*y2
    in2=in1;in1=n;y2=y1;y1=y
    return y
  }
}

function ring(out,start,hz,decay,amount,phase=0){
  const k=sample(start),end=Math.min(out.length,k+sample(decay*8))
  const a=tau*hz/rate,loss=Math.exp(-1/(rate*decay))
  for(let i=k;i<end;i++){
    out[i]+=amount*Math.sin(phase)
    phase+=a
    amount*=loss
  }
}

function burst(out,rng,start,hz,q,decay,level){
  const noise=band(rng,hz,q),loss=Math.exp(-1/(rate*decay))
  const k=sample(start),end=Math.min(out.length,k+sample(decay*7))
  for(let i=k;i<end;i++){
    out[i]+=level*noise()
    level*=loss
  }
}

function impact(out,rng,name){
  const wood=name==='wood',driver=name==='driver',iron=name==='iron'
  if(wood||driver||iron){
    const tick=driver?5563:wood?5393:4140
    burst(out,rng,0,tick,1.15,.0042,.58)
    burst(out,rng,.003,7560,.9,.019,.123)
    burst(out,rng,.0007,1510,1.7,.009,.167)
    ring(out,0,tick,.0041,driver?.36:.139)
    ring(out,.0003,2900,.0164,driver?.158:.103)
    ring(out,.001,driver?5800:6017,.009,.097)
    ring(out,.002,620,.013,.061)
    ring(out,.001,237,.014,.049)
    if(iron)burst(out,rng,.008,620,.59,.033,.11)
  }else if(name==='putt'){
    burst(out,rng,0,2350,.86,.006,.097)
    ring(out,0,1114,.008,.073)
    ring(out,.0002,3660,.019,.018)
    ring(out,.001,462,.015,.037)
  }else if(name==='cup'){
    for(const t of [0,.026,.049,.096,.139]){
      const v=.85-4*t
      ring(out,t,662+rng()*107,.014,.097*v)
      ring(out,t,1511,.023,.054*v)
      burst(out,rng,t,3300,1.2,.013,.129*v)
    }
  }else if(name==='bounce'){
    burst(out,rng,0,420,.82,.018,.144)
    ring(out,.001,149,.013,.119)
    burst(out,rng,.005,2600,.75,.018,.031)
  }else if(name==='splash'){
    burst(out,rng,0,508,.67,.15,.184)
    burst(out,rng,.018,3180,.6,.21,.093)
    for(let i=0;i<46;i++)ring(out,.32*rng(),617+2120*rng(),.012,.004+rng()*.008)
  }else if(name==='leaves'){
    // Dozens of small dry slaps, densest as the ball goes in.
    for(let i=0;i<34;i++){
      const t=.3*rng()**1.6
      burst(out,rng,t,2300+4700*rng(),.8,.005+.012*rng(),.055*(1-2.2*t)*(.4+.6*rng()))
    }
  }else if(name==='wood-hit'){
    // A limb is stiff and damp: a hard knock with two low modes under it.
    burst(out,rng,0,1720,1.1,.004,.32)
    ring(out,0,412,.026,.21)
    ring(out,.0004,869,.015,.13)
    ring(out,.001,187,.032,.09)
    burst(out,rng,.012,3900,.7,.03,.028)
  }else if(name==='stick'){
    // The staff is a hollow tube held in the cup, so it rattles after.
    burst(out,rng,0,3100,1.2,.003,.2)
    ring(out,0,1240,.045,.1)
    ring(out,.0002,3385,.031,.066)
    ring(out,.0005,415,.05,.05)
    for(const t of [.031,.058,.09])ring(out,t,702+90*rng(),.013,.05*(1-7*t))
  }
}

function swing(out,rng){
  const lo=band(rng,526,4.7),hi=band(rng,763,6.9),hiss=band(rng,1250,.75)
  for(let i=0;i<out.length;i++){
    const t=i/rate
    const gain=Math.exp(-((t-.153)**2)/.0038)
    const k=fade((t-.086)/.13)
    out[i]=gain*(.088*((1-k)*lo()+k*hi())+.022*hiss())
  }
}

function ambience(out,rng,sea){
  const breath=band(rng,114,.72),trees=band(rng,1950,.7),far=band(rng,596,3.6)
  const period=tau/out.length
  for(let i=0;i<out.length;i++){
    const t=i*period
    const wind=.82+.17*Math.sin(3*t)+.12*Math.sin(7*t)
    const surf=sea?.5+.5*Math.sin(2*t):0
    out[i]=.0042*breath()*wind+.0016*trees()*wind+.0041*far()+surf*(.012*breath()+.004*trees())
  }
  // Occasional double chirps in the trees.
  for(let i=0;i<4;i++){
    const at=sample(1.67+2.75*i+.92*rng())
    for(let k=0;k<2;k++){
      let phase=0
      for(let j=0;j<sample(.134);j++){
        const u=j/sample(.134)
        const f=2610+i*160+(k?630:-450)*u+55*Math.sin(12*u)
        phase+=tau*f/rate
        out[at+sample(.21*k)+j]+=.00095*Math.sin(phase)*Math.sin(Math.PI*u)**2
      }
    }
  }
  const n=sample(.024)
  for(let i=0;i<n;i++){
    out[i]*=i/n
    out[out.length-i-1]*=i/n
  }
}

function gallery(out,rng){
  const low=band(rng,312,1.8),mid=band(rng,582,4.6),high=band(rng,839,3.7)
  const air=band(rng,3080,.92)
  for(let i=0;i<out.length;i++){
    const t=i/rate
    const swell=fade(t/.89)*Math.exp(-Math.max(0,t-1.86)*.76)
    out[i]=swell*(.024*low()+.046*mid()+.025*high()+.011*air())
  }
  // Individual spectators start clapping at different times, with distinct
  // cadence, hand resonances, volume and small timing errors.
  for(let i=0;i<142;i++){
    const interval=.189+.29*rng(),f=760+1630*rng()
    const level=.004+.117*rng()**19
    const last=1.54+3.45*rng()
    for(let t=.68+.79*rng();t<last;t+=interval+.053*(rng()-.5)){
      const v=level*(.45+.55*rng())*fade((last-t)*1.86)
      burst(out,rng,t,f,1.47,.008,v)
      burst(out,rng,t+.002,4600,.82,.014,v*.54)
    }
  }
  for(let i=0;i<15;i++){
    const k=sample(.23+rng()*1.51),n=sample(.22+rng()*.64)
    const pitch=410+423*rng()
    let phase=0
    for(let j=0;j<n;j++){
      const u=j/n
      phase+=tau/rate*pitch*(1+.23*Math.sin(Math.PI*u)+.01*Math.sin(u*28))
      out[k+j]+=.0089*(Math.sin(phase)+.3*Math.sin(2*phase))*Math.sin(Math.PI*u)**2
    }
  }
  for(let i=0;i<sample(.4);i++)out[out.length-1-i]*=i/sample(.4)
}

// Closing music, reward effects and lobby groove on one sample clock.
// Times here are seconds from frame 40890, just before the last putt.
function closing(out,rng,side){
  const pan=side?1:-1
  function strings(t,len,notes,level){
    for(const [j,hz] of notes.entries()){
      const k=sample(t+.019*rng())
      const count=sample(len)
      const f=hz*(1+.0029*pan*(j%2?-1:1))
      const amplitude=level/(1+j*.41)
      const phase=rng()*tau
      for(let i=0;i<count;i++){
        const u=i/rate
        const p=phase+tau*f*u+.045*Math.sin(33*u+phase)
        const bow=Math.sin(p)+.38*Math.sin(2*p)+.23*Math.sin(3*p)+.14*Math.sin(5*p)
        const envelope=fade(u/.34)*fade((len-u)/.57)
        out[k+i]+=amplitude*bow*envelope*(.89+.11*Math.sin(u*5.1+phase))
      }
    }
  }
  function drum(t,hz,level,decay){
    const k=sample(t)
    let phase=0
    for(let i=0;i<sample(decay*6)&&i+k<out.length;i++){
      const u=i/rate
      phase+=tau*hz/rate*(1+2.04*Math.exp(-u*69))
      out[k+i]+=level*Math.exp(-u/decay)*Math.sin(phase)
    }
  }
  function sweep(t,len,hz,level){
    const noise=band(rng,hz,.72)
    const k=sample(t)
    for(let i=0;i<sample(len);i++){
      const p=i/(len*rate)
      out[k+i]+=noise()*level*Math.sin(Math.PI*p)**3
    }
  }
  const d=[73.42,146.83,220,293.66,349.23,440]
  strings(2.34,4.31,d,.0075)
  strings(6.11,3.07,[73.42,110,220,293.66,439.99],.0093)
  strings(8.66,3.47,[73.42,146.83,220,349.23,440,587.33],.0097)
  strings(11.6,2.36,[61.74,123.47,164.81,220,246.94,369.99],.0108)
  strings(13.47,2.66,[82.41,164.81,220,329.63,493.88],.0114)
  strings(15.47,2.76,[97.99,146.83,196,293.66,392],.0116)
  strings(17.71,1.95,[110,164.81,220,329.63,440],.0157)
  strings(18.79,2.8,d,.024)
  for(let i=0;i<28;i++){
    const t=3.22+i*.602
    drum(t,52+.8*pan,i%4?.013:.023,.128)
    const note=[146.83,220,293.66,220][i%4]
    ring(out,t,note,.136,.013)
    ring(out,t+.29,note*2,.099,.006)
  }
  sweep(17.81,1.71,2980,.011)
  sweep(18.48,1.54,6010,.005)
  for(let i=0;i<4;i++)ring(out,18.99+.13*i,[294,349,440,587][i],.37,.008+.0013*i)
  drum(20.12,58,.066,.32)
  ring(out,20.15,117,.37,.028)
  burst(out,rng,20.125,3250,.52,.05,.042)
  // Two progressive swells resolve into the pack reveal.
  sweep(22.22,1.6,1500,.006)
  burst(out,rng,23.08,5810,.68,.56,.019)
  drum(23.08,48,.045,.46)
  sweep(24.52,1.44,1508,.008)
  let phase=0
  for(let i=0;i<sample(1.72);i++){
    const t=i/rate
    phase+=tau/rate*(31+45*Math.exp(-t*1.9))
    out[sample(25.13)+i]+=.079*Math.sin(phase)*fade(t/.19)*fade((1.72-t)/1.12)
  }
  for(const [i,hz] of [1046.5,1374,2093,4562,2184].entries()){
    ring(out,25.43+.067*i,hz+pan*1.1,i===0?1.51:.74,.0058-i*.00053)
  }
  for(const t of [28.06,29.6]){
    drum(t,58,.06,.088)
    ring(out,t,349,.126,.01)
    burst(out,rng,t,3600,.61,.017,.036)
  }
  const pulse=30/132
  for(let i=0;i<21;i++){
    const t=30.161+pulse*i
    if(i%4===0||i%8===5)drum(t,44,.102,.087)
    if(i%4===2){
      burst(out,rng,t,3520,.56,.026,.056)
      ring(out,t,1090,.072,.021)
      ring(out,t+.007,1291,.049,.014)
    }
    burst(out,rng,t,7182,1.1,.022,i%2?.019:.007)
    const bass=[87.31,87.31,77.78,87.31,87.31,87.31,65.41,49,98,87.31,77.78,87.31,98,98,98,65.41][i%16]
    ring(out,t,bass,.163,.059)
    ring(out,t,bass*3,.095,.013)
    if(i%2===1)ring(out,t,1046.5*(i%4===3?1.5:1),.076,.006)
  }
  for(let i=0;i<sample(.044);i++)out[out.length-1-i]*=i/sample(.044)
}

export function synthesize(name,seed=731){
  const ambient=name==='wind'||name==='coast'
  const applause=name==='gallery'
  const duration=name==='closing'?1046/30:ambient?13:applause?5.7:name==='splash'?1.6:name==='swing'?.32:.48
  const stereo=[]
  for(let side=0;side<2;side++){
    const rng=random(seed+side*821)
    const out=new Float32Array(sample(duration))
    if(name==='closing')closing(out,rng,side)
    else if(ambient)ambience(out,rng,name==='coast')
    else if(applause)gallery(out,rng)
    else if(name==='swing')swing(out,rng)
    else impact(out,rng,name)
    if(!ambient){
      // Sparse early reflections off the tree line and the grandstand.
      for(const [ms,gain] of [[28,.119],[59,.086],[94,.064],[153,.031]]){
        const delay=sample(.001*(ms+rng()*7))
        for(let i=delay;i<out.length;i++)out[i]+=out[i-delay]*gain
      }
    }
    for(let i=0;i<out.length;i++)out[i]=Math.tanh(out[i])
    stereo.push(out)
  }
  return stereo
}
