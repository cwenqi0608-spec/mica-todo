# Local inbox contract

Mica reads files on the recipient Mac. No bot, Gmail connection, cloud drive or account ships with the skill. A producer can be a local script or a separately authorized agent with access to that Mac.

## One file per action

Emit one UTF-8 JSON object, at most 64 KiB, per file. The helper enforces this five-field producer profile. The app also accepts some legacy inputs. Use the strict profile for new integrations.

```json
{
  "id": "demo:round-two:attend",
  "title": "Northwind · 参加第二轮面试",
  "kind": "interview",
  "due": "2030-04-12@afternoon",
  "updatedAt": "2030-04-06T09:10:00+08:00"
}
```

| Field | How to choose it |
| --- | --- |
| `id` | Stable opaque action ID, 1–512 characters. Use an account alias, thread ID and action number. Reuse across retries, scans and rescheduling. Separate the RSVP from attendance and distinguish rounds. Reserve `mica:probe` for testing. |
| `title` | 1–500 characters. Keep the organization and verb. Exclude mail bodies, names of contacts, addresses, links, codes and attachments. |
| `kind` | `interview`, `test`, `chat` or `other`. A Coffee Chat uses `chat`. |
| `due` | Local wall time in Hong Kong. Choose the deadline for an action or the start for attendance. Preserve the source's precision. |
| `updatedAt` | Source event time with seconds and a zone, e.g. `2030-04-06T01:10:00Z`. Use the revision event for a reschedule. Never use polling time to make old mail look new. |

| Known timing | Stored value |
| --- | --- |
| Unknown | `""` |
| April | `2030-04` |
| April 12 | `2030-04-12` |
| Morning / afternoon / evening | `2030-04-12@morning` / `2030-04-12@afternoon` / `2030-04-12@evening` |
| 14:30 | `2030-04-12T14:30` |

A period sorts just before clock entries in its band. The boundaries at 12:00 and 18:00 are for ordering only. Day-only tasks follow the timed tasks of that day. Month-only tasks appear at the end of their month. Undated tasks come last. There is no alarm.

## Connect and verify

1. Ask the user which producer to configure if the source is ambiguous. Check its actual execution environment. A cloud shell's home directory does not address the user's Mac. Do not add a relay, read unrelated files or obtain new account access without authorization.
2. Identify the folder from Mica's inbox settings. The bundled starter creates `~/Library/Application Support/MicaStarter/Inbox` on first launch. Existing builds may use `Mica/Inbox` or a custom path. The writer never creates the inbox. Use an explicit path.
3. Validate the bundled example first. Run these commands from the skill folder. The first two commands do not deliver anything.

```sh
python3 scripts/mica.py send assets/interview.json
python3 scripts/mica.py probe
```

4. For an authorized test, run the producer on the destination Mac. The probe changes the last-test timestamp without adding a task. For an external bot, have that bot perform the equivalent probe and return its filename.

```sh
INBOX="$HOME/Library/Application Support/MicaStarter/Inbox"
receipt=$(python3 scripts/mica.py probe --inbox "$INBOX" --write)
sleep 6
python3 scripts/mica.py status "$receipt" --inbox "$INBOX"
```

5. A successful write prints a new UUID filename. Look up that filename again after a scan, usually about five seconds. Never send a second task merely because an acknowledgment is pending. Enable recurring output only with authorization, after matching the receipt. Keep prior schedules, notifications and filtering intact. Confirm settings by reading them back.
6. For an approved real task, use `python3 scripts/mica.py send "$FILE" --inbox "$INBOX" --write`. The helper validates structure, not meaning or privacy. Review content before sending. Use a fresh filename for each delivery and the same logical ID for retries.

The helper writes a hidden temporary file and publishes it atomically via a non-overwriting hard link in the same folder. Other producers can use a temporary file and an exclusive rename. Never edit `Tasks.json` to insert a task.

## Diagnose the receipt

| Status | Exit | Meaning and next step |
| --- | --- | --- |
| `processed` | 0 | Mica saved the batch and archived the file. A duplicate may leave the list unchanged. |
| `pending` | 3 | Open Mica if closed. A draft, selection or date editor may defer merging. Leave unsaved work intact and wait until editing finishes. |
| `rejected` | 4 | Check the schema, real calendar date, UTF-8 encoding and file size. Correct the cause before retrying. |
| `unknown` | 5 | Recheck the UUID, Mac and directory. A remote write is not proof of local delivery. |

Invalid calls return 2. The status command inspects filenames without printing task bodies. An older or equal source timestamp cannot undo a newer revision. Local edits lock text and time separately. Completed or deleted actions stay closed. A cancelled event does not automatically remove a task.

A file already on disk can wait for the next launch. A Mac that was offline during the producer's run may never have received the file. Treat missed-delivery recovery as a separate producer capability. Preserve existing reminders. Do not promise backfill without a verified retry path.
