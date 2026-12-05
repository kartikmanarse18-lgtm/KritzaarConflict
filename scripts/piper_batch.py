# Speaks many lines with ONE model load (much faster than starting Piper once per clip).
# Usage: python piper_batch.py <voice-id> <data-dir> <jobs.json>   jobs = [{"text": "...", "out": "x.wav"}, ...]
import json, sys, wave, os
from piper import PiperVoice
vid, ddir, jobs = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3]))
v = PiperVoice.load(os.path.join(ddir, vid + ".onnx"))
done = 0
for j in jobs:
    try:
        with wave.open(j["out"], "wb") as w:
            v.synthesize_wav(j["text"], w)
        done += 1
    except Exception as e:
        print("fail", j["out"], e, file=sys.stderr)
print("done", done)
