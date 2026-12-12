"""Render Pocket TTS using the donated Marius preset and the public non-cloning weights."""
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
import torch
from pocket_tts import TTSModel

torch.set_num_threads(5)
model = TTSModel.load_model()
voice = model.get_state_for_audio_prompt("marius")
rate = model.sample_rate
jobs = json.loads(Path(sys.argv[1]).read_text())
for index, (name, text) in enumerate(jobs):
    dest = Path("radio/audio") / (name + ".mp3")
    if dest.exists():
        continue
    torch.manual_seed(7)
    speech = model.generate_audio(voice, text).numpy().flatten()
    voiced = np.flatnonzero(np.abs(speech) > .006)
    if not voiced.size:
        raise ValueError(text)
    speech = speech[max(0, voiced[0]-550):voiced[-1]+1400]
    speech *= .86 / np.max(np.abs(speech))
    subprocess.run(["ffmpeg","-loglevel","error","-y","-f","f32le","-ar",str(rate),"-i","pipe:0",
                    "-af","highpass=f=100,lowpass=f=8000,atempo=1.06","-b:a","64k",str(dest)],
                   input=speech.tobytes(),check=True)
    print(index, name, round(len(speech)/rate,2), text, flush=True)
