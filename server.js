import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import QRCode from 'qrcode';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { ROOT, QUIZ_DIR, loadConfig, readBanks } from './lib/store.js';
import { cleanAnswer, isRight, joinWords, playable } from './lib/questions.js';
import { CHARACTERS, characterById } from './lib/characters.js';

const PORT = Number(process.env.PORT) || 3000;
const DEV = process.argv.includes('--dev'); // npm run dev: serve the client through Vite with live reload
const DIST = path.join(ROOT, 'dist');
const BOOT_ID = randomUUID(); // pages reload when this changes, so nobody keeps running an old version
const OPENING_MS = 5500; // the title screen before the first question
const INTRO_MS = 3000; // question is shown alone before answers open
const MAX_NAME_LENGTH = 16;
const LEADERBOARD_SIZE = 5;
const PODIUM_SIZE = 16; // the final results show everyone in a room of up to 16 (one per character)

// ---------- Network ----------

// Pick the address phones on the same Wi-Fi can reach. Override with HOST_IP if it guesses wrong.
function lanAddress() {
  if (process.env.HOST_IP) return process.env.HOST_IP;
  const candidates = [];
  for (const [iface, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family === 'IPv4' && !a.internal) candidates.push({ iface, address: a.address });
    }
  }
  const isPrivate = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
  const score = (c) => (isPrivate(c.address) ? 2 : 0) + (/^(en|eth|wlan|wl)/.test(c.iface) ? 1 : 0);
  candidates.sort((a, b) => score(b) - score(a));
  return candidates[0]?.address ?? 'localhost';
}

// PUBLIC_URL is set by `npm run share`, which puts the game on the internet through a tunnel
const JOIN_URL = process.env.PUBLIC_URL || `http://${lanAddress()}:${PORT}`;
const QR_SVG = await QRCode.toString(JOIN_URL, {
  type: 'svg',
  margin: 0,
  color: { dark: '#3B1E1C', light: '#FFFAF2' },
});

// ---------- Content ----------

// Banks with no playable questions are left out of the host's picker.
function loadQuizzes() {
  const { banks, problems } = readBanks();
  for (const problem of problems) console.warn(problem);
  return banks.filter((bank) => bank.questions.length > 0);
}

// ---------- Game state ----------

const game = {
  phase: 'lobby', // lobby → opening → intro → question → reveal → leaderboard → intro … → podium
  title: '',
  revealMs: 0,
  leaderboardMs: 0,
  quizzes: [],
  quizId: null,
  quiz: null, // snapshot taken at start so edits to quiz files can't change a running game
  qIndex: -1,
  round: null, // the current question as played (see lib/questions.js)
  questionStartedAt: 0,
  phaseMs: 0, // full length of the current phase's timer, for progress displays
  phaseEndsAt: 0,
  timer: null,
  onTimer: null, // what the timer does when it runs out; kept while paused
  paused: false,
  pausedAt: 0,
  pausedRemaining: 0,
  counts: [],
  pollTop: '', // the most picked option(s) when the question is a poll
  players: new Map(),
};

// The title and auto-advance timings from config.json. New timings apply from the next answer
// or scoreboard.
function applyConfig({ title, revealSeconds, leaderboardSeconds }) {
  game.title = title;
  game.revealMs = revealSeconds * 1000;
  game.leaderboardMs = leaderboardSeconds * 1000;
}

applyConfig(loadConfig());
refreshQuizzes();

const IN_ROUND = ['intro', 'question', 'reveal', 'leaderboard']; // a question is on screen
const PAUSABLE = ['opening', ...IN_ROUND];

const isLastQuestion = () => game.quiz && game.qIndex === game.quiz.questions.length - 1;
const ranked = () =>
  [...game.players.values()].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
// Number everyone by score into `key`: 'rank', or 'prevRank' before a question is scored.
const assignRanks = (key) => ranked().forEach((p, i) => (p[key] = i + 1));
const connectedPlayers = () => [...game.players.values()].filter((p) => p.connected);
// A player's standing at the start of a quiz.
const freshStats = () => ({ score: 0, streak: 0, rank: 0, prevRank: 0, answer: null, result: null });

// Why `player` (or a newcomer) can't be character `id`, or null when they can. Each character
// belongs to one player, until there are more players than characters and they have to share.
function characterProblem(id, player = null) {
  const character = characterById(id);
  if (!character) return 'Pick a character.';
  const others = [...game.players.values()].filter((p) => p !== player);
  const holder = others.find((p) => p.character === id);
  const anyFree = CHARACTERS.some((c) => !others.some((p) => p.character === c.id));
  return holder && anyFree ? `${holder.name} is already ${character.name}. Pick another one.` : null;
}

function everyoneAnswered() {
  const active = connectedPlayers();
  return active.length > 0 && active.every((p) => p.answer);
}

// After someone answers, leaves or is removed: reveal once everyone still here has answered.
function revealOrBroadcast() {
  if (game.phase === 'question' && everyoneAnswered()) reveal();
  else broadcast();
}

function schedule(ms, fn) {
  clearTimeout(game.timer);
  game.onTimer = fn;
  game.phaseEndsAt = Date.now() + ms;
  game.timer = setTimeout(fn, ms);
}

function clearTimer() {
  clearTimeout(game.timer);
  Object.assign(game, { timer: null, onTimer: null, phaseMs: 0, phaseEndsAt: 0, paused: false });
}

// Every phase change goes through here, which also ends any pause. After `ms` the game moves on by
// itself, as if the host pressed Next; 0 waits for the host.
function enterPhase(phase, ms) {
  game.phase = phase;
  if (ms > 0) {
    Object.assign(game, { paused: false, phaseMs: ms });
    schedule(ms, () => advance(phase));
  } else {
    clearTimer();
  }
  broadcast();
}

function pause() {
  if (game.paused || !PAUSABLE.includes(game.phase)) return;
  game.pausedRemaining = remainingMs(); // read before `paused` is set, after which it returns this value
  game.paused = true;
  game.pausedAt = Date.now();
  clearTimeout(game.timer);
  game.timer = null;
  broadcast();
}

function resume() {
  if (!game.paused) return;
  game.paused = false;
  // Paused time doesn't count against anyone's answer speed.
  if (game.phase === 'question') game.questionStartedAt += Date.now() - game.pausedAt;
  if (game.onTimer) schedule(game.pausedRemaining, game.onTimer);
  broadcast();
}

function resetScores() {
  for (const p of game.players.values()) Object.assign(p, freshStats());
}

function startQuiz(quizId) {
  const quiz = game.quizzes.find((q) => q.id === quizId);
  if (game.phase !== 'lobby' || !quiz || connectedPlayers().length === 0) return;
  game.quizId = quiz.id;
  game.quiz = quiz;
  game.qIndex = -1;
  resetScores();
  enterPhase('opening', OPENING_MS);
}

function nextQuestion() {
  game.qIndex++;
  game.round = playable(game.quiz.questions[game.qIndex]);
  for (const p of game.players.values()) {
    p.answer = null;
    p.result = null;
  }
  enterPhase('intro', INTRO_MS);
}

function openAnswers() {
  game.questionStartedAt = Date.now();
  enterPhase('question', game.round.seconds * 1000);
}

function submitAnswer(player, choice) {
  if (game.phase !== 'question' || game.paused || player.answer) return false;
  const answer = cleanAnswer(game.round, choice);
  if (answer == null) return false;
  player.answer = { choice: answer, ms: Date.now() - game.questionStartedAt };
  revealOrBroadcast();
  return true;
}

// Faster correct answers earn more: 1000 points instantly, down to 500 at the buzzer.
// Each consecutive correct answer after the first adds 100, capped at +500. Polls score nothing.
function reveal() {
  if (game.phase !== 'question') return;
  const q = game.round;
  const isPoll = q.type === 'poll';
  const durationMs = q.seconds * 1000;
  assignRanks('prevRank');
  // Votes per option, for the chart. "Put in order" and typed answers don't have one.
  game.counts = q.type === 'order' ? [] : q.options.map(() => 0);
  for (const p of game.players.values()) {
    if (p.answer && game.counts.length) for (const i of [p.answer.choice].flat()) game.counts[i]++;
    if (isPoll) {
      p.result = { answered: Boolean(p.answer), correct: false, points: 0, poll: true };
      continue;
    }
    if (!p.answer) {
      p.streak = 0;
      p.result = { answered: false, correct: false, points: 0 };
      continue;
    }
    const correct = isRight(q, p.answer.choice);
    let speedPoints = 0;
    const bonuses = []; // points on top of speed, each called out on the phone: { type, points }
    if (correct) {
      p.streak++;
      speedPoints = Math.round(1000 * (1 - Math.min(p.answer.ms / durationMs, 1) / 2));
      if (p.streak >= 2) bonuses.push({ type: 'streak', points: Math.min((p.streak - 1) * 100, 500) });
    } else {
      p.streak = 0;
    }
    const points = speedPoints + bonuses.reduce((sum, b) => sum + b.points, 0);
    p.score += points;
    p.result = { answered: true, correct, points, speedPoints, bonuses };
  }
  // The quickest right answer gets a lightning celebration on the screens. Ties share it. Cosmetic only.
  const right = [...game.players.values()].filter((p) => p.result.correct);
  const quickest = Math.max(...right.map((p) => p.result.speedPoints));
  if (game.players.size > 1) for (const p of right) p.result.fastest = p.result.speedPoints === quickest;
  const most = Math.max(...game.counts);
  game.pollTop = isPoll && most > 0 ? joinWords(q.options.filter((_, i) => game.counts[i] === most)) : '';
  assignRanks('rank');
  enterPhase('reveal', game.revealMs);
}

function showPodium() {
  assignRanks('rank');
  enterPhase('podium', 0);
}

function refreshQuizzes() {
  game.quizzes = loadQuizzes();
  if (!game.quizzes.some((q) => q.id === game.quizId)) game.quizId = game.quizzes[0]?.id ?? null;
}

function backToLobby() {
  for (const [id, p] of game.players) if (!p.connected) game.players.delete(id);
  resetScores();
  game.quiz = null;
  game.round = null;
  game.qIndex = -1;
  refreshQuizzes();
  enterPhase('lobby', 0);
}

// What Next does in each phase; timers call this too when a phase runs out.
function advance(from) {
  if (from !== game.phase) return; // ignore double presses that arrive after the phase already moved on
  switch (game.phase) {
    case 'opening': nextQuestion(); break;
    case 'intro': openAnswers(); break;
    case 'question': reveal(); break;
    case 'reveal': isLastQuestion() ? showPodium() : enterPhase('leaderboard', game.leaderboardMs); break;
    case 'leaderboard': nextQuestion(); break;
    case 'podium': backToLobby(); break;
  }
}

// ---------- Views ----------

function remainingMs() {
  if (game.paused) return game.pausedRemaining;
  return game.phaseEndsAt ? Math.max(0, game.phaseEndsAt - Date.now()) : 0;
}

function questionView(q, { withCorrect }) {
  return {
    index: game.qIndex,
    total: game.quiz.questions.length,
    type: q.type,
    text: q.text,
    options: q.options,
    correct: withCorrect ? q.correct : null,
    answerText: withCorrect ? q.answerText : null,
    alsoAccepted: withCorrect ? (q.alsoAccepted ?? []) : null,
    pollTop: withCorrect ? game.pollTop : null,
  };
}

const metaView = () => ({ title: game.title, bootId: BOOT_ID });

// What both screens get: the phase, its timer, and the quiz being played (for the opening).
function commonView() {
  return {
    phase: game.phase,
    quiz: game.quiz ? { title: game.quiz.title, count: game.quiz.questions.length } : null,
    remainingMs: remainingMs(),
    durationMs: game.phaseMs,
    timed: game.phaseEndsAt > 0, // false when the phase waits for the host
    paused: game.paused,
    isLast: Boolean(isLastQuestion()),
  };
}

// The part of a player every list shows.
const card = ({ id, name, character, score }) => ({ id, name, character, score });

function hostView(order = ranked()) {
  const active = connectedPlayers();
  return {
    ...commonView(),
    quizzes: game.quizzes.map(({ id, title, questions }) => ({ id, title, count: questions.length })),
    quizId: game.quizId,
    // Lobby keeps join order; during a game players are listed by rank.
    players: (game.phase === 'lobby' ? [...game.players.values()] : order).map((p) => ({
      ...card(p),
      connected: p.connected,
      streak: p.streak, // right answers in a row, for the characters' streak celebrations
      answered: Boolean(p.answer), // never which answer, so the big screen can't give it away
      result: game.phase === 'reveal' ? p.result : null,
    })),
    question: IN_ROUND.includes(game.phase) ? questionView(game.round, { withCorrect: game.phase === 'reveal' }) : null,
    answeredCount: active.filter((p) => p.answer).length,
    activeCount: active.length,
    counts: game.phase === 'reveal' ? game.counts : null,
    leaderboard:
      game.phase === 'leaderboard'
        ? order
          .slice(0, LEADERBOARD_SIZE)
          .map((p) => ({ ...card(p), rank: p.rank, prevRank: p.prevRank, gained: p.result?.points ?? 0 }))
        : null,
    podium: game.phase === 'podium' ? order.slice(0, PODIUM_SIZE).map((p) => ({ ...card(p), rank: p.rank })) : null,
  };
}

function playerView(p, order) {
  const q = game.round;
  const showResult = game.phase === 'reveal' || game.phase === 'leaderboard';
  const ahead = p.rank > 1 ? order[p.rank - 2] : null;
  return {
    ...commonView(),
    me: { ...card(p), rank: p.rank, streak: p.streak },
    question: IN_ROUND.includes(game.phase)
      ? {
        index: game.qIndex,
        total: game.quiz.questions.length,
        type: q.type,
        options: game.phase === 'question' ? q.options : null,
      }
      : null,
    answer: p.answer ? p.answer.choice : null,
    result:
      showResult && p.result
        ? {
          ...p.result,
          correctAnswer: q.answerText,
          pollTop: game.pollTop,
          ahead: ahead ? { name: ahead.name, gap: ahead.score - p.score } : null,
        }
        : null,
  };
}

// Who has which character, for phones picking one (including phones that haven't joined yet).
const takenView = () => [...game.players.values()].map((p) => ({ character: p.character, player: p.name }));
let lastTaken = '';

function broadcast() {
  // Sent to every socket, so only when it changed; new sockets get it when they connect.
  const taken = takenView();
  const takenJson = JSON.stringify(taken);
  if (takenJson !== lastTaken) {
    lastTaken = takenJson;
    io.emit('characters', taken);
  }
  const order = ranked();
  io.to('host').emit('state', hostView(order));
  for (const p of game.players.values()) {
    if (p.connected) io.to(p.socketId).emit('state', playerView(p, order));
  }
}

// ---------- Server ----------

const app = express();
const server = createServer(app);
const io = new Server(server);

if (DEV) {
  const { createServer: createVite } = await import('vite');
  const vite = await createVite({
    configFile: path.join(ROOT, 'vite.config.js'),
    server: { middlewareMode: true, ws: { server } }, // live-reload socket shares this port
    appType: 'mpa',
  });
  app.get('/host', (req, _res, next) => {
    req.url = '/host.html';
    next();
  });
  // The character animation playground: development only, never built into dist/
  app.get('/playground', (req, _res, next) => {
    req.url = '/playground.html';
    next();
  });
  app.use(vite.middlewares);
} else {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    console.error('The app has not been built yet. Run: npm start (it builds first) or npm run dev');
    process.exit(1);
  }
  app.get('/host', (_req, res) => res.sendFile(path.join(DIST, 'host.html')));
  app.use(express.static(DIST));
}

const cleanName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);

io.on('connection', (socket) => {
  // Host controls do nothing from a socket that hasn't opened the host screen.
  const onHost = (event, fn) =>
    socket.on(event, (...args) => {
      if (socket.rooms.has('host')) fn(...args);
    });

  socket.emit('meta', metaView());
  socket.emit('characters', takenView());

  socket.on('host:hello', () => {
    socket.join('host');
    if (game.phase === 'lobby') refreshQuizzes();
    socket.emit('setup', { joinUrl: JOIN_URL, qrSvg: QR_SVG });
    socket.emit('state', hostView());
  });

  onHost('host:selectQuiz', ({ quizId } = {}) => {
    if (game.phase !== 'lobby' || !game.quizzes.some((q) => q.id === quizId)) return;
    game.quizId = quizId;
    broadcast();
  });

  onHost('host:start', ({ quizId } = {}) => startQuiz(quizId));

  onHost('host:next', ({ from } = {}) => advance(from));

  // Ends the quiz early: straight to the final results with the scores so far. A question that's
  // still open doesn't count.
  onHost('host:end', () => {
    if (PAUSABLE.includes(game.phase)) showPodium();
  });

  onHost('host:pause', ({ paused } = {}) => (paused ? pause() : resume()));

  onHost('host:kick', ({ id } = {}) => {
    const player = game.players.get(id);
    if (!player) return;
    game.players.delete(id);
    if (player.connected) io.to(player.socketId).emit('kicked');
    revealOrBroadcast();
  });

  // A new player sends a name and a character; a returning one just their id.
  socket.on('player:join', (payload, ack) => {
    if (typeof ack !== 'function') return;
    const { name, playerId, character } = payload ?? {};
    let player = playerId ? game.players.get(playerId) : null;

    if (!player) {
      if (!name) return ack({ ok: false, error: 'expired' });
      const clean = cleanName(name);
      if (!clean) return ack({ ok: false, error: 'Enter a name to join.', field: 'name' });
      const sameName = [...game.players.values()].find((p) => p.name.toLowerCase() === clean.toLowerCase());
      if (sameName?.connected) {
        return ack({ ok: false, error: `Someone is already playing as ${sameName.name}. Pick another name.`, field: 'name' });
      }
      const problem = characterProblem(character, sameName);
      if (problem) return ack({ ok: false, error: problem, field: 'character' });
      // A disconnected player with this name is most likely the same person on a fresh tab: give their score back.
      player = sameName ?? { id: randomUUID(), name: clean, ...freshStats() };
      player.character = character;
      game.players.set(player.id, player);
    }

    player.socketId = socket.id;
    player.connected = true;
    socket.data.playerId = player.id;
    ack({ ok: true, playerId: player.id });
    broadcast();
  });

  // Players can swap characters until the game starts.
  socket.on('player:character', ({ character } = {}, ack) => {
    const player = game.players.get(socket.data.playerId);
    if (!player || typeof ack !== 'function') return;
    if (game.phase !== 'lobby') return ack({ ok: false, error: 'The game has started, so characters are locked in.' });
    const problem = characterProblem(character, player);
    if (problem) return ack({ ok: false, error: problem });
    player.character = character;
    ack({ ok: true });
    broadcast();
  });

  socket.on('player:answer', ({ choice } = {}, ack) => {
    const player = game.players.get(socket.data.playerId);
    const ok = player ? submitAnswer(player, choice) : false;
    if (typeof ack === 'function') ack({ ok });
  });

  socket.on('disconnect', () => {
    const player = game.players.get(socket.data.playerId);
    if (!player || player.socketId !== socket.id) return;
    player.connected = false;
    revealOrBroadcast();
  });
});

// Pick up edits from `npm run setup` (or a text editor) while the server is running.
// A running game keeps its quiz snapshot; bank changes apply in the lobby.
let reloadTimer = null;
function scheduleReload() {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    const config = loadConfig();
    const retitled = config.title !== game.title;
    applyConfig(config);
    if (retitled) io.emit('meta', metaView());
    if (game.phase === 'lobby') {
      refreshQuizzes();
      broadcast();
    }
  }, 150);
}
fs.watch(QUIZ_DIR, scheduleReload);
fs.watch(ROOT, (_event, file) => {
  if (file === 'config.json') scheduleReload();
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Start on another port with: PORT=3001 npm start`);
    process.exit(1);
  }
  throw err;
});

// No host argument: listen on every interface, IPv4 and IPv6, so both phones and "localhost" work.
server.listen(PORT, () => {
  console.log(`\n  ${game.title} is running\n`);
  console.log(`  Host screen:  http://localhost:${PORT}/host`);
  const reach = process.env.PUBLIC_URL ? 'any network, through the tunnel' : 'same Wi-Fi';
  console.log(`  Players join: ${JOIN_URL}  (${reach}, or scan the QR code on the host screen)\n`);
  console.log(`  Edit the title and questions: npm run setup\n`);
  if (game.quizzes.length === 0) console.warn('  No question banks yet. Create one with: npm run setup\n');
});
