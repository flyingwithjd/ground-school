import assert from "node:assert/strict";
import {buildCallsign,speakRunway} from "../radio/js/callsign.js";
import {normalizeAviationText,createSpeechRecognizer,evaluateTransmission,interpretTransmission} from "../radio/js/evaluator.js";
import {speechHints,matchRadioPhrases} from "../radio/js/radio-lexicon.js";
import {createAirport,randomWeather} from "../radio/data/airports.js";
import {MISSION_CATALOG} from "../radio/data/missions.js";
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
assert.ok(hints.includes("for departure"));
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

// Exercise real final-call specs with combinations of independent dictation
// errors. Rotate the closing form so both airport positions get coverage.
const pattern=MISSION_CATALOG.find(m=>m.id==="sqf-pattern-first").build(callsign,{},"guided");
const names=["squac field","Squawk Field","squawkfield","Scofield","Sco Field","Schofield","Sko-field","Scott Field",
  "rockfield","quack field","squat field","squawfield","squad filled","kwock feeld"];
const aliases=["oh","won","to","tree","for","fife","six","seven","ate","niner"];
let combinations=0;
for(let n=1;n<=36;n++){
  const airport=createAirport("KSQF",{field:n});
  const spec=runwayPlan("KSQF",{field:n}).scenario(pattern).steps.find(s=>s.id==="pf-final").evalSpec;
  const grade=(text,voice=true)=>evaluateTransmission(text,spec,{voice,callsign,airport});
  const digits=[...String(n)].map(d=>aliases[d]);
  // A pause disambiguates "one for, full stop" from "one, for full stop".
  const variants=new Set([String(n),speakRunway(n),digits.join(" ")+(n>9 && n%10===4?",":""),digits.join("")]);
  for(const [i,name] of names.entries()){
    for(const number of variants){
      for(const intent of ["full stop","touch and go","low approach","stop and go"]){
        const closing=names[(i+n)%names.length];
        const text=`${name} traffic Skyhawk 575 Yankee final Runway ${number} ${intent} ${closing}`;
        const result=grade(text);
        assert.ok(result.perfect,text+" for "+n+" "+result.summary);
        combinations++;
      }
    }
  }
  const call=number=>`Scofield traffic Skyhawk 575 Yankee final Runway ${number} full stop squawkfield`;
  for(const wrong of [n%36+1,n+" left",n+" right",n+"2",""]){
    assert.ok(!grade(call(wrong)).passed,call(wrong)+" for "+n);
  }
  if(n===2){
    for(const opening of ["squawkfield","Scofield"]){
      const text=call("to").replace("Scofield",opening);
      const result=grade(text);
      assert.equal(result.score,100,text);
      assert.equal(result.checklist.filter(c=>c.ok).length,6);
      assert.equal(interpretTransmission(text,spec,{voice:true,airport}),"Squawk Field traffic Skyhawk 575 Yankee final Runway 2 full stop Squawk Field");
    }
    assert.ok(!grade(call("to"),false).passed);
    for(const phrase of ["two miles final","number two final","final to","final runway to the ramp","final runway for","final runway to left"]){
      assert.ok(!grade(call("to").replace("final Runway to",phrase)).passed,phrase);
    }
    for(const other of ["Clark Field","Springfield","Sky Field","Squawk Regional","Squawk Tower","Scott Tower"]){
      assert.ok(!grade(call("to").replace("Scofield",other)).checklist[0].ok,other);
    }
  }
}
console.log(combinations,"combined final-call transcripts passed across 36 runways.");

// A second transcript can resolve a homophone, never an explicit error.
const hear=(text,...alternatives)=>matchRadioPhrases(text,{...field,alternatives});
const ambiguous="runway one for departure";
assert.equal(hear(ambiguous),ambiguous);
assert.equal(hear(ambiguous,"runway one four departure"),"runway 14 departure");
assert.equal(hear(ambiguous,"runway 14 departure"),"runway 14 departure");
assert.equal(hear(ambiguous,"runway 14 departure","runway 1 for departure"),ambiguous);
for(const input of ["runway 1 for departure","runway 15 departure","runway three for departure",
    "runway one for departure runway 15","runway 34 to follow","runway two for the option","final to full stop"]){
  assert.equal(hear(input,"runway 14 departure"),input);
}
// A recognizer can consume a connector as part of a number, or split the
// same sounds across tokens. Grade the actual rotating departure exercise.
const departure=situations.find(m=>m.id==="radio-depart");
let boundaries=0;
for(let n=1;n<=36;n++){
  const airport=createAirport("KSQF",{field:n}), weather=randomWeather("KSQF",airport);
  const plan=runwayPlan("KSQF",{field:n});
  const spec=plan.scenario(departure.build(callsign,weather)).steps.at(-1).evalSpec;
  const context={voice:true,airport,weather,callsign};
  const call=num=>`squawkfield traffic Skyhawk 575 Yankee taking Runway ${num} departure to the ${plan.text("north")} Scofield`;
  // For 1–3 the unpadded form with a trailing 4 is a real runway.
  const digits=String(n).padStart(2,"0");
  for(const form of new Set([digits+"4",digits+" 4",digits+", 4",digits[0]+" "+digits[1]+"4",
      digits.split("").join("-")+"-4",digits+"four",speakRunway(digits)+" four"])){
    const raw=call(form), result=evaluateTransmission(raw,spec,context);
    assert.equal(result.score,100,raw+" "+result.summary);
    assert.ok(interpretTransmission(raw,spec,context).includes("Runway "+n+" for departure"),raw);
    boundaries++;
  }
  assert.ok(!evaluateTransmission(call(digits+"4"),spec,{...context,voice:false}).passed);
  for(const wrong of [String(n%36+1).padStart(2,"0")+"4",digits+"2",digits+"4 left",digits+"4 right",digits+"44"]){
    assert.ok(!evaluateTransmission(call(wrong),spec,{...context,alternatives:[call(n+" for")]}).passed,call(wrong));
  }
  for(const side of [""," left"," right"," center"]){
    for(const [suffix,word,phrases] of [
      ["4","for",["departure","a full stop","the option","touch and go","right closed traffic","spacing"]],
      ["2","to",["follow","join","land","the northeast"]]
    ]){
      for(const phrase of phrases){
        const raw=`runway ${digits}${side}${suffix} ${phrase}`;
        assert.equal(hear(raw),`runway ${n}${side} ${word} ${phrase}`,raw);
        boundaries++;
      }
    }
  }
  if(n<=3)for(const [digit,word,phrase] of [["4","for","departure"],["2","to","follow"]]){
    const raw=`runway ${n}${digit} ${phrase}`;
    assert.equal(hear(raw,`runway ${n} ${word} ${phrase}`),raw);
    assert.ok(!evaluateTransmission(call(n+digit),spec,context).passed);
  }
}
for(const raw of ["Skyhawk 114 departure","heading 114 departure","contact departure 114.4","114 departure",
    "runway 114","runway 114.5 departure","runway 114 miles","runway 114 left","runway 374 departure",
    "runway 114 for departure","runway 114 to follow","runway 112 full stop","runway one four departure"]){
  assert.equal(hear(raw,"runway 11 for departure"),raw);
}
for(const raw of ["runway 1 for right closed traffic","runway 2 for spacing","runway 3 for southeast departure"]){
  assert.equal(normalizeAviationText(hear(raw)).digitText,raw);
}
assert.equal(hear("runway three for write closed traffic"),"runway 34 right closed traffic");
assert.equal(hear("run way one to write 4 takeoff"),"runway 12 right for takeoff");
assert.equal(hear("runway 114 a full stop, runway 342 follow"),"runway 11 for a full stop, runway 34 to follow");
console.log(boundaries,"runway and connector combinations passed, with conflicting runways and non-runway numbers protected.");

const tailCtx={...field,callsign:buildCallsign("N172SP")};
for(const word of ["to","too","two","2"]){
  assert.ok(evaluateTransmission("Skyhawk one seven "+word+" Sierra Papa",{callsign:true},tailCtx).perfect);
  assert.ok(!evaluateTransmission("Skyhawk one eight "+word+" Sierra Papa",{callsign:true},tailCtx).passed);
}

// Web Speech can lose the trailing vowel in Papa, including at PTT release.
const gradeTail=(id,options={})=>evaluateTransmission("Skyhawk "+id,{callsign:true,allowAbbrev:true},{...tailCtx,...options});
for(const form of ["one seven two Sierra Pop","172 Sierra Popp","172 Sierra, Pop.","172S pop","172 SierraPop",
    "one seven to sierra pop","two Sierra Pop","2 Sierra Pap","172 Sierra Papa","172 Sierra Poppa"]){
  assert.equal(gradeTail(form).score,100,form);
}
for(const wrong of ["182 Sierra Pop","172 Tango Pop","172 Sierra Tango","172 Sierra","172 pop","Sierra Pop","172 Sierra poppy"]){
  assert.equal(gradeTail(wrong).passed,false,wrong);
}
assert.equal(gradeTail("172 Sierra Pop",{voice:false}).passed,false);
assert.equal(gradeTail("172 Sierra Pop",{callsign:buildCallsign("N172S")}).passed,false);
assert.equal(gradeTail("123 Pop Whiskey",{callsign:buildCallsign("N123PW")}).score,100);
for(const phrase of ["information Pop","taxi via Pop","taxi to Pop","Pop up","Sierra Pop"]){
  assert.equal(interpretTransmission(phrase,{callsign:true},tailCtx),phrase);
}

// Generate independent onset, vowel, final consonant and word boundary
// changes in both CTAF address positions, including out-of-dictionary words.
const rw2=runwayPlan("KSQF",{field:2}).scenario(pattern).steps[0].evalSpec;
const rw2ctx={voice:true,callsign,airport:createAirport("KSQF",{field:2})};
const transcript="squac field traffic Skyhawk 575 Yankee right down when Runway 2 at 1,000 ft squawkfield";
const replay=evaluateTransmission(transcript,rw2,rw2ctx);
assert.equal(replay.score,100);
assert.deepEqual(replay.checklist.map(c=>c.ok),Array(5).fill(true));
const heardName=name=>interpretTransmission(name+" traffic Skyhawk 575 Yankee right down one for runway 2 "+name,rw2,rw2ctx);
let airportForms=0;
for(const initial of ["squ","skw","sqw","scw","qu"])for(const vowel of ["a","aw","o","au","oa"])
  for(const last of ["c","k","ck","q","que"])for(const split of [""," ","-"])for(const end of ["field","filled","feeld","feel"]){
    const name=initial+vowel+last+split+end;
    assert.equal(heardName(name),"Squawk Field traffic Skyhawk 575 Yankee right downwind for runway 2 Squawk Field",name);
    airportForms++;
  }
for(const name of ["Squac","Bakersfield","Springfield","Clark Field","Lake Field","Sky Field","Squawk Tower","Squawk Regional","Squac Airport"]){
  assert.equal(heardName(name),name+" traffic Skyhawk 575 Yankee right downwind for runway 2 "+name);
}
assert.equal(interpretTransmission("Skyhawk passing squac field northbound",rw2,rw2ctx),"Skyhawk passing squac field northbound");
assert.equal(interpretTransmission(transcript,rw2,{...rw2ctx,voice:false}),transcript);
for(const role of ["Tower","Approach","Ground","Departure"]){
  assert.equal(matchRadioPhrases("squac "+role+" Skyhawk 575 Yankee",ctx),"Squawk "+role+" Skyhawk 575 Yankee");
  assert.equal(matchRadioPhrases("squac field "+role+" Skyhawk 575 Yankee",ctx),"squac field "+role+" Skyhawk 575 Yankee");
}
console.log(airportForms,"generated airport pronunciations passed in both opening and closing positions.");
