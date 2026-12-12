import {createRequire} from "module";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const b=await chromium.launch({executablePath:process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome"),args:["--enable-unsafe-swiftshader","--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
try {
  const p=await b.newPage({viewport:{width:1280,height:800}});
  const errors=[];
  p.on("pageerror",e=>{errors.push(e);console.error(e)});
  p.setDefaultTimeout(12000);
  await p.addInitScript(()=>{
    localStorage.setItem("sqs.access","1");
    localStorage.setItem("sqs.radio.v1",JSON.stringify({tail:"N831FW",type:"Archer",inputMode:"ptt"}));
  });
  // Run the real P1 microphone, level meter and replay. Fix only the
  // worker result because Chromium's fake audio device supplies a tone.
  await p.route("**/asr/p1/worker.mjs*",route=>route.fulfill({
    contentType:"text/javascript",
    body:'self.onmessage=({data})=>postMessage(data.init?{ready:true}:{id:data.id,confidence:1,text:"rockfield traffic archer eight three one foxtrot whiskey right downwind three zero scott field"});'
  }));
  await p.goto("http://127.0.0.1:8765/radio/");
  const click=s=>p.locator(s).first().click();
  await click("#pilot-asr");
  await p.waitForSelector(".rd-asr[data-phase=ready]");
  await click(".rd-prefs:has(#lighting) summary");
  await p.selectOption("#lighting","day");
  await p.check("#record");
  await click("[data-tab='4']");
  await click("#single-list summary");
  await click("#single-list .rd-answer");
  await p.waitForSelector("#fs-canvas canvas");
  await p.waitForTimeout(1300);
  await p.screenshot({path:"/tmp/sqsday.png"});
  await p.locator("#fs-ptt-btn").hover();
  await p.mouse.down();
  await p.waitForSelector('#fs-ptt-btn[style*="--level"]');
  await p.waitForTimeout(1700);
  await p.mouse.up();
  await p.waitForSelector("#fs-continue-btn");
  await p.waitForTimeout(500);
  await click("#fs-continue-btn");
  await click(".rd-review summary");
  await p.waitForSelector("audio");
  assert.match(await p.getAttribute("audio","src"),/^blob:/);
  await p.evaluate(()=>document.querySelector("audio").play());
  await click("#rd-back-hub");
  await click(".rd-prefs:has(#lighting) summary");
  await p.selectOption("#lighting","night");
  await click("[data-mission='international-arrival'] h3");
  await p.waitForSelector("#fs-canvas canvas");
  assert.equal(await p.locator("#fs-cam-btn").count(),0);
  await p.keyboard.press("c");
  assert.equal(await p.evaluate(()=>window.__rd.scene.getState().camMode),undefined);
  await p.waitForTimeout(1600);
  await p.screenshot({path:"/tmp/sqsnight.png"});
  assert.deepEqual(errors,[]);
  console.log("Day, night, local recorded playback, automatic camera passed");
} finally {await b.close()}
