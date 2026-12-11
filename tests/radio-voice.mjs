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
   localStorage.setItem("sqs.radio.v1",JSON.stringify({tail:"N831FW",inputMode:"ptt",light:true}));
   window.SpeechRecognition=window.webkitSpeechRecognition=class {
     start(){}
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
 await say("rockfield traffic skyhawk eight three one foxtrot whiskey right downwind three zero scott field");
 assert.match(await p.innerText(".fs-fb"),/Excellent/);
 await p.click("#fs-continue-btn");
 await p.click(".fs-taxi-btn");
 await say("scott field traffic skyhawk 1 foxtrot whiskey turning right base 30 rockfield");
 assert.match(await p.innerText(".fs-fb"),/Excellent/);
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
 assert.deepEqual(errors,[]);
 console.log("Voice paths passed");
} finally {await b.close()}
