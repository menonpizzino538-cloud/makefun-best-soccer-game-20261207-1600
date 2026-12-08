// Striker Showdown — deterministic setups for screenshots and scripted play.
// A ?shot= URL parameter pins the match to one frozen, readable scene so a
// screenshot is the same every time it is taken; ?autoplay=1 lets both teams
// play themselves, which is how a full match is play-tested headlessly.

import { MATCH, PITCH } from './config.js';
import { PHASE, startMatch } from './world.js';

export function parseShotParams(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  const autoplay = params.get('autoplay') === '1';
  const speed = Math.max(1, Math.min(20, Number(params.get('speed')) || 1));
  return {
    shot: ['start', 'kickoff', 'play', 'end'].includes(shot) ? shot : null,
    autoplay,
    speed,
    // ?sim=full runs a whole self-played match synchronously at load, so a
    // scripted check can read the final whistle without waiting real time.
    sim: params.get('sim') === 'full',
  };
}

function place(match, team, index, x, y) {
  const p = match.players.find((q) => q.team === team && q.index === index);
  if (!p) return;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.hasBall = false;
}

// Freeze the match in one exact scene. The caller stops stepping afterwards,
// so the rendered frame never changes between runs.
export function applyShot(match, shot) {
  startMatch(match);
  if (shot === 'start') {
    match.phase = PHASE.TITLE;
    return;
  }
  if (shot === 'kickoff') {
    match.phase = PHASE.KICKOFF;
    match.phaseTime = 0;
    return;
  }
  if (shot === 'play') {
    // Mid-second-half: Crimson lead 1-0 at 47:32, and their striker is about
    // to shoot from the edge of the Azure box while the keeper rushes out.
    match.score.home = 1;
    match.score.away = 0;
    match.elapsed = ((47 + 32 / 60) / MATCH.clockMinutes) * MATCH.seconds;
    match.phase = PHASE.PLAY;
    match.phaseTime = 0;
    place(match, 'home', 0, 60, PITCH.height / 2);
    place(match, 'home', 1, 420, 150);
    place(match, 'home', 2, 430, 530);
    place(match, 'home', 3, 830, 320);
    place(match, 'home', 4, 640, 460);
    place(match, 'away', 0, 990, 330);
    place(match, 'away', 1, 880, 180);
    place(match, 'away', 2, 890, 500);
    place(match, 'away', 3, 760, 380);
    place(match, 'away', 4, 700, 240);
    const striker = match.players.find((p) => p.team === 'home' && p.index === 3);
    match.ball.owner = null;
    match.ball.x = 872;
    match.ball.y = 312;
    match.ball.vx = 420;
    match.ball.vy = -40;
    match.controlled = striker;
    return;
  }
  if (shot === 'end') {
    // Full time: Crimson win 2-1, the result screen on top of the pitch.
    match.score.home = 2;
    match.score.away = 1;
    match.elapsed = MATCH.seconds;
    match.phase = PHASE.FULLTIME;
    match.phaseTime = 0;
    match.winner = 'home';
    match.goalMessage = '';
    place(match, 'home', 0, 60, PITCH.height / 2);
    place(match, 'home', 1, 380, 140);
    place(match, 'home', 2, 390, 540);
    place(match, 'home', 3, 560, 320);
    place(match, 'home', 4, 480, 470);
    place(match, 'away', 0, 990, PITCH.height / 2);
    place(match, 'away', 1, 700, 170);
    place(match, 'away', 2, 710, 510);
    place(match, 'away', 3, 620, 360);
    place(match, 'away', 4, 660, 260);
  }
}
