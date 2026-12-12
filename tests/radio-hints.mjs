import {createRequire} from "node:module";
import assert from "node:assert/strict";
import {speakRunway} from "../radio/js/callsign.js";
import {situations} from "../radio/data/situations.js";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || (process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"/usr/bin/google-chrome"),args:["--enable-unsafe-swiftshader"]});
const home=process.env.RADIO_URL || "http://127.0.0.1:8765/radio/";
try {
  // Exercise the real Random button, with only the taxi encounter left in the bag.
  const history=situations.map(s=>s.id).filter(id=>id!=="radio-taxi");
  for(const [mode,width,height] of [["checkride",390,844],["practice",1366,768],["learn",768,1024],["practice",320,568],["checkride",844,390]]){
    const p=await browser.newPage({viewport:{width,height}});
    p.setDefaultTimeout(8000);
    const errors=[];
    p.on("pageerror",e=>{errors.push(e);console.error(e)});
    await p.addInitScript(({mode,history})=>{
      localStorage.setItem("sqs.access","1");
      localStorage.setItem("sqs.radio.v1",JSON.stringify({situationHistory:history,mode,realism:mode==="learn"?"guided":"real",natural:false,tail:"N575Y",inputMode:"ptt",light:true}));
      speechSynthesis.speak=u=>{window.spoken=u.text;u.onstart?.();setTimeout(()=>u.onend?.(),10)};
      window.SpeechRecognition=window.webkitSpeechRecognition=class {
        start(){}
        stop(){
          const result=[{transcript:window.heard}];
          result.isFinal=true;
          this.onresult({results:[result],resultIndex:0});
          this.onend();
        }
      };
    },{mode,history});
    await p.goto(home);
    await p.waitForSelector("#random-situation");
    // Fix ATIS at Mike and vary runway between devices.
    await p.evaluate(()=>{
      const button=document.getElementById("random-situation");
      const orig=Math.random;
      button.addEventListener("click",()=>{
        Math.random=()=>innerWidth>800?0.6:0.51;
        setTimeout(()=>Math.random=orig,0);
      },{capture:true,once:true});
    });
    await p.click("#random-situation");
    await p.waitForSelector("#fs-ptt-btn");
    assert.match(await p.innerText(".fs-cue"),/FBO ramp with information Mike/);
    const checkride=mode==="checkride";
    const btn=p.locator("#fs-hint-btn"),help=p.locator("#fs-call-help");
    assert.equal(await btn.count(),checkride?0:1);
    if(!checkride) assert.match(await btn.textContent(),/Example/);
    const say=async text=>{
      await p.evaluate(t=>window.heard=t,text);
      await p.locator("#fs-ptt-btn").click({delay:100});
      await p.waitForSelector(".fs-fb.bad");
    };
    const visible=async locator=>assert.ok(await locator.evaluate(el=>{
      const r=el.getBoundingClientRect(),f=document.querySelector(".fs-flow").getBoundingClientRect();
      return r.top>=f.top-1 && r.bottom<=f.bottom+1 && r.left>=0 && r.right<=innerWidth+1 &&
        document.documentElement.scrollWidth<=innerWidth && document.querySelector(".fs-action-bar").getBoundingClientRect().bottom<=innerHeight+1;
    }),mode+" "+width+" "+locator);
    await say("squat ground Skyhawk 575 Yankee with information Mike requesting taxi via Bravo");
    assert.match(await p.innerText(".fs-checklist"),/4 of 5 items heard[\s\S]*✗ Starting position \(FBO ramp\)/);
    await visible(btn);
    assert.equal(await btn.getAttribute("aria-expanded"),"false");
    assert.ok(!await help.isVisible());
    await btn.click();
    assert.equal(await btn.getAttribute("aria-expanded"),"true");
    assert.match(await help.innerText(),/FBO ramp.*callsign/);
    await visible(help.locator("p").first());
    if(process.env.RADIO_SHOTS)await p.screenshot({path:process.env.RADIO_SHOTS+"/hint"+width+".png"});
    if(checkride) {
      assert.equal(await p.locator("#hear-example,.fs-hint details").count(),0);
    } else {
      assert.ok(!await p.locator("#hear-example").isVisible());
      await help.locator("summary").click();
      assert.match(await help.innerText(),/Squawk Ground, Skyhawk Five Seven Five Yankee, FBO ramp, with information Mike, request taxi/);
      await p.click("#hear-example");
      await p.waitForFunction(()=>/information Mike/i.test(window.spoken));
    }
    assert.equal(await p.evaluate(()=>window.__rd.state.attempts.length),1);
    await p.click("#fs-edit-heard");
    const draft="Squawk Ground Skyhawk 575 Yankee at the FBO ramp with information Mike request taxi";
    await p.fill("#fs-type-in",draft);
    await btn.click();
    await btn.click();
    assert.equal(await p.inputValue("#fs-type-in"),draft);
    await p.click("#fs-type-form button");
    await p.waitForFunction(()=>window.__rd.step.kind==="readback");
    assert.equal(await p.locator(".fs-retry-hint").count(),0);
    assert.equal(await p.evaluate(()=>window.__rd.state.attempts.at(-1).score),100);
    const {hint:answer,evalSpec}=await p.evaluate(()=>window.__rd.step);
    await say(answer.replace(/Runway \d+R/i,""));
    await btn.click();
    assert.ok((await help.innerText()).includes("runway "+speakRunway(evalSpec.runway)));
    await say(answer.replace(/Bravo Mike/i,"Mike Bravo"));
    await btn.click();
    assert.match(await help.innerText(),/Bravo, Mike/);
    assert.doesNotMatch(await help.innerText(),/FBO ramp/);
    assert.deepEqual(errors,[]);
    console.log(mode,width,"random Ground request, edit and readback hints passed");
    await p.close();
  }
} finally { await browser.close(); }
