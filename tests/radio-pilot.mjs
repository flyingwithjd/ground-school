// Run against local Pages on :8765. Feed synthetic audio into MediaRecorder,
// never the system mic. Do not stub recognition or the grading engine.
import {createRequire} from "node:module";
import assert from "node:assert/strict";
import {phrases} from "../radio/data/phrases.js";
const {chromium,webkit}=createRequire(import.meta.url)("playwright-core");
const executablePath=process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome");
const b=process.env.WEBKIT ? await webkit.launch() : await chromium.launch({executablePath,args:["--enable-unsafe-swiftshader"]});
try{
 const context=await b.newContext({viewport:{width:390,height:844}});
 const p=await context.newPage();
 p.setDefaultTimeout(19000);
 const errors=[],assets=[],posts=[];
 p.on("pageerror",e=>errors.push(e.message));
 p.on("request",r=>{
  if(r.url().includes("/asr/"))assets.push(r.url());
  if(r.method()!=="GET")posts.push(r.url());
 });
 await context.addInitScript(()=>{
   localStorage.setItem("sqs.access","1");
   localStorage.setItem("sqs.radio.v1",JSON.stringify({natural:false,tail:"N172SP",runways:{field:23,tower:28},tap:true,light:true}));
   window.browserCalls=0;
   window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){window.browserCalls++}};
   // Keep the patched MediaDevices object alive across WebKit garbage collection.
   window.testDevices=navigator.mediaDevices;
   window.testDevices.getUserMedia=async()=>{
     const ctx=window.testAudio;
     await ctx.resume();
     const dest=ctx.createMediaStreamDestination();
     window.stream=dest.stream;
     const gain=ctx.createGain();
     gain.connect(dest);
     let time=ctx.currentTime+.2;
     for(const clip of window.testClips){
       const src=ctx.createBufferSource();
       src.buffer=clip;src.connect(gain);
       src.start(time);time+=clip.duration+.04;
     }
     window.played=new Promise(resolve=>setTimeout(resolve,(time-ctx.currentTime+.25)*1000));
     return dest.stream;
   };
 });
 const url="http://127.0.0.1:8765/radio/";
 await p.goto(url);
 await p.waitForSelector(".rd-asr[data-phase=needed]");
 assert.equal(assets.length,0);
 assert.match(await p.innerText("#pilot-status"),/requires this download/);
 assert.match(await p.innerText("#pilot-asr"),/55 MB/);
 assert.ok(await p.isHidden("#mic-test"));
 await p.evaluate(()=>{
   const progress=document.querySelector("#pilot-progress");
   window.percents=[];
   new MutationObserver(()=>window.percents.push(progress.value)).observe(progress,{attributes:true,attributeFilter:["value"]});
 });
 await p.click("#pilot-asr");
 await p.waitForSelector(".rd-asr[data-phase=ready]");
 assert.ok(assets.some(x=>x.endsWith("/pilot.bin")));
 assert.ok(await p.evaluate(()=>window.percents.some(n=>n>0 && n<100) && window.percents.at(-1)===100));
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 const prepare=async words=>p.evaluate(async files=>{
   window.played=null;
   const ctx=window.testAudio??=new AudioContext();
   window.testClips=await Promise.all(files.map(async f=>ctx.decodeAudioData(await(await fetch("./audio/"+f+".mp3")).arrayBuffer())));
 },words.map(w=>{assert.ok(phrases.pilot[w],w);return phrases.pilot[w]}));
 async function say(btn,words){
   await prepare(words);
   await p.click(btn);
   await p.waitForFunction(()=>!!window.played);
   await p.evaluate(()=>window.played);
   await p.click(btn);
   assert.ok(await p.evaluate(()=>window.stream.getTracks().every(t=>t.readyState==="ended")));
 }
 await say("#mic-test",["skyhawk one seven two sierra papa"]);
 await p.waitForFunction(()=>document.querySelector("#mic-status").textContent.includes("sierra papa"));
 await say("#mic-test",["squawk field traffic","skyhawk five seven five yankee","right crosswind","runway two","remaining in the pattern","squawk field"]);
 await p.waitForFunction(()=>document.querySelector("#mic-test").textContent==="Test mic");
 assert.match(await p.innerText("#mic-status"),/right crosswind runway two remaining in the pattern/);
 await p.click(".rd-prefs:not(.rd-runways) summary");
 await p.check("#record");
 await p.locator('[data-mission="sqf-pattern-first"]').first().click();
 const practice=runway=>say("#fs-ptt-btn",["squawk field traffic","skyhawk one seven two sierra papa","right downwind",runway,"squawk field"]);
 await practice("runway one two");
 await p.waitForSelector(".fs-review-call");
 assert.equal(await p.evaluate(()=>window.__rd.state.attempts.length),0);
 assert.match(await p.inputValue("#fs-type-in"),/runway one two/);
 await practice("runway two three");
 await p.waitForSelector(".fs-review-call, .fs-fb");
 if(await p.isVisible(".fs-review-call"))await p.click(".fs-review-call button");
 await p.waitForSelector(".fs-fb");
 assert.equal(await p.evaluate(()=>window.__rd.state.attempts[0].score),100);
 assert.equal(await p.evaluate(()=>window.browserCalls),0);
 // A fresh tab shares the browser cache, without any session preference.
 const other=await p.context().newPage();
 other.setDefaultTimeout(19000);
 const watchDownloads=page=>page.on("request",r=>{
   if(/(pilot|runtime)\.bin$/.test(r.url()))assets.push(r.url());
 });
 watchDownloads(other);
 await other.goto(url);
 await other.waitForSelector(".rd-asr[data-phase=ready]");
 assert.ok(await other.isHidden("#pilot-asr"));
 assert.equal(assets.filter(x=>x.endsWith("/pilot.bin")).length,1);
 assert.equal(assets.filter(x=>x.endsWith("/runtime.bin")).length,1);
 assert.equal(await other.evaluate(()=>window.stream===undefined && !window.browserCalls),true);
 await other.close();
 // Fresh profile, direct flight link, interrupted download and recovery.
 const fresh=await b.newPage({viewport:{width:320,height:568}});
 fresh.setDefaultTimeout(19000);
 fresh.on("pageerror",e=>errors.push(e.message));
 watchDownloads(fresh);
 await fresh.addInitScript(()=>{
   localStorage.setItem("sqs.access","1");
   localStorage.setItem("sqs.radio.v1",JSON.stringify({natural:false,light:true}));
   window.micCalls=0;
   // Keep the patched MediaDevices object alive across WebKit garbage collection.
   window.testDevices=navigator.mediaDevices;
   window.testDevices.getUserMedia=async()=>{window.micCalls++;throw Error("unexpected mic")};
   window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){window.micCalls++}};
 });
 await fresh.goto(url+"?flight=sqf-pattern-first");
 await fresh.waitForSelector("#fs-download:enabled");
 assert.ok(await fresh.isDisabled("#fs-ptt-btn"));
 await fresh.keyboard.press("Space");
 await fresh.click('[data-inmode="type"]');
 await fresh.fill("#fs-type-in","my draft");
 assert.equal(assets.filter(x=>x.endsWith("/pilot.bin")).length,1);
 await fresh.route("**/pilot.bin",r=>r.abort(),{times:1});
 await fresh.click("#fs-download");
 await fresh.waitForSelector("#fs-download:enabled");
 assert.match(await fresh.innerText("#fs-download"),/Retry/);
 assert.equal(await fresh.inputValue("#fs-type-in"),"my draft");
 await fresh.click('[data-inmode="builder"]');
 await fresh.waitForSelector('[data-inmode="ptt"]');
 await fresh.click('[data-inmode="ptt"]');
 await fresh.click("#fs-download");
 await fresh.waitForSelector("#fs-ptt-btn:enabled");
 assert.ok(await fresh.isHidden("#fs-download"));
 assert.equal(await fresh.evaluate(()=>window.micCalls),0);
 assert.equal(await fresh.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await fresh.evaluate(async()=>{const c=await caches.open("sqs-pilot-p1");await c.delete("./asr/p1/pilot.bin")});
 const seen=assets.length;
 await fresh.goto(url);
 await fresh.waitForSelector(".rd-asr[data-phase=needed]");
 assert.equal(assets.length,seen,"No automatic redownload after cache eviction");
 assert.deepEqual(posts,[]);
 assert.deepEqual(errors,[]);
 console.log("Voice setup, local recognition, wrong runway review, scoring, cache reuse, eviction and retry passed");
} finally {await b.close()}
