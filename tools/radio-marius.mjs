// Offline script. Never ship the model to clients. Keep the audio IDs tied
// to the recording recipe so older cached packs keep working.
import {createHash} from "node:crypto";
import {writeFileSync} from "node:fs";
import {clipsByText} from "../radio/data/natural.js";
import {phrases} from "../radio/data/phrases.js";

const lines=[
  "Skyhawk five seven five Yankee, traffic on a two mile final. Report in sight.",
  "Skyhawk five seven five Yankee, number two, follow that traffic. Runway two eight right, cleared to land.",
  "Traffic on a two mile final, report in sight.",
  "Follow that traffic, number two",
  "Extend downwind, I will call your base.",
  "Extend downwind, I'll call your base.",
  "Line up and wait. Caution wake turbulence.",
  "Cleared for takeoff, fly runway heading.",
  "Cleared for takeoff, straight out approved.",
  "Fly runway heading, I will call your turn.",
  "Cleared touch and go, make right closed traffic.",
  "Cleared touch and go, right closed traffic.",
  "Taxi via Bravo, Foxtrot, hold short of",
  "Taxi via Bravo, Mike.",
  "On Foxtrot", "at Foxtrot, continue via Alfa to", "at Foxtrot, no delay, continue via Alfa to",
  "Traffic Express jet on final", "Express is clear, cross", "contact tower eighteen one at the end",
  "verify", "via Bravo", "read back hold short", "confirm crossing", "readback correct",
  "confirm cleared for takeoff", "contact tower eighteen one", "Alfa to", "at Foxtrot, Alfa to",
  "wind", "at", "straight out approved", "on final", "number two following a",
  "number two following a Cherokee on two mile final", "Mooney", "Bonanza",
  "Cherokee is clear, turn right base now", "Mooney is clear", "Skyhawk is clear",
  "Nice go around, Skyhawk is clear", "make short approach", "jet on six mile final",
  "go around, traffic still on", "climb straight ahead, right traffic", "right closed traffic",
  "traffic Mooney midfield downwind", "traffic departing", "stay with me, taxi to the FBO via Bravo.",
  "Departure frequency one two five point two, squawk four two six three.",
  "Contact Squawk Departure one two five point two.",
  "Squawk Departure, radar contact.",
  "Squawk Approach, squawk four two six three.",
  "Radar contact, contact Squawk Tower one one eight point one.",
  "contact Squawk Tower one one eight point one",
  "contact Squawk Ground one two one point seven", "contact ground point seven",
  "contact International Ground one two one point seven", "contact Municipal Ground one two one point seven",
  "Squawk Ground, taxi to the FBO via Bravo.", "Municipal Ground, taxi to the FBO via Bravo.",
  "International Ground, taxi to the FBO via Bravo.", "Municipal Tower", "International Approach",
  "enter right downwind", "Squawk Tower, enter right downwind", "radar contact, standby",
  "cleared into the Bravo, maintain five thousand five hundred",
  "descend at pilot’s discretion, contact International Tower one one eight point one.",
  "squawk four two six three", "radar contact", "traffic eleven o’clock, two miles, opposite direction, altitude unknown",
  "traffic no factor, radar service terminated, squawk V F R, frequency change approved",
  "say altitude", "Aircraft calling, standby.", "continue, traffic departing",
  "roger, cancel option clearance, extend downwind, I will call your base.",
  "two Sierra Papa", "one Foxtrot Whiskey", "seven five Yankee",
  ...Object.keys(clipsByText).filter(t=>/^(Skyhawk|Aircraft calling|Runway|November)/.test(t)),
  ...Object.keys(phrases.control),
  ...Object.keys(phrases.control).filter(line=>line.startsWith("runway ")).flatMap(line=>[line+" right",line+" left"]),
  "stop immediately, you are not cleared across","stay on Bravo","hold position, you entered","without clearance",
  "stop, hold position, you were instructed to hold short of",
  "cancel takeoff, hold position, you were only cleared to line up and wait",
  "roll back out on downwind, I instructed you to extend downwind",
  "go around immediately","is occupied","traffic is clear","turn right base","runway is clear","Cub",
  "Unidentified aircraft","north","south","west","east","northeast","northwest","southeast","southwest",
  "of Squawk Regional, turn away immediately. You entered Class Charlie without two way communications.",
  "cleared for takeoff, fly runway heading, I will call your turn",
  "wind zero","wind one","wind two","wind three",
  "right, cleared to land", "right, cleared for the option",
  "Squawk Tower, wind","contact Ground point seven","readback correct",
  "traffic no factor, resume own navigation","hold position, give way to the fuel truck",
  "number two following a Cub on final", "number two following a Skyhawk on final",
  "number two following a Mooney on final", "number two following a Bonanza on final",
  "number two following a Cherokee on final",
  ...Object.keys(phrases.control).filter(line=>line.startsWith("runway ")).map(line=>line+" right, cleared to land."),

  "radar service terminated, squawk VFR, frequency change approved"
];
const bank={},jobs=[];
for (const line of lines) {
  const key=line.toLowerCase().replace(/[,.!?:]/g," ").replace(/\s+/g," ").trim();
  if(Object.hasOwn(bank,key))continue;
  const text=line.replace(/hold position/gi,"Hold, position").replace(/^resume taxi$/i,"Resume, taxi.").replace(/\bfbo\b/gi,"F B O").replace(/\bvfr\b/gi,"V F R").replace(/\balfa\b/gi,"Alpha");
  const id="m"+createHash("sha256").update("marius-1|"+text).digest("hex").slice(0,12);
  bank[key]=id;
  jobs.push([id,text]);
}
writeFileSync("radio/data/marius.js","// Generated by tools/radio-marius.mjs\nexport const marius="+JSON.stringify(bank,null,2)+";\n");
console.log(JSON.stringify(jobs));
