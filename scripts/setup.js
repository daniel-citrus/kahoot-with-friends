// Terminal editor for the game title and question banks. Run with: npm run setup
import readline from 'node:readline';
import { MAX_AUTO_SECONDS, MAX_TITLE_LENGTH, deleteBank, loadConfig, newBankId, readBanks, saveBank, saveConfig } from '../lib/store.js';
import { MAX_OPTIONS, MAX_SECONDS, MIN_SECONDS, TYPES, answerText, parseNumber, secondsFor, typeOf } from '../lib/questions.js';

const LETTERS = ['A', 'B', 'C', 'D'];
const TYPE_KEYS = Object.keys(TYPES);
// Types whose "answers" are options on screen, so switching between them keeps the answers.
const OPTION_TYPES = ['single', 'multiple', 'order', 'poll'];

// ---------- Terminal helpers ----------

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : String(text));
const bold = paint('1');
const dim = paint('2');
const red = paint('31');
const green = paint('32');
const yellow = paint('33');

const say = (text = '') => console.log(text ? `  ${text}` : '');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const truncate = (text, n) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);
const isIndex = (input, count) => /^\d+$/.test(input) && Number(input) >= 1 && Number(input) <= count;
const range = (count) => (count === 1 ? '1' : `1-${count}`);

// Lines are queued as they arrive so piped input (e.g. a script) works as well as typing.
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
const pending = [];
let waiting = null;
let inputClosed = false;

rl.on('line', (line) => {
  if (waiting) {
    const resolve = waiting;
    waiting = null;
    if (!process.stdin.isTTY) console.log(line);
    resolve(line);
  } else {
    pending.push(line);
  }
});
rl.on('close', () => {
  inputClosed = true;
  if (waiting) quit();
});
rl.on('SIGINT', quit);

function quit() {
  console.log();
  process.exit(0);
}

function ask(prompt) {
  rl.setPrompt(prompt);
  rl.prompt();
  if (pending.length) {
    const line = pending.shift();
    if (!process.stdin.isTTY) console.log(line);
    return Promise.resolve(line.trim());
  }
  if (inputClosed) quit();
  return new Promise((resolve) => {
    waiting = (line) => resolve(line.trim());
  });
}

async function confirm(question) {
  return /^y(es)?$/i.test(await ask(`  ${question} ${dim('(y/N)')} `));
}

function menu(options) {
  say();
  for (const [key, label] of options) say(`${bold(key.padEnd(5))} ${label}`);
}

// ---------- Screens ----------

async function mainMenu() {
  while (true) {
    const config = loadConfig();
    const { title } = config;
    const { banks, problems } = readBanks();

    say();
    say(bold(`${title} setup`));
    say(dim('Changes save as you go. If the server is running, the host screen updates on its own.'));
    say();
    say(`Game title: ${yellow(title)}`);
    say(`After each question: ${yellow(describeAuto('answer', config.revealSeconds))}, then ${yellow(describeAuto('scoreboard', config.leaderboardSeconds))}`);
    say();
    say('Question banks:');
    if (banks.length === 0) say(dim('  None yet. Create one with n.'));
    banks.forEach((bank, i) => {
      const count = bank.questions.length ? plural(bank.questions.length, 'question') : yellow('empty, hidden from the host');
      say(`  ${String(i + 1).padStart(2)}  ${truncate(bank.title, 34).padEnd(34)}  ${dim(count)}`);
    });
    for (const problem of problems) say(red(`  ! ${problem}`));

    menu([
      ['t', 'Change the game title'],
      ['a', 'Change how long the answer and scoreboard stay up'],
      ['n', 'New question bank'],
      ...(banks.length ? [[range(banks.length), 'Open a question bank']] : []),
      ['q', 'Quit'],
    ]);

    const choice = (await ask('\n  > ')).toLowerCase();
    if (choice === 't') await changeTitle(title);
    else if (choice === 'a') await changeTiming(config);
    else if (choice === 'n') await newBank();
    else if (choice === 'q') return;
    else if (isIndex(choice, banks.length)) await bankMenu(banks[Number(choice) - 1]);
    else if (choice) say(red('Type one of the options above.'));
  }
}

async function askTitle(label, current) {
  while (true) {
    const input = await ask(`  ${label}${current ? dim(` [${current}]`) : ''}: `);
    if (!input) return current ?? null;
    if (input.length <= MAX_TITLE_LENGTH) return input;
    say(red(`That's ${input.length} characters. Keep it to ${MAX_TITLE_LENGTH} or fewer.`));
  }
}

async function changeTitle(current) {
  const title = await askTitle('New game title', current);
  if (title === current) return say(dim('Title unchanged.'));
  saveConfig({ ...loadConfig(), title });
  say(green(`Game title set to "${title}".`));
}

const describeAuto = (what, seconds) => (seconds ? `${what} for ${seconds} s` : `${what} until you move on`);

async function changeTiming(config) {
  say();
  say(dim('The game moves on by itself after these. 0 waits for you to press Next on the host screen.'));
  const revealSeconds = await askWholeNumber('Seconds to show the answer after each question', config.revealSeconds, 0, MAX_AUTO_SECONDS);
  const leaderboardSeconds = await askWholeNumber('Seconds to show the scoreboard', config.leaderboardSeconds, 0, MAX_AUTO_SECONDS);
  saveConfig({ ...loadConfig(), revealSeconds, leaderboardSeconds });
  say(green(`Saved: ${describeAuto('answer', revealSeconds)}, then ${describeAuto('scoreboard', leaderboardSeconds)}.`));
}

async function newBank() {
  const title = await askTitle('Name of the new bank (blank to cancel)');
  if (!title) return;
  const bank = { id: newBankId(title), title, questions: [] };
  saveBank(bank);
  say(green(`Created "${title}" in data/quizzes/${bank.id}.json. Add its first question.`));
  await addQuestions(bank);
  await bankMenu(bank);
}

async function bankMenu(bank) {
  while (true) {
    const count = bank.questions.length;
    say();
    say(`${bold(bank.title)}  ${dim(plural(count, 'question'))}`);
    if (count === 0) say(dim("No questions yet. This bank won't show on the host screen until it has one."));
    bank.questions.forEach((q, i) => {
      say(`  ${String(i + 1).padStart(2)}  ${truncate(q.question, 44).padEnd(44)}  ${dim(truncate(summary(q), 34))}`);
    });

    menu([
      ['a', 'Add questions'],
      ...(count ? [[range(count), 'Open a question to edit, move or delete it']] : []),
      ['r', 'Rename this bank'],
      ['d', 'Delete this bank'],
      ['b', 'Back'],
    ]);

    const choice = (await ask('\n  > ')).toLowerCase();
    if (choice === 'a') await addQuestions(bank);
    else if (choice === 'r') {
      const title = await askTitle('New name', bank.title);
      if (title !== bank.title) {
        bank.title = title;
        saveBank(bank);
        say(green(`Renamed to "${title}".`));
      }
    } else if (choice === 'd') {
      if (await confirm(`Delete "${bank.title}" and its ${plural(count, 'question')}?`)) {
        deleteBank(bank);
        say(green(`Deleted "${bank.title}".`));
        return;
      }
    } else if (choice === 'b' || choice === 'q') return;
    else if (isIndex(choice, count)) await questionMenu(bank, Number(choice) - 1);
    else if (choice) say(red('Type one of the options above.'));
  }
}

async function addQuestions(bank) {
  while (true) {
    const q = await promptQuestion();
    if (!q) return;
    bank.questions.push(q);
    saveBank(bank);
    say(green(`Saved as question ${bank.questions.length}.`));
    if (!(await confirm('Add another?'))) return;
  }
}

function summary(q) {
  const type = typeOf(q);
  return type === 'poll' ? 'Poll' : `${TYPES[type].label}: ${answerText(q)}`;
}

function showQuestion(q, index, total) {
  const type = typeOf(q);
  const mark = (line, right) => say(right ? `${green('✓')} ${green(line)}` : `  ${line}`);
  say();
  say(dim(`Question ${index + 1} of ${total}: ${TYPES[type].label.toLowerCase()}`));
  say(bold(q.question));
  if (type === 'single') q.answers.forEach((a, i) => mark(`${LETTERS[i]}  ${a}`, i === q.correct));
  if (type === 'multiple') q.answers.forEach((a, i) => mark(`${LETTERS[i]}  ${a}`, q.correct.includes(i)));
  if (type === 'poll') q.answers.forEach((a, i) => mark(`${LETTERS[i]}  ${a}`, false));
  if (type === 'truefalse') ['True', 'False'].forEach((a) => mark(a, (a === 'True') === q.correct));
  if (type === 'order') q.answers.forEach((a, i) => mark(`${i + 1}  ${a}`, false));
  if (type === 'text') say(`Accepted: ${green(q.answers.join(' / '))}`);
  if (type === 'number') say(`Answer: ${green(answerText(q))}`);
  say(dim(`Time limit: ${secondsFor(q)} seconds`));
}

async function questionMenu(bank, index) {
  while (true) {
    const q = bank.questions[index];
    showQuestion(q, index, bank.questions.length);
    menu([
      ['e', 'Edit this question'],
      ['m', 'Move it to another position'],
      ['x', 'Delete it'],
      ['b', 'Back'],
    ]);

    const choice = (await ask('\n  > ')).toLowerCase();
    if (choice === 'e') {
      const edited = await promptQuestion(q);
      bank.questions[index] = edited;
      saveBank(bank);
      say(green('Saved.'));
    } else if (choice === 'm') {
      const total = bank.questions.length;
      const input = await ask(`  New position (${range(total)}): `);
      if (!isIndex(input, total)) {
        say(red(`Enter a number from 1 to ${total}.`));
        continue;
      }
      const [moved] = bank.questions.splice(index, 1);
      index = Number(input) - 1;
      bank.questions.splice(index, 0, moved);
      saveBank(bank);
      say(green(`Moved to position ${index + 1}.`));
    } else if (choice === 'x') {
      if (await confirm('Delete this question?')) {
        bank.questions.splice(index, 1);
        saveBank(bank);
        say(green('Deleted.'));
        return;
      }
    } else if (choice === 'b' || choice === 'q') return;
    else if (choice) say(red('Type one of the options above.'));
  }
}

// Asks for each part of a question. With `existing`, pressing Enter keeps the current value.
async function promptQuestion(existing = null) {
  say();
  say(dim(existing ? 'Press Enter to keep the value in [brackets].' : 'Leave the question blank to stop adding.'));

  let text;
  while (!text) {
    const input = await ask(`  Question${existing ? dim(` [${truncate(existing.question, 50)}]`) : ''}: `);
    text = input || existing?.question;
    if (!text) return null;
  }

  const oldType = existing ? typeOf(existing) : null;
  const type = await askType(oldType ?? 'single');
  const same = oldType === type ? existing : null; // values that only make sense for the same type
  const options = OPTION_TYPES.includes(oldType) && OPTION_TYPES.includes(type) ? existing.answers : [];

  let fields;
  if (type === 'single') {
    const answers = await askOptions(options, 2);
    fields = { answers, correct: await askLetter(answers, same?.correct) };
  } else if (type === 'multiple') {
    const answers = await askOptions(options, 2);
    fields = { answers, correct: await askLetters(answers, same?.correct) };
  } else if (type === 'poll') {
    fields = { answers: await askOptions(options, 2) };
  } else if (type === 'order') {
    say(dim('Enter the items in the right order. Players see them shuffled.'));
    fields = { answers: await askOptions(options, 3, { ordered: true }) };
  } else if (type === 'truefalse') {
    fields = { correct: await askTrueFalse(same?.correct) };
  } else if (type === 'text') {
    fields = { answers: await askAccepted(same?.answers) };
  } else if (type === 'number') {
    const correct = await askNumber('Correct number', same?.correct);
    const tolerance = await askNumber('Accept answers off by up to', same?.tolerance ?? 0, { min: 0 });
    fields = { correct, ...(tolerance ? { tolerance } : {}) };
  }

  const defaultTime = TYPES[type].seconds;
  const time = await askSeconds(existing?.time ?? defaultTime);
  return { type, question: text, ...fields, ...(time === defaultTime ? {} : { time }) };
}

async function askType(current) {
  say();
  TYPE_KEYS.forEach((key, i) => say(`  ${bold(String(i + 1))}  ${TYPES[key].label.padEnd(16)} ${dim(TYPES[key].about)}`));
  while (true) {
    const input = await ask(`  Question type ${dim(`[${TYPES[current].label}]`)}: `);
    if (!input) return current;
    if (isIndex(input, TYPE_KEYS.length)) return TYPE_KEYS[Number(input) - 1];
    say(red(`Enter a number from 1 to ${TYPE_KEYS.length}.`));
  }
}

async function askOptions(current, min, { ordered = false } = {}) {
  const answers = [];
  for (let i = 0; i < MAX_OPTIONS; i++) {
    const value = current[i];
    const optional = answers.length >= min;
    let hint = '';
    if (value) hint = dim(` [${truncate(value, 30)}]${optional ? ', - to remove' : ''}`);
    else if (optional) hint = dim(' (Enter to finish)');

    const label = ordered ? `Item ${answers.length + 1}${answers.length === 0 ? ' (first)' : ''}` : `Answer ${LETTERS[answers.length]}`;
    const input = await ask(`  ${label}${hint}: `);
    if (input === '-' && optional) continue;
    if (input || value) answers.push(input || value);
    else if (optional) break;
    else {
      say(red(`This type needs at least ${min} ${ordered ? 'items' : 'answers'}.`));
      i--;
    }
  }
  return answers;
}

async function askLetter(answers, current) {
  const letters = LETTERS.slice(0, answers.length);
  const keep = current < answers.length ? letters[current] : null;
  while (true) {
    const input = (await ask(`  Correct answer (${letters.join('/')})${keep ? dim(` [${keep}]`) : ''}: `)).toUpperCase();
    const letter = input || keep;
    if (letters.includes(letter)) return letters.indexOf(letter);
    if (isIndex(input, answers.length)) return Number(input) - 1;
    say(red(`Type ${letters.join(', ')}.`));
  }
}

async function askLetters(answers, current) {
  const letters = LETTERS.slice(0, answers.length);
  const keep = current?.every((i) => i < answers.length) ? current.map((i) => letters[i]).join('') : null;
  while (true) {
    const input = (await ask(`  Correct answers, like AC (${letters.join('/')})${keep ? dim(` [${keep}]`) : ''}: `)).toUpperCase();
    const picked = [...new Set((input || keep || '').replace(/[\s,]/g, ''))];
    if (picked.length && picked.every((l) => letters.includes(l))) return picked.map((l) => letters.indexOf(l)).sort((a, b) => a - b);
    say(red(`Type the letter of every right answer, like ${letters[0]}${letters.at(-1)}.`));
  }
}

async function askTrueFalse(current) {
  const keep = current == null ? null : current ? 'T' : 'F';
  while (true) {
    const input = (await ask(`  Is the statement true or false? (T/F)${keep ? dim(` [${keep}]`) : ''}: `)).toUpperCase();
    const value = input || keep;
    if (value === 'T' || value === 'TRUE') return true;
    if (value === 'F' || value === 'FALSE') return false;
    say(red('Type T or F.'));
  }
}

async function askAccepted(current) {
  say(dim('Players type their answer. Capitals, accents, punctuation and a leading "the" are ignored.'));
  let first = '';
  while (!first) {
    first = await ask(`  Answer to accept${current ? dim(` [${truncate(current.join(' / '), 40)}]`) : ''}: `);
    if (!first && current) return current;
    if (!first) say(red('Enter the answer players should type.'));
  }
  const answers = [first];
  while (true) {
    const other = await ask(`  Also accept ${dim('(another spelling, or Enter to finish)')}: `);
    if (!other) return answers;
    answers.push(other);
  }
}

async function askNumber(label, current, { min = null } = {}) {
  while (true) {
    const input = await ask(`  ${label}${current != null ? dim(` [${current}]`) : ''}: `);
    if (!input && current != null) return current;
    const value = parseNumber(input);
    if (value != null && (min == null || value >= min)) return value;
    say(red(min == null ? 'Enter a number, like 1969 or 3.5.' : `Enter a number of ${min} or more.`));
  }
}

async function askWholeNumber(label, current, min, max) {
  while (true) {
    const input = await ask(`  ${label} ${dim(`[${current}]`)}: `);
    const value = input ? Number(input) : current;
    if (Number.isInteger(value) && value >= min && value <= max) return value;
    say(red(`Enter a whole number from ${min} to ${max}.`));
  }
}

const askSeconds = (current) => askWholeNumber('Seconds to answer', current, MIN_SECONDS, MAX_SECONDS);

// ---------- Entry ----------

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage:
  npm run setup                       Edit the game title and question banks interactively
  npm run setup -- --title "My Quiz"  Set the game title and exit`);
  process.exit(0);
}

const titleFlag = args.indexOf('--title');
if (titleFlag !== -1) {
  const title = (args[titleFlag + 1] ?? '').trim();
  if (!title || title.length > MAX_TITLE_LENGTH) {
    console.error(`Give a title of 1-${MAX_TITLE_LENGTH} characters, for example: npm run setup -- --title "Friday Trivia"`);
    process.exit(1);
  }
  saveConfig({ ...loadConfig(), title });
  console.log(`Game title set to "${title}".`);
  process.exit(0);
}

await mainMenu();
quit();
