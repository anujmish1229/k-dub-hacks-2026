"""Pre-records the app's spoken summaries with neural voices, so "Escuchar" sounds natural and works offline.

Voices (Piper, run locally; no cloud service):
  Spanish  es_MX-claude-high    (dataset licence: Apache-2.0)
  English  en_US-ljspeech-high  (dataset: LJ Speech, public domain)

Phonemes come from espeak-ng via espeakng-loader (Piper's own macOS wheel has a broken data path).

usage: python make-narration.py <voices dir> <lines.json> <out dir>
  lines.json: [{"id": "<pass id>-es", "lang": "es", "text": "..."}, ...]   (written by the app's NarrationExport test)
Writes <out dir>/<id>.m4a (AAC via macOS afconvert) and skips lines whose file already exists with the same text.
"""

import hashlib
import json
import subprocess
import sys
import unicodedata
import wave
from pathlib import Path

import espeakng_loader
import numpy as np
from phonemizer.backend.espeak.wrapper import EspeakWrapper

EspeakWrapper.set_library(espeakng_loader.get_library_path())
EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
from phonemizer.backend import EspeakBackend  # noqa: E402
from phonemizer.separator import Separator  # noqa: E402
from piper import PiperVoice, SynthesisConfig  # noqa: E402

VOICES = {"es": ("es_MX-claude-high", "es-419"), "en": ("en_US-ljspeech-high", "en-us")}
# a touch slower and steadier than the defaults: residents listening outdoors, often on a phone speaker
SPEED = {"es": 1.08, "en": 1.05}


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
