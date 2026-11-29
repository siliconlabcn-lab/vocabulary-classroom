import test from 'node:test';
import assert from 'node:assert/strict';
import {playPronunciation,stopPronunciation} from '../dist/audio-player.js';
test('a complete preloaded clip plays at the requested rate with pitch preserved; stopping cancels stale callbacks',async()=>{
  const old={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch};
  let media,requested=[];
  globalThis.window={AudioContext:class{async resume(){} async decodeAudioData(){const data=new Float32Array(2400).fill(0.4);return {duration:0.1,length:2400,sampleRate:24000,numberOfChannels:1,getChannelData:()=>data};}}};
  globalThis.document={createElement(){media={src:'',paused:true,playbackRate:1,preservesPitch:false,async play(){this.paused=false},pause(){this.paused=true},removeAttribute(){this.src=''},load(){}};return media;},body:{append(){}}};
  globalThis.fetch=async path=>{requested.push(path);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}};
  try{
    let finished=0;await playPronunciation([['en'],['en'],['zh']],{rate:1.8,onFinish:()=>finished++});
    assert.deepEqual(requested,['en','zh']);assert.equal(media.playbackRate,1.8);assert.equal(media.preservesPitch,true);assert.equal(media.paused,false);
    const stale=media.onended;stopPronunciation();stale();assert.equal(finished,0);assert.equal(media.paused,true);
    await playPronunciation([['en']],{onFinish:()=>finished++});media.onended();assert.equal(finished,1);assert.equal(media.paused,true);
  }finally{stopPronunciation();Object.assign(globalThis,old);}
});
