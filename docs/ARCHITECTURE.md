# Pop Quiz

**Verified:** ffc4a68c41d8e69f63b4acac47bb2b765b359ccb · **Written:** 2026-12-07

## Contents

- [Contents](#contents)
- [Overview](#overview)
- [What the application does](#what-the-application-does)
  - [Host a game on the big screen](#host-a-game-on-the-big-screen)
  - [Join from a phone](#join-from-a-phone)
  - [Question types](#question-types)
  - [A round, from title card to podium](#a-round-from-title-card-to-podium)
  - [Scoring](#scoring)
  - [Pause, skip, and end early](#pause-skip-and-end-early)
  - [Characters](#characters)
  - [Animation and motion](#animation-and-motion)
  - [Sound](#sound)
  - [Question banks and the setup tool](#question-banks-and-the-setup-tool)
  - [Playing from another network](#playing-from-another-network)
  - [Animation playground](#animation-playground)
- [Architecture](#architecture)
- [Core flows](#core-flows)
  - [A player joins](#a-player-joins)
  - [The room plays a question](#the-room-plays-a-question)
  - [The host pauses](#the-host-pauses)
  - [The host ends the quiz early](#the-host-ends-the-quiz-early)
  - [A question bank changes while the server is running](#a-question-bank-changes-while-the-server-is-running)
- [Data](#data)
  - [Stores](#stores)
  - [How the records relate](#how-the-records-relate)
  - [config.json](#configjson)
  - [Question bank](#question-bank)
  - [Question](#question)
  - [Game](#game)
  - [Player](#player)
  - [Character](#character)
- [Access and security](#access-and-security)
- [Build, deploy, and run](#build-deploy-and-run)
- [Decisions and tradeoffs](#decisions-and-tradeoffs)
- [Limits and risks](#limits-and-risks)
- [Sources](#sources)

## Overview

Pop Quiz is a trivia game for a room of people. One computer runs the game and shows it on a laptop or TV. Everyone else plays on a phone, on the same Wi-Fi, by scanning a QR code. Scores, timers, and the right answers live in that one process. Nothing is stored in a database, and nothing is sent to an account service.

- Open the host screen, pick a question bank, and run a quiz that advances on its own.
- Join from a phone with a name and one of 16 characters, and rejoin the same game after a reload.
- Answer single choice, multiple choice, true or false, typed answers, number guesses, ordering, and polls.
- Watch each question count down, reveal the answer, show a top-five scoreboard, and finish on a podium.
- Pause the clock, skip ahead, or end the quiz early with the scores so far.
- Change the title, the reveal and scoreboard timings, and the question banks from the terminal.
- Optionally publish the game through a Cloudflare tunnel so phones off the Wi-Fi can join.

## What the application does

### Host a game on the big screen

`client/host.html` loads `client/src/host/main.jsx`, which mounts `HostApp` in `client/src/host/HostApp.jsx`. On connect the page emits `host:hello`. `server.js` puts that socket in the `host` room, sends `setup` (the join URL and an SVG QR code) and `state` (the host view), and from then on emits `state` to the room whenever the game changes.

The host view, built by `hostView` in `server.js`, includes the phase, the bank list, the players, the timer, and the current question. While a question is open, each player is marked only as answered or not. The chosen answer and the correct answer are omitted until the reveal phase. The lobby lists players in join order. After the quiz starts they are listed by score, then by name.

The screen follows the phase: `Lobby` (`client/src/host/Lobby.jsx`), `Opening`, `Round` (`client/src/host/Round.jsx`), then `Leaderboard` or `Podium` in `client/src/host/Results.jsx`. A question is one slide from its intro through its reveal, so the timer and the reveal change in place (`slideOf` in `client/src/host/transitions.js`). Every other phase is its own slide. When the View Transitions API is available and the computer is not set to reduce motion, each new slide uses one of iris, saloon doors, push, or sweep, never the same one twice in a row.

The corner button (or Space, Enter, or the right arrow, when a button is not focused) emits `host:start` in the lobby and `host:next` otherwise. `host:next` carries the phase the screen thinks it is in. `advance` in `server.js` ignores the event when that phase is already over, so a double press does not skip an extra step. Start does nothing when nobody is connected or the chosen bank is not in the loaded list. The button label is disabled in that case.

### Join from a phone

`client/index.html` loads `client/src/player/main.jsx`, which mounts `PlayerApp` in `client/src/player/PlayerApp.jsx`. The page connects with the shared Socket.IO client in `client/src/shared/socket.js`.

A new player submits a name and a character (`player:join`). `server.js` collapses whitespace, trims the name, and keeps at most 16 characters. An empty name is rejected. A name that matches a connected player, ignoring case, is rejected. A disconnected player with the same name is treated as the same person on a fresh tab: they keep their id and score, and take the new character if it is allowed. Otherwise the server creates a player with a new UUID, score 0, and streak 0.

The ack is `{ ok: true, playerId }` or `{ ok: false, error, field }`. The phone stores the id and the name in `sessionStorage` (`client/src/player/storage.js`, keys `popquiz.playerId` and `popquiz.name`). `sessionStorage` is per tab, so two tabs on one phone are two players, and a reload of the same tab still has the id. On the next connect the phone sends only that id. If the server no longer has it, the ack error is `expired`, the phone clears the id, and the join form comes back.

Players can change character until the quiz leaves the lobby (`player:character`, from `client/src/player/LobbyScreen.jsx`). After the start, the server answers that the characters are locked. Someone can also join after the quiz has started. Until they have a result or a rank, `messageFor` in `client/src/player/messages.js` tells them they will play from the next question.

The host removes a player from the lobby with the control that emits `host:kick`. The server deletes that player, tells their socket `kicked`, and the phone drops its saved id and shows that the host removed them. If a kick during an open question leaves everyone else answered, the question reveals immediately. The same thing happens when the last waiting player disconnects.

`Lobby` draws that QR code, and a Join address control under it reveals the same URL for anyone who cannot scan.

The join URL is chosen once at process start. `PUBLIC_URL`, when set, wins. Otherwise `lanAddress` in `server.js` picks a non-internal IPv4 address, preferring private ranges and interfaces whose names start with `en`, `eth`, `wlan`, or `wl`. `HOST_IP` replaces that guess. The QR code is an SVG of that URL, generated with the `qrcode` package. The server listens on every interface, so phones can use the LAN address and the host screen can use localhost. The port is `PORT` or 3000. If the port is taken, the process exits and names `PORT=3001`.

### Question types

`lib/questions.js` is the shared definition of a question. The server, the setup tool, and the phone all use it. The phone imports it through the `@lib` alias in `vite.config.js`. A question with no `type` is single choice. `questionProblem` says why a question cannot be played. `readBanks` in `lib/store.js` skips those questions and records the reason. A bank with no playable questions is left out of the host's picker.

| Type | What the player does | What counts as right | Default seconds |
| --- | --- | --- | --- |
| `single` | Tap one of 2–4 answers | The index in `correct` | 20 |
| `multiple` | Toggle any of 2–4 answers, then submit | The same set of indexes | 30 |
| `truefalse` | Tap True or False | `correct` is that boolean | 15 |
| `text` | Type an answer | It matches an accepted spelling after normalization | 30 |
| `number` | Enter a number | It is within `tolerance` of `correct` (0 if omitted) | 30 |
| `order` | Tap 3–4 items in order | The sequence matches the stored order | 30 |
| `poll` | Tap one of 2–4 answers | Never. Polls do not score | 20 |

`time` on a question, when present, must be a whole number from 5 to 120 (`MIN_SECONDS`, `MAX_SECONDS`). Typed answers are trimmed and cut at 60 characters (`MAX_TYPED_LENGTH`). A blank typed answer is rejected. Numbers may include spaces, commas, and a leading unicode minus; anything else is rejected.

Normalization for typed answers (`normalizeTyped`) lowercases, strips accents, turns punctuation into spaces, and drops a leading "the", "a", or "an". `playable` is the question as dealt. For `order` it shuffles the options and, if the shuffle came out already correct, shuffles again. The phone's controls are `AnswerScreen` in `client/src/player/AnswerScreen.jsx`: one tap sends single choice, true or false, and polls; multiple choice and order wait for a submit button; text and number use a field.

### A round, from title card to podium

All of this is in `server.js`. There is one in-memory `game` object.

1. **Lobby** (`lobby`). The host picks a bank (`host:selectQuiz`) and starts (`host:start`). Start copies that bank onto `game.quiz`, resets every score and streak, and moves to the opening. Later edits to the JSON files do not change this copy.
2. **Opening** (`opening`), 5500 ms (`OPENING_MS`). The host shows the quiz title (`client/src/host/Opening.jsx`). Phones are told how many questions are coming.
3. **Intro** (`intro`), 3000 ms (`INTRO_MS`). The question text is on the big screen. Phones do not receive the options yet.
4. **Question** (`question`). Answers open for `round.seconds`. The host lists who has locked in, not what they picked. A phone may submit once (`player:answer` → `submitAnswer`). A second answer, an answer while paused, an answer outside this phase, or a choice `cleanAnswer` rejects is ignored, and the ack is `{ ok: false }`. The round ends when the timer fires or every connected player has answered.
5. **Reveal** (`reveal`), for `revealSeconds` from `config.json`. The host receives the correct answer, a count per option, and each player's result. `order` questions get no per-option counts, because a sequence is not a single bucket; typed and number questions have no options, so their count list is empty too. `Round.jsx` then charts right, wrong, and unanswered for those. About 1.8 seconds into the reveal, `Round.jsx` stamps up to two callouts: a poll's winner, nobody or everybody correct, the fastest names, and the hottest streak of three or more. Phones get their own points, the right answer in words, and the gap to the person ahead (`playerView`).
6. **Scoreboard** (`leaderboard`), for `leaderboardSeconds`, unless this was the last question. The host receives the top five (`LEADERBOARD_SIZE`). `Results.jsx` renders that race and a headline from `client/src/host/headline.js`.
7. **Podium** (`podium`) after the last question, or when the host ends early. The timer stops. The host receives up to 16 players (`PODIUM_SIZE`). `Podium` puts the top three on steps. When more than five people are left after that (a room of 9 or more), the rest go in a list beside the steps; otherwise they sit in a row underneath. The podium waits until the host continues, which returns to the lobby and drops disconnected players.

`revealSeconds` and `leaderboardSeconds` of 0 mean that phase does not auto-advance. `enterPhase` clears the timer and the host presses Next. New timings apply to the next reveal or scoreboard, including a change made while a game is running.

Every connected phone gets its own `playerView`. Disconnected players stay in the map, so a reload can reclaim the score, but they are not required for "everyone has answered" and they are removed on the way back to the lobby.

### Scoring

`reveal` in `server.js` scores everyone, then sorts them.

A poll gives 0 points and does not change the streak. For every other question, no answer or a wrong answer sets the streak to 0 and gives 0 points. A right answer increments the streak and earns speed points:

`Math.round(1000 * (1 - min(answerMs / durationMs, 1) / 2))`

That is 1000 for an instant answer and 500 when the answer arrives as the timer ends. From the second right answer in a row, a streak bonus of `(streak - 1) * 100` is added, capped at 500. The phone labels that bonus in `client/src/player/messages.js`.

Ranks break ties by name (`localeCompare`). When at least two players are in the game, every correct answer that ties for the highest speed points is marked `fastest`. That flag is only for the lightning celebration. It does not add points.

Paused time is removed from the speed clock. `resume` adds the paused duration onto `questionStartedAt`, so the elapsed time used for points does not include the pause.

### Pause, skip, and end early

`pause` and `resume` in `server.js` apply only while the phase is `opening`, `intro`, `question`, `reveal`, or `leaderboard`. The lobby and the podium do not pause. Pause clears the timeout and remembers the milliseconds left. The host screen stays where it is. On a phone, a pause covers the whole screen only during `question` (`PlayerApp`). In other pausable phases the phone keeps the result or the place and shows the countdown as paused. Resume restarts the same callback.

The host sends `host:pause` from the Pause button or the P key (`HostApp`). M toggles sound and A toggles animations, both local to that browser.

Skip is `host:next`. From the opening or the intro it cuts the wait short. From the question it reveals without giving the remaining time. From the reveal it shows the scoreboard, or the podium on the last question. From the scoreboard it starts the next question. From the podium it returns to the lobby.

End game is separate. The host screen asks first ("End the game now? The scores so far are final.") and only then emits `host:end`. Escape, or Keep playing, cancels the confirm. The server accepts `host:end` in the same pausable phases and calls `showPodium` without calling `reveal`. A question that is still open is not scored.

### Characters

`lib/characters.js` exports `CHARACTERS`, 16 ids and display names, from Acorn fox through Clover. The file states that each picture is `client/public/characters/<id>.webp`. The server is the authority on who may take one. `characterProblem` rejects an unknown id. It also rejects a character someone else already has, while any character is still free. Once every character is taken, further players may share. The server broadcasts `characters` (id and the holder's name) to every socket whenever it changes, including phones that have not joined, and sends it to each new socket on connect. `client/src/player/CharacterGrid.jsx` greys out a character someone else holds, and shows that player's name on it, until every character is taken. Then the grid allows sharing.

The same id is what the screens pass to `LiveCharacter` (`client/src/anim/index.ts`) so the picture on the lobby, the rail, the scoreboard, the podium, and the phone is the one the server stored.

### Animation and motion

Character motion lives in `client/src/anim/`. `cues.ts` diffs the previous host or player state with the next one and emits animation events. A resent state, a reconnect, or a render that did not change the game produces none. Each event can carry a key. `director.ts` plays a key only once, holds an event up to 2500 ms if that player's character is not mounted yet, and drops it after that. `priority.ts` lets a reaction interrupt one of equal or lower priority and drops a lower one that arrives while a higher one is playing. Finale beats achievements, which beat answer reactions, which beat the scoreboard, which beat taps and idling. A few reactions wait instead of cutting in: a character swap waits for a join, and the podium finale waits for the entrances and the place celebrations.

`settings.ts` stores the motion mode in `localStorage` under `popquiz.motion`. `auto` follows `prefers-reduced-motion`. The host sparkle button and the phone's lobby switch call `toggleAnimations`, which flips between `auto` and `off`. The README describes the per-character routines and the particle looks; the cap that is in code is in `client/src/anim/fx/layer.ts`. Particles are pooled. Phones allow 110 at once and other pointers allow 240, scaled down when frames run long, and the budget is 0 unless motion is `full` and particles are on.

Countdowns do not re-render every frame. `useFrame` in `client/src/shared/hooks.js` writes the remaining seconds and the bar width straight to the DOM.

### Sound

Only the host page plays sound, from `client/src/host/sounds.js`. It uses Web Audio, loads `/sfx/<name>.mp3` for join, question, go, tick, right, wrong, reveal, scoreboard, drumroll, fanfare, and cheer, and mixes them on one gain node. `cueChange` picks cues by comparing states, the same idea as the animation cues. The README says the files come from Mixkit. Browsers will not play until the page has been clicked or keyed; cues before that are skipped, not queued. Mute is stored in `localStorage` as `popquiz.muted` and toggled with the speaker button or the M key.

### Question banks and the setup tool

`lib/store.js` reads and writes the content. `config.json` holds the game title and the two auto-advance timings. Each bank is one file, `quizzes/<id>.json`, with a `title` and a `questions` array. The id is the filename without `.json`. Writes go to a temp file in the same directory and then `rename`, so a watcher does not read a half-written file.

`setup.js` is a terminal menu (`npm run setup`). It can change the title (at most 40 characters, `MAX_TITLE_LENGTH`), set each auto-advance timing from 0 to 60 seconds (`MAX_AUTO_SECONDS`), and create, rename, and delete banks. New bank ids are a slug of the title, with `-2`, `-3`, and so on when the file already exists (`newBankId`). Inside a bank it can add, edit, reorder, and delete questions. The prompts ask for a type and the fields that type needs, and they use the same limits as `lib/questions.js`: how many options, the time range, and number parsing. `npm run setup -- --title "..."` writes the title and exits. `--help` prints the usage. `NO_COLOR`, or a non-TTY stdout, turns the menu colors off.

`server.js` watches `quizzes/` and `config.json`. After 150 ms of quiet it reloads. A new title is broadcast as `meta`. The reveal and leaderboard durations update on the game object immediately. Bank contents replace `game.quizzes` only in the lobby. A running quiz keeps `game.quiz`. Clients also watch `meta.bootId`. `client/src/shared/socket.js` reloads the page when that id changes, which it does on every process start (`BOOT_ID`). An open page therefore picks up a restarted server instead of keeping an old bundle.

### Playing from another network

`share.js` (`npm run share`) starts `cloudflared tunnel --url http://localhost:<port>`, reads a `https://….trycloudflare.com` URL from its stderr, and then starts `server.js` with `PUBLIC_URL` set to that URL. The QR code and the join address point at the tunnel. The tunnel URL is new every run. If `cloudflared` is missing, the script tells you to install it with Homebrew. If no URL appears within 30 seconds, or the process exits, the script stops. A later tunnel exit stops the game server too, and the other way around. The README states that anyone who has the address can open the host screen as well as a phone.

### Animation playground

`npm run dev` runs `server.js --dev`. In that mode Express does not serve `dist/`. It mounts Vite as middleware on the same HTTP server, and it rewrites `/playground` to `client/playground.html`. That page is not a Rollup input in `vite.config.js`, so `npm start` never builds it, and the production server has no `/playground` route. The page mounts `client/src/playground/Playground.tsx`. The README describes it as a harness for reactions, the real host choreography, motion settings, and which reactions interrupt which.

## Architecture

One Node process serves both pages and holds the only copy of the live game. Phones and the host screen are browsers. Question banks are JSON files beside the process. A tunnel is a separate process, used only with `npm run share`.

```mermaid
flowchart TB
    Host["🖥️ Host screen<br/>React"]
    Phone["📱 Player phone<br/>React"]
    Setup["⌨️ Setup tool<br/>setup.js"]
    Share["🚀 share.js"]

    subgraph runtime ["Pop Quiz process"]
        direction TB
        Http["🌐 Express<br/>server.js"]
        Io["📡 Socket.IO<br/>server.js"]
        Game["⚙️ Game state<br/>in memory"]
    end

    subgraph disk ["Files on disk"]
        direction TB
        Config[("📄 config.json")]
        Quizzes[("📚 quizzes/*.json")]
        Pages["📦 Client pages<br/>Vite"]
    end

    Tunnel["☁️ Cloudflare tunnel<br/>cloudflared"]

    Host -->|"HTTP GET /host"| Http
    Phone -->|"HTTP GET /"| Http
    Http -->|"HTML, JS, CSS"| Pages
    Host -->|"Socket.IO"| Io
    Phone -->|"Socket.IO"| Io
    Io -->|"events"| Game
    Game -->|"read JSON"| Config
    Game -->|"read JSON"| Quizzes
    Setup -->|"write JSON"| Config
    Setup -->|"write JSON"| Quizzes
    Share -->|"spawn, PUBLIC_URL"| Http
    Share -->|"spawn"| Tunnel
    Tunnel -->|"HTTP proxy"| Http

    classDef client fill:#FFE66D,stroke:#F08C00,color:#000
    classDef service fill:#4ECDC4,stroke:#0B7285,color:#fff
    classDef store fill:#A8DADC,stroke:#1864AB,color:#000
    classDef external fill:#D4A5A5,stroke:#7D4E57,color:#fff

    class Host,Phone,Setup,Share client
    class Http,Io,Game service
    class Config,Quizzes,Pages store
    class Tunnel external
```

- **Host screen.** The big-screen React app, served at `/host`. Entry `client/host.html` and `client/src/host/HostApp.jsx`. Talks to the process over Socket.IO.
- **Player phone.** The controller React app, served at `/`. Entry `client/index.html` and `client/src/player/PlayerApp.jsx`. One Socket.IO connection per tab.
- **Setup tool.** `setup.js`, a Node readline program. It writes `config.json` and `quizzes/` through `lib/store.js`. It does not open a socket.
- **share.js.** A launcher. It is not in the request path for a normal `npm start`. It spawns `cloudflared` and then `server.js`.
- **Express.** `server.js`, on `PORT` (default 3000), all interfaces. In production it serves `dist/` and sends `dist/host.html` for `/host`. In `--dev` it hands requests to Vite, including a rewrite of `/playground`.
- **Socket.IO.** The same HTTP server. Hosts join the `host` room. Each player is addressed by their current `socket.id`. Events are listed in the flows below.
- **Game state.** The `game` object and the `players` map in `server.js`. Lost when the process exits.
- **config.json and quizzes/*.json.** The only durable content. Read by the server and by `setup.js`. Watched by the server.
- **Client pages.** Vite (`vite.config.js`) builds `client/index.html` and `client/host.html` into `dist/`, with React 19 and Tailwind 4. In dev, Vite serves `client/` instead.
- **Cloudflare tunnel.** An outside HTTPS endpoint in front of localhost, only while `share.js` is running. The game does not call any other outside service.

## Core flows

### A player joins

A phone sends a name and a character. The server either creates the player and tells the room, or it returns an error and the phone stays on the join form.

```mermaid
sequenceDiagram
    actor Player as 👤 Player
    participant Phone as 📱 Phone app
    participant Io as 📡 Socket.IO
    participant Game as ⚙️ Game state
    participant Tab as 💾 sessionStorage
    participant Host as 🖥️ Host screen

    Player->>Phone: Name and character
    Phone->>Tab: Save the name
    Phone->>+Io: player:join
    Io->>+Game: Check the name and character

    alt Name is free and the character is allowed
        Game->>Game: Create the player, or reuse a disconnected one
        Game-->>-Io: Player id
        Io-->>-Phone: ack ok
        Phone->>Tab: Save the player id
        Io--)Host: state and characters
        Io--)Phone: state
    else Name is taken, or the character is already held
        Game-->>Io: Error
        Io-->>Phone: ack ok false
        Phone->>Tab: Drop any saved player id
        Phone-->>Player: Show the error
    end
```

A later reload of the same tab sends `player:join` with the saved id and no name. If that id is gone, the ack error is `expired` and the form shows again, with no error text.

### The room plays a question

The host starts a bank. The server deals one question, the phone submits an answer, and the reveal goes to the host and to that phone. If start is illegal, or the answer is illegal, the server does not change the outcome.

```mermaid
sequenceDiagram
    actor HostUser as 👤 Host
    participant Host as 🖥️ Host screen
    participant Io as 📡 Socket.IO
    participant Game as ⚙️ Game state
    participant Phone as 📱 Phone app

    HostUser->>Host: Start quiz
    Host->>+Io: host:start
    Io->>+Game: startQuiz

    alt No connected player, or that bank is not loaded
        Game-->>Io: Return without a phase change
        Io-->>Host: No new state
    else The quiz starts
        Game->>Game: Snapshot the bank, reset scores, open the question
        Game-->>-Io: hostView and playerView
        Io--)Host: state, correct answer hidden
        Io--)Phone: state, options only while answering
        Phone->>+Io: player:answer
        Io->>Game: submitAnswer

        alt Question is open, not paused, and the choice is valid
            Game->>Game: Store the choice and the elapsed time
            Game->>Game: Score the round when time runs out or everyone has answered
            Game-->>Io: Reveal
            Io--)Host: state, with the right answer and the chart
            Io-->>-Phone: points, result, and place
        else Already answered, paused, or not a real answer
            Game-->>Io: Reject
            Io-->>Phone: ack ok false
        end
    end
```

The opening (5.5 s) and the intro (3 s) sit between start and the open question. They are the same timer path. The diagram starts at `host:start` and ends at the reveal of the first question. Later questions repeat from the intro, triggered by the reveal timer or by `host:next`.

### The host pauses

Pausing stops the current phase timer and tells every screen. Outside a pausable phase the server ignores it.

```mermaid
sequenceDiagram
    actor HostUser as 👤 Host
    participant Host as 🖥️ Host screen
    participant Io as 📡 Socket.IO
    participant Game as ⚙️ Game state
    participant Phone as 📱 Phone app

    HostUser->>Host: Pause
    Host->>+Io: host:pause paused true
    Io->>+Game: pause

    alt Phase is opening, intro, question, reveal, or leaderboard
        Game->>Game: Stop the timer and keep the time left
        Game-->>-Io: paused state
        Io--)Host: state
        Io-->>-Phone: state
        HostUser->>Host: Resume
        Host->>Io: host:pause paused false
        Game->>Game: Restart the timer, and shift the question clock if answers are open
        Io--)Host: state
        Io--)Phone: state
    else Phase is lobby or podium
        Game-->>Io: Return without a change
        Io-->>Host: No new state
    end
```

### The host ends the quiz early

After the host confirms, the server jumps to the podium with the scores already banked. An open question is not graded. In the lobby, or when the podium is already up, `host:end` does nothing.

```mermaid
sequenceDiagram
    actor HostUser as 👤 Host
    participant Host as 🖥️ Host screen
    participant Io as 📡 Socket.IO
    participant Game as ⚙️ Game state
    participant Phone as 📱 Phone app

    HostUser->>Host: End game, then confirm
    Host->>+Io: host:end
    Io->>+Game: showPodium

    alt Phase is opening, intro, question, reveal, or leaderboard
        Game->>Game: Clear the timer and rank current scores
        Note over Game: An open question is not scored
        Game-->>-Io: podium view, up to 16 players
        Io--)Host: state
        Io-->>-Phone: state, with that player's place
    else Phase is lobby or podium
        Game-->>Io: Return without a change
        Io-->>Host: No new state
    end
```

### A question bank changes while the server is running

The setup tool writes a JSON file. The server notices, reloads, and either updates the lobby or leaves the running quiz on its snapshot. A question that does not pass `questionProblem` is skipped at read time.

```mermaid
sequenceDiagram
    actor Editor as 👤 Editor
    participant Setup as ⌨️ Setup tool
    participant Files as 📚 JSON files
    participant Game as ⚙️ Game state
    participant Host as 🖥️ Host screen

    Editor->>Setup: Change the title, a timing, or a bank
    Setup->>Setup: Accept only values inside the limits
    Setup->>+Files: Write a temp file, then rename it
    Files-->>-Setup: Saved
    Files--)Game: fs.watch
    Game->>+Files: Read config.json and the banks

    alt The game is in the lobby
        Game->>Game: Reload banks and skip questions that fail the checks
        Game--)Host: state with the new bank list
        Note over Game,Host: A broken question is skipped and printed in the terminal
    else A quiz is already running
        Game->>Game: Keep the snapshot taken at start
        Game--)Host: meta, only when the title changed
    end
```

Hand-edited files follow the same watch path. A file that is not JSON is reported and skipped. The other banks still load.

## Data

There is no database and there are no migrations. Content is two kinds of JSON file. The live game is one object in the Node process. Phones remember their own id in the tab.

### Stores

- **config.json**, at the repository root. The title and the two auto-advance timings. One document for the whole process.
- **quizzes/*.json.** One question bank per file. `lib/store.js` creates the directory if it is missing.
- **The `game` object in `server.js`.** Phase, timers, the quiz snapshot, the current dealt question, vote counts, and a `Map` of players. It is not written to disk. A restart starts a new lobby and new scores.
- **sessionStorage on each phone.** `popquiz.playerId` and `popquiz.name` (`client/src/player/storage.js`). Survives a reload of that tab. A new tab, or a server that no longer has the id, starts over.
- **localStorage on each browser.** `popquiz.muted` for the host speaker, and `popquiz.motion` for character animation. These are preferences, not game state.

### How the records relate

`CONFIG` and `BANK` are files. `GAME` and `PLAYER` exist only while `server.js` is running. `CHARACTER` is the fixed list in `lib/characters.js`. A running game holds a snapshot of one bank, not a live link, so a later write to that file does not change the questions already started.

```mermaid
erDiagram
    CONFIG ||--|| GAME : "sets title and timings"
    BANK ||--|{ QUESTION : contains
    GAME ||--o| BANK : "snapshots at start"
    GAME ||--o{ PLAYER : has
    CHARACTER ||--o{ PLAYER : "is picked by"

    CONFIG {
        string title
        int revealSeconds
        int leaderboardSeconds
    }

    BANK {
        string id PK
        string title
        string file
    }

    QUESTION {
        string type
        string question
        string answers
        string correct
        int time
        int tolerance
    }

    GAME {
        string phase
        string quizId
        int qIndex
        boolean paused
    }

    PLAYER {
        string id PK
        string name
        string character FK
        int score
        int streak
        boolean connected
    }

    CHARACTER {
        string id PK
        string name
    }
```

### config.json

The on-disk game settings, loaded by `loadConfig`. A missing file, or a file that is not JSON, becomes the defaults. A bad number becomes the default for that field. `saveConfig` writes the object back.

| Field | Shape | If missing or invalid |
| --- | --- | --- |
| `title` | String, trimmed, at most 40 characters | `Pop Quiz` |
| `revealSeconds` | Integer from 0 to 60 | 8 |
| `leaderboardSeconds` | Integer from 0 to 60 | 6 |

0 means that phase waits for the host. There is no id. The file is the whole record.

### Question bank

One file, `quizzes/<id>.json`. `readBanks` uses the filename, without `.json`, as `id`. Banks are listed in filename order.

| Field | Shape | Role |
| --- | --- | --- |
| `id` | Filename stem | How the host selects the bank. Not stored inside the JSON. |
| `title` | String | Shown in the picker and on the opening. Falls back to the id. |
| `questions` | Array of question objects | Empty, or not an array, means the bank has no questions and the host will not list it. |

`saveBank` writes `{ title, questions }`. `deleteBank` removes the file.

### Question

An element of `questions`. `questionProblem` drops it from play when the shape does not match the type. The server logs the reason.

| Field | Shape | Role |
| --- | --- | --- |
| `question` | Non-empty string | The prompt on the big screen. |
| `type` | `single`, `multiple`, `truefalse`, `text`, `number`, `order`, or `poll` | Omitted means `single`. Anything else is skipped. |
| `answers` | 2–4 strings for choice, poll, and order (order needs at least 3). For `text`, one or more accepted spellings | Not used for true or false. For `order`, the array is the correct order. |
| `correct` | Index for `single`. Array of indexes for `multiple`. Boolean for `truefalse`. Finite number for `number` | Unused for `text`, `order`, and `poll`. |
| `tolerance` | Finite number ≥ 0, optional | Number questions only. Omitted means 0. |
| `time` | Integer seconds from 5 to 120, optional | Omitted means the type's default, in the table above. |

### Game

The singleton in `server.js`. These are the fields the rest of the process branches on.

| Field | Shape | Role |
| --- | --- | --- |
| `phase` | `lobby`, `opening`, `intro`, `question`, `reveal`, `leaderboard`, or `podium` | What every screen is showing. |
| `title` | String | From config, included in `meta`. |
| `revealMs`, `leaderboardMs` | Milliseconds | Config seconds times 1000. Updated when the file changes. |
| `quizzes` | Array of `{ id, title, questions }` | Playable banks only. Refreshed in the lobby. |
| `quizId` | String or null | The bank selected in the lobby. |
| `quiz` | The bank object, or null | Snapshot taken at start. Null in the lobby. |
| `qIndex` | Integer | −1 before the first question, then the index in `quiz.questions`. |
| `round` | The object from `playable`, or null | Options as dealt, and what `isRight` compares against. |
| `questionStartedAt` | Milliseconds | Speed scoring, against the question's length. It moves forward by the length of a pause. |
| `phaseMs`, `phaseEndsAt`, `timer`, `onTimer` | Timer bookkeeping | `onTimer` is kept across a pause so resume can call it. |
| `paused`, `pausedAt`, `pausedRemaining` | Pause bookkeeping | Cleared by `enterPhase` and `clearTimer`. |
| `counts` | Array of integers | Votes per option at reveal. Empty for `order`. |
| `pollTop` | String | The tied-most poll option labels, joined, or empty. |
| `players` | `Map` of id to player | Join order is insertion order. |

### Player

A value in `game.players`. Created in the `player:join` handler.

| Field | Shape | Role |
| --- | --- | --- |
| `id` | UUID | The phone's `playerId`. Primary key of the map. |
| `name` | String, 1–16 characters after cleaning | Unique among connected players, case-insensitive. |
| `character` | Character id | Required to join. Changeable only in the lobby. |
| `score` | Integer | Running total. Reset when a quiz starts and when the game returns to the lobby. |
| `streak` | Integer | Consecutive correct answers. Polls do not change it. |
| `rank`, `prevRank` | Integer | 1-based after a reveal or the podium. `prevRank` is the rank going into the question. |
| `answer` | `{ choice, ms }` or null | The cleaned choice and how long it took. Cleared at each new question. Not sent to the host. |
| `result` | Object or null | `answered`, `correct`, `points`, `speedPoints`, `bonuses`, and sometimes `fastest` or `poll`. Sent to the host only during reveal, and to that phone during reveal and the scoreboard. |
| `socketId` | Socket.IO id | Where this player's `state` events go. |
| `connected` | Boolean | False on disconnect. The record stays until kick or the return to the lobby. |

### Character

A row of the `CHARACTERS` array in `lib/characters.js`. It is not stored per game except as the id on the player.

| Field | Shape | Role |
| --- | --- | --- |
| `id` | String | Stored on the player and used as the picture filename. |
| `name` | String | Shown when the server rejects a taken character, and on the phone's picker. |

Sixteen characters are defined. The exclusivity rule is in `characterProblem`, not in this list: one holder each, until there are more players than characters.

## Access and security

There is no login, password, or session cookie. Any browser that can open the port can connect. Emitting `host:hello` joins the `host` room and receives the host view, the join URL, and the QR code. Emitting `player:join` with a valid name and character creates a player. The README states the consequence for the tunnel: anyone with that address can open the host screen, so the address is for the people in the game.

The server still hides answers inside a normal round. `hostView` sends `answered: true/false` and withholds `correct` until `phase` is `reveal`. `playerView` sends options only while the phase is `question`, and sends the right answer only inside that player's reveal or scoreboard result. Points are computed in `reveal` from `isRight`. A phone cannot award itself points by saying it was correct. It can only submit a choice, once, during an open question that is not paused.

`player:character`, `player:answer`, `host:start`, `host:next`, `host:end`, `host:pause`, `host:selectQuiz`, and `host:kick` all check the socket's role or the phase before they change anything. Kick and the host events require the socket to be in the `host` room. The lobby is where the screen shows the remove control. The server itself will kick a player whenever a host socket asks, including during a question.

Config reaches the process as environment variables and as JSON files, not as a secret store. `PORT`, `HOST_IP`, and `PUBLIC_URL` are the variables `server.js` reads. `NO_COLOR` affects the setup tool. None of them are credentials. The Cloudflare quick tunnel is unauthenticated by design of that mode.

Player ids are random UUIDs (`node:crypto`). They are the only reclaim token. Someone who has the id can send `player:join` for that player while the process still has them.

## Build, deploy, and run

The server and the setup tool are JavaScript on Node, `"type": "module"`, with `engines.node` of 20 or newer (`package.json`). The screens are React 19 and Tailwind 4, bundled by Vite 8. Character animation is TypeScript, checked by `tsc` (`tsconfig.json`, `noEmit`) and compiled by Vite. The rest of the client is plain JavaScript. Runtime dependencies are Express 5, Socket.IO 4, the Socket.IO client, React, React DOM, GSAP, `qrcode`, and the Fredoka and Rye font packages.

There is no Dockerfile, compose file, or CI workflow in the repository. Running it means starting Node on the computer that will show the host screen.

| Command | What it does |
| --- | --- |
| `npm install` | Installs dependencies. |
| `npm start` | `vite build`, then `node server.js`. Host: `http://localhost:3000/host`. |
| `npm run dev` | `node --watch` on `server.js` and `lib/`, with `--dev`, so Vite serves the client and restarts the server when those files change. |
| `npm run setup` | The terminal editor. |
| `npm run share` | Builds, then `share.js`, which needs `cloudflared` on the path. |
| `npm test` | `node --test` on `client/src/anim/*.test.ts` and `client/src/host/*.test.js`. |
| `npm run typecheck` | `tsc` for the animation code and the playground. |

`PORT` changes the listen port. `HOST_IP` fixes the address encoded in the QR code. `PUBLIC_URL` is set by `share.js` and overrides that address.

Production serves `dist/` and exits if `dist/index.html` is missing. Dev does not use `dist/`. The watch on `server.js` and `lib/` is the Node `--watch-path` in the `dev` script. Client edits are Vite's job. Quiz and config edits are the `fs.watch` inside `server.js`, in both modes.

## Decisions and tradeoffs

The README and the code comments state these directly.

- **One process on the host computer, phones on the same Wi-Fi.** The README's goal is a game that does not leave the network. There is no account and no shared database. A tunnel is the explicit exception, and the README warns that the address is enough to open the host screen.
- **The running quiz is a snapshot.** `server.js` copies the bank onto `game.quiz` at start so edits to the files cannot change a game that has already begun. The lobby reloads banks; a game in progress does not.
- **JSON writes are atomic.** `lib/store.js` writes a temp file and renames it so the server's watcher never reads a half-written file.
- **Sound comes from the big screen only.** `sounds.js` and the README say the room should hear one speaker. Phones vibrate on a tap (`PlayerApp`) and do not play the cues.
- **The correct answer stays off the host view until the reveal.** `hostView` sends a boolean for "has answered" so the big screen cannot give the choice away. The comment in `server.js` says that.
- **Paused time does not count toward speed.** `resume` moves `questionStartedAt` forward. The README says paused time does not count against anyone's speed.
- **A new server build reloads open pages.** `BOOT_ID` changes every process start, and `checkBoot` reloads the page when it sees a new one, so a restart does not leave an old client talking to a new server.
- **Reduced motion is a real setting.** `settings.ts` follows `prefers-reduced-motion` unless the viewer turns animations off. `transitions.js` skips slide transitions in that case. The particle layer draws nothing unless motion is full.
- **The playground is not in the production build.** `vite.config.js` builds only the player and host pages. `server.js` mounts `/playground` only with `--dev`. The README says it is not part of `npm start`.

## Limits and risks

- **The live game is memory.** Scores, who has joined, and the dealt question order disappear when the process stops. A phone can reclaim a score only while that process still has the player id.
- **One game at a time.** There is a single `game` object. A second host socket joins the same room and sees the same quiz. There is no per-room split.
- **No authentication.** Anything that can reach the port can become a player or a host. On a tunnel, that is anyone with the URL.
- **Names are at most 16 characters, titles at most 40.** Connected names must be unique, case-insensitively. Character ids must be in the list of 16, and they are exclusive until all 16 are taken.
- **The podium payload is 16 players.** `PODIUM_SIZE` slices the ranking. The scoreboard between questions is the top five.
- **Question shape is strict.** Options are 2–4 (3–4 for order). Time is 5–120 seconds or the type default. Auto-advance is 0–60 seconds or the default (8 for the reveal, 6 for the scoreboard). A bad question is skipped, not repaired. A bad config number is replaced by the default.
- **Order is shuffled in the server process.** Two runs of the same bank do not deal `order` questions the same way. The file still stores the correct order.
- **Opening and intro lengths are fixed** at 5500 ms and 3000 ms. They are not in `config.json`. The host can skip them with Next.
- **The join address is chosen at startup.** A wrong interface needs `HOST_IP` and a new process. The README also notes guest networks and the macOS firewall as reasons a phone may not connect.
- **The quick tunnel is best-effort.** `share.js` waits 30 seconds for an address, prints a hint when Cloudflare returns status 429, and stops the game if the tunnel process exits. The hostname changes every run.
- **File watching is `fs.watch`.** The reload is debounced by 150 ms. A missed watch event would leave the lobby on the previous banks until the next change or a host reconnect, which calls `refreshQuizzes` in the lobby.
- **Particles are capped** at 110 on a coarse pointer and 240 otherwise, and at 0 when animations are reduced or off, so a finale cannot spawn without limit.
- **`fs.watch` and the in-memory game assume one server.** Two processes would each have their own players and would both try to listen, and the second would exit with the port-in-use message.

## Sources

- `README.md`
- `package.json`
- `tsconfig.json`
- `vite.config.js`
- `config.json`
- `server.js`
- `setup.js`
- `share.js`
- `lib/store.js`
- `lib/questions.js`
- `lib/characters.js`
- `client/index.html`
- `client/host.html`
- `client/playground.html`
- `client/src/host/main.jsx`
- `client/src/host/HostApp.jsx`
- `client/src/host/Lobby.jsx`
- `client/src/host/Opening.jsx`
- `client/src/host/Round.jsx`
- `client/src/host/Results.jsx`
- `client/src/host/headline.js`
- `client/src/host/transitions.js`
- `client/src/host/sounds.js`
- `client/src/player/main.jsx`
- `client/src/player/PlayerApp.jsx`
- `client/src/player/AnswerScreen.jsx`
- `client/src/player/CharacterGrid.jsx`
- `client/src/player/LobbyScreen.jsx`
- `client/src/player/messages.js`
- `client/src/player/storage.js`
- `client/src/shared/socket.js`
- `client/src/shared/hooks.js`
- `client/src/anim/index.ts`
- `client/src/anim/types.ts`
- `client/src/anim/cues.ts`
- `client/src/anim/director.ts`
- `client/src/anim/priority.ts`
- `client/src/anim/settings.ts`
- `client/src/anim/fx/layer.ts`
- `client/src/playground/main.tsx`
