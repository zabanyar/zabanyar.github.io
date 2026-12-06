#!/usr/bin/env python3
"""Make the "-cfix" copy of the kerstin voice used by tts.py (see the note there). Usage: fix_kerstin.py [tts_models_dir]"""
import os, shutil, sys
TTS = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("ZY_TTS_MODELS", "/home/claude/tts")
src, dst = f"{TTS}/vits-piper-de_DE-kerstin-low", f"{TTS}/vits-piper-de_DE-kerstin-low-cfix"
if not os.path.isdir(dst):
    shutil.copytree(src, dst)
p = f"{dst}/tokens.txt"
L = open(p, encoding="utf-8").read().split("\n")
ids = {l.rsplit(" ", 1)[0]: l.rsplit(" ", 1)[1] for l in L if l.strip()}
L = [("c " + ids["ç"]) if l.rsplit(" ", 1)[0] == "c" else l for l in L]
open(p, "w", encoding="utf-8").write("\n".join(L))
print("ok:", dst)
