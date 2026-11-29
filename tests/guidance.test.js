import test from 'node:test';
import assert from 'node:assert/strict';
import {startLesson,startVaultReview,judge,move,follow,beginDaily,createPlan,chooseTraining} from '../dist/lesson.js';
import {emptyProfile,mergeProfiles,validateProfile} from '../dist/profile-data.js';
import {reconcileVocabulary} from '../dist/vocabulary.js';
import {canAutoplay,pronunciationPlan} from '../dist/audio-sequence.js';
import {seedGuidance,armGuidance} from '../dist/guidance.js';

test('every answer stage records misses and later reviews automatically guide only those words',()=>{
 for(const stage of ['check','screen','groupReview','listen','box','mixed','all','post','daily']){
  const p=emptyProfile();const s=stage==='daily'?startVaultReview(0,['apple']):startLesson(0);p.lesson=s;
  if(stage!=='daily'){s.groups=[['apple']];s.trained=['apple'];move(s,stage,['apple']);}
  judge(s,false);reconcileVocabulary(p);
  assert.equal(p.vocabulary.guidance.apple.needed,true,stage);
  const review=startVaultReview(0,['apple','banana'],p.vocabulary.guidance);
  review.queue=['apple','banana'];review.pos=0;review.aid=null;armGuidance(review);
  assert.equal(canAutoplay(review,false),true,stage);
  assert.deepEqual(pronunciationPlan(review,['en'],['zh']).recordings,[['en'],['en'],['zh']]);
  follow(review);assert.equal(review.aid.step,2);assert.equal(canAutoplay(review,true),false);
  judge(review,true);assert.equal(review.queue[review.pos],'banana');assert.equal(review.aid,null);assert.equal(canAutoplay(review,true),false);
 }
});
test('screened unfamiliar words enter group review directly, including restored affected courses',()=>{
 const s=startLesson(0);move(s,'screen',['apple','banana']);judge(s,false);judge(s,false);
 assert.equal(chooseTraining(s,2),true);
 for(let i=0;i<10;i++)follow(s);
 assert.equal(s.stage,'groupReview');assert.equal(s.aid,null);assert.equal(canAutoplay(s),true);
 s.aid={step:0};armGuidance(s);assert.equal(s.aid,null);
 judge(s,false);assert.equal(s.pos,1);assert.equal(s.aid,null);
 assert.equal(s.guidance.apple.needed,true);
 const later=startVaultReview(0,['apple'],s.guidance);assert.equal(later.aid.step,0);
});
test('saved screening errors never insert remedial steps into other new-lesson stages',()=>{
 const s=startLesson(0);s.seen={apple:false};seedGuidance(s,{});
 for(const stage of ['groupReview','listen','box','mixed','all']){
  move(s,stage,['apple']);assert.equal(s.aid,null,stage);
  assert.equal(canAutoplay(s,true),stage!=='box',stage);
 }
});
test('scheduled and bank-scoped reviews are silent before an error, then guide and return to student recall',()=>{
 const s=startVaultReview(0,['apple']);assert.equal(s.aid,null);assert.equal(canAutoplay(s,true),false);
 judge(s,false);assert.equal(s.aid.step,0);assert.equal(canAutoplay(s,false),true);
 follow(s);assert.equal(s.aid.step,2);assert.equal(canAutoplay(s,true),false);
 judge(s,false);assert.equal(s.aid.step,0);follow(s);judge(s,true);assert.equal(s.stage,'reviewDone');
 const lesson=startLesson(0);lesson.trained=['apple'];lesson.completedAt=Date.now();createPlan(lesson,'19:00');
 assert.equal(beginDaily(lesson,1),true);assert.equal(lesson.aid,null);assert.equal(canAutoplay(lesson,true),false);
});
test('paper-box red-word return practice automatically guides after the two silent answer rounds',()=>{
 const s=startLesson(0);s.trained=['apple'];s.groups=[['apple']];move(s,'box',['apple']);
 judge(s,true);assert.equal(s.round,2);assert.equal(canAutoplay(s,true),false);
 judge(s,false);assert.equal(s.round,3);assert.equal(s.aid.step,0);assert.equal(canAutoplay(s,false),true);
});
test('guided practice stops autoplay for the self-recall step in every answer stage',()=>{
 for(const stage of ['groupReview','listen','box','mixed','all','daily']){
  const s=startLesson(0);move(s,stage,['apple']);s.aid={step:0};
  assert.equal(canAutoplay(s,false),true);follow(s);assert.equal(canAutoplay(s,true),false);
 }
});
test('new correct recall clears the guidance request without losing the original score or resurrecting a stale failure',()=>{
 const old=emptyProfile();old.lesson=startLesson(0);old.lesson.trained=['apple'];move(old.lesson,'post',['apple']);judge(old.lesson,false);reconcileVocabulary(old);
 const fixed=structuredClone(old);fixed.reviewSession=startVaultReview(0,['apple'],fixed.vocabulary.guidance);
 follow(fixed.reviewSession);judge(fixed.reviewSession,true);reconcileVocabulary(fixed);
 assert.equal(fixed.vocabulary.guidance.apple.needed,false);assert.equal(fixed.lesson.post.apple,false);
 const merged=mergeProfiles([old,fixed,old]);assert.equal(merged.vocabulary.guidance.apple.needed,false);
 const restored=validateProfile(merged);const next=startVaultReview(0,['apple'],restored.vocabulary.guidance);assert.equal(next.aid,null);
});
test('old records recover outstanding errors but successful post-tests and completed remedial reviews clear them',()=>{
 const p=emptyProfile();p.lesson=startLesson(0);p.lesson.seen={apple:false,banana:false};p.lesson.post={apple:true,banana:false};p.lesson.completedAt=Date.now();
 reconcileVocabulary(p);assert.equal(p.vocabulary.guidance.apple.needed,false);assert.equal(p.vocabulary.guidance.banana.needed,true);
 const s=startVaultReview(0,['banana']);seedGuidance(s,p.vocabulary.guidance);armGuidance(s);assert.equal(s.aid.step,0);
 assert.throws(()=>validateProfile({...p,vocabulary:{...p.vocabulary,guidance:{apple:{needed:'yes',at:1}}}}));
});
