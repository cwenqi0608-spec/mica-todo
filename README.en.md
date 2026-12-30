<div align="center">

# Mica

A floating Mac to-do list. Pick a time as loose as “tomorrow afternoon” and tuck the list away as a tennis ball.

**[Quick start](#quick-start)　·　[Use the skill](#use-the-skill)　·　[Local inbox](#local-inbox)　·　[简体中文](README.md)**

<img src="docs/mica.gif" alt="Adjust transparency over a fictional project page, tuck Mica into a tennis ball, then reopen it." width="720">

[Watch the 30-second film](docs/mica.mp4)　·　[Still image](docs/mica.png)　·　[Cover art](docs/cover.png)　·　macOS 26　·　Swift + WebKit　·　[MIT](LICENSE)

</div>

Each task has its own small time label. A month-long goal can share a list with a Friday afternoon interview and a 14:30 call. Double-click a title to strike it out. Double-click again to bring it back.

This repository packages the app as an **Agent Skill** with a working source starter. Ask a coding assistant to adapt it or build the app directly. The app runs locally, uses Simplified Chinese labels and displays Hong Kong time.

## Quick start

Download and extract the repository or use your local checkout. Start in the directory containing this README.

**Try the helper** with Python 3.9 or later. This dry run uses a synthetic invitation and writes nothing to your list.

```sh
python3 skills/mica-todo/scripts/mica.py send skills/mica-todo/assets/interview.json
```

Expected output is `Valid task. Dry run, nothing written.`

**Run the app** on macOS 26 with matching Xcode Command Line Tools. Choose a new destination if `MyMica` already exists.

```sh
python3 skills/mica-todo/scripts/mica.py init MyMica
cd MyMica
zsh Scripts/build.sh
open outputs/Mica.app
```

Press **⌘N** to create your first task. Saving it retires the four built-in examples. The app is signed locally. This repository distributes source only.

## Use the skill

Install the entire [mica-todo directory](skills/mica-todo) in a client that supports `SKILL.md`. For Codex, run this from the repository root.

```sh
python3 install.py
```

The installer stops if a copy already exists. In a new Codex session, try one of these prompts.

> Use $mica-todo to build a dissertation list in a new folder called StudyList. Replace the examples with reading, outlining and submitting. Keep everything local.

> Use $mica-todo to review the existing project's time picker. Verify that “Friday afternoon” survives a restart and cancelling a switch to minutes.

> Use $mica-todo to turn a pasted interview invitation into JSON. Show me the dry run only. Do not connect to my mailbox.

## Gestures

<img src="docs/period.png" alt="Choose tomorrow afternoon without entering an exact minute." width="720">

**Choose how much you know.** Click a date to pick a month, day, time of day or exact minute. In 时段, choose 上午 (morning), 下午 (afternoon) or 晚上 (evening). Clear the date to leave it open.

**Mark a few words.** Select text to open the small ink arc above it. Preview by hovering, drag to apply and combine any of four inks with bold.

**Get your screen back.** Click the minus or press ⌘M. Drag and release to dock the ball with a soft rebound. Scroll to spin. Click to restore the list.


Drag the lower-right corner to resize. Double-click it for automatic sizing. The ellipsis menu controls transparency, pinning and completed tasks. Dates organize the list. They do not trigger alarms.

## Local inbox

A producer with access to the Mac can publish one action per file. No email connection, hosted service or user account is bundled.

```text
Local producer → Inbox JSON → merge and save → Processed receipt
```

After launching the starter, run these commands from the repository root. A probe records a test time without adding a task. The example waits six seconds before checking the receipt.

```sh
INBOX="$HOME/Library/Application Support/MicaStarter/Inbox"
CLI="skills/mica-todo/scripts/mica.py"
receipt=$(python3 "$CLI" probe --inbox "$INBOX" --write)
sleep 6
python3 "$CLI" status "$receipt" --inbox "$INBOX"
```

Look for `processed`. If you see `pending`, finish editing and check the same receipt again. A cloud agent must independently demonstrate access to the intended Mac. Reuse a stable ID when an appointment moves. Local edits to titles and times take precedence independently.

Read the [inbox contract](skills/mica-todo/references/inbox.md) for the five fields, delivery states and offline limits.

## Explore

- [Skill instructions](skills/mica-todo/SKILL.md)
- [Interaction notes](skills/mica-todo/references/interaction.md)
- [Engineering map](skills/mica-todo/references/engineering.md)
- [Tests and contributions](CONTRIBUTING.md)

The English demo uses a rendered Mac, a fictional project page and sample tasks. The app uses a Simplified Chinese interface over your own desktop. Distributed under the [MIT License](LICENSE).
