// Reading and writing the game's content: data/config.json and data/quizzes/*.json.
// Shared by the server and the setup tool so both agree on the file format.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { questionProblem } from './questions.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const QUIZ_DIR = path.join(DATA_DIR, 'quizzes');
export const CONFIG_PATH = path.join(DATA_DIR, 'config.json');
export const DEFAULT_TITLE = 'Pop Quiz';
export const MAX_TITLE_LENGTH = 40;
// How long the answer and the scoreboard stay up before the game moves on by itself. 0 waits for the host.
export const DEFAULT_REVEAL_SECONDS = 8;
export const DEFAULT_LEADERBOARD_SECONDS = 6;
export const MAX_AUTO_SECONDS = 60;

const autoSeconds = (value, fallback) =>
  Number.isInteger(value) && value >= 0 && value <= MAX_AUTO_SECONDS ? value : fallback;

// Write to a temp file and rename, so the server's file watcher never reads a half-written file.
function writeJson(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

export function loadConfig() {
  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn(`Ignoring config.json: ${err.message}`);
  }
  return {
    title: String(data.title || DEFAULT_TITLE).trim().slice(0, MAX_TITLE_LENGTH) || DEFAULT_TITLE,
    revealSeconds: autoSeconds(data.revealSeconds, DEFAULT_REVEAL_SECONDS),
    leaderboardSeconds: autoSeconds(data.leaderboardSeconds, DEFAULT_LEADERBOARD_SECONDS),
  };
}

export function saveConfig(config) {
  writeJson(CONFIG_PATH, config);
}

// Every quizzes/*.json file as { id, title, questions }. Problems are reported, not thrown,
// so one broken file or question doesn't take down the rest.
export function readBanks() {
  fs.mkdirSync(QUIZ_DIR, { recursive: true });
  const banks = [];
  const problems = [];
  for (const file of fs.readdirSync(QUIZ_DIR).filter((f) => f.endsWith('.json')).sort()) {
    const id = file.slice(0, -'.json'.length);
    try {
      const data = JSON.parse(fs.readFileSync(path.join(QUIZ_DIR, file), 'utf8'));
      const questions = [];
      (Array.isArray(data.questions) ? data.questions : []).forEach((q, i) => {
        const problem = questionProblem(q);
        if (problem) problems.push(`data/quizzes/${file}: question ${i + 1} skipped: it ${problem}`);
        else questions.push(q);
      });
      banks.push({ id, title: String(data.title || id), questions });
    } catch (err) {
      problems.push(`data/quizzes/${file}: ${err.message}`);
    }
  }
  return { banks, problems };
}

export function saveBank({ id, title, questions }) {
  writeJson(path.join(QUIZ_DIR, `${id}.json`), { title, questions });
}

export function deleteBank({ id }) {
  fs.rmSync(path.join(QUIZ_DIR, `${id}.json`), { force: true });
}

// A file id for a new bank that doesn't collide with an existing one.
export function newBankId(title) {
  const base =
    title
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'quiz';
  let id = base;
  for (let n = 2; fs.existsSync(path.join(QUIZ_DIR, `${id}.json`)); n++) id = `${base}-${n}`;
  return id;
}
