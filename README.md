# Helix

A daily medical trivia game set in an operating theatre. You get seven open-ended questions with 25 seconds each. Every correct answer treats the patient, and rarer answers earn bigger procedures:

| Procedure | Points | What plays |
| --- | --- | --- |
| First aid | 10 | The nurse throws a plaster on |
| Sutures | 25 | Four stitches and a snip |
| Open surgery | 50 | Scalpel, retractors, a repair and staples |
| Keyhole | 75 | Three ports and an endoscope view |
| Microsurgery | 100 | The microscope swings in and two vessels are joined |
| Robotic | 150 | The lights dim, the robot unfolds and the camera circles the table |

Only one or two answers per question earn the robot. If the timer runs out the patient sits up and walks out; Refer sends the case elsewhere. After each case the game reveals every accepted answer. Your first round each day adds to a career rank, from Med student to Chief of surgery.

![Helix operating theatre](previews/desktop.png)

## Run locally

Open `previews/Helix.html` for a self-contained offline game. For development, run the following from the repository root and visit http://localhost:3000.

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

No package installation, database or API keys are needed. The demo rotates the same seven questions by UTC day. Refreshing clears the round; the career rank and relaxed mode are kept in local storage.

## Change the game

- `index.html` and `style.css` define the start screen, question card, reveal card, results and dialogs.
- `demo.js` holds the prompts, answer aliases, the six procedures and the career ranks. Each row is one canonical answer followed by its aliases. Keep one or two distinct 150-point answers per question. Matching forgives one typo (two in long words) when only one answer is that close. A question's `art` picks where on the patient it is operated: head, chest, abdomen or wrist.
- `theatre.js` draws the isometric theatre on a canvas and plays each procedure. Every act is a pure function of time, so `theatre._seek(ms)` freezes any frame for testing.
- `ui.js` manages the timer, hints, sound, reveals, results, career and the copyable result line. Relaxed mode turns the timer off.
- `previews/` contains the offline build and example screenshots. The repository also includes artwork and fonts from earlier designs.

## Verify and rebuild

Use Node.js 20+ and Python 3. Edit the source files, then regenerate the offline copy and commit it alongside your changes.

```sh
node --test scoring.test.js
python3 export.py
```

For a manual check, play one case at each procedure level, give a wrong answer, use a hint, let the timer run out once, refer once and finish the round. Check that the results list matches the reveals, that Copy and Play again work, and that tapping the theatre skips an animation. Try a phone-sized screen and test the exported HTML offline.
