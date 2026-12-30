"""Offline tests for the distributed helper. Never touches an app data directory."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "skills" / "mica-todo"
CLI = SKILL / "scripts" / "mica.py"
FIXTURE = SKILL / "assets" / "interview.json"


class HelperTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.inbox = self.root / "Example Data" / "Inbox"
        self.inbox.mkdir(parents=True)
        self.sample = json.loads(FIXTURE.read_text(encoding="utf-8"))
        self.source = self.root / "one action.json"

    def cli(self, *args, code=0):
        result = subprocess.run([sys.executable, CLI, *args],
                                capture_output=True, text=True, cwd=self.root)
        self.assertEqual(result.returncode, code, result.stderr + result.stdout)
        return result.stdout.strip()

    def sample_with(self, **fields):
        self.source.write_text(json.dumps(dict(self.sample, **fields)), encoding="utf-8")
        return self.source

    def test_new_project_and_no_overwrite(self):
        dest = self.root / "清单 My List"
        self.cli("init", dest)
        entry = dest / "Mac/main.swift"
        self.assertIn("MicaStarter", entry.read_text(encoding="utf-8"))
        self.assertTrue((dest / "Web/index.html").is_file())
        self.assertTrue((dest / "Scripts/build.sh").is_file())
        entry.write_text("local edits")
        self.cli("init", dest, code=2)
        self.assertEqual(entry.read_text(), "local edits")

    def test_preview(self):
        for due in ["", "2032-02", "2032-02-29", "2032-02-29T00:00",
                    *["2032-02-29@" + p for p in ("morning","afternoon","evening")]]:
            out = self.cli("send", self.sample_with(due=due), "--inbox", self.inbox)
            self.assertNotIn(self.sample["title"], out)
        self.cli("probe", "--inbox", self.inbox)
        self.assertEqual(list(self.inbox.iterdir()), [])

    def test_reject_unsuitable_input_without_writing(self):
        for bad in ({"due":"2031-02-29"}, {"due":"2031-02-29@morning"},
                    {"due":"2031-02@evening"}, {"due":"2031-02-01@midday"},
                    {"due":"2031-02-01T24:00"}, {"updatedAt":"2030-02-02T02:00:00"},
                    {"title":"line\nbreak"}, {"title":""}, {"id":"mica:probe"},
                    {"kind":"appointment"}, {"body":"unnecessary"}):
            self.cli("send", self.sample_with(**bad), "--write", "--inbox", self.inbox, code=2)
        for bad in (b'{"id":0,"id":1}', b'\xff', b'{'*65537):
            self.source.write_bytes(bad)
            self.cli("send", self.source, "--write", "--inbox", self.inbox, code=2)
        self.cli("probe", "--write", code=2)
        self.cli("probe", "--write", "--inbox", self.root/"Inbox", code=2)
        self.assertFalse((self.root/"Inbox").exists())
        self.assertEqual(list(self.inbox.iterdir()), [])

    def test_receipts(self):
        for folder,code in (("Processed",0),("Rejected",4)):
            token = self.cli("probe","--inbox",self.inbox,"--write")
            f = self.inbox / token
            self.assertEqual(json.loads(f.read_text())["id"], "mica:probe")
            self.cli("status",token,"--inbox",self.inbox,code=3)
            destination = self.inbox.parent / folder
            destination.mkdir()
            f.rename(destination/token)
            self.cli("status",token,"--inbox",self.inbox,code=code)
            (destination/token).unlink()
            self.cli("status",token,"--inbox",self.inbox,code=5)
        self.cli("status","../Tasks.json","--inbox",self.inbox,code=2)

    def test_unique_files_stable_id(self):
        names = [self.cli("send",FIXTURE,"--write","--inbox",self.inbox) for _ in range(2)]
        self.assertEqual(len(set(names)),2)
        self.assertEqual(set(names),{p.name for p in self.inbox.iterdir()})
        for name in names:
            target=self.inbox / name
            self.assertEqual(json.loads(target.read_text(encoding="utf-8")),self.sample)
            if os.name == "posix":
                self.assertEqual(target.stat().st_mode & 0o077,0)

    @unittest.skipUnless(os.name == "posix","symlink test requires POSIX")
    def test_linked_inbox(self):
        alias=self.root / "Inbox"
        alias.symlink_to(self.inbox, target_is_directory=True)
        self.cli("probe","--inbox",alias,"--write",code=2)
        self.assertEqual(list(self.inbox.iterdir()), [])


if __name__=="__main__":
    unittest.main()
