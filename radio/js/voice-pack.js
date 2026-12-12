import {phrases} from "../data/phrases.js?v=7820f031d4";
import {clipsByText} from "../data/natural.js?v=7820f031d4";

// Match the entire spoken message in a single voice. Never substitute a similar
// callsign or an adjacent runway when one piece of a recording is unavailable.
export function voiceParts(text,role) {
  if(Object.hasOwn(clipsByText,text)) return [clipsByText[text]];
  const clean=text.toLowerCase().replace(/[,.!?:]/g," ").replace(/\s+/g," ").trim();
  let voice="control";
  if(role==="pilot") voice="pilot";
  else if(/^(?:squawk field traffic|appreciate that)/.test(clean)) {
    voice=/\bbonanza\b/.test(clean)?"bonanza":/\b(?:cherokee|mooney)\b/.test(clean)?"cherokee":"skyhawk";
  }
  const bank=phrases[voice];
  const words=clean.split(" ");
  const paths=Array(words.length+1);
  paths[words.length]=[];
  for(let i=words.length-1;i>=0;i--) {
    for(let j=Math.min(i+16,words.length);j>i;j--) {
      if(!paths[j])continue;
      const part=words.slice(i,j).join(" ");
      if(Object.hasOwn(bank,part)) {
        paths[i]=[bank[part],...paths[j]];
        break;
      }
    }
  }
  return paths[0] || null;
}

// Decode before keying the mic. One buffer keeps the radio effect continuous,
// even on mobile and even if one of the clips was slow to download.
export async function composeVoice(c,clips,signal) {
  const loaded=new Map();
  const parts=await Promise.all(clips.map(id=>{
    if(!loaded.has(id)) loaded.set(id,fetch(new URL("../audio/"+id+".mp3",import.meta.url),{signal})
      .then(resp=>{if(!resp.ok) throw Error("clip unavailable");return resp.arrayBuffer()})
      .then(arr=>c.decodeAudioData(arr)));
    return loaded.get(id);
  }));
  if(parts.length===1) return parts[0];
  const line=c.createBuffer(1,parts.reduce((n,p)=>n+p.length,0),c.sampleRate);
  let offset=0;
  for(const part of parts) {
    line.getChannelData(0).set(part.getChannelData(0),offset);
    offset+=part.length;
  }
  return line;
}
