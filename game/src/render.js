// Striker Showdown — everything the eye sees: the pitch, the players, the ball,
// the scoreboard and the overlays. It only reads match state, never changes it.

import { MATCH, PHYSICS, PITCH, TEAMS } from './config.js';
import { PHASE, clockText, scoreText } from './world.js';

function stripeColours() {
  return ['#3aa655', '#328f4a'];
}

export function fitTransform(canvas) {
  const scale = Math.min(
    canvas.width / (PITCH.width + PITCH.margin * 2),
    canvas.height / (PITCH.height + PITCH.margin * 2 + 64),
  );
  const ox = (canvas.width - PITCH.width * scale) / 2;
  const oy = 64 + (canvas.height - 64 - PITCH.height * scale) / 2;
  return { scale, ox, oy };
}

function drawPitch(ctx, t) {
  const { scale, ox, oy } = t;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  // Surround.
  ctx.fillStyle = '#2c7a3f';
  ctx.fillRect(-PITCH.margin, -PITCH.margin, PITCH.width + PITCH.margin * 2, PITCH.height + PITCH.margin * 2);
  // Mown stripes.
  const [light, dark] = stripeColours();
  const stripeCount = 10;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? light : dark;
    ctx.fillRect((PITCH.width / stripeCount) * i, 0, PITCH.width / stripeCount, PITCH.height);
  }
  // Boundary and markings.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = PITCH.lineWidth;
  ctx.strokeRect(0, 0, PITCH.width, PITCH.height);
  ctx.beginPath();
  ctx.moveTo(PITCH.width / 2, 0);
  ctx.lineTo(PITCH.width / 2, PITCH.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.width / 2, PITCH.height / 2, 80, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(PITCH.width / 2, PITCH.height / 2, 5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes.
  const boxW = 150;
  const boxH = 300;
  ctx.strokeRect(0, (PITCH.height - boxH) / 2, boxW, boxH);
  ctx.strokeRect(PITCH.width - boxW, (PITCH.height - boxH) / 2, boxW, boxH);
  const sixW = 62;
  const sixH = 180;
  ctx.strokeRect(0, (PITCH.height - sixH) / 2, sixW, sixH);
  ctx.strokeRect(PITCH.width - sixW, (PITCH.height - sixH) / 2, sixW, sixH);
  // Penalty spots.
  ctx.beginPath();
  ctx.arc(108, PITCH.height / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(PITCH.width - 108, PITCH.height / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Goals: white frames standing off each end line.
  const goalTop = (PITCH.height - PITCH.goalWidth) / 2;
  ctx.fillStyle = '#f4f6f8';
  ctx.fillRect(-PITCH.goalDepth, goalTop, PITCH.goalDepth, PITCH.goalWidth);
  ctx.fillRect(PITCH.width, goalTop, PITCH.goalDepth, PITCH.goalWidth);
  ctx.strokeStyle = '#d7dde3';
  ctx.strokeRect(-PITCH.goalDepth, goalTop, PITCH.goalDepth, PITCH.goalWidth);
  ctx.strokeRect(PITCH.width, goalTop, PITCH.goalDepth, PITCH.goalWidth);
  // Net hint: cross-hatch lines inside each goal mouth.
  ctx.strokeStyle = 'rgba(90,110,130,0.55)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    const y = goalTop + (PITCH.goalWidth / 5) * i;
    ctx.beginPath();
    ctx.moveTo(-PITCH.goalDepth, y);
    ctx.lineTo(0, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(PITCH.width, y);
    ctx.lineTo(PITCH.width + PITCH.goalDepth, y);
    ctx.stroke();
  }
  ctx.restore();
  return t;
}

function drawPlayer(ctx, t, p, controlled) {
  const { scale, ox, oy } = t;
  const team = p.team === 'home' ? TEAMS.home : TEAMS.away;
  const x = ox + p.x * scale;
  const y = oy + p.y * scale;
  const r = (p.keeper ? PHYSICS.keeperRadius : PHYSICS.playerRadius) * scale;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.15, y + r * 0.55, r * 0.9, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Shirt.
  ctx.fillStyle = team.colour;
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(11, r * 0.95)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), x, y + 1);
  // Goalkeeper gloves: a white ring.
  if (p.keeper) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r + 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  // The human's player gets a bright ring and a small arrow.
  if (controlled === p) {
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.moveTo(x, y - r - 16);
    ctx.lineTo(x - 6, y - r - 26);
    ctx.lineTo(x + 6, y - r - 26);
    ctx.closePath();
    ctx.fill();
  }
}

function drawBall(ctx, t, ball) {
  const { scale, ox, oy } = t;
  const x = ox + ball.x * scale;
  const y = oy + ball.y * scale;
  const r = PHYSICS.ballRadius * scale;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 4, r, r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.35, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, canvas, match) {
  const w = Math.min(560, canvas.width - 32);
  const x = (canvas.width - w) / 2;
  const y = 10;
  const h = 44;
  ctx.fillStyle = 'rgba(10,18,28,0.82)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cy = y + h / 2;
  ctx.fillStyle = TEAMS.home.colour;
  ctx.fillText(TEAMS.home.short, x + 52, cy);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(scoreText(match), x + w / 2 - 46, cy);
  ctx.fillStyle = TEAMS.away.colour;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(TEAMS.away.short, x + w - 52, cy);
  // Clock, right of the score.
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(clockText(match), x + w / 2 + 62, cy);
  // Phase label under the clock side.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '13px system-ui, sans-serif';
  const label =
    match.phase === PHASE.FULLTIME
      ? 'FULL TIME'
      : match.phase === PHASE.GOAL
        ? 'GOAL'
        : match.phase === PHASE.KICKOFF
          ? 'KICK-OFF'
          : match.phase === PHASE.TITLE
            ? 'READY'
            : 'LIVE';
  ctx.fillText(label, x + w / 2 + 62, y + h - 2);
}

function overlay(ctx, canvas, title, lines, hint) {
  ctx.fillStyle = 'rgba(8,14,24,0.62)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText(title, cx, cy - 60);
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  lines.forEach((line, i) => ctx.fillText(line, cx, cy - 8 + i * 32));
  if (hint) {
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = '#ffd60a';
    ctx.fillText(hint, cx, cy + 76);
  }
}

export function render(ctx, canvas, match) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#12351d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const t = fitTransform(canvas);
  drawPitch(ctx, t);
  for (const p of match.players) drawPlayer(ctx, t, p, match.controlled);
  drawBall(ctx, t, match.ball);
  drawScoreboard(ctx, canvas, match);
  // Footer hints, small and out of the way of the pitch.
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'WASD / arrows to move · Space or click to shoot · X to pass · Shift to sprint · P pause · R restart',
    canvas.width / 2,
    canvas.height - 12,
  );
  if (match.phase === PHASE.TITLE) {
    overlay(ctx, canvas, 'STRIKER SHOWDOWN', [
      `${TEAMS.home.name} vs ${TEAMS.away.name}`,
      'Two minutes. One ball. Most goals wins.',
      'You play the Crimson Strikers — the ringed player is yours.',
    ], 'Press Enter or click to kick off');
  } else if (match.phase === PHASE.GOAL) {
    overlay(ctx, canvas, match.goalMessage, ['The crowd goes wild. Kick-off resumes shortly.'], '');
  } else if (match.phase === PHASE.FULLTIME) {
    const result =
      match.winner === 'home'
        ? 'CRIMSON WIN!'
        : match.winner === 'away'
          ? 'AZURE WIN!'
          : 'IT IS A DRAW';
    overlay(
      ctx,
      canvas,
      'FULL TIME',
      [`${TEAMS.home.short} ${scoreText(match)} ${TEAMS.away.short}`, result, 'Thanks for playing Striker Showdown.'],
      'Press Enter to play again',
    );
  } else if (match.paused) {
    overlay(ctx, canvas, 'PAUSED', ['Take a breath. The match waits for you.'], 'Press P to resume');
  }
}
