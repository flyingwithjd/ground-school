import assert from "node:assert/strict";
import {buildCallsign,speakRunway} from "../radio/js/callsign.js";
import {normalizeAviationText,createSpeechRecognizer,evaluateTransmission,interpretTransmission} from "../radio/js/evaluator.js";
import {speechHints,matchRadioPhrases} from "../radio/js/radio-lexicon.js";
import {createAirport,randomWeather} from "../radio/data/airports.js";
import {situations} from "../radio/data/situations.js";
import {runwayPlan} from "../radio/data/runways.js";

const callsign=buildCallsign("N575Y"),airport=createAirport("KSQR",{tower:30});
const weather=randomWeather("KSQR",airport);
const ctx={voice:true,callsign,airport,weather};
const run=runwayPlan("KSQR",{tower:30}).scenario(situations.find(m=>m.id==="radio-continue").build(callsign,weather));
const spec=run.steps.at(-1).evalSpec;
const raw="clear DeLand Runway 30 right Skyhawk 575 Yankee";
const match=interpretTransmission(raw,spec,ctx);
assert.equal(match,"cleared to land Runway 30 right Skyhawk 575 Yankee");
assert.ok(evaluateTransmission(raw,spec,ctx).perfect);
assert.ok(!evaluateTransmission(raw,spec,{...ctx,voice:false}).passed);
assert.ok(!evaluateTransmission(raw,run.steps[1].evalSpec,ctx).passed);
for(const phrase of ["clear da land","cleared DeLand","clear 2 land","cleared two land","claire to land","clear to lend","cleared to lan","clear-to-land"]){
  assert.ok(evaluateTransmission(raw.replace("clear DeLand",phrase),spec,ctx).perfect,phrase);
}
for(const phrase of ["clear of","cleared for takeoff","to land","not clear DeLand","go around clear DeLand","clear DeLand cleared for takeoff","never clear DeLand","cancel clear deland","uncleared to land","unable clear DeLand","line up in weight","go around","clear for the auction","clear"]){
  assert.ok(!evaluateTransmission(raw.replace("clear DeLand",phrase),spec,{...ctx,alternatives:[match]}).passed,phrase);
}
for(const bad of [raw.replace("right","left"),raw.replace("30","31"),raw.replace("575","573"),raw.replace("right","")]){
  assert.ok(!evaluateTransmission(bad,spec,{...ctx,alternatives:[match]}).passed,bad);
}
for(const [a,b] of [["clear for take off","cleared for takeoff"],["lineup and weight","line up and wait"],
 ["whole short","hold short"],["traffic insight","traffic in sight"],["negative contract","negative contact"],
 ["cleared to land N 575","cleared to land N 575"],["traffic not in sight","traffic not in sight"]]){
  assert.equal(matchRadioPhrases(a,ctx),b);
}
assert.equal(matchRadioPhrases("cleared tu lant",ctx),"cleared tu lant");
assert.equal(matchRadioPhrases("cleared tu lant",{...ctx,alternatives:[match]}),"cleared to land");
assert.equal(matchRadioPhrases("clear DeLand",{airport:createAirport("KSQF")}),"clear DeLand");
const hints=speechHints(airport,callsign);
assert.ok(hints.includes("cleared to land")&&hints.includes("go around")&&hints.includes(callsign.fullSpoken));
assert.ok(!hints.some(h=>h.includes("30 right")));
assert.equal(interpretTransmission("quack field traffic",{},ctx),"quack field traffic");
const field={voice:true,airport:createAirport("KSQF")};
for(const name of ["Boulder Field","Bakersfield","Lake Field","Clark Field","Midfield","Quack Tower"]){
  const text=name+" traffic, Skyhawk, "+name;
  assert.equal(interpretTransmission(text,{ctafClosing:true},field),text);
}
const middle="Skyhawk passing Quack Field northbound";
assert.equal(interpretTransmission(middle,{ctafClosing:true},field),middle);
const sessions=[];
globalThis.window={SpeechRecognitionPhrase:class{},SpeechRecognition:class{
  phrases=[];
  start(){sessions.push(this)}
}};
const mic=createSpeechRecognizer();
let ends=0;
mic.start({hints,onEnd:()=>ends++});
assert.ok(sessions[0].phrases.length);
sessions[0].onerror({error:"phrases-not-supported"});
sessions[0].onend();
assert.equal(ends,0);
assert.equal(sessions[1].phrases.length,0);
sessions[1].onend();
assert.equal(ends,1);
console.log("Aviation vocabulary, alternate hypotheses, negations and incorrect readbacks passed");

const fieldAirport=createAirport("KSQF",{field:11});
const occupied=situations.find(m=>m.id==="radio-occupied");
const goAround=runwayPlan("KSQF",{field:11}).scenario(occupied.build(callsign,{})).steps.at(-1).evalSpec;
const grade=(text,voice=true)=>evaluateTransmission(text,goAround,{voice,callsign,airport:fieldAirport});
const brief="going around Skyhawk 575 Yankee";
for (const input of [brief,"unable to land "+brief,"Skyhawk 575 Yankee going around","Squawk Field traffic Skyhawk 575 Yankee going around",
  "Skyhawk 575 Yankee going around runway 11","Skyhawk 575 Yankee going around traffic on runway 11"]) {
  const result=grade(input);
  assert.ok(result.passed && !result.perfect && !result.needsReadback,input);
  assert.equal(result.polishTips.length,1,input);
  assert.ok(result.checklist.every(c=>c.ok),input);
}
assert.ok(grade(brief,false).passed);
for(const input of ["going around","Skyhawk 575 Yankee","not "+brief,"going around Skyhawk 573 Yankee",
  "Boulder traffic "+brief,"Boulder Field traffic "+brief,"Squawk Field tower "+brief,
  brief+" runway 12",brief+" runway 11 right",brief+" landing","going around 29 Skyhawk 575 Yankee","going around 11 right Skyhawk 575 Yankee"]){
  assert.ok(!grade(input).passed,input);
}
for (const number of ["11","one one","1 1","1-1","eleven"]) {
  const full="Squawk Field traffic Skyhawk 575 Yankee going around runway "+number+" Squawk Field";
  const result=grade(full);
  assert.equal(result.score,100,number);
  assert.deepEqual(result.polishTips,[]);
  assert.ok(result.perfect);
}
for(const number of ["30","three zero","thirty"]){
  const result=evaluateTransmission(raw.replace("30",number),spec,ctx);
  assert.equal(result.score,100,number);
  assert.deepEqual(result.polishTips,[]);
}
const towerGo=situations.find(m=>m.id==="radio-around").build(callsign,weather).steps.at(-1).evalSpec;
assert.ok(!evaluateTransmission(brief,towerGo,ctx).passed);
assert.ok(evaluateTransmission("going around runway heading Skyhawk 575 Yankee",towerGo,ctx).perfect);
console.log("Brief CTAF go-arounds, tower instructions and voice runway scores passed");

// Exercise the voice channel independently of the expected answer. Any
// alternate hypothesis providing a "perfect" answer must not overrule it.
const spoken=["oh","won","too","tree","for","fife","six","seven","ate","niner"];
const sides={R:["write","wright","rite","right"],L:["left","lift"],C:["centre","center"]};
const voiceCall=(phrase,runway,extra={})=>evaluateTransmission(
  "continue Runway "+phrase+" Skyhawk 575 Yankee",
  {...run.steps[1].evalSpec,runway},{...ctx,...extra});
assert.equal(voiceCall("one to write","12R").score,100);
assert.ok(!voiceCall("one to write","12R",{voice:false}).passed);
assert.ok(voiceCall("won-too-wright","12R").perfect);
assert.ok(voiceCall("twelve write","12R").perfect);
assert.ok(voiceCall("two ate rite","28R").perfect);
assert.equal(matchRadioPhrases("one to write, cleared to land",ctx),"12 right, cleared to land");
assert.equal(matchRadioPhrases("cross runway one to lift, continue to runway one to write",ctx),
  "cross runway 12 left, continue to runway 12 right");
for(const text of ["Skyhawk one to write","heading one to write","one niner","runway niner","contact tower one two point one","two miles to right base"]){
  assert.equal(matchRadioPhrases(text,ctx),text);
}
for(let n=1;n<=36;n++){
  const digits=String(n).split("").map(d=>spoken[d]);
  for(const [side,variants] of Object.entries(sides)){
    for(const word of variants){
      for(const phrase of [n+" "+word,[...digits,word].join(" "),digits.join("")+word]){
        assert.ok(voiceCall(phrase,n+side).perfect,phrase);
      }
    }
    const alternatives=["continue runway "+n+side+" Skyhawk 575 Yankee"];
    for(const wrong of [digits.join(" "),n+(side==="R"?" lift":" write"),(n%36+1)+side]){
      assert.ok(!voiceCall(wrong,n+side,{alternatives}).passed,wrong+" for "+n+side);
    }
  }
}
for(const bad of ["one to write left","one to left","one to","one to not right","one nine","one three right","1 2 3 write"]){
  assert.ok(!voiceCall(bad,"12R").passed,bad);
}
console.log("Runway speech across 36 numbers, three sides and conflicting or missing values passed.");

const spacing=situations.find(m=>m.id==="radio-spacing");
for(let n=1;n<=36;n++){
  const airport=createAirport("KSQF",{field:n}), weather=randomWeather("KSQF",airport);
  const spec=runwayPlan("KSQF",{field:n}).scenario(spacing.build(callsign,weather)).steps.at(-1).evalSpec;
  const call=num=>`squawkfield traffic Skyhawk 75 Yankee extending right down when Runway ${num} to follow squawk field`;
  const score=text=>evaluateTransmission(text,spec,{voice:true,airport,weather,callsign});
  for(const num of [n,speakRunway(n),String(n).split("").map(d=>spoken[d]).join(" ")]){
    const result=score(call(num));
    assert.ok(result.passed && result.checklist.every(c=>c.ok),call(num));
    assert.equal(score(call(num).replace("75 Yankee","575 Yankee")).score,100,call(num));
  }
  for(const wrong of [n%36+1,n+"2",...(n===32?[3,30]:[])]){
    assert.ok(!score(call(wrong)).passed,call(wrong)+" for runway "+n);
  }
}
for(const [input,expected] of [
  ["runway 34 to make room","runway 34 to make room"],
  ["base three four for spacing","base 34 for spacing"],
  ["runway thirty for to follow","runway 34 to follow"],
  ["runway three for to follow","runway 34 to follow"],
  ["runway 34 two follow","runway 342 follow"],
  ["heading three four to","heading 342"],
]){
  assert.equal(normalizeAviationText(input).digitText,expected);
}
console.log("Spacing calls preserve runway numbers and reject wrong runways across all 36 headings.");
