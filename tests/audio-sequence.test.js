import test from 'node:test';
import assert from 'node:assert/strict';
import {NORMAL_RATE,QUICK_RATE,pronunciationPlan,canAutoplay,trimRange,joinedWave} from '../dist/audio-sequence.js';
import {DRILLS} from '../dist/lesson.js';
const en=['english'],zh=['chinese'];
test('meaning follow-along says English English Chinese at 1.8x, without a duplicated meaning',()=>{
  for(const drill of [DRILLS[2],DRILLS[3]])assert.deepEqual(pronunciationPlan({stage:'learn'},en,zh,drill),{recordings:[en,en,zh],rate:QUICK_RATE});
  assert.deepEqual(pronunciationPlan({},en,zh,DRILLS[1]),{recordings:[en,en,en],rate:NORMAL_RATE});
  assert.deepEqual(pronunciationPlan({aid:{step:0}},en,zh,DRILLS[2]),{recordings:[en,en,zh],rate:NORMAL_RATE});
  assert.deepEqual(pronunciationPlan({},en,null,DRILLS[2]).recordings,[en,en]);
});
test('only the paper box and ordinary after-class review suppress automatic playback',()=>{
  for(const stage of ['box','daily'])assert.equal(canAutoplay(stage),false);
  for(const stage of ['check','screen','learn','groupReview','listen','mixed','all','post']){
    assert.equal(canAutoplay(stage),true);
    assert.equal(canAutoplay({stage,aid:null},false),false);
  }
});
function buffer(samples,rate=1000){return {sampleRate:rate,length:samples.length,duration:samples.length/rate,numberOfChannels:1,getChannelData:()=>Float32Array.from(samples)};}
test('trimming stays inside the word boundary and concatenation inserts no artificial gap',()=>{
  const data=new Array(1000).fill(0);data.fill(0.5,100,200);data.fill(-0.5,800,900);
  const b=buffer(data);const [from,to]=trimRange(b,0,0.4);assert.equal(from,75);assert.equal(to,225);assert.ok(to<800);
  const wave=joinedWave([{buffer:b,start:0,end:0.4},{buffer:b,start:0.7,end:1}]);
  const view=new DataView(wave);assert.equal(view.getUint32(40,true),300*2);
  assert.equal(view.getUint32(24,true),1000);assert.ok(view.getInt16(44+50*2,true)>0);assert.ok(view.getInt16(44+200*2,true)<0);
  assert.throws(()=>trimRange(b,0.5,0.4));
});

test('guided corrections are the exception to silent reviews and the normal autoplay preference',()=>{
 for(const stage of ['daily','box','mixed','all','groupReview','listen']){
  assert.equal(canAutoplay({stage,aid:{step:0}},false),true);
  assert.equal(canAutoplay({stage,aid:{step:1}},true),true);
  assert.equal(canAutoplay({stage,aid:{step:2}},false),false);
 }
 assert.equal(canAutoplay({stage:'daily',aid:null},true),false);
});
