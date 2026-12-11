from kokoro_onnx import Kokoro
import numpy as np,json,subprocess,os,sys
from pathlib import Path
model=Path(sys.argv[2])
k=Kokoro(str(model/'model.onnx'),str(model/'voices.bin'))
jobs=json.load(open(sys.argv[1]))
print(len(jobs),flush=True)
for i,(file,voice,text) in enumerate(jobs):
 out='radio/audio/'+file+'.mp3'
 if os.path.exists(out):continue
 x,rate=k.create(text.replace('alfa','alpha').replace('fbo','F B O').replace('vfr','V F R')+',',voice=voice,speed=1.06,lang="en-us")
 # Retain consonants, remove excessive sentence padding and normalize levels.
 idx=np.flatnonzero(np.abs(x)>.006)
 x=x[max(0,idx[0]-600):idx[-1]+1050]
 x=x*(.88/max(.1,np.max(np.abs(x))))
 subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(rate),'-i','pipe:0','-af','highpass=f=120,lowpass=f=7600','-b:a','56k',out],input=x.tobytes(),check=True)
 print(i,voice,text,round(len(x)/rate,2),flush=True)
