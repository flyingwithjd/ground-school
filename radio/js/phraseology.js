import {DIGITS_TTS,speakRunway} from "./callsign.js?v=7820f031d4";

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
