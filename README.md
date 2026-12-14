# Helix

A seven-question medical trivia game. Rare answers power longer launches in a microscopic arena. Aim with a tap, click or arrow keys, then launch with the button or Space. Collect up to five nutrients per shot. Nutrients and knowledge points are scored separately.

![Helix game board](previews/desktop.png)

## Run locally

Open `previews/Helix.html` for a self-contained offline game. For development, run the following from the repository root and visit http://localhost:3000.

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

No package installation, database or API keys are needed. The demo rotates the same seven questions by UTC day. Refreshing clears the round.

## Change the game

- `index.html` and `style.css` define the controls, dialogs and responsive layout.
- `demo.js` holds the prompts, answer aliases and fixed scoring tiers. Each row is one canonical answer followed by its aliases. Keep one or two distinct 150-point answers per question.
- `helix.js` draws the cells and runs aiming, movement, bounces and nutrient collection.
- `ui.js` manages round state, hints, sound, results and scorecard downloads. Show the full rarity spectrum only after all seven questions have been played or skipped.
- `previews/` contains the offline build and example screenshots. The repository also includes artwork and fonts from earlier designs.

## Verify and rebuild

Use Node.js 20+ and Python 3. Edit the source files, then regenerate the offline copy and commit it alongside your changes.

```sh
node --test scoring.test.js
python3 export.py
```

For a manual check, submit a valid answer, aim, launch, and review the score. Check that an early review hides the spectrum, completing the round reveals it, and restarting clears both counters. Try a phone-sized screen and test the exported HTML offline.
