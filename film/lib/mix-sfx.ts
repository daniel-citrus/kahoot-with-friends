import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** Matches client/src/host/sounds.js, including the 0.8 master gain. */
const VOLUME: Record<string, number> = {
  join: 0.4,
  question: 1,
  go: 1,
  tick: 0.55,
  right: 0.58,
  wrong: 0.6,
  reveal: 1,
  scoreboard: 0.75,
  drumroll: 0.9,
  fanfare: 1,
  cheer: 0.35,
};
const MASTER = 0.8;

export type SfxCue = { name: string; wall: number };

export function mixSfx(videoPath: string, cues: SfxCue[], openedAt: number, sfxDir: string) {
  const events = cues
    .map((cue) => ({ name: cue.name, at: (cue.wall - openedAt) / 1000 }))
    .filter((cue) => cue.at >= -0.05 && VOLUME[cue.name] != null)
    .sort((a, b) => a.at - b.at);

  if (events.length === 0) throw new Error('No sound cues were captured.');

  const duration = Number(
    execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', videoPath],
      { encoding: 'utf8' },
    ).trim(),
  );

  const args = ['-y', '-i', videoPath];
  const filters: string[] = [];
  events.forEach((cue, i) => {
    const file = path.join(sfxDir, `${cue.name}.mp3`);
    if (!fs.existsSync(file)) throw new Error(`Missing sound: ${file}`);
    args.push('-i', file);
    const ms = Math.max(0, Math.round(cue.at * 1000));
    const vol = (VOLUME[cue.name] * MASTER).toFixed(3);
    filters.push(
      `[${i + 1}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=${vol},adelay=${ms}|${ms}[s${i}]`,
    );
  });
  filters.push(
    `${events.map((_, i) => `[s${i}]`).join('')}amix=inputs=${events.length}:normalize=0:dropout_transition=0,alimiter=limit=0.95:level=false,atrim=0:${duration.toFixed(3)},asetpts=PTS-STARTPTS[a]`,
  );

  const temp = videoPath.replace(/\.mp4$/, '.with-sound.mp4');
  execFileSync(
    'ffmpeg',
    [
      ...args,
      '-filter_complex', filters.join(';'),
      '-map', '0:v',
      '-map', '[a]',
      '-map_chapters', '-1',
      '-c:v', 'copy',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-movflags', '+faststart',
      temp,
    ],
    { stdio: 'inherit' },
  );
  fs.renameSync(temp, videoPath);

  const summary = events.map((cue) => `${cue.at.toFixed(2)}s ${cue.name}`).join('\n');
  console.log(summary);
  console.log(`Mixed ${events.length} cues into ${videoPath}`);
}