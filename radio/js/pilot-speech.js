// Radio's opt-in on-device recognizer. The worker only receives the waveform.
// Keep the browser service separate, even after a download or permission failure.
const key="sqs.radio.pilot.v1";
export function pilotSpeech(browser) {
  const supported=!!(globalThis.DecompressionStream && globalThis.Worker && globalThis.WebAssembly && globalThis.MediaRecorder &&
    globalThis.OfflineAudioContext && navigator.mediaDevices?.getUserMedia);
  let worker, loading, ready=false, enabled=false, blocked=false, call, serial=0;
  let status="", notify=()=>{};
  function update(text){status=text;notify()}
  function release(c){
    clearTimeout(c.timer);
    if(c.recorder?.state==="recording") c.recorder.stop();
    c.stream?.getTracks().forEach(t=>t.stop());
  }
  function cancel(){
    if(!enabled){browser.stop();return}
    const c=call;
    call=null;
    if(c) release(c);
  }
  function fail(err){
    const c=call;
    cancel();
    c?.onError?.(err);
  }
  function unload(){
    clearTimeout(loading);
    worker?.terminate();
    worker=null;
    ready=false;
  }
  function broken(){
    unload();
    update("Model unavailable. Retry here or choose browser recognition.");
    if(call) fail("model");
  }
  function choose(local){
    cancel();
    unload();
    enabled=local;
    blocked=false;
    try{if(local)sessionStorage.setItem(key,"1");else sessionStorage.removeItem(key)}catch{}
    if(!local){update("");return}
    if(!supported){broken();return}
    update("Loading the aviation model…");
    try {
      const instance=new Worker(new URL("../asr/p1/worker.mjs",import.meta.url),{type:"module"});
      worker=instance;
      loading=setTimeout(broken,180000);
      instance.onerror=()=>{if(instance===worker)broken()};
      instance.onmessage=({data})=>{
        if(instance!==worker)return;
        if(data.progress!=null){update("Loading the aviation model · "+data.progress+"%");return}
        if(data.ready){
          clearTimeout(loading);
          ready=true;
          update("Ready for Test mic and flight practice. Recognition runs on this device.");
          return;
        }
        if(!ready){broken();return}
        if(!call || call.id!==data.id)return;
        if(data.error){fail("audio");return}
        const c=call;
        call=null;
        release(c);
        c.onEnd(data.text,[],{confidence:data.confidence,clip:c.clip});
      };
      instance.postMessage({init:true});
    }catch{broken()}
  }
  async function start(opts){
    if(!enabled)return browser.start(opts);
    if(!ready){opts.onError("model");return}
    cancel();
    const c=call={...opts,id:++serial};
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1}});
      if(c!==call){stream.getTracks().forEach(t=>t.stop());return}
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
      c.timer=setTimeout(()=>{if(c===call)fail("long")},30000);
      c.onReady?.();
    }catch(err){
      if(call!==c)return;
      blocked=err.name==="NotAllowedError";
      fail("audio");
    }
  }
  function stop(){
    if(!enabled){browser.stop();return}
    if(!call)return;
    if(!call.recorder){fail("early");return}
    if(call.recorder.state==="recording"){
      const c=call;
      release(c);
      // A device interruption may prevent the final MediaRecorder event.
      c.timer=setTimeout(()=>{if(call===c)fail("timeout")},15000);
    }
  }
  function bind(root,onChoose){
    const button=root.querySelector("#pilot-asr");
    const retry=root.querySelector("#pilot-retry");
    const note=root.querySelector("#pilot-status");
    const mic=root.querySelector("#mic-test");
    const record=root.querySelector("#record");
    notify=()=>{
      button.disabled=!enabled&&!supported;
      button.textContent=enabled?"Use browser recognition":"Enable aviation model · 55 MB";
      retry.hidden=!enabled || !!worker || !supported;
      note.textContent=status || (supported?"Browser recognition can process audio online.":"This device cannot run the aviation model.");
      mic.disabled=enabled?!ready:!browser.supported;
      record.disabled=!(enabled?ready:browser.supported) || !window.MediaRecorder || !navigator.mediaDevices?.getUserMedia;
    };
    button.onclick=()=>{choose(!enabled);onChoose()};
    retry.onclick=()=>choose(true);
    notify();
  }
  window.addEventListener("pagehide",()=>{if(enabled&&call)fail("audio")});
  try{if(sessionStorage.getItem(key)==="1")choose(true)}catch{}
  return {start,stop,cancel,bind,
    get local(){return enabled},
    get supported(){return enabled?supported:browser.supported},
    get denied(){return enabled?blocked:browser.denied},
    isListening:()=>enabled?!!call:browser.isListening(),
  };
}
