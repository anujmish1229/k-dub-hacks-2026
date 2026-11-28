"""Pre-records the app's spoken summaries with neural voices, so "Escuchar" sounds natural and works offline.

Voices (Piper, run locally; no cloud service), chosen as the most intelligible free voices: each candidate read the
app's real sentences and Whisper (small) transcribed them back; these two had 0% word errors:
  Spanish  es_ES-sharvard-medium     (CC BY 3.0, "sharvard" Spanish Harvard sentences corpus)
  English  en_US-libritts_r-medium   (CC BY 4.0, LibriTTS-R)

Phonemes come from the system espeak-ng (brew install espeak-ng): the copies inside the pip wheels have their
build machine's data path compiled in and fail on macOS.

usage: python make-narration.py <voices dir> <lines.json> <out dir>
  lines.json: [{"id": "<pass id>-es", "lang": "es", "text": "..."}, ...]   (written by the app's NarrationExport test)
Writes <out dir>/<id>.m4a (AAC via macOS afconvert) and skips lines whose file already exists with the same text.
"""

import hashlib
import json
import re
import subprocess
import sys
import unicodedata
import wave
from pathlib import Path

import numpy as np
from phonemizer.backend.espeak.wrapper import EspeakWrapper

EspeakWrapper.set_library("/opt/homebrew/lib/libespeak-ng.dylib")
from phonemizer.backend import EspeakBackend  # noqa: E402
from phonemizer.separator import Separator  # noqa: E402
from piper import PiperVoice, SynthesisConfig  # noqa: E402

VOICES = {"es": ("es_ES-sharvard-medium", "es"), "en": ("en_US-libritts_r-medium", "en-us")}
# a touch slower and steadier than the defaults: residents listening outdoors, often on a phone speaker
SPEED = {"es": 1.08, "en": 1.05}
# ids become file names: letters, digits, "-" and "_" only, so a line can't write outside <out dir>
SAFE_ID = re.compile(r"[A-Za-z0-9_-]{1,80}")


def phonemes(backend: EspeakBackend, text: str) -> list[str]:
    ipa = backend.phonemize([text], separator=Separator(phone="", word=" "), strip=True, njobs=1)[0]
    return list(unicodedata.normalize("NFD", ipa))


def main() -> None:
    vdir, lines_path, out = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
    out.mkdir(parents=True, exist_ok=True)
    lines = json.loads(lines_path.read_text())
    voices, backends = {}, {}
    manifest_path = out / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    for line in lines:
        lang, text, ident = line["lang"], line["text"], line["id"]
        if not isinstance(ident, str) or not SAFE_ID.fullmatch(ident):
            sys.exit(f"unsafe line id {ident!r}: use only letters, digits, '-' and '_'")
        if lang not in VOICES:
            sys.exit(f"unknown language {lang!r} for line {ident}")
        digest = hashlib.sha1(text.encode()).hexdigest()[:12]
        target = out / f"{ident}.m4a"
        if target.exists() and manifest.get(ident) == digest:
            continue
        if lang not in voices:
            name, espeak = VOICES[lang]
            voices[lang] = PiperVoice.load(str(vdir / f"{name}.onnx"))
            backends[lang] = EspeakBackend(espeak, preserve_punctuation=True, with_stress=True)
        voice = voices[lang]
        cfg = SynthesisConfig(length_scale=SPEED[lang], noise_scale=0.5, noise_w_scale=0.7)
        chunks = []
        silence = np.zeros(int(voice.config.sample_rate * 0.28), dtype=np.float32)
        # one sentence at a time, with a short natural pause between them
        for sentence in [s.strip() for s in text.replace("?", "?|").replace(".", ".|").split("|") if s.strip()]:
            ids = voice.phonemes_to_ids(phonemes(backends[lang], sentence))
            chunks += [voice.phoneme_ids_to_audio(ids, cfg), silence]
        audio = np.concatenate(chunks)
        audio = audio / max(1e-6, float(np.max(np.abs(audio)))) * 0.92
        wav = out / f"{ident}.wav"
        with wave.open(str(wav), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(voice.config.sample_rate)
            w.writeframes((audio * 32767).astype(np.int16).tobytes())
        subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "48000", str(wav), str(target)], check=True)
        wav.unlink()
        manifest[ident] = digest
        print("wrote", target.name)
    manifest_path.write_text(json.dumps(manifest, indent=1, sort_keys=True))


if __name__ == "__main__":
    main()
