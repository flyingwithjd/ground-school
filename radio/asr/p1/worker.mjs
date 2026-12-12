// Squawk School pilot speech. No scenario, transcript hints or expected answers enter this worker.
import * as ort from './ort.wasm.bundle.min.mjs';
ort.env.wasm.numThreads=1;
const files={"pilot.bin": {"size": 51919801, "sha256": "72b99ae941eeff8d1e872a215116eccdc0928227addd3443a9264f4cd7a51401"}, "runtime.bin": {"size": 3086571, "sha256": "23948dae70173a7697c121249f4ebd05af83025a8775d3c294108136f144553f"}};
let downloaded=0;
async function unpack(file,cachedOnly){
  const {size,sha256}=files[file];
  const url=new URL(file,import.meta.url).href;
  let cache,res;
  // Only versioned model assets enter this cache. Recognition never writes audio.
  try{cache=await caches.open("sqs-pilot-p1");res=await cache.match(url)}catch{}
  const fromCache=!!res;
  if(!res && cachedOnly)throw Error("Model no longer cached");
  if(!res)res=await get(file);
  const reader=res.body.getReader(), bytes=new Uint8Array(size);
  let offset=0,last=-1;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    if(offset+value.length>size){
      await cache?.delete(url);
      throw Error("Invalid model size");
    }
    bytes.set(value,offset);offset+=value.length;
    downloaded+=value.length;
    const progress=Math.floor(100*downloaded/(files["runtime.bin"].size+files["pilot.bin"].size));
    if(progress!==last)postMessage({progress});
    last=progress;
  }
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  const actual=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  if(offset!==size || actual!==sha256){
    await cache?.delete(url);
    throw Error("Model download incomplete");
  }
  if(!fromCache && cache)try{await cache.put(url,new Response(bytes))}catch{}
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
let engine, words, window400, filters;

// Match the 16 kHz, 25 ms Hann window and 10 ms hop used in training.
const cos=[],sin=[],rev=[];
for(let i=0;i<512;i++){
  cos.push(Math.cos(i*Math.PI/256));
  sin.push(-Math.sin(i*Math.PI/256));
  let r=0;
  for(let j=0;j<9;j++)r=(r<<1)|((i>>j)&1);
  rev.push(r);
}
function features(samples){
  const frames=Math.floor(samples.length/160);
  const data=new Float32Array(80*frames);
  const re=new Float64Array(512), im=new Float64Array(512);
  for(let t=0;t<frames;t++){
    re.fill(0);im.fill(0);
    for(let j=0;j<400;j++){
      const i=t*160-200+j;
      if(i>=0 && i<samples.length)re[rev[j]]=(samples[i]-.97*(samples[i-1]||0))*window400[j];
    }
    for(let half=1;half<512;half*=2){
      const step=256/half;
      for(let base=0;base<512;base+=2*half){
        for(let k=0;k<half;k++){
          const p=base+k,q=p+half,m=k*step;
          const r=cos[m]*re[q]-sin[m]*im[q],s=sin[m]*re[q]+cos[m]*im[q];
          re[q]=re[p]-r;im[q]=im[p]-s;re[p]+=r;im[p]+=s;
        }
      }
    }
    for(let i=0;i<=256;i++)re[i]=re[i]**2+im[i]**2;
    for(let i=0;i<80;i++){
      let e=2**-24;
      for(const [k,w] of filters[i])e+=w*re[k];
      data[i*frames+t]=Math.log(e);
    }
  }
  for(let i=0;i<80;i++){
    const start=i*frames,end=start+frames;
    let mean=0,ss=0;
    for(let k=start;k<end;k++)mean+=data[k];
    mean/=frames;
    for(let k=start;k<end;k++)ss+=(data[k]-mean)**2;
    const sd=Math.sqrt(ss/(frames-1))+1e-5;
    for(let k=start;k<end;k++)data[k]=(data[k]-mean)/sd;
  }
  return new ort.Tensor('float32',data,[1,80,frames]);
}
async function get(file){
  const res=await fetch(new URL(file,import.meta.url),{cache:'force-cache'});
  if(!res.ok)throw Error('Download failed');
  return res;
}
async function init(cachedOnly){
  const mel=new Float32Array(await (await get('mel.bin')).arrayBuffer());
  window400=mel.slice(0,400);
  filters=Array.from({length:80},(_,j)=>{
    const row=[];
    for(let k=0;k<=256;k++){
      const w=mel[400+257*j+k];if(w)row.push([k,w]);
    }
    return row;
  });
  words=await (await get('radio.json')).json();
  ort.env.wasm.wasmBinary=await unpack('runtime.bin',cachedOnly);
  const bytes=await unpack('pilot.bin',cachedOnly);
  engine=await ort.InferenceSession.create(bytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
}
async function decode(pcm){
  if(!(pcm instanceof Float32Array)||pcm.length>30*16000)throw Error('Duration');
  const empty={text:'',confidence:0};
  // Do not turn silence, mic clicks or a tiny fragment into words.
  let active=0,first=-1,last=0;
  for(let i=0;i<pcm.length;i+=320){
    let e=0;
    for(let j=i;j<Math.min(i+320,pcm.length);j++)e+=pcm[j]**2;
    if(e/320>0.002**2){if(first<0)first=i;active++;last=i+320}
  }
  if(active<8)return empty;
  const audio_signal=features(pcm.subarray(Math.max(first-3200,0),last+3200));
  const length=new ort.Tensor('int64',BigInt64Array.of(BigInt(audio_signal.dims[2])),[1]);
  const out=await engine.run({audio_signal,length});
  const p=out[engine.outputNames[0]];
  if(p.dims[2]!==words.length)throw Error('Vocabulary mismatch');
  const tokens=[];
  let prev=0;
  for(let i=0;i<p.data.length;i+=words.length){
    let id=0;
    for(let j=1;j<words.length;j++)if(p.data[i+j]>p.data[i+id])id=j;
    if(id && id!==prev)tokens.push({word:words[id],p:p.data[i+id]});
    else if(id)tokens.at(-1).p=Math.max(tokens.at(-1).p,p.data[i+id]);
    prev=id;
  }
  if(!tokens.length)return empty;
  return {text:tokens.map(t=>t.word).join(' '),confidence:Math.min(...tokens.map(t=>t.p))};
}
self.onmessage=async({data})=>{
  try{
    if(data.init){await init(data.cachedOnly);postMessage({ready:true});return}
    postMessage({id:data.id,...await decode(data.pcm)});
  }catch{postMessage({id:data.id,error:true})}
};
