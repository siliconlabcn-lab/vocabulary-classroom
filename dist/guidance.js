// Last recall decisions are merged separately from course scores and round counts.
export function validGuidance(value) {
  return value && typeof value==='object' && !Array.isArray(value) && Object.keys(value).length<=20000 &&
    Object.entries(value).every(([word,event])=>word.length<=500 && event && typeof event.needed==='boolean' && Number.isSafeInteger(event.at) && event.at>=0);
}

export function mergeGuidance(...maps) {
  const result=new Map();
  for(const map of maps)for(const [word,event] of Object.entries(map || {})) {
    if(!event || typeof event.needed!=='boolean' || !Number.isFinite(event.at))continue;
    const old=result.get(word);
    // If simultaneous devices disagree, keep the request for another practice.
    if(!old || event.at>old.at || event.at===old.at && event.needed)result.set(word,{needed:event.needed,at:event.at});
  }
  return Object.fromEntries(result);
}

export function markGuidance(lesson,word,needed) {
  lesson.guidance ||= {};
  const at=Math.max(Date.now(),(lesson.guidance[word]?.at || 0)+1);
  Object.defineProperty(lesson.guidance,word,{value:{needed,at},enumerable:true,writable:true,configurable:true});
}

export function lessonGuidance(lesson) {
  const explicit=lesson.guidance || {},legacy=new Map();
  const base=lesson.startedAt || 0;
  const put=(word,needed,at)=>{
    if(Object.hasOwn(explicit,word))return;
    const old=legacy.get(word);legacy.set(word,{needed,at:Math.max(Math.floor(at),old?old.at+1:0)});
  };
  for(const results of [lesson.diagnostic,lesson.seen])for(const [word,correct] of Object.entries(results || {}))put(word,!correct,base);
  for(const word of lesson.deferred || [])put(word,true,base);
  for(const [word,correct] of Object.entries(lesson.post || {}))put(word,!correct,lesson.completedAt || lesson.updatedAt || base);
  for(const day of lesson.daily || [])for(const word of day.missed || []){
    put(word,!day.completedAt || (day.skipped || []).includes(word),day.completedAt || lesson.updatedAt || base);
  }
  return mergeGuidance(Object.fromEntries(legacy),explicit);
}

export function seedGuidance(lesson,guidance) {
  const words=new Set([...lesson.trained,...lesson.queue,...lesson.picked,...Object.keys(lesson.seen || {})]);
  const relevant=Object.fromEntries(Object.entries(guidance || {}).filter(([word])=>words.has(word)));
  lesson.guidance=mergeGuidance(lessonGuidance(lesson),relevant);
}

export function armGuidance(lesson) {
  // Resume an affected course directly in the ordinary group review too.
  if(lesson.stage==='groupReview')lesson.aid=null;
  // Screening answers are for later remedial review, not extra new-lesson steps.
  if(!lesson.aid && lesson.stage==='daily' && lesson.guidance?.[lesson.queue[lesson.pos]]?.needed)lesson.aid={step:0};
}
