import {createRequire} from "module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const b=await chromium.launch({executablePath:process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome"),args:["--enable-unsafe-swiftshader"]});
try {
 const p=await b.newPage({viewport:{width:390,height:844}});
 p.setDefaultTimeout(6000);
 const errors=[];
 p.on("pageerror",e=>errors.push(e));
 await p.addInitScript(()=>{
   localStorage.setItem("sqs.access","1");
   const tower=location.search.includes("radio-continue");
   localStorage.setItem("sqs.radio.v1",JSON.stringify({natural:false,tail:tower?"N575Y":"N831FW",runways:{field:30,tower:30},inputMode:"ptt",light:true}));
   if(tower) speechSynthesis.speak=u=>{u.onstart?.();setTimeout(()=>u.onend?.(),10)};
   window.SpeechRecognitionPhrase=class{constructor(phrase){this.phrase=phrase}};
   window.SpeechRecognition=window.webkitSpeechRecognition=class {
     phrases=[];
     start(){window.hints=this.phrases.map(v=>v.phrase)}
     stop(){
       const r=[{transcript:window.heard}];r.isFinal=true;
       this.onresult({results:[r],resultIndex:0});
       this.onend();
     }
   };
 });
 await p.goto("http://127.0.0.1:8765/radio/?flight=sqf-pattern-first");
 async function say(t) {
   await p.evaluate(t=>window.heard=t,t);
   await p.locator("#fs-ptt-btn").click({delay:100});
   await p.waitForSelector(".fs-fb");
 }
 await say("quack field traffic skyhawk eight three one foxtrot whiskey right downwind three zero quackfield");
 assert.match(await p.innerText(".fs-fb"),/Excellent/);
 await p.click("#fs-continue-btn");
 await p.click(".fs-taxi-btn");
 await say("scott field traffic skyhawk 1 foxtrot whiskey turning right base 30 rockfield");
 assert.match(await p.innerText(".fs-fb"),/Excellent/);
 await p.click(".fs-interpret summary");
 assert.match(await p.innerText(".fs-fb"),/Squawk Field traffic.*Squawk Field/);
 await p.click("#fs-retry-btn");
 await say("scott field traffic skyhawk 1 foxtrot whiskey turning left base 30 rockfield");
 assert.equal(await p.locator("#fs-continue-btn").count(),0);
 await p.click("#fs-exit");
 await p.click("[data-tab='4']");
 const departure=p.locator("#single-list details").filter({hasText:"Run-up done"}).first();
 await departure.locator("summary").click();
 await departure.locator(".rd-answer").filter({hasText:"Run-up done"}).click();
 await p.click("#fs-hint-btn");
 assert.match(await p.innerText(".fs-hint"),/Runway three zero/i);
 await say("squawkfield traffic Skyhawk 1 foxtrot whiskey taking Runway 30 for departure to the north squawk field");
 assert.match(await p.innerText(".fs-fb"),/Excellent/);
 await p.goto("http://127.0.0.1:8765/radio/?flight=sqf-inbound");
 await say("squawkfield traffic Skyhawk 831 Fox Trot whiskey 10 miles north east at 4500 inbound for right downwind Runway 30 squat traffic");
 assert.match(await p.innerText(".fs-fb"),/✓ Position/);
 await p.click("#fs-edit-heard");
 const transcript=await p.inputValue("#fs-type-in");
 await p.fill("#fs-type-in",transcript.replace("squat traffic","Squawk Field"));
 await p.click("#fs-type-form button");
 assert.match(await p.innerText(".fs-fb"),/Excellent/);
 assert.equal(await p.evaluate(()=>window.__rd.state.attempts.length),1);
 await p.click("#fs-continue-btn");
 await p.click("#fs-reset");
 await p.click("#cancel-reset");
 assert.equal(await p.evaluate(()=>window.__rd.state.stepIdx),1);
 await p.click("#fs-reset");
 await p.click("#confirm-reset");
 assert.deepEqual(await p.evaluate(()=>[window.__rd.state.stepIdx,window.__rd.state.attempts.length]),[0,0]);
 await p.goto("http://127.0.0.1:8765/radio/?flight=radio-continue");
 await p.click("#fs-listen-next");
 await say("continuing Runway 30 right Skyhawk 575 Yankee");
 await p.waitForFunction(()=>window.__rd.step.id==="continue-2");
 await say("clear DeLand Runway 30 right Skyhawk 575 Yankee");
 assert.ok(await p.evaluate(()=>window.hints.includes("cleared to land")));
 assert.match(await p.innerText(".fs-fb"),/Excellent/);
 await p.click(".fs-interpret summary");
 assert.match(await p.innerText(".fs-fb"),/cleared to land/i);
 await p.addInitScript(()=>{speechSynthesis.speak=u=>{u.onstart?.();if(u.text.trim()) window.lastVoice=u}});
 await p.goto("http://127.0.0.1:8765/radio/?flight=sqf-busy-saturday");
 await p.click("#fs-listen-next");
 assert.equal(await p.evaluate(()=>window.__rd.step.id),"listen-busy-1");
 await p.evaluate(()=>window.lastVoice.onend());
 await p.waitForFunction(()=>window.__rd.step.id==="ctaf-sequence");
 assert.deepEqual(errors,[]);
 console.log("Voice paths passed");
} finally {await b.close()}
