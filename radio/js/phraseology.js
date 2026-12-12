import {DIGITS_TTS,speakRunway,speakFreq,spellString} from "./callsign.js?v=1daeae206a";

export function altitudeWords(n) {
  if (!n) return "zero";
  const words=[];
  if (n>=1000) words.push(DIGITS_TTS[Math.floor(n/1000)],"thousand");
  if (n%1000>=100) words.push(DIGITS_TTS[Math.floor(n/100)%10],"hundred");
  if(n%100===50) words.push("fifty");
  return words.join(" ");
}

// Keep altitude groups distinct from runway digits, frequencies and tail numbers.
export function spokenExample(text) {
  return String(text || "")
    .replace(/\b([1-9]),(\d{3})\b/g,(_,a,b)=>altitudeWords(Number(a+b)))
    .replace(/\b(runway )?(\d{1,2})([LR]| (?:left|right|center))?\b/gi,
      (match,prefix,n,side)=>prefix || side ? (prefix||"")+speakRunway(n+(side?.trim()[0]||"")) : match);
}

// Preserve the student's wording, expanding compact notation for the pilot voice.
export function spokenPilotCall(text,cs) {
  const registration=new RegExp("\\b("+cs.type+"\\s+|November\\s+|N)?("+cs.body+"|"+cs.shortChars+")\\b","gi");
  const words=String(text).replace(/\bsquawkfield\b/gi,"Squawk Field").replace(registration,(match,prefix,id)=>{
    // An unqualified number can be a runway, altitude or code.
    if(!prefix && !/[a-z]/i.test(id))return match;
    return (prefix?.toUpperCase()==="N"?"November ":prefix||"")+spellString(id);
  })
    .replace(/\b(1\d{2}\.\d{1,3})\b/g,f=>speakFreq(f))
    .replace(/\b(squawk|heading)\s+(\d{3,4})\b/gi,(_,label,n)=>label+" "+spellString(n))
    .replace(/\b([1-9]\d[05]0)\b/g,n=>altitudeWords(+n))
    .replace(/\bpassing (\d00)\b/gi,(_,n)=>"passing "+altitudeWords(+n))
    .replace(/\b(rwy|runway)\s*([0-3]?\d[LR]?)\b/gi,"Runway $2")
    .replace(/\b(downwind|base|final|departing|hold short of) (\d{1,2})\b(?! miles?|\s+(?:left|right|center)\b)/gi,
      (_,leg,n)=>leg+" "+speakRunway(n));
  return spokenExample(words);
}
