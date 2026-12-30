# Interaction notes

The core test is whether someone can scan a handful of commitments without moving their other windows. Keep decoration out of the resting state. These are the starter's defaults. Adapt them to an explicit brief.

## A task owns its date

Show a small time label above a single wrapping title. A blank date, month, day, period and minute are five different data states. One continuous list keeps long-running work visible. A double-click draws through the actual line fragments and a second double-click restores the task. Keyboard access and the edit action must survive visual changes.

The picker has four tabs in order 月, 日, 时段, 分钟. Preserve the selected calendar date across changes. In 时段, use the same space as the clock for 上午, 下午 and 晚上. Keep 今天 and 明天 available. Only commit on 确定 or the corresponding keyboard action. Clearing a time removes precision. Cancelling restores the saved value.

Example: the request “Friday afternoon” displays a date and 下午. If the source later specifies 14:30 for the same action, replace the range with that time unless the user manually set the date. See [the contract](inbox.md) for the wire values.

## Keep controls within reach

| Resting element | On interaction | Failure to test |
| --- | --- | --- |
| Glass sheet, 354 pt wide | Drag the bottom-right corner down to 280 × 140 pt or double-click to restore automatic sizing | Date picker clipped by a short card |
| Text selection | A 124 × 49 pt arc opens above the actual range | A long date peeks through or the arc jumps when color changes |
| Black, red, blue, tennis green and bold | Hover previews ink. Drag through angular sectors. Release outside to cancel | A click applies to the whole row or toggles twice |
| Neutral gray preferences | The active row follows vertical movement and a track press previews its value | Hover changes preferences or adds a cursor glow |
| Minus next to plus | Fold to the ball, click the ball to restore | Uncommitted input or scroll position lost |

Maintain contrast against several wallpapers. The brighter green swatch (`#94B91A`) previews a darker text ink (`#537308`). The other text inks are `#1C1C1E`, `#BC4037` and `#2859AA`. Black marks structural controls. Reserve color for user choices.

## Make the ball feel held

A separate 44 pt panel receives clicks while the full-size card is hidden. A left drag moves it, a wheel gesture or secondary drag rotates it. Integrate orientation with actual travel under fixed lighting. Keep the seam and felt on the sphere.

- Estimate velocity from the final 90 ms of screen-space movement. A pause dissipates the throw. A new grab interrupts docking before the drag threshold.
- Project a short coast to choose an edge of the current display's work area. Allow a single small compression and inward rebound, capped at 6 pt. Persist the resting point.
- Test both edges, corners, negative screen origins and a disconnected monitor. Use elapsed seconds, allow subpixel drawing and stop idle timers. Respect Reduce Motion and Reduce Transparency.

A good motion review compares a slow placement, a diagonal flick, a mid-flight grab and a stationary click. They should have visibly different outcomes.
