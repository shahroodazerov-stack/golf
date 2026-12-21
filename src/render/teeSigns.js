// The tournament mark appears on the tee wall and the grandstand skirt.
// Draw it once in local, normalised units.
export function tournamentSeal(g,x,y,rx,ry){
  g.save()
  g.translate(x,y)
  g.scale(rx/100,ry/100)
  g.beginPath()
  g.arc(0,0,100,0,Math.PI*2)
  g.clip()
  g.fillStyle='#69b5cf'
  g.fillRect(-100,-100,200,200)
  g.fillStyle='#bde6e8'
  g.beginPath()
  g.moveTo(-104,48)
  g.lineTo(70,-21)
  g.lineTo(102,-20)
  g.lineTo(102,87)
  g.lineTo(-104,87)
  g.fill()
  g.fillStyle='#ebefbc'
  g.fillRect(-100,72,200,32)
  g.fillStyle='#92c35d'
  g.beginPath()
  g.moveTo(-100,73)
  g.lineTo(94,54)
  g.lineTo(102,68)
  g.lineTo(-100,91)
  g.fill()
  const ink='#1d2931'
  g.fillStyle=g.strokeStyle=ink
  g.beginPath()
  g.moveTo(-91,73)
  g.lineTo(-17,41)
  g.lineTo(15,39)
  g.lineTo(46,27)
  g.lineTo(79,56)
  g.lineTo(-100,79)
  g.fill()
  g.lineWidth=7
  g.beginPath()
  g.moveTo(10,45)
  g.bezierCurveTo(18,14,-11,11,-13,-5)
  g.moveTo(8,26)
  g.lineTo(26,-8)
  g.stroke()
  for(const [cx,cy,w,h] of [[-23,-9,21,6],[-9,-15,18,6],[-2,-9,21,7],[12,-11,16,6],[28,-6,14,5],[27,-2,10,6],[8,-3,15,9]]){
    g.beginPath()
    g.ellipse(cx,cy,w,h,0,0,Math.PI*2)
    g.fill()
  }
  g.fillStyle='#f8f9ef'
  g.font='bold 16px Arial'
  g.fillText('AT&T',0,-74)
  g.fillText('PEBBLE BEACH',0,-55)
  g.fillText('PRO-AM',0,-36)
  g.restore()
}

export function drawTeeWall(g){
  g.scale(1.5,1.5)
  g.fillStyle='#f6f7f3'
  g.fillRect(0,0,1024,512)
  g.fillStyle='#5398b4'
  g.fillRect(0,384,1024,128)
  tournamentSeal(g,719,213,117,171)
  tournamentSeal(g,591,448,42,62)
  g.fillStyle='#f2f2ed'
  g.font='bold 27px Arial'
  g.fillText('AT&T',687,412)
  g.fillText('PEBBLE BEACH',751,444)
  g.fillText('PRO-AM',704,477)
}

export function drawTeeMat(g,w,h,emblem){
  g.fillStyle='#1583b9'
  g.fillRect(0,0,w,h)
  g.strokeStyle='#9ebbc7'
  g.lineWidth=12
  g.strokeRect(0,0,w,h)
  g.save()
  g.translate(513,174)
  g.scale(1,2.04)
  emblem(g,-114,0,45)
  g.font='bold 68px Arial'
  g.fillStyle='#f3f8f8'
  g.fillText('AT&T',34,0)
  g.restore()
  g.fillStyle='#efd9bf'
  g.beginPath()
  g.moveTo(0,209)
  g.lineTo(374,199)
  g.lineTo(426,768)
  g.lineTo(0,768)
  g.fill()
  g.fillStyle='#172636'
  g.font='bold 44px Arial'
  g.fillText('PEBBLE BEACH',197,336)
  g.fillText('PRO-AM',197,418)
}

export function drawSaluteBoard(g,w,h){
  g.fillStyle='#eaf0f2'
  g.fillRect(0,0,w,h)
  for(const off of [0,1032]){
    tournamentSeal(g,83+off,147,69,72)
    g.fillStyle='#141d28'
    g.font='bold 63px Arial'
    g.fillText('AT&T',248+off,138)
    g.font='bold 26px Arial'
    g.fillText('PEBBLE BEACH',464+off,125)
    g.fillText('PRO-AM',427+off,157)
    g.font='bold 96px Arial'
    g.fillText('FedEx',854+off,138)
    g.fillRect(988+off,111,38,9)
    g.fillRect(1002+off,111,10,53)
  }
}
