import {smooth} from './physics.js'

// Time is the original broadcast clock at 30 fps. The three pulses are
// editing cues, independent of the machine's actual loading progress.
const interruptions=[[40932,40945,40948],[41121,41135,41150],[41213,41227,41229]]
export function postRound(frame){
  if(!(frame>=40913))return
  const lobby=frame>=41826
  const results=frame>=41520&&!lobby
  const pulse=interruptions.find(([a,,end])=>frame>=a&&frame<end+3)
  const load=pulse?smooth(pulse[0],pulse[1],frame)*smooth(pulse[2]+3,pulse[2]-.7,frame):0
  const focus=smooth(41258,41267,frame)
  return {
    name:lobby?'club':results?'results':'peninsula',
    through:18,course:results,player:0,aim:0,brightness:1,
    age:lobby?frame-41826:results?frame-41520:frame-40913,
    load,focus,post:true,
    progress:frame>=41266&&frame<41514,
    reward:results?smooth(41630,41658,frame)*smooth(41778,41730,frame):0
  }
}
