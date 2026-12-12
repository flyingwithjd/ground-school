// Run with WEBKIT=1 for native WebKit. Device profiles exercise our iOS paths,
// but a physical device is still needed to check the speaker and Silent Mode.
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const {chromium,webkit,devices}=createRequire(import.meta.url)("playwright-core");
const base=process.env.RADIO_URL || "http://127.0.0.1:8765/radio/";
const browser=process.env.WEBKIT ? await webkit.launch() : await chromium.launch({
  executablePath:process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome"),
  args:["--enable-unsafe-swiftshader"]
});

function instrument() {
  localStorage.setItem("sqs.access","1");
  localStorage.setItem("sqs.radio.v1",JSON.stringify({tail:"N172SP",light:true,inputMode:"ptt",tap:false,mode:"learn",natural:true}));
  if (!navigator.audioSession) Object.defineProperty(navigator,"audioSession",{value:{type:"auto"}});
  window.SpeechRecognition=window.webkitSpeechRecognition=class {
    start(){}
    stop(){setTimeout(()=>this.onend(),40)}
  };
  window.synth=[];
  speechSynthesis.speak=u=>{
    if(u.text.trim()) window.synth.push(u.text);
    u.onstart?.();
    setTimeout(()=>u.onend?.(),15);
  };

  // Measure actual decoded audio at the last output node, then silence the test.
  const connect=AudioNode.prototype.connect;
  let monitor;
  AudioNode.prototype.connect=function(...args){
    const c=this.context;
    if(args[0]===c.destination) {
      if(!monitor) {
        monitor=c.createAnalyser();
        const silence=c.createGain();
        silence.gain.value=0;
        connect.call(monitor,silence);
        connect.call(silence,c.destination);
        const data=new Float32Array(monitor.fftSize);
        setInterval(()=>{
          if(!window.sample || c.currentTime<window.sample.after) return;
          monitor.getFloatTimeDomainData(data);
          window.sample.peak=Math.max(window.sample.peak,...data);
        },40);
      }
      args[0]=monitor;
    }
    return connect.apply(this,args);
  };
  window.calls=0;
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
    if(!this.loop && this.buffer?.duration>2){
      window.output=this.context;
      window.calls++;
      window.sample={type:navigator.audioSession.type,state:this.context.state,peak:0,after:this.context.currentTime+.3};
    }
    return start.apply(this,args);
  };
}

async function check(device){
  const p=await browser.newPage(devices[device]);
  const errors=[],clips=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("response",r=>{if(r.url().endsWith(".mp3")&&r.ok())clips.push(r.url())});
  p.setDefaultTimeout(15000);
  await p.addInitScript(instrument);
  async function expectVoice(count){
    await p.waitForFunction(n=>window.calls===n && window.sample.peak>.05,count);
    const {type,state,peak}=await p.evaluate(()=>window.sample);
    assert.equal(type,"playback");
    assert.equal(state,"running");
    assert.deepEqual(await p.evaluate(()=>window.synth),[]);
    console.log(device,"clip",count,"peak",peak.toFixed(3));
  }
  await p.goto(base);
  if(device.includes("iPhone")){
    await p.tap(".rd-prefs:has(#natural) summary");
    await p.tap("#natural-test");
    await expectVoice(1);
    await p.tap("#natural-test");
    await p.tap("#mic-test");
    assert.equal(await p.evaluate(()=>navigator.audioSession.type),"auto");
    await p.tap("#mic-test");
    await p.waitForFunction(()=>navigator.audioSession.type==="playback");
    await p.tap("#natural-test");
    await expectVoice(2);
    assert.ok(clips.length);
    await p.goto(base+"?flight=sqf-busy-saturday");
    await p.waitForSelector("#fs-listen-next");
    assert.match(await p.innerText("#fs-listen-next"),/Play call/i);
    assert.equal(await p.evaluate(()=>window.calls),0);
    await p.tap("#fs-listen-next");
    await expectVoice(1);
    assert.equal(await p.evaluate(()=>window.__rd.state.stepIdx),0);
    await p.waitForSelector("#fs-listen-replay");
  } else {
    await p.tap("#launch");
    await p.tap("#fs-hint-btn");
    await p.tap("#hear-example");
    await expectVoice(1);
    assert.ok(clips.length>1,"Example should assemble multiple MP3s");
    await p.tap("#hear-example");
    await p.dispatchEvent("#fs-ptt-btn","pointerdown",{buttons:1,pointerId:1});
    assert.equal(await p.evaluate(()=>navigator.audioSession.type),"auto");
    await p.dispatchEvent("#fs-ptt-btn","pointerup",{pointerId:1});
    await p.waitForFunction(()=>navigator.audioSession.type==="playback");
    // Model a paused output clock when returning from another app.
    await p.evaluate(async()=>{
      await window.output.suspend();
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await p.waitForFunction(()=>window.output.state==="running");
    if(!await p.isVisible("#hear-example")) await p.tap("#fs-hint-btn");
    await p.tap("#hear-example");
    await expectVoice(2);
    await p.waitForFunction(()=>!document.querySelector("#hear-example").dataset.playing);
  }
  assert.deepEqual(errors,[]);
  await p.close();
}
try{
  await check("iPad (gen 7)");
  await check("iPhone 14");
} finally {await browser.close()}
