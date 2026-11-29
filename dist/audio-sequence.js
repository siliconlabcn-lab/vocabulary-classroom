export const NORMAL_RATE = 1.35;
export const QUICK_RATE = 1.8;
export function canAutoplay(lesson,ordinaryEnabled=true) {
  const state=typeof lesson==='string'?{stage:lesson}:lesson;
  if(state?.aid)return state.aid.step<2;
  return ordinaryEnabled && !['box','mixed','all','daily'].includes(state?.stage);
}

export function pronunciationPlan(lesson, english, chinese, drill) {
  const aid = lesson.aid && lesson.aid.step < 2;
  const count = aid ? 2 : drill?.repeats ?? 1;
  const recordings = Array.from({length:count},()=>english).filter(Boolean);
  if ((aid || drill?.meaning) && chinese) recordings.push(chinese);
  return {recordings, rate: !aid && drill?.meaning ? QUICK_RATE : NORMAL_RATE};
}

// Trim only the selected recording range; padding retains quiet consonants.
export function trimRange(buffer, start=0, end=buffer.duration) {
  const from=Math.max(0,Math.floor(start*buffer.sampleRate));
  const to=Math.min(buffer.length,Math.ceil(end*buffer.sampleRate));
  if(to<=from)throw new Error('The pronunciation range is invalid');
  const samples=buffer.getChannelData(0);
  let peak=0;for(let i=from;i<to;i++)peak=Math.max(peak,Math.abs(samples[i]));
  if(peak<0.0003)return [from,to];
  const threshold=Math.max(0.0006,peak*0.008),pad=Math.ceil(buffer.sampleRate*0.025);
  let first=from,last=to-1;
  while(first<last && Math.abs(samples[first])<threshold)first++;
  while(last>first && Math.abs(samples[last])<threshold)last--;
  return [Math.max(from,first-pad),Math.min(to,last+1+pad)];
}

export function waveFromSamples(samples, sampleRate) {
  const bytes=new ArrayBuffer(44+samples.length*2),view=new DataView(bytes);
  const text=(offset,value)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i));};
  text(0,'RIFF');view.setUint32(4,bytes.byteLength-8,true);text(8,'WAVE');text(12,'fmt ');
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,sampleRate,true);view.setUint32(28,sampleRate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
  text(36,'data');view.setUint32(40,samples.length*2,true);
  for(let i=0;i<samples.length;i++){const value=Math.max(-1,Math.min(1,samples[i]));view.setInt16(44+i*2,value*(value<0?32768:32767),true);}
  return bytes;
}

export function joinedWave(clips) {
  if(!clips.length)throw new Error('No pronunciation to play');
  const rate=clips[0].buffer.sampleRate;
  const ranges=clips.map(({buffer,start,end})=>{
    if(buffer.sampleRate!==rate)throw new Error('Mismatched audio sample rates');
    return trimRange(buffer,start,end);
  });
  const samples=new Float32Array(ranges.reduce((sum,[from,to])=>sum+to-from,0));
  let offset=0;
  clips.forEach(({buffer},index)=>{
    const [from,to]=ranges[index];
    for(let channel=0;channel<buffer.numberOfChannels;channel++){
      const data=buffer.getChannelData(channel);
      for(let i=from;i<to;i++)samples[offset+i-from]+=data[i]/buffer.numberOfChannels;
    }
    offset+=to-from;
  });
  return waveFromSamples(samples,rate);
}
