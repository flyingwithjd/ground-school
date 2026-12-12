// Run against local Pages on :8765. Feed synthetic audio into MediaRecorder,
// never the system mic. Do not stub recognition or the grading engine.
import {createRequire} from "node:module";
import assert from "node:assert/strict";
import {phrases} from "../radio/data/phrases.js";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const executablePath=process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome");
const b=await chromium.launch({executablePath,args:["--enable-unsafe-swiftshader"]});
try{
 const p=await b.newPage({viewport:{width:390,height:844}});
 p.setDefaultTimeout(19000);
 const errors=[],assets=[],posts=[];
 p.on("pageerror",e=>errors.push(e.message));
 p.on("request",r=>{
  if(r.url().includes("/asr/"))assets.push(r.url());
  if(r.method()!=="GET")posts.push(r.url());
 });
 await p.addInitScript(()=>{
   localStorage.setItem("sqs.access","1");
   localStorage.setItem("sqs.radio.v1",JSON.stringify({natural:false,tail:"N172SP",runways:{field:23,tower:28},tap:true,light:true}));
   window.browserCalls=0;
   window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){window.browserCalls++}};
   navigator.mediaDevices.getUserMedia=async()=>{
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
 await p.click(".rd-prefs:not(.rd-runways) summary");
 assert.equal(assets.length,0);
 await p.click("#pilot-asr");
 await p.waitForFunction(()=>document.querySelector("#pilot-status").textContent.includes("Ready"));
 assert.ok(assets.some(x=>x.endsWith("/pilot.bin")));
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 const prepare=async words=>p.evaluate(async files=>{
   const ctx=window.testAudio??=new AudioContext();
   window.testClips=await Promise.all(files.map(async f=>ctx.decodeAudioData(await(await fetch("./audio/"+f+".mp3")).arrayBuffer())));
 },words.map(w=>{assert.ok(phrases.pilot[w],w);return phrases.pilot[w]}));
 async function say(btn,words){
   await prepare(words);
   await p.click(btn);
   await p.evaluate(()=>window.played);
   await p.click(btn);
   assert.ok(await p.evaluate(()=>window.stream.getTracks().every(t=>t.readyState==="ended")));
 }
 await say("#mic-test",["skyhawk one seven two sierra papa"]);
 await p.waitForFunction(()=>document.querySelector("#mic-status").textContent.includes("sierra papa"));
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
 // Reusing the model in the same tab should not require another large download.
 const downloads=()=>assets.filter(x=>x.endsWith("/pilot.bin")).length;
 assert.equal(downloads(),1);
 await p.goto(url);
 await p.click(".rd-prefs:not(.rd-runways) summary");
 await p.waitForFunction(()=>document.querySelector("#pilot-status").textContent.includes("Ready"));
 assert.equal(downloads(),1);
 await p.click("#pilot-asr");
 assert.match(await p.innerText("#pilot-status"),/browser recognition/i);
 assert.deepEqual(posts,[]);
 assert.deepEqual(errors,[]);
 console.log("Local pilot model passed mic, replay capture, wrong runway review and scored voice checks");
} finally {await b.close()}
