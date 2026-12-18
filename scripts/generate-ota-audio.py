#!/usr/bin/env python3
"""
Generate JPT Listening (Part 1-4) MP3 files from an OTA manifest.
Uses edge-tts (ja-JP-NanamiNeural / ja-JP-KeitaNeural) with gTTS fallback,
and stitches natural JPT silence pauses using ffmpeg.
"""
import asyncio
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

VOICE_FEMALE = "ja-JP-NanamiNeural"
VOICE_MALE = "ja-JP-KeitaNeural"


def clean_jp(raw: str) -> str:
    s = str(raw or "")
    # Remove <rt>...</rt> and <rp>...</rp> FIRST so kanji isn't read twice
    s = re.sub(r"<rt\b[^>]*>[\s\S]*?</rt>", "", s, flags=re.IGNORECASE)
    s = re.sub(r"<rp\b[^>]*>[\s\S]*?</rp>", "", s, flags=re.IGNORECASE)
    s = re.sub(r"<br\s*/?>", "、", s, flags=re.IGNORECASE)
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def build_segments(item: dict) -> list[tuple[str, str, int]]:
    """Return list of (voice, text, pause_after_ms)."""
    part = item.get("part", "")
    choices = item.get("choices") or []
    listen = item.get("listen") or {}
    lines = listen.get("lines") or []
    q_text = clean_jp(listen.get("q", ""))

    segs: list[tuple[str, str, int]] = []
    if part == "P1":
        for i, c in enumerate(choices):
            txt = clean_jp(c)
            if txt:
                pause = 600 if i < len(choices) - 1 else 0
                segs.append((VOICE_FEMALE, f"{i + 1}番、{txt}", pause))
    elif part == "P2":
        for i, ln in enumerate(lines):
            txt = clean_jp(ln.get("jp", ""))
            if txt:
                voice = VOICE_FEMALE if ln.get("sp") == "A" else VOICE_MALE
                pause = 800 if i == len(lines) - 1 else 400
                segs.append((voice, txt, pause))
        for i, c in enumerate(choices):
            txt = clean_jp(c)
            if txt:
                pause = 550 if i < len(choices) - 1 else 0
                segs.append((VOICE_FEMALE, f"{i + 1}番、{txt}", pause))
    elif part in ("P3", "P4"):
        for i, ln in enumerate(lines):
            txt = clean_jp(ln.get("jp", ""))
            if txt:
                sp = str(ln.get("sp", "N")).upper()
                voice = VOICE_MALE if sp == "B" else VOICE_FEMALE
                pause = 800 if (i == len(lines) - 1 and q_text) else (450 if i < len(lines) - 1 else 0)
                segs.append((voice, txt, pause))
        if q_text:
            segs.append((VOICE_FEMALE, f"質問。{q_text}", 0))
    return segs


async def synth_edge(text: str, voice: str, out_path: str) -> None:
    import edge_tts

    comm = edge_tts.Communicate(text, voice)
    await comm.save(out_path)


def synth_segment(text: str, voice: str, out_path: str) -> None:
    last_err = None
    for attempt in range(2):
        try:
            asyncio.run(synth_edge(text, voice, out_path))
            if os.path.exists(out_path) and os.path.getsize(out_path) > 200:
                return
        except Exception as exc:
            last_err = exc
    try:
        from gtts import gTTS

        tts = gTTS(text=text, lang="ja")
        tts.save(out_path)
        if os.path.exists(out_path) and os.path.getsize(out_path) > 200:
            return
    except Exception as gtts_exc:
        raise RuntimeError(f"edge-tts failed ({last_err}); gTTS fallback failed ({gtts_exc})")


def stitch_audio(segment_files: list[tuple[str, int]], output_path: str) -> None:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("ffmpeg binary is not installed or not on PATH")

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    cmd = [ffmpeg, "-y", "-hide_banner", "-loglevel", "error"]
    filter_parts = []
    concat_labels = []
    input_idx = 0

    for seg_path, pause_ms in segment_files:
        cmd.extend(["-i", seg_path])
        lbl = f"[a{input_idx}]"
        filter_parts.append(
            f"[{input_idx}:a]aformat=sample_rates=24000:channel_layouts=mono,aresample=24000{lbl}"
        )
        concat_labels.append(lbl)
        input_idx += 1

        if pause_ms > 0:
            dur = f"{pause_ms / 1000.0:.3f}"
            slbl = f"[s{input_idx}]"
            filter_parts.append(f"anullsrc=r=24000:cl=mono:d={dur}{slbl}")
            concat_labels.append(slbl)

    n_streams = len(concat_labels)
    filter_parts.append(f"{''.join(concat_labels)}concat=n={n_streams}:v=0:a=1[out]")
    cmd.extend([
        "-filter_complex",
        ";".join(filter_parts),
        "-map",
        "[out]",
        "-ac",
        "1",
        "-ar",
        "24000",
        "-b:a",
        "64k",
        "-f",
        "mp3",
        output_path,
    ])
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg failed ({proc.returncode}): {proc.stderr.strip()}")
    if not os.path.exists(output_path) or os.path.getsize(output_path) < 1000:
        raise RuntimeError(f"Generated MP3 is missing or too small: {output_path}")


def process_item(item: dict) -> dict:
    qid = item.get("id", "")
    out_path = item.get("outputPath", "")
    if not qid or not out_path:
        return {"ok": False, "error": "Missing id or outputPath"}

    segs = build_segments(item)
    if not segs:
        return {"ok": False, "error": "No speakable segments"}

    with tempfile.TemporaryDirectory(prefix=f"jpt_{qid}_") as tmpdir:
        seg_files: list[tuple[str, int]] = []
        for idx, (voice, text, pause_ms) in enumerate(segs):
            seg_mp3 = os.path.join(tmpdir, f"seg_{idx:02d}.mp3")
            synth_segment(text, voice, seg_mp3)
            seg_files.append((seg_mp3, pause_ms))
        stitch_audio(seg_files, out_path)

    return {"ok": True, "path": out_path, "bytes": os.path.getsize(out_path)}


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: generate-ota-audio.py <manifest.json>", file=sys.stderr)
        return 1

    manifest_path = Path(sys.argv[1])
    items = json.loads(manifest_path.read_text(encoding="utf-8"))
    report = {}
    for item in items:
        qid = item.get("id", "unknown")
        try:
            report[qid] = process_item(item)
        except Exception as exc:
            print(f"[audio-error] {qid}: {exc}", file=sys.stderr)
            report[qid] = {"ok": False, "error": str(exc)}

    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
