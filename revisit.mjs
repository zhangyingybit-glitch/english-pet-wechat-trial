// Older learning stages run on a disposable copy. Persist only the live lesson.
export function earlierStage(live,from){
 if(!Number.isInteger(from)||from<1||from>4||from>live.step||live.phase==='summary')return null
 const copy=structuredClone(live)
 copy.replay=true
 copy.step=from-1
 if(copy.step===0)copy.heard=0
 if(copy.step<=1)Object.assign(copy,{normal:false,slow:false,autoStars:false,stars:0,fallbackRead:false})
 if(copy.step<=2)Object.assign(copy,{parts:0,blend:false})
 return copy
}
export const caughtUp=(live,replay)=>!!live&&replay.step>=live.step
