# Contributing to Mica

Please use fictional tasks and a temporary local inbox for examples and reports. Leave out real messages, credentials, task stores, personal paths and device identifiers.

## Verify a change

From the repository root, check the helper and model without any live accounts.

```sh
python3 tests/test_mica.py
node skills/mica-todo/assets/starter/Tests/Model.cjs
node skills/mica-todo/assets/starter/Tests/SliderEvents.cjs
```

For the native app, copy the starter into a fresh temporary directory. This keeps build artifacts out of the skill.

```sh
WORK=$(mktemp -d)
python3 skills/mica-todo/scripts/mica.py init "$WORK/Mica"
cd "$WORK/Mica"
zsh Scripts/build.sh
zsh Scripts/check.sh --ui
```

Use macOS 26, the matching Command Line Tools and Node.js 18+. The UI pass needs a desktop session. Review screenshots in `.build/` for the normal and narrow layouts. Keep the four time precisions, keyboard navigation and reduced motion working.

## Propose a change

Describe one user action, the expected outcome, what changed and the checks you ran. For a visual change, include a small screenshot or short silent clip with sample data. Update both README languages if the installation or user experience changes. Keep the skill, starter, helper and inbox guide consistent when changing a wire value.
