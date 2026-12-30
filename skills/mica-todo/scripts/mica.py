#!/usr/bin/env python3
"""Copy the Mica starter, validate a task, or deliver one local JSON file."""

import argparse
import datetime as dt
import json
import os
from pathlib import Path
import re
import shutil
import stat
import sys
import tempfile
import unicodedata
import uuid

SKILL = Path(__file__).resolve().parent.parent
STARTER = SKILL / "assets" / "starter"
FIELDS = {"id", "title", "kind", "due", "updatedAt"}
KINDS = {"interview", "test", "chat", "other"}
LIMIT = 64 * 1024


def unique_object(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate JSON fields")
    return result


def load_task(path):
    with path.open("rb") as stream:
        raw = stream.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise ValueError("File exceeds 64 KiB")
    return json.loads(raw.decode("utf-8"), object_pairs_hook=unique_object)


def validate(task, probe=False):
    if not isinstance(task, dict) or set(task) != FIELDS:
        raise ValueError("Expected exactly id, title, kind, due, updatedAt")
    for key, value in task.items():
        if not isinstance(value, str) or value != value.strip():
            raise ValueError(f"{key} must be a string with no outer whitespace")
        if any(unicodedata.category(c) in {"Cc", "Cf", "Cs", "Zl", "Zp"} for c in value):
            raise ValueError(f"{key} contains control or line break characters")
    if not (1 <= len(task["id"]) <= 512 and 1 <= len(task["title"]) <= 500):
        raise ValueError("Use 1–512 characters for id and 1–500 for title")
    if (task["id"] == "mica:probe") != probe:
        raise ValueError("Use the probe command for the reserved ID")
    if task["kind"] not in KINDS:
        raise ValueError("Unknown kind. Choose interview, test, chat or other")
    due = task["due"]
    if "@" in due:
        due, period = due.split("@", 1)
        if len(due) != 10 or period not in {"morning", "afternoon", "evening"}:
            raise ValueError("Choose YYYY-MM-DD@morning, @afternoon or @evening")
    if due:
        if not re.fullmatch(r"[0-9]{4}-[0-9]{2}(-[0-9]{2}(T[0-9]{2}:[0-9]{2})?)?", due):
            raise ValueError("Expected a month, date, dated period, local minute or empty due")
        dt.datetime.fromisoformat(due + "-01" if len(due) == 7 else due)
    stamp = task["updatedAt"]
    if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}"
                        r"(?:\.[0-9]{1,3})?(?:Z|[+-](?:0[0-9]|1[0-4]):[0-5][0-9])", stamp):
        raise ValueError("updatedAt needs seconds and a zone, e.g. 2030-03-02T07:00:00Z")
    instant = dt.datetime.fromisoformat(stamp.replace("Z", "+00:00"))
    if abs(instant.utcoffset()) > dt.timedelta(hours=14):
        raise ValueError("Invalid UTC offset")
    return task


def inbox_path(path):
    if path is None:
        raise ValueError("Choose a specific --inbox path")
    path = path.expanduser().absolute()
    if path.name != "Inbox" or path.is_symlink() or path.parent.is_symlink() or not path.is_dir():
        raise ValueError("Expected an existing Inbox directory with no linked inbox or parent")
    return path


def deliver(task, inbox):
    # Publish a fully written inode without replacing any existing delivery.
    filename = str(uuid.uuid4()) + ".json"
    data = (json.dumps(task, ensure_ascii=False, separators=(",", ":")) + "\n").encode()
    with tempfile.NamedTemporaryFile(dir=inbox, prefix=".mica-", suffix=".tmp") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
        os.link(f.name, inbox / filename)
    return filename


def status(inbox, filename):
    if not re.fullmatch(r"[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}\.json", filename):
        raise ValueError("Use the UUID.json filename printed by the writer")
    for name in ("Processed", "Rejected", "Inbox"):
        folder = inbox.parent / name
        if folder.is_symlink():
            raise ValueError("Receipt directory cannot be a symlink")
        try:
            if stat.S_ISREG((folder / filename).lstat().st_mode):
                return {"Processed": "processed", "Rejected": "rejected", "Inbox": "pending"}[name]
        except FileNotFoundError:
            pass
    return "unknown"


def scaffold(target):
    target = target.expanduser().absolute()
    if not (STARTER / "Mac" / "main.swift").is_file():
        raise ValueError("Missing starter. Install the whole skill directory")
    if target.exists() or target.is_symlink() or SKILL in target.resolve().parents:
        raise ValueError("Pick a new destination outside the installed skill")
    shutil.copytree(STARTER, target, ignore=shutil.ignore_patterns(
        ".build", "outputs", ".git", "__pycache__", ".DS_Store", "*.pyc", "*.app"))
    print(f"Created {target}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    sub.add_parser("init", help="copy starter to a new directory").add_argument("target", type=Path)
    for name in ("send", "probe", "status"):
        command = sub.add_parser(name, help={
            "send": "validate one JSON task, dry run by default",
            "probe": "prepare a test receipt without a task, dry run by default",
            "status": "check just one filename, without reading task contents",
        }[name])
        command.add_argument("--inbox", type=Path, required=name == "status",
                             help="existing Mica Inbox directory")
        if name == "status":
            command.add_argument("filename")
        else:
            command.add_argument("--write", action="store_true", help="actually deliver to --inbox")
        if name == "send":
            command.add_argument("file", type=Path)
    args = parser.parse_args()
    try:
        if args.action == "init":
            scaffold(args.target)
        elif args.action == "status":
            result = status(inbox_path(args.inbox), args.filename)
            print(result)
            return {"processed": 0, "pending": 3, "rejected": 4, "unknown": 5}[result]
        else:
            probe = args.action == "probe"
            task = {
                "id": "mica:probe", "title": "Mica inbox test", "kind": "other", "due": "",
                "updatedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
            } if probe else load_task(args.file)
            validate(task, probe)
            if args.write:
                print(deliver(task, inbox_path(args.inbox)))
            else:
                print("Valid probe. Dry run, nothing written." if probe
                      else "Valid task. Dry run, nothing written.")
        return 0
    except (OSError, ValueError, RecursionError) as error:
        print(f"mica: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
