// Optional local playback. Never write audio to storage or transmit it to a server.
export function localClips() {
  const clips=new Map();
  let current=null, counter=0;
  async function begin(meter,failed) {
    stop();
    const clip={id:++counter,active:true};
    current=clip;
    clips.set(clip.id,clip);
    try {
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!clip.active) {stream.getTracks().forEach(t=>t.stop());return}
      clip.stream=stream;
      const recorder=new MediaRecorder(stream);
      clip.recorder=recorder;
      const buffers=[];
      recorder.ondataavailable=e=>{if(e.data.size) buffers.push(e.data)};
      recorder.onstop=()=>{
        if (buffers.length && clips.has(clip.id)) {
          clip.url=URL.createObjectURL(new Blob(buffers,{type:recorder.mimeType}));
          clip.ready?.(clip.url);
        }
      };
      recorder.start();
      clip.timeout=setTimeout(()=>{if(current===clip)stop()},60000);
      const context=new AudioContext();
      clip.context=context;
      const analyser=context.createAnalyser();
      context.createMediaStreamSource(stream).connect(analyser);
      const samples=new Uint8Array(256);
      function tick(){
        if(!clip.active)return;
        analyser.getByteTimeDomainData(samples);
        const peak=samples.reduce((v,s)=>Math.max(v,Math.abs(s-128)),0);
        meter.style.setProperty("--level",Math.min(100,peak*2)+"%");
        clip.frame=requestAnimationFrame(tick);
      }
      tick();
    } catch {
      if(current===clip) {stop();failed()}
    }
  }
  function stop() {
    if(!current)return null;
    const c=current;
    current=null;
    c.active=false;
    clearTimeout(c.timeout);
    cancelAnimationFrame(c.frame);
    if(c.recorder?.state==="recording") c.recorder.stop();
    c.stream?.getTracks().forEach(t=>t.stop());
    c.context?.close().catch(()=>{});
    return c.id;
  }
  function clear() {
    stop();
    for(const c of clips.values()) if(c.url) URL.revokeObjectURL(c.url);
    clips.clear();
  }
  function attach(player,id) {
    const clip=clips.get(id);
    if (!clip) return;
    clip.ready=url=>{player.src=url;player.hidden=false};
    if (clip.url) clip.ready(clip.url);
  }
  function keep(blob) {
    const id=++counter;
    clips.set(id,{id,url:URL.createObjectURL(blob),active:false});
    return id;
  }
  return {begin,stop,clear,attach,keep};
}
