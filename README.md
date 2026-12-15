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

**Question sets.** There are 35 prompts in five themed sets of seven: **The body**, **Illness**, **How it works**, **Chemistry & food** and **The hospital**. Each prompt lists every answer that could reasonably apply, from 60 to 300 per prompt and about 5,400 in all, plus synonyms, abbreviations, brand names and British and American spellings. The answers form a pyramid: the easy tiers hold the most answers and the rarer tiers fewer, down to one or two robotic answers. Point values are set in advance.

The ranked **Daily mix** takes one case from each set, so every day mixes themes. Switch to any set from **Question set** on the start screen to play its seven cases as practice. Sets keep a personal best but don’t change your rating, career or specimens.

Autocorrect is lenient. It forgives typos, swapped letters, plurals, British and American spellings, spellings by ear such as *numonia* or *diebeetis*, unfinished words such as *acetamin*, any word order, filler words such as *disease* or *the*, number words such as *type one*, and the main word of a longer name such as *ACL* or *growth*. A fix of two or more letters must keep the first letter, so a typo cannot turn into a different real answer. When a typo sits between two answers, the game offers both instead of guessing. The answer card says when an answer was autocorrected.

A correct answer sends out a ring of light, sparks and a points badge in the tier's colour. Rarer tiers get a bigger burst, and the robot gets every colour. During any procedure the room dims and the lamp pools on the table in the tier colour. A robotic answer adds a slow-motion beat with a gold sweep and a banner.

The moon button switches to **Night shift**, a dark theatre and interface with the same tier colours. It follows the device's dark mode until you choose.

**Hint** pauses the clock and can suggest an easy answer. **Refer** moves on. Tap the theatre to skip an animation. After each case, a rarity meter shows which of the six procedures your answer reached and how many steps it was from the robot. You can browse every accepted answer by tier, with a search box. If time runs out, the patient stirs, the anaesthetist lifts away the mask and the patient props up, still groggy, for a sleepy wave.

## Ranked, specimens and the archive

**Ranked.** Today's list is ranked. The first round you finish on it changes your **surgeon rating (SR)**. Each round is measured against a par that rises with your rating: beat par to gain up to 45 SR, fall short to lose up to 30. Your rating settles where your usual score is par. Your first five rounds are placements and move twice as far. Everyone starts at 1,000 SR in Bronze. The leagues are Bronze, Silver (1,150), Gold (1,350), Platinum (1,550), Diamond (1,750), Master (2,000) and Legend (2,300). Playing ranked on consecutive days builds a streak.

**Specimens.** A correct answer on a banked round can leave a specimen jar. The 33 jars come in six grades: Common, Uncommon, Rare, Epic, Legendary and Mythic. Rarer procedures drop more often and roll better grades, and a robotic answer always drops a jar. One jar in 40 is gilded. Epic and better finds, and gilded jars, get their own banner. Your best 20 jars fill the glass cupboard in the theatre.

| Answer | Chance of a jar | Epic or better | Mythic |
| --- | ---: | ---: | ---: |
| First aid | 5% | 0.1% | 1 in 200,000 |
| Sutures | 9% | 0.3% | 1 in 37,037 |
| Open surgery | 16% | 0.9% | 1 in 12,500 |
| Keyhole | 26% | 2.1% | 1 in 3,846 |
| Microsurgery | 42% | 5.3% | 1 in 1,190 |
| Robotic | 100% | 21% | 1 in 200 |

Each roll is seeded by your profile, the day and the case, so reloading can't change it. A round in progress is saved after every step. Reloading resumes it, so the only way past a hard case is to answer it.

**Archive.** Every past list stays playable, back to four weeks of preseason lists before the launch on December 13, 2026. The first round you finish on an archived list banks career points and specimens, but not rating. Replays of any list are practice.

**Career.** Banked rounds add to your career, from **Average person** through **Med student** (4,000 points) to **Chief of surgery**. These are game milestones. Points banked before profiles existed carry over.

## Accounts and leaderboards

The game always keeps a profile on the device. The header's avatar opens it: display name, stats, and a **save code** that moves a guest's progress to another browser.

**Helix server.** Run the included server with Python 3 from the repository root and open [localhost:3000](http://localhost:3000).

```sh
python3 server.py --port 3000
```

Players can create an account with a name and password. A guest's rounds move into the account when they sign up or sign in. Passwords are stored as salted PBKDF2 hashes, sessions use bearer tokens that expire after 60 days, and repeated failed sign-ins are rate limited. The server rescores each submitted round, rolls its specimens with the account's seed and recomputes ratings from the stored rounds. Clients can't post a better score, shelf or rating than their answers earned. It serves a daily leaderboard and a ladder of the top surgeons by SR. Rounds banked offline sync later.

The server also keeps the anonymous daily score curve. The game sends the first total, a random round identifier and the day, and each identifier counts once. The SQLite database defaults to `~/.helix/scores.sqlite3`. Use `--db` to choose a different path. The server binds to localhost by default. Without at least two different totals, or offline, the chart is labelled **Reference curve**. That curve models seven correct answers with each listed answer equally likely, and contains no player data.

**Claude artifact.** Opened as a Claude artifact by a signed-in viewer who can save to it, the profile follows their Claude account. A public card (name, rating, recent ranked scores) feeds the shared leaderboards. Other viewers play as guests on their device.

## Development

- `questions.js` holds the five question sets and the daily rotation. A comma separates answers and a slash adds an alias. The six rows run from 10 to 150 points, and each row must hold fewer answers than the one before.
- `demo.js` defines the procedures, ranks and typo matching. `scores.js` calculates score distributions and draws the chart.
- `specimens.js` lists the jars and drop odds and rolls each drop. `server.py` reads the same table and repeats the roll.
- `profile.js` derives rating, leagues, streaks, career points and the collection from banked rounds, and merges profiles. `account.js` stores the profile on the device, a Helix server or a Claude account.
- `index.html`, `style.css` and `ui.js` handle layout, timers, sound, dialogs and results.
- `theatre.js` coordinates the animation with `room.js`, `figures.js`, `equipment.js` and `paint.js`. During an animation, use `theatre._seek(ms)` to inspect a frame and `theatre._release()` to resume.
- `server.py` serves the source files, accounts, leaderboards and the score curve. Static hosting also works, with device profiles and the reference curve.

Use Node.js 20+ and Python 3 to run the tests and rebuild the portable game. Commit the updated `previews/Helix.html` with the source files.

```sh
node --test
python3 -m unittest
python3 export.py
```
