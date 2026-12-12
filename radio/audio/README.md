# Radio voice pack

Ground, Tower, Approach and Departure use the Marius preset from [Pocket TTS by Kyutai](https://huggingface.co/kyutai/pocket-tts-without-voice-cloning) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [voice credits](https://huggingface.co/kyutai/tts-voices)). The synthetic speech is trimmed, normalized, filtered, sped up 6% and encoded to MP3. The browser applies compression and radio effects during playback unless Clear audio is enabled. Natural voices are on by default and the trainer respects saved settings.

To regenerate the controller pack, install pocket-tts==4.0.1 and FFmpeg, then run

```sh
node tools/radio-marius.mjs > /tmp/marius-jobs.json
python3 tools/render-radio-marius.py /tmp/marius-jobs.json
node tests/radio-marius.mjs
```

Pilot voices, other traffic and backup recordings were generated locally with [Kokoro-82M v1.0](https://huggingface.co/hexgrad/Kokoro-82M) using kokoro-onnx. No audio from students or instructional videos is included. The trainer streams only the pieces it needs. The model weights are not shipped.

The 43 listening questions and the standby cue have fixed recordings. The other files are reusable phrases, keyed by speaker and spoken words. Edit the inventory in tools/radio-phrases.mjs. With Node, Python, kokoro-onnx, numpy, FFmpeg and a local model directory containing model.onnx and voices.bin, run from the repository root

```sh
node tools/radio-phrases.mjs > /tmp/voice-jobs.json
python3 tools/render-radio-phrases.py /tmp/voice-jobs.json "$KOKORO_DIR"
node tests/radio-situations.mjs
```

Review rendered changes by ear. If changing a pronunciation, change the file key too so the previous audio is not served from cache.
