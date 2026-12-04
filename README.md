# Pop Quiz

A trivia game for a room full of friends. The quiz runs on a laptop or TV, and everyone plays on their phone by scanning a QR code. Nothing leaves your network.

## Run it

```sh
npm install
npm start
```

1. Open **http://localhost:3000/host** on the screen everyone can see.
2. Players scan the QR code (or type the address shown under it), type a name and tap a character. Phones must be on the same Wi-Fi as the host computer.
3. Pick a question bank and press **Start quiz**.

Once the quiz starts it runs by itself: each question counts down, the answer shows for a few seconds, then the scoreboard, then the next question. A bar under each of those screens fills up as its time runs out. Press the button in the corner (or Space, Enter or the right arrow key) to skip ahead.

**Pause** with the button beside it or the P key, and press it again to resume. The clock stops but the big screen stays as it is. Phones show a paused screen and nobody can answer until you resume. Paused time doesn't count against anyone's speed.

**End game** (bottom left) stops the quiz early and goes straight to the final results with the scores so far. It asks first, and a question that's still open doesn't count.

**Characters:** each player is one of 16 characters, shown beside their name everywhere: the lobby, the player list during questions, the scoreboard, the podium and their own phone. Each character belongs to one player, so ones already picked are greyed out on the phone with that player's name. Players can switch characters until the quiz starts. With more than 16 players, characters get shared.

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

`config.json`:

```json
{ "title": "Pop Quiz", "revealSeconds": 8, "leaderboardSeconds": 6 }
```

- `revealSeconds`: how long the answer stays up after each question (default 8)
- `leaderboardSeconds`: how long the scoreboard stays up before the next question (default 6)

Set either to 0 to wait for the host instead. Each question's own time limit is its `time`, below.

`quizzes/<name>.json`, one file per question bank:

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

1. The question appears alone on the big screen for a few seconds, with its type on a tab above it.
2. Answers open. Players answer on their phone. The player panel beside the question lights up each person as they lock in, without showing what they picked.
3. The round ends when the timer runs out or everyone has answered. The big screen shows the right answer, a chart of how many players picked each answer (lettered to match the answers), and who got it right. Each phone shows that player's result and place.
4. The scoreboard shows the top five, then the next question starts. After the last question, the final podium shows the top three and waits for you to play again.

Each new screen on the big screen comes in with a transition picked at random: an iris, saloon doors, a push, a drop, a flip or a sweep. The answer reveal happens in place. Transitions are off when the computer is set to reduce motion.

**Scoring:** a correct answer earns 1,000 points if answered instantly, sliding down to 500 at the buzzer. Each correct answer in a row after the first adds 100 more, up to +500. Polls don't affect points or streaks.

## Working on the code

```sh
npm run dev
```

This runs the server with the app served through Vite, so edits to the screens show up without a rebuild. The server restarts itself when `server.js` or `lib/` changes. Phones can join the dev server the same way.

- `server.js`: the game: phases, timers, scoring and the Socket.IO events
- `lib/questions.js`: question types: checking, shuffling and grading (shared by the server, the setup tool and the phones)
- `lib/store.js`: reading and writing `config.json` and `quizzes/`
- `lib/characters.js`: the characters players pick from. Each one's picture is `client/public/characters/<id>.webp` (320×320 with a transparent background); add both to add a character.
- `setup.js`: the terminal setup tool
- `client/`: the React + Tailwind app. `host.html` is the big screen, `index.html` the phone. Colors, fonts and animations are in `client/src/styles.css`.
- `client/public/sfx/`: the sound effects, from [Mixkit](https://mixkit.co/free-sound-effects/) (free to use, no credit needed). Which sound plays when, and how loud, is in `client/src/host/sounds.js`.

## Good to know

- **Phones can't connect?** Check they're on the same Wi-Fi network (not a guest network). On macOS, allow incoming connections for Node if the firewall asks.
- **Players on mobile data or somewhere else?** Run `npm run share` instead of `npm start`. It opens a free Cloudflare tunnel (install it once with `brew install cloudflared`) and points the QR code at the tunnel's web address, which changes every time. Anyone with that address can also open the host screen, so share it only with your players.
- **Wrong address in the QR code?** If the computer has several network connections, set the right one: `HOST_IP=192.168.1.20 npm start`.
- **Port in use?** `PORT=3001 npm start`.
- **Dropped connections:** a phone that locks or reloads rejoins with its score. Players can also join partway through a game.
- **Removing a player:** in the lobby, press the ✕ on their name.
