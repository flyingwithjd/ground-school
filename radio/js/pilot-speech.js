import {repairPilotSpeech} from "./radio-lexicon.js?v=1daeae206a";

// Voice always uses P1. Only the two verified model assets are persisted.
// The worker receives the waveform, never the lesson or the expected answer.
export function pilotSpeech() {
  const supported=!!(globalThis.DecompressionStream && globalThis.Worker && globalThis.WebAssembly && globalThis.MediaRecorder &&
    globalThis.OfflineAudioContext && navigator.mediaDevices?.getUserMedia && globalThis.crypto?.subtle);
  const dir=new URL("../asr/p1/",import.meta.url);
  let worker, loading, blocked=false, call, serial=0, progress=0;
  let phase=supported?"checking":"unavailable", notify=()=>{};
  function update(next){phase=next;notify()}
  async function restore(){
    // Probe using metadata only. A missing or evicted model needs a fresh user click.
    try {
      const cache=await caches.open("sqs-pilot-p1");
      const keys=await cache.keys();
      if(["runtime.bin","pilot.bin"].every(file=>keys.some(k=>k.url===new URL(file,dir).href))){
        load(true);
        return;
      }
    }catch{} // Private sessions can still use an in-memory model.
    update("needed");
  }
  // Use the recorder's existing stream for the optional level meter.
  function monitor(c){
    if(!c.meter)return;
    try{
      const context=c.context=new AudioContext();
      const analyser=context.createAnalyser();
      context.createMediaStreamSource(c.stream).connect(analyser);
      const samples=new Uint8Array(256);
      function tick(){
        analyser.getByteTimeDomainData(samples);
        const peak=samples.reduce((v,s)=>Math.max(v,Math.abs(s-128)),0);
        c.meter.style.setProperty("--level",Math.min(100,peak*2)+"%");
        c.frame=requestAnimationFrame(tick);
      }
      tick();
    }catch{} // A missing level meter must never prevent a call.
  }
  function release(c){
    cancelAnimationFrame(c.frame);
    c.context?.close().catch(()=>{});
    c.context=null;
    clearTimeout(c.timer);
    if(c.recorder?.state==="recording") c.recorder.stop();
    c.stream?.getTracks().forEach(t=>t.stop());
  }
  function cancel(){
    const c=call;
    call=null;
    if(c) release(c);
  }
  function fail(err){
    const c=call;
    cancel();
    c?.onError?.(err);
  }
  function broken(){
    clearTimeout(loading);
    worker?.terminate();
    worker=null;
    update("error");
    if(call) fail("model");
  }
  function load(cachedOnly){
    progress=0;
    update(cachedOnly?"restoring":"loading");
    try {
      const instance=new Worker(new URL("worker.mjs?setup=2",dir),{type:"module"});
      worker=instance;
      loading=setTimeout(broken,180000);
      instance.onerror=()=>{if(instance===worker)broken()};
      instance.onmessage=({data})=>{
        if(instance!==worker)return;
        if(data.progress!=null){
          // Slow connections may take several minutes. Time out a stall only.
          clearTimeout(loading);
          loading=setTimeout(broken,180000);
          progress=data.progress;
          if(!cachedOnly)notify();
          return;
        }
        if(data.ready){
          clearTimeout(loading);
          update("ready");
          return;
        }
        if(phase!=="ready"){broken();return}
        if(!call || call.id!==data.id)return;
        if(data.error){fail("audio");return}
        const c=call;
        call=null;
        release(c);
        // The mic test and the editable pre-score transcript use the same wording.
        c.onEnd(repairPilotSpeech(data.text,c.airborneCTAF),[],{confidence:data.confidence,clip:c.clip});
      };
      instance.postMessage({init:true,cachedOnly});
    }catch{broken()}
  }
  async function start(opts){
    if(phase!=="ready"){opts.onError("model");return}
    cancel();
    const c=call={...opts,id:++serial};
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1}});
      if(c!==call){stream.getTracks().forEach(t=>t.stop());return}
      blocked=false;
      c.stream=stream;
      const rec=c.recorder=new MediaRecorder(stream);
      const parts=[];
      rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
      rec.onerror=()=>{if(call===c)fail("audio")};
      rec.onstop=async()=>{
        if(call!==c)return;
        release(c);
        c.timer=setTimeout(()=>{if(call===c)fail("timeout")},15000);
        try {
          const blob=new Blob(parts,{type:rec.mimeType});
          if(opts.keepClip)c.clip=blob;
          const ctx=new OfflineAudioContext(1,1,16000);
          const audio=await ctx.decodeAudioData(await blob.arrayBuffer());
          if(call!==c)return;
          const pcm=audio.getChannelData(0).slice();
          if(pcm.length>480000){fail("long");return}
          worker.postMessage({id:c.id,pcm},[pcm.buffer]);
        }catch{if(call===c)fail("audio")}
      };
      rec.start();
      monitor(c);
      c.timer=setTimeout(()=>{if(c===call)fail("long")},30000);
      c.onReady?.();
    }catch(err){
      if(call!==c)return;
      blocked=err.name==="NotAllowedError";
      fail("audio");
    }
  }
  function stop(){
    if(!call)return;
    if(!call.recorder){fail("early");return}
    if(call.recorder.state==="recording"){
      const c=call;
      release(c);
      // A device interruption may prevent the final MediaRecorder event.
      c.timer=setTimeout(()=>{if(call===c)fail("timeout")},15000);
    }
  }
  window.addEventListener("pagehide",()=>{if(call)fail("audio")});
  if(supported)restore();
  return {start,stop,cancel,supported,
    // The hub and current flight share one recognizer and one active view.
    watch(fn){notify=fn;notify()},
    download(){if(phase==="needed" || phase==="error")load(false)},
    get phase(){return phase},
    get progress(){return progress},
    get ready(){return phase==="ready"},
    get denied(){return blocked},
    isListening:()=>!!call,
  };
}
