import {speakRunway} from "../js/callsign.js?v=288e2303a6";

export function runwayNumber(value, fallback) {
  return Number.isInteger(value) && value>=1 && value<=36 ? value : fallback;
}
export const reciprocal=n=>(n+17)%36+1;
const directions=["north","northeast","east","southeast","south","southwest","west","northwest"];
// Rotate the fictional exercise as a unit. Node and step IDs stay in the
// original local frame so animation paths and saved practice keys stay stable.
export function runwayPlan(id, selection={}) {
  const field=id==="KSQF";
  const base=field?30:28;
  const number=runwayNumber(selection[field?"field":"tower"],base);
  const other=reciprocal(number);
  const delta=(number-base)*10;
  const heading=String(number*10).padStart(3,"0");
  function direction(word,cardinal,suffix) {
    const i=directions.indexOf(cardinal.toLowerCase());
    // Nominal bearings of the original field entry, departure, and taxi routes.
    const bearing=field?([345,32,90,120,180,212,270,300][i]):i*45+10;
    const name=directions[(Math.round((bearing+delta)/45)+16)%8]+suffix.toLowerCase();
    return word===word.toUpperCase()?name.toUpperCase():/^[A-Z]/.test(word)?name[0].toUpperCase()+name.slice(1):name;
  }
  function text(s,geometry=false) {
    if (!delta) return s;
    s=s.replace(/\b(?:280|300)°/g,heading+"°")
      .replace(/\b(northeast|northwest|southeast|southwest|north|south|east|west)(bound)?\b/gi,
        (word,cardinal,suffix)=>direction(word,cardinal,suffix||""));
    if (!field) return s.replace(/\b(10|28)(?=[LR]\b| (?:left|right)\b)/gi, n=>String(n==="10"?other:number))
      .replace(/\btwo eight(?= (?:left|right)\b)/gi,speakRunway(number));
    if (geometry) return s.replace(/\b(12|30)\b/g,n=>String(n==="12"?other:number));
    return s.replace(/\b(runway|rwy|downwind|pattern|base|final|numbers|on|clear|crosswind|traffic|short|taking|departing) (30|12)\b/gi,(_,prefix,n)=>prefix+" "+(n==="30"?number:other))
      .replace(/\b(runway|numbers) three zero\b/gi,(_,prefix)=>prefix+" "+speakRunway(number))
      .replace(/^30$/,String(number));
  }
  const fixed=new Set(["id","nodeId","startNode","trafficId","routeHint","path","ref","freq","startFreq","autoTuneNext","speaker"]);
  function scenario(value,key="") {
    if (!delta || fixed.has(key)) return value;
    if (typeof value==="string") return text(value);
    if (Array.isArray(value)) return value.map(v=>scenario(v,key));
    if (!value || typeof value!=="object") return value;
    return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,scenario(v,k)]));
  }
  return {number,other,delta,heading,text,scenario};
}
