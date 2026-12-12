// Offline inventory for the local Kokoro voice pack. One speaker throughout a call.
import {createHash} from "node:crypto";
import {writeFileSync,existsSync} from "node:fs";
import {speakRunway,buildCallsign,PHONETIC,DIGITS_TTS,AIRCRAFT_TYPES} from "../radio/js/callsign.js";
import {altitudeWords} from "../radio/js/phraseology.js";
import {ATIS_LETTERS,AIRPORTS} from "../radio/data/airports.js";

const parts={}, jobs=[];
const heights=new Set([0,2000,2500,3000,3500,4000,4200,4500,4800,5000,5200,5500,6000]);
for(const ap of Object.values(AIRPORTS))for(const n of Object.values(ap.nodes))heights.add(n.altFt);
const directions="north northeast east southeast south southwest west northwest".split(" ");
const runways=Array.from({length:36},(_,i)=>"runway "+speakRunway(i+1));
const common=[...runways,...[...heights].map(altitudeWords),"right","left"];
const positions=[...directions,"six miles","eight miles","ten miles","twelve miles","inbound right downwind","Squawk Field traffic","Squawk Field","full stop","right downwind","right base","final","clear of","on alfa"];
const tails=[
  ...["N172SP","N831FW","N575Y"].flatMap(t=>[buildCallsign(t).fullTts,buildCallsign(t).abbrevTts]),
  ...AIRCRAFT_TYPES.map(t=>t.short),...DIGITS_TTS,...Object.values(PHONETIC)
];
function add(speaker,voice,phrases) {
  const dict=parts[speaker]??={};
  for (let text of phrases) {
    text=text.toLowerCase();
    if (dict[text]) continue;
    const file="v"+createHash("sha256").update(voice+"|"+text).digest("hex").slice(0,12);
    dict[text]=file;
    if(!existsSync("radio/audio/"+file+".mp3")) jobs.push([file,voice,text]);
  }
}
add("pilot","af_heart",[...common,...positions,...tails,...ATIS_LETTERS.map(a=>"with information "+a.word)]);
add("control","am_fenrir",[...common,...tails]);
for(const [role,voice,ids] of [
  ["bonanza","am_michael",["Bonanza four four bravo","Bonanza eight eight bravo","three mile straight in","on alfa thanks for the spacing","Appreciate that Skyhawk Bonanza four four bravo over"]],
  ["skyhawk","af_kore",["Skyhawk five one two kilo","Skyhawk five zero niner kilo","yellow cub"]],
  ["cherokee","am_echo",["Cherokee four one two mike","Mooney seven seven x-ray"]]
]) add(role,voice,[...common,...positions,...ids,"three mile straight in","short final","still on","turning right crosswind","departing","three mile straight in final","thanks","at"]);

add("pilot","af_heart",[
 "Squawk Ground","Squawk Tower","Municipal Tower","Squawk Approach","International Approach",
 "FBO ramp","taxiing to","holding short","taking","right closed traffic","departure to the",
 "crossing midfield above the pattern","extending to follow","staying outside the pattern","will follow on right downwind",
 "going around","request taxi","taxi via Bravo Mike","at Bravo and Foxtrot","request progressive taxi","holding position",
 "giving way to the fuel truck","hold short","cross","at Foxtrot","unable","request full length","at Mike","ready for departure",
 "line up and wait","cleared for takeoff","fly runway heading","say again","midfield right downwind","request the option",
 "cleared for the option","extending downwind","you’ll call my base","traffic in sight","number two","cleared to land",
 "negative contact","continuing","runway heading","ground one two one point seven","FBO via Bravo","staying with you",
 "on Foxtrot","request taxi to the FBO","inbound full stop","request Bravo clearance","remaining outside Bravo airspace",
 "remaining outside Charlie airspace","report midfield","climbing to","at","inbound","Squawk Field traffic","touch and go",
 "turning right base","turning final","turning right crosswind","turning right downwind","for a full stop","for a touch and go"
]);
add("control","am_fenrir",[
 "taxi via Bravo","Mike","hold position","give way to the fuel truck","hold short","cross","at Foxtrot",
 "can you accept an intersection departure at Foxtrot","landing traffic","line up and wait","cleared for takeoff",
 "fly runway heading","I will call your turn","cleared for the option","extend downwind","I will call your base",
 "traffic on a two mile final","report in sight","follow that traffic","number two","cleared to land","continue",
 "go around","contact ground one two one point seven","taxi to the FBO via Bravo","stay with me","remain outside Bravo airspace",
 "enter right downwind","report midfield","remain outside Charlie airspace","climb and maintain",
 "Squawk Tower","Squawk Ground","cleared touch and go","Cherokee four one two mike","Bonanza eight eight bravo","Skyhawk five zero niner kilo","Mooney seven seven x-ray","yellow cub"
]);
add("control","am_fenrir",[
 "turn right base now","resume taxi","contact tower one one eight point one","taxi to","taxi via Alfa Mike",
 "turn right at Foxtrot","make right traffic","report midfield","taxi via Bravo Mike"
]);
add("pilot","af_heart",[
 "turning right base now","resuming taxi","tower one one eight point one","taxi to","taxi via Alfa Mike",
 "right at Foxtrot","making right traffic","overflying midfield","teardrop for right downwind",
 "inbound for landing","right crosswind","remaining in the pattern","staying outside the pattern",
 "climbing straight ahead","right closed traffic","contact tower one one eight point one"
]);
for(const [name,voice] of [["pilot","af_heart"],["control","am_fenrir"]]) add(name,voice,[
  "cleared into Bravo airspace","proceed direct","International Tower","contact International Tower one one eight point one",
  "traffic no factor","resume own navigation","resuming own navigation","frequency change approved","squawk VFR",
  "radar service terminated","twelve miles","inbound full stop","enter right downwind","right downwind","report midfield",
  "negative contact","traffic twelve o’clock two miles same altitude"
]);
for (const heading of ["zero niner zero","one eight zero","two seven zero","three six zero"]) {
 add("pilot","af_heart",["heading "+heading]);
 add("control","am_fenrir",["fly heading "+heading]);
}
writeFileSync("radio/data/phrases.js","// Generated by tools/radio-phrases.mjs\nexport const phrases="+JSON.stringify(parts,null,2)+";\n");
console.log(JSON.stringify(jobs));
