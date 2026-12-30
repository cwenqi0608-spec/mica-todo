#!/usr/bin/env python3
"""Install the self-contained skill for the current Codex user."""
import argparse
import os
from pathlib import Path
import shutil
import sys

argparse.ArgumentParser(description=__doc__).parse_args()
source = Path(__file__).resolve().parent / "skills" / "mica-todo"
home = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex").expanduser()
target = home / "skills" / source.name
if not (source / "SKILL.md").is_file() or not (source / "assets/starter/Mac/main.swift").is_file():
    sys.exit("Incomplete checkout. Extract the entire repository before installing.")
if target.exists() or target.is_symlink():
    sys.exit(f"Already exists: {target}. Your installation has been left unchanged.")
if source in target.resolve().parents or any(p.is_symlink() for p in source.rglob("*")):
    sys.exit("Use a clean, unlinked source and an installation outside the source tree.")
shutil.copytree(source, target, ignore=shutil.ignore_patterns(
    ".build", "outputs", ".git", "__pycache__", ".DS_Store", "*.pyc", "*.app"))
print(f"Installed $mica-todo in {target}")
