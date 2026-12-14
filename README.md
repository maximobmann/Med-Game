# Helix · Operating Theatre

[Download the offline game](https://github.com/maximobmann/Med-Game/raw/refs/heads/codex/operating-theatre/previews/Helix.html) and open the saved HTML file in a modern browser. The game includes its own artwork, scripts and font.

Answer seven open-ended medical trivia questions each day. You have 30 seconds per case, or you can turn on **Relaxed mode** to play without the timer. Try a familiar word first. A less obvious answer can unlock a more elaborate procedure.

![The operating theatre and start screen](previews/desktop.png)

[Phone layout](previews/mobile.png) · [Robotic surgery](previews/robotic.png) · [Results](previews/results.png)

| Procedure | Points | Animation |
| --- | ---: | --- |
| First aid | 10 | A nurse tosses a plaster across the room |
| Sutures | 25 | Four stitches and a snip |
| Open surgery | 50 | A repair and staples |
| Keyhole | 75 | Three ports and an endoscope view |
| Microsurgery | 100 | The microscope lights up as two vessels are joined |
| Robotic | 150 | Four arms unfold while the camera circles the table |

The 21 prompts cover topics including anatomy, infections, chronic illnesses, compounds, hormones and nutrition. Each has 32–170 listed answers plus synonyms, from everyday words to specialist terms. Point values are set in advance. One or two answers per case earn 150 points.

Autocorrect forgives typos, swapped letters, plurals, British and American spellings, sound-alike spellings such as *numonia*, and filler words such as *disease* or *the*. A two-letter correction must keep the first letter, so a typo cannot turn into a different real answer. When a typo sits between two answers, the game offers both instead of guessing. The answer card says when an answer was autocorrected.

A correct answer sends out a ring of light, sparks and a points badge in the tier's colour. Rarer tiers get a bigger burst, and the robot gets every colour. During any procedure the room dims and the lamp pools on the table in the tier colour. A robotic answer adds a slow-motion beat with a gold sweep and a banner.

The moon button switches to **Night shift**, a dark theatre and interface with the same tier colours. It follows the device's dark mode until you choose.

**Hint** pauses the clock and can suggest an easy answer. **Refer** moves on. Tap the theatre to skip an animation. After each case, a rarity meter shows which of the six procedures your answer reached and how many steps it was from the robot. You can browse every accepted answer by tier, with a search box. If time runs out, the patient stirs, the anaesthetist lifts away the mask and the patient props up, still groggy, for a sleepy wave.

## Career and scores

Your first completed round each UTC day adds points to your career. Replays are for practice. You start at **Average person**, pass through three learning ranks and reach **Med student** at 4,000 points. The game has ten ranks through **Chief of surgery**. These are game milestones. Career progress and the timer preference stay in your browser.

To enable comparisons across players, run the included server with Python 3 from the repository root and open [localhost:3000](http://localhost:3000).

```sh
python3 server.py --port 3000
```

Players on the same server share a daily scoreboard. The game sends the first total, a random round identifier and the day. The server counts each identifier once, including both timed and relaxed play. Totals are self-reported. The SQLite database defaults to `~/.helix/scores.sqlite3`. Use `--db` to choose a different path. The server binds to localhost by default.

With at least two different totals, the chart shows the day's scores in 50-point bars and fits a bell curve using the mean and standard deviation. The comparison counts actual scores below yours and reports ties separately. Select the chart to see details and refresh the scores.

Offline, or while waiting for enough results, the chart is labelled **Reference curve**. It models seven correct answers with each listed answer equally likely. It contains no player data.

## Development

- `questions.js` holds the daily rotation and answer lists. A comma separates answers and a slash adds an alias. The six rows run from 10 to 150 points.
- `demo.js` defines the procedures, ranks and typo matching. `scores.js` calculates score distributions and draws the chart.
- `index.html`, `style.css` and `ui.js` handle layout, timers, sound, dialogs and results.
- `theatre.js` coordinates the animation with `room.js`, `figures.js`, `equipment.js` and `paint.js`. During an animation, use `theatre._seek(ms)` to inspect a frame and `theatre._release()` to resume.
- `server.py` serves the source files and the optional score API. Static hosting also works with the reference curve.

Use Node.js 20+ and Python 3 to run the tests and rebuild the portable game. Commit the updated `previews/Helix.html` with the source files.

```sh
node --test scoring.test.js
python3 -m unittest
python3 export.py
```
