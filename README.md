# Helix

A daily medical trivia dive. Seven open-ended questions, 25 seconds each. Every correct answer counts, but rarer answers send your cell deeper into the body: Skin (10), Tissue (25), Bloodstream (50), Cell (75), Nucleus (100) and, for the one or two rarest answers, the Helix (150). After each dive the game reveals every accepted answer, and the results screen shows how deep each question went.

![Helix game board](previews/desktop.png)

## Run locally

Open `previews/Helix.html` for a self-contained offline game. For development, run the following from the repository root and visit http://localhost:3000.

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

No package installation, database or API keys are needed. The demo rotates the same seven questions by UTC day. Refreshing clears the round.

## Change the game

- `index.html` and `style.css` define the start screen, question card, reveal card, results and dialogs.
- `demo.js` holds the prompts, answer aliases and the six layer tiers. Each row is one canonical answer followed by its aliases. Keep one or two distinct 150-point answers per question. Matching forgives one typo (two in long words) when only one answer is that close.
- `helix.js` draws the body layers and runs the dive animation.
- `ui.js` manages the timer, hints, sound, reveals, results and the copyable result line. Relaxed mode turns the timer off.
- `previews/` contains the offline build and example screenshots. The repository also includes artwork and fonts from earlier designs.

## Verify and rebuild

Use Node.js 20+ and Python 3. Edit the source files, then regenerate the offline copy and commit it alongside your changes.

```sh
node --test scoring.test.js
python3 export.py
```

For a manual check, submit a rare answer and watch the dive, let the timer run out once, skip once and finish the round. Check that the results columns match the reveals and that Play again clears the score. Try a phone-sized screen and test the exported HTML offline.
