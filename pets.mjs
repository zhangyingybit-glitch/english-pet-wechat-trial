import {levels} from './lesson.mjs?v=11'
export const companions=[
 {name:'雾灯狐',stages:levels,folder:'pet/',ext:'.jpg',finish:'九尾绽放，雾灯狐长大啦！'},
 {name:'星辰飞龙',stages:levels.map(([file,,xp],i)=>[file,['龙蛋','幼龙','翼芽','初飞','探路','星翼'][i],xp]),folder:'pet/dragon/',ext:'.webp',finish:'星翼展开，星辰飞龙长大啦！'}
]
export const petStage=(mode,xp)=>Math.max(0,companions[mode].stages.findLastIndex(x=>x[2]<=xp))
export function petImage(mode,file,thumb=false){const p=companions[mode];return p.folder+file+(mode===1&&thumb?'-thumb':'')+p.ext}
