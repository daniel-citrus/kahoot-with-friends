# Pop Quiz

A trivia game for a room full of friends. The quiz runs on a laptop or TV, and everyone plays on their phone by scanning a QR code. Nothing leaves your network.

## Run it

```sh
npm install
npm start
```

1. Open **http://localhost:3000/host** on the screen everyone can see.
2. Players scan the QR code, type a name and tap a character. Anyone who can't scan can type the address instead: click **Join address** on the QR code to show it. Phones must be on the same Wi-Fi as the host computer.
3. Pick a question bank and press **Start quiz**.

Once the quiz starts it runs by itself: a title screen opens it, then each question counts down, the answer shows for a few seconds, then the scoreboard, then the next question. A bar under each question's countdown fills up before the answers open. Press the button in the corner (or Space, Enter or the right arrow key) to skip ahead.

**Pause** with the button beside it or the P key, and press it again to resume. The clock stops but the big screen stays as it is. While a question is open, phones show a paused screen and nobody can answer until you resume. At other times phones keep showing each player's result or place, with the countdown marked paused. Paused time doesn't count against anyone's speed.

**End game** (bottom left) stops the quiz early and goes straight to the final results with the scores so far. It asks first, and a question that's still open doesn't count.

**Characters:** each player is one of 16 characters, shown beside their name everywhere: the lobby, the player list during questions, the scoreboard, the podium and their own phone. Each character belongs to one player, so ones already picked are greyed out on the phone with that player's name. Players can switch characters until the quiz starts. With more than 16 players, characters get shared.

**Characters come alive:** they drop into the lobby as players join, say howdy in a speech bubble and hop about while they wait, gallop onto the title screen when the quiz starts, skid to a stop, leap and dash off in a cloud of dust, fidget once their player has locked in an answer and sweat as the clock runs out. Right answers get a celebration in each character's own style (the raincoat frog lands with a boing, the jellyfish drifts back down, the chick can't sit still), with lightning for the fastest answer and bigger parties for streaks of 2, 3 and 5. A miss gets a small sigh, never anything mean. The leader wears a crown on the scoreboard, and the podium ends with the winner crowned in confetti and fireworks while everyone dances. Phones show the same reactions for their player's own character.

The sparkle button at the top right, or the A key, turns the animations off and on, and the host screen remembers your choice. Phones have the same switch on their waiting screen. A computer or phone set to reduce motion gets gentle pulses and glows instead of jumping, spinning and confetti.

**Sound** comes from the big screen only, so the room hears one speaker instead of every phone. Browsers keep a page silent until it's clicked, so click once on the host screen (picking a question bank counts). The speaker button at the top right, or the M key, turns sound off and on, and the host screen remembers your choice.

Open pages reload by themselves when the server restarts, so everyone gets the latest version.

`npm start` builds the app first, which takes a couple of seconds.

## Change the title and questions

```sh
npm run setup
```

The setup tool runs in the terminal. Use it to:

- change the game title shown on the big screen and on phones
- change how long the answer and the scoreboard stay up (0 waits for you to press Next)
- create, rename and delete question banks
- add, edit, reorder and delete questions, and set each question's type and time limit

Changes save as you go. If the server is running, the host screen picks them up on its own. A game in progress keeps its questions until you return to the lobby.

To set only the title: `npm run setup -- --title "Friday Trivia"`

## Question types

| Type | Players | Right when | Default time |
| --- | --- | --- | --- |
| Single choice | tap one of 2-4 answers | they pick the right one | 20 s |
| Multiple choice | tap every answer they think is right, then submit | they pick exactly the right ones | 30 s |
| True or false | tap True or False | they pick the right one | 15 s |
| Type the answer | type it | it matches an accepted spelling, ignoring capitals, accents, punctuation and a leading "the" | 30 s |
| Number guess | enter a number | it's within the margin you set (exact by default) | 30 s |
| Put in order | tap 3-4 items in order | the whole order is right | 30 s |
| Poll | tap one of 2-4 answers | never: polls score nothing and just show how the room voted | 20 s |

### File format

The setup tool writes plain JSON, so you can also edit these files by hand.

`data/config.json`:

```json
{ "title": "Pop Quiz", "revealSeconds": 8, "leaderboardSeconds": 6 }
```

- `revealSeconds`: how long the answer stays up after each question (default 8)
- `leaderboardSeconds`: how long the scoreboard stays up before the next question (default 6)

Set either to 0 to wait for the host instead. Each question's own time limit is its `time`, below.

`data/quizzes/<name>.json`, one file per question bank:

```json
{
  "title": "General Knowledge",
  "questions": [
    { "type": "single", "question": "What is the capital of Australia?", "answers": ["Sydney", "Canberra", "Melbourne", "Perth"], "correct": 1 },
    { "type": "multiple", "question": "Which of these are mammals?", "answers": ["Dolphin", "Shark", "Bat", "Penguin"], "correct": [0, 2] },
    { "type": "truefalse", "question": "A tomato is botanically a fruit.", "correct": true, "time": 10 },
    { "type": "text", "question": "What is the chemical symbol for gold?", "answers": ["Au"] },
    { "type": "number", "question": "How many bones are in the adult human body?", "correct": 206, "tolerance": 5 },
    { "type": "order", "question": "Closest to the Sun first.", "answers": ["Mercury", "Venus", "Earth", "Mars"] },
    { "type": "poll", "question": "Best pizza topping?", "answers": ["Pepperoni", "Mushroom", "Pineapple"] }
  ]
}
```

- `type`: one of `single`, `multiple`, `truefalse`, `text`, `number`, `order`, `poll`. Questions without a type are single choice.
- `answers`: the options (2-4). For `text`, the spellings to accept. For `order`, the items in the right order; players see them shuffled.
- `correct`: for `single`, the position of the right answer, counting from 0. For `multiple`, a list of positions. For `truefalse`, `true` or `false`. For `number`, the number.
- `tolerance`: for `number`, how far off a guess can be and still count (optional, default 0).
- `time`: seconds to answer, 5 to 120 (optional; defaults are in the table above).

If a question has a mistake, the server skips it and prints why in its terminal.

## How a round works

The quiz opens with its title on a sign that drops in on ropes and swings to rest while everyone's character gallops in underneath, each in its own style, and skids to a stop in a spray of dust. They leap as "Let's ride!" stamps on, wind up and dash off to the first question, leaving clouds of dust behind and the sign swinging in their wake. Phones say how many questions are coming.

1. The question appears alone on the big screen for a few seconds, with its type on a tab above it.
2. Answers open. Players answer on their phone. The player panel beside the question lights up each person as they lock in, without showing what they picked.
3. The round ends when the timer runs out or everyone has answered. The big screen shows the right answer, a chart of how many players picked each answer (lettered to match the answers), and who got it right. In the player list, each right answer's points pop up and add onto that player's score as the list re-sorts. Typed answers, number guesses and put-in-order questions have no options to count, so their chart shows how many got it right, got it wrong or didn't answer. A moment later a callout lands on the question's corner: who was fastest, anyone on a streak of three or more, or a poll's winner. Each phone shows that player's result and place.
4. The scoreboard is a race between the top five, under a headline about the round ("Cy takes the lead!", "Neck and neck at the front!"). Each player's character stands at the end of a trail as long as their score, and everyone who scored gallops forward by what they earned while the scores count up and the lanes re-sort. Then the next question starts. After the last question, the final podium shows the top three, with everyone else in a row underneath (in a bigger room of 9 to 16, in a list beside it), and waits for you to play again.

Each new screen on the big screen comes in with a smooth transition picked at random: an iris, saloon doors, a push or a sweep. Within a question the screen changes in place: when the answers open, the question card glides up above them as they rise in, and the reveal fades over the timer. Transitions are off when the computer is set to reduce motion.

When the answer shows, everyone who got it right celebrates first, then the rest react: the fastest right answer gets lightning, a streak of 2 a double jump, 3 a dance with a glow, 5 or more a supercharged leap with confetti, and losing a streak a quick deflate and bounce back.

**Scoring:** a correct answer earns 1,000 points if answered instantly, sliding down to 500 at the buzzer. Each correct answer in a row after the first adds 100 more, up to +500. Polls don't affect points or streaks.

## Working on the code

```sh
npm run dev
```

This runs the server with the app served through Vite, so edits to the screens show up without a rebuild. The server restarts itself when `server.js` or `lib/` changes. Phones can join the dev server the same way.

The dev server also has the **animation playground** at **http://localhost:3000/playground**: pick characters, play any reaction on 1 to 20 of them, run the real choreography (players joining, a reveal with mixed results, the scoreboard, the final podium) through the real screens, try the speed, intensity, particle and reduced-motion settings, and check which reactions interrupt which. It isn't part of `npm start`.

```sh
npm test          # the animation cues, priorities and character catalog
npm run typecheck # the animation code is TypeScript; this checks it (Vite compiles it either way)
```

- `server.js`: the game: phases, timers, scoring and the Socket.IO events
- `lib/questions.js`: question types: checking, shuffling and grading (shared by the server, the setup tool and the phones)
- `lib/store.js`: reading and writing `data/config.json` and `data/quizzes/`
- `lib/characters.js`: the characters players pick from. Each one's picture is `client/public/characters/<id>.webp` (320×320 with a transparent background); add both to add a character. It moves like a typical character until you give it a personality in `client/src/anim/personalities.ts` (and where it sits in its picture in `bounds.ts`, for its crown and shadow).
- `scripts/setup.js`: the terminal setup tool
- `client/`: the React + Tailwind app. `host.html` is the big screen, `index.html` the phone. Colors, fonts and animations are in `client/src/styles.css`.
- `client/src/anim/`: the character animations, built with [GSAP](https://gsap.com):
  - `cues.ts` turns each new game state into animation events by comparing it with the one before, like `sounds.js` does for sounds, so a resent state or a reconnect replays nothing. `director.ts` hands each event to that player's character, waiting a moment if it hasn't appeared yet and dropping events it has already played.
  - `LiveCharacter.tsx` draws a character inside nested layers (idle, position, rotation, squash) so animations never fight over one transform, and `actor.ts` runs it: one reaction at a time, by priority (`priority.ts`: the podium beats streaks beats answers beats the scoreboard beats taps beats idling), then back to its idle loop (`idle.ts`).
  - `reactions.ts` has what each event looks like and the routines characters pick from, built from the moves in `moves.ts`. `personalities.ts` decides which routines each character favors and how it moves: bouncy, floaty, heavy, jittery.
  - `fx/` is the layer of particles over the page (stars, hearts, confetti, fireworks), capped so a big moment can't slow the screen down.
- `client/public/sfx/`: the sound effects, from [Mixkit](https://mixkit.co/free-sound-effects/) (free to use, no credit needed). Which sound plays when, and how loud, is in `client/src/host/sounds.js`.

## Good to know

- **Phones can't connect?** Check they're on the same Wi-Fi network (not a guest network). On macOS, allow incoming connections for Node if the firewall asks.
- **Players on mobile data or somewhere else?** Run `npm run share` instead of `npm start`. It opens a free Cloudflare tunnel (install it once with `brew install cloudflared`) and points the QR code at the tunnel's web address, which changes every time. Anyone with that address can also open the host screen, so share it only with your players.
- **Wrong address in the QR code?** If the computer has several network connections, set the right one: `HOST_IP=192.168.1.20 npm start`.
- **Port in use?** `PORT=3001 npm start`.
- **Dropped connections:** a phone that locks or reloads rejoins with its score. Players can also join partway through a game.
- **Removing a player:** in the lobby, press the ✕ on their name.
