import { joinedWave, waveFromSamples, NORMAL_RATE } from './audio-sequence.js?v=20261128';
let context;
let generation = 0;
let player;
let activeUrl;
let unlocked=false;
const buffers = new Map();

function audioContext() {
  if (!context) {
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) throw new Error('Audio playback is unavailable');
    context = new AudioContext({ sampleRate: 24000 });
  }
  return context;
}

async function loadBuffer(path, audio) {
  const cached = buffers.get(path);
  if (cached) {
    buffers.delete(path);
    buffers.set(path, cached);
    return cached;
  }
  const pending = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(path, { signal: controller.signal });
      if (!response.ok) throw new Error('Audio file could not be loaded');
      return audio.decodeAudioData(await response.arrayBuffer());
    } finally {
      clearTimeout(timeout);
    }
  })();
  buffers.set(path, pending);
  while (buffers.size > 3) buffers.delete(buffers.keys().next().value);
  try {
    return await pending;
  } catch (error) {
    if (buffers.get(path) === pending) buffers.delete(path);
    throw error;
  }
}

export function stopPronunciation() {
  generation++;
  if (player) {
    player.onended=null;player.onerror=null;
    player.pause();player.removeAttribute('src');player.load();
  }
  if(activeUrl){URL.revokeObjectURL(activeUrl);activeUrl=null;}
}

function mediaPlayer() {
  if(!player){
    player=document.createElement('audio');player.id='pronunciation-audio';player.hidden=true;player.preload='auto';
    player.preservesPitch=true;player.webkitPreservesPitch=true;document.body.append(player);
  }
  return player;
}

export async function playPronunciation(recordings, { onFinish=()=>{}, onError=()=>{}, rate=NORMAL_RATE }={}) {
  stopPronunciation();
  const token = generation;
  try {
    const audio = audioContext();
    const media=mediaPlayer();
    // Unlock this element during the click, before asynchronous loading.
    let prime=Promise.resolve();
    if(!unlocked){
      activeUrl=URL.createObjectURL(new Blob([waveFromSamples(new Float32Array(240),24000)],{type:'audio/wav'}));
      media.src=activeUrl;prime=media.play().then(()=>{unlocked=true;});
    }
    const clips=recordings.map(async recording=>{
      const [path,,,,,segment]=recording;
      const buffer=await loadBuffer(path,audio);
      return {buffer,start:segment?.start ?? 0,end:Math.min(segment?.end ?? buffer.duration,buffer.duration)};
    });
    const [, , ready]=await Promise.all([audio.resume(),prime,Promise.all(clips)]);
    if (token !== generation) return;
    // One preloaded clip avoids network waits and inter-element delays between
    // English and Chinese. Native playback preserves the recorded voice pitch.
    const wave=joinedWave(ready);
    if(activeUrl)URL.revokeObjectURL(activeUrl);
    activeUrl=URL.createObjectURL(new Blob([wave],{type:'audio/wav'}));
    media.src=activeUrl;media.defaultPlaybackRate=rate;media.playbackRate=rate;media.preservesPitch=true;
    media.onended=()=>{
      if (token !== generation) return;
      stopPronunciation();onFinish();
    };
    media.onerror=()=>{if(token===generation){stopPronunciation();onError(new Error('Audio playback failed'));}};
    await media.play();
  } catch (error) {
    if (token !== generation) return;
    stopPronunciation();
    onError(error);
  }
}
