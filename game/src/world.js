// Striker Showdown — the match itself: state, physics, team AI and the clock.
// No drawing lives here; render.js turns this state into pictures.

import { MATCH, PHYSICS, PITCH, PLAYERS_PER_TEAM, TEAMS } from './config.js';

export const PHASE = {
  TITLE: 'title',
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  FULLTIME: 'fulltime',
};

// Formation slots as fractions of the pitch (x across, y down), relative to the
// team's own half, so the same shape works for both teams mirrored.
const FORMATION = [
  { x: 0.06, y: 0.5, keeper: true },
  { x: 0.3, y: 0.2 },
  { x: 0.3, y: 0.8 },
  { x: 0.48, y: 0.35 },
  { x: 0.48, y: 0.65 },
];

function makePlayer(team, slot, index) {
  return {
    team: team.key,
    index,
    keeper: slot.keeper === true,
    homeX: slot.x * PITCH.width,
    homeY: slot.y * PITCH.height,
    x: slot.x * PITCH.width,
    y: slot.y * PITCH.height,
    vx: 0,
    vy: 0,
    hasBall: false,
    kickCooldown: 0,
    parryCooldown: 0, // a keeper cannot parry twice in instant succession
    pressTime: 0, // seconds spent pressing the ball's owner (a steal needs 0.45)
    immuneUntil: 0, // match clock until which this player cannot be dispossessed
    number: index + 1,
  };
}

function mirrorX(x) {
  return PITCH.width - x;
}

export function createMatch() {
  const home = FORMATION.map((slot, i) => makePlayer(TEAMS.home, slot, i));
  const away = FORMATION.map((slot, i) => {
    const mirrored = { x: 1 - slot.x, y: slot.y, keeper: slot.keeper };
    return makePlayer(TEAMS.away, mirrored, i);
  });
  return {
    phase: PHASE.TITLE,
    players: [...home, ...away],
    ball: { x: PITCH.width / 2, y: PITCH.height / 2, vx: 0, vy: 0, owner: null, protectedUntil: 0, looseSince: 0 },
    score: { home: 0, away: 0 },
    elapsed: 0, // real seconds of play so far
    phaseTime: 0, // seconds spent in the current phase
    lastScorer: null,
    kickoffOwner: null, // the kickoff taker, until they make their first pass
    goalMessage: '',
    paused: false,
    winner: null,
    // The human plays for the home team; this is the player they steer right now.
    controlled: home[3],
    matchLog: [],
  };
}

export function clockText(match) {
  const shown = Math.min(MATCH.clockMinutes, (match.elapsed / MATCH.seconds) * MATCH.clockMinutes);
  // Round (not floor) the total seconds so a preset like 47:32 reads exactly.
  const totalSeconds = Math.min(MATCH.clockMinutes * 60, Math.round(shown * 60));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function scoreText(match) {
  return `${match.score.home} - ${match.score.away}`;
}

function resetPositions(match, kickoffTeam) {
  for (const p of match.players) {
    const slot = FORMATION[p.index];
    if (p.team === 'home') {
      p.x = slot.x * PITCH.width;
      p.y = slot.y * PITCH.height;
    } else {
      p.x = mirrorX(slot.x * PITCH.width);
      p.y = slot.y * PITCH.height;
    }
    p.vx = 0;
    p.vy = 0;
    p.hasBall = false;
  }
  match.ball.x = PITCH.width / 2;
  match.ball.y = PITCH.height / 2;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.owner = null;
  match.ball.protectedUntil = 0;
  match.ball.looseSince = 0;
  // The team that conceded kicks off: their centre-forward takes the ball
  // from the centre spot, with their strike partner just behind.
  const kickoffSide = match.players.filter((p) => p.team === kickoffTeam);
  const striker = kickoffSide.find((p) => p.index === 3) ?? kickoffSide[0];
  const centreX = PITCH.width / 2;
  const centreY = PITCH.height / 2;
  striker.x = kickoffTeam === 'home' ? centreX - 24 : centreX + 24;
  striker.y = centreY;
  striker.hasBall = true;
  match.ball.owner = striker;
  // The kickoff taker passes first instead of dribbling into the nearest
  // opponent: a lone dribbler from the centre spot is tackled every time
  // and the turnover becomes a counter-attack against a pushed-up team.
  match.kickoffOwner = striker;
  if (kickoffTeam === 'home') match.controlled = striker;
}

export function startMatch(match) {
  match.score.home = 0;
  match.score.away = 0;
  match.elapsed = 0;
  match.lastScorer = null;
  match.goalMessage = '';
  match.winner = null;
  match.matchLog = [];
  resetPositions(match, 'home');
  match.phase = PHASE.KICKOFF;
  match.phaseTime = 0;
}

function teamGoalX(teamKey) {
  // The x of the goal line the given team defends.
  return teamKey === 'home' ? 0 : PITCH.width;
}

function goalMouth() {
  const top = (PITCH.height - PITCH.goalWidth) / 2;
  return { top, bottom: top + PITCH.goalWidth };
}

function clampToPitch(p, radius) {
  p.x = Math.max(radius, Math.min(PITCH.width - radius, p.x));
  p.y = Math.max(radius, Math.min(PITCH.height - radius, p.y));
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function moveTowards(p, tx, ty, speed, dt) {
  const d = distance(p.x, p.y, tx, ty);
  if (d < 1) return;
  const step = Math.min(d, speed * dt);
  p.x += ((tx - p.x) / d) * step;
  p.y += ((ty - p.y) / d) * step;
}

// --- ball ---------------------------------------------------------------

function updateBall(match, dt) {
  const ball = match.ball;
  if (ball.owner) {
    // Dribbling: the ball rides just ahead of its owner, in their facing dir.
    // It is clamped inside the pitch: a player walks the ball to the line and
    // must shoot to score — dribbling it over the line is not a goal.
    const owner = ball.owner;
    const dirX = owner.vx;
    const dirY = owner.vy;
    const len = Math.hypot(dirX, dirY);
    const ux = len > 1 ? dirX / len : (owner.team === 'home' ? 1 : -1);
    const uy = len > 1 ? dirY / len : 0;
    ball.x = Math.max(
      PHYSICS.ballRadius,
      Math.min(PITCH.width - PHYSICS.ballRadius, owner.x + ux * PHYSICS.dribbleOffset),
    );
    ball.y = Math.max(
      PHYSICS.ballRadius,
      Math.min(PITCH.height - PHYSICS.ballRadius, owner.y + uy * PHYSICS.dribbleOffset),
    );
    ball.vx = 0;
    ball.vy = 0;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const f = Math.pow(PHYSICS.ballFriction, dt * 60);
  ball.vx *= f;
  ball.vy *= f;
  if (Math.hypot(ball.vx, ball.vy) < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }
  const mouth = goalMouth();
  const inMouth = ball.y > mouth.top && ball.y < mouth.bottom;
  // Side walls: the ball bounces, except inside a goal mouth where it may cross.
  if (ball.y < PHYSICS.ballRadius) {
    ball.y = PHYSICS.ballRadius;
    ball.vy = Math.abs(ball.vy);
  }
  if (ball.y > PITCH.height - PHYSICS.ballRadius) {
    ball.y = PITCH.height - PHYSICS.ballRadius;
    ball.vy = -Math.abs(ball.vy);
  }
  if (ball.x < PHYSICS.ballRadius && !inMouth) {
    ball.x = PHYSICS.ballRadius;
    ball.vx = Math.abs(ball.vx);
  }
  if (ball.x > PITCH.width - PHYSICS.ballRadius && !inMouth) {
    ball.x = PITCH.width - PHYSICS.ballRadius;
    ball.vx = -Math.abs(ball.vx);
  }
}

// A loose ball is won by the first player close enough to reach it.
function contestLooseBall(match) {
  const ball = match.ball;
  if (ball.owner || Math.hypot(ball.vx, ball.vy) > 520) return;
  if (match.elapsed < ball.protectedUntil) return;
  let best = null;
  let bestD = Infinity;
  for (const p of match.players) {
    const d = distance(p.x, p.y, ball.x, ball.y);
    if (d < PHYSICS.tackleRadius && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  if (best) {
    best.hasBall = true;
    ball.owner = best;
    ball.vx = 0;
    ball.vy = 0;
    // A player who just won a loose ball needs a brief beat to control it
    // before they can shoot — 0.15 s is enough to break the save → instant
    // re-shot loop without letting the keeper smother them first.
    best.kickCooldown = Math.max(best.kickCooldown, 0.15);
    best.immuneUntil = match.elapsed + 0.5;
  }
}

function kickBall(match, player, power, dirX, dirY) {
  const ball = match.ball;
  if (ball.owner !== player) return false;
  const len = Math.hypot(dirX, dirY) || 1;
  const speed = Math.min(PHYSICS.ballMaxSpeed, power);
  ball.owner = null;
  player.hasBall = false;
  ball.looseSince = match.elapsed;
  ball.vx = (dirX / len) * speed;
  ball.vy = (dirY / len) * speed;
  // Nudge the ball clear of the kicker so it is not instantly re-won.
  ball.x = player.x + (dirX / len) * (PHYSICS.playerRadius + PHYSICS.ballRadius + 2);
  ball.y = player.y + (dirY / len) * (PHYSICS.playerRadius + PHYSICS.ballRadius + 2);
  // A pass is protected briefly after the kick: without this, the opponent
  // pressing the passer wins every pass the instant it leaves the foot, and
  // the ball ping-pongs between two players forever. Shots are not
  // protected — the keeper must be able to meet them.
  ball.protectedUntil = power < 500 ? match.elapsed + 0.25 : 0;
  player.kickCooldown = 0.35;
  return true;
}

// Shoot at the goal the player's team attacks, aimed at the far corner —
// the corner farthest from the keeper, where they are least likely to be.
export function playerShoot(match) {
  const p = match.controlled;
  if (!p || match.ball.owner !== p) return false;
  const goalX = p.team === 'home' ? PITCH.width : 0;
  const mouth = goalMouth();
  const keeper = match.players.find((q) => q.keeper && q.team !== p.team);
  const goalY =
    keeper && keeper.y > PITCH.height / 2 ? mouth.top + 14 : mouth.bottom - 14;
  return kickBall(match, p, PHYSICS.kickPower, goalX - p.x, goalY - p.y);
}

export function playerPass(match) {
  const p = match.controlled;
  if (!p || match.ball.owner !== p) return false;
  const mates = match.players.filter((q) => q.team === p.team && q !== p && !q.keeper);
  if (mates.length === 0) return false;
  // Pass to the teammate furthest up the pitch towards the attacked goal.
  const forward = p.team === 'home' ? 1 : -1;
  mates.sort((a, b) => (b.x - a.x) * forward);
  const target = mates[0];
  return kickBall(match, p, PHYSICS.passPower, target.x - p.x, target.y - p.y);
}

// --- team AI ------------------------------------------------------------

// Where a player without the ball should stand: their formation slot, pulled
// towards the ball when their team is chasing it.
function aiTarget(match, p) {
  const ball = match.ball;
  const attacking = ball.owner ? ball.owner.team === p.team : false;
  const defending = ball.owner ? ball.owner.team !== p.team : true;
  if (p.keeper) {
    const goalX = teamGoalX(p.team);
    const guardX = goalX + (p.team === 'home' ? 26 : -26);
    // Dive: a fast ball heading for this goal gets a keeper sprinting to cut
    // off its line at the goalmouth, not a keeper shuffling on the spot.
    const ball = match.ball;
    const towardsGoal = p.team === 'home' ? ball.vx < -200 : ball.vx > 200;
    const nearLine = Math.abs(ball.x - goalX) < 380;
    // Reaction delay: the keeper does not start diving the instant the ball
    // is struck. A point-blank shot is past them before they can move; a
    // longer shot gives them time to get across.
    const reacted = match.elapsed - (ball.looseSince || 0) > 0.12;
    if (!ball.owner && towardsGoal && nearLine && reacted && ball.vx !== 0) {
      // Dive at where the ball is, not where it will be: the keeper reads
      // the shot late, so a diagonal shot crosses the line beyond their
      // reach while a flat shot straight at them is still saved.
      const mouth = goalMouth();
      const targetY = Math.max(mouth.top + 8, Math.min(mouth.bottom - 8, ball.y));
      return { x: guardX, y: targetY, speed: PHYSICS.keeperSpeed * 1.25 };
    }
    const y = PITCH.height / 2 + (ball.y - PITCH.height / 2) * 0.45;
    return { x: guardX, y, speed: PHYSICS.keeperSpeed };
  }
  const chase = match.players
    .filter((q) => q.team === p.team && !q.keeper)
    .reduce((best, q) => {
      const d = distance(q.x, q.y, ball.x, ball.y);
      return !best || d < best.d ? { player: q, d } : best;
    }, null);
  const isChaser = chase && chase.player === p && (attacking || defending);
  if (isChaser) {
    if (ball.owner && ball.owner.team !== p.team) {
      // Pressing a dribbler: sprint straight at them. A chaser who runs at
      // a point ahead of the ball runs past it; one who runs at the carrier
      // closes the gap and can tackle.
      return { x: ball.owner.x, y: ball.owner.y, speed: PHYSICS.playerSpeed * 1.05 };
    }
    if (!ball.owner) {
      // Loose ball: run at where it is now. Aiming ahead of a fast ball
      // makes chasers trail it forever — the ball only slows down, so a
      // direct chase catches it.
      return { x: ball.x, y: ball.y, speed: PHYSICS.playerSpeed };
    }
    return { x: ball.x, y: ball.y, speed: PHYSICS.playerSpeed };
  }
  // Support: hold formation, drifting towards the play.
  if (attacking) {
    // Make a run ahead of the ball so the carrier has a forward pass.
    // Support that only creeps towards the ball leaves every teammate
    // behind the carrier, so every pass goes backwards and the attack
    // never crosses halfway.
    const forward = p.team === 'home' ? 1 : -1;
    return {
      x: Math.max(40, Math.min(PITCH.width - 40, ball.x + forward * 150)),
      y: Math.max(40, Math.min(PITCH.height - 40, p.homeY + (ball.y - p.homeY) * 0.3)),
      speed: PHYSICS.playerSpeed * 0.9,
    };
  }
  const pull = 0.4;
  return {
    x: p.homeX + (ball.x - p.homeX) * pull * 0.4,
    y: p.homeY + (ball.y - p.homeY) * pull * 0.4,
    speed: PHYSICS.playerSpeed * 0.85,
  };
}

function aiAct(match, p, dt) {
  if (p.kickCooldown > 0) p.kickCooldown -= dt;
  if (p.parryCooldown > 0) p.parryCooldown -= dt;
  // AI with the ball: dribble upfield, shoot when in range. A goalkeeper
  // never dribbles: they clear upfield to a teammate at once.
  // Handled first and returned from: an owner moves only here, not also by
  // the generic positioning move below. Moving twice per step made dribblers
  // nearly twice as fast as any defender, so no tackle could ever land.
  if (match.ball.owner === p) {
    const goalX = p.team === 'home' ? PITCH.width : 0;
    const goalDist = Math.abs(goalX - p.x);
    if (p.keeper) {
      const mates = match.players.filter((q) => q.team === p.team && q !== p && !q.keeper);
      const forward = p.team === 'home' ? 1 : -1;
      mates.sort((a, b) => (b.x - a.x) * forward);
      const target = mates[0];
      if (target) kickBall(match, p, PHYSICS.passPower, target.x - p.x, target.y - p.y);
      return;
    }
    const forward = p.team === 'home' ? 1 : -1;
    // Kickoff pass: lay it off to the most open teammate instead of
    // dribbling into the nearest opponent.
    if (match.kickoffOwner === p) {
      match.kickoffOwner = null;
      const mates = match.players.filter((q) => q.team === p.team && q !== p && !q.keeper);
      const openness = (q) =>
        match.players
          .filter((r) => r.team !== p.team)
          .reduce((best, r) => Math.min(best, distance(q.x, q.y, r.x, r.y)), Infinity);
      mates.sort((a, b) => openness(b) - openness(a));
      const target = mates[0];
      if (target) {
        kickBall(match, p, PHYSICS.passPower, target.x - p.x, target.y - p.y);
        return;
      }
    }
    const upfield = { x: p.x + forward * 120, y: PITCH.height / 2 + (p.y - PITCH.height / 2) * 0.8 };
    // Face upfield: the ball rides ahead of the owner in their facing dir.
    p.vx = (upfield.x - p.x) * 8;
    p.vy = (upfield.y - p.y) * 8;
    if (goalDist < 210 && p.kickCooldown <= 0) {
      // Aim at the corner farthest from the keeper: a shot at the keeper's
      // side is a save, a shot at the far corner is a goal if the keeper
      // cannot get across in time.
      const mouth = goalMouth();
      const keeper = match.players.find((q) => q.keeper && q.team !== p.team);
      const goalY =
        keeper && keeper.y > PITCH.height / 2 ? mouth.top + 14 : mouth.bottom - 14;
      kickBall(match, p, PHYSICS.kickPower, goalX - p.x, goalY - p.y);
    } else if (p.kickCooldown <= 0) {
      // Pressed outside shooting range: pass to the most open teammate
      // upfield instead of running into the tackle.
      const presser = match.players
        .filter((q) => q.team !== p.team)
        .reduce((best, q) => Math.min(best, distance(p.x, p.y, q.x, q.y)), Infinity);
      if (presser < 90) {
        const mates = match.players.filter((q) => q.team === p.team && q !== p && !q.keeper);
        const openness = (q) =>
          match.players
            .filter((r) => r.team !== p.team)
            .reduce((best, r) => Math.min(best, distance(q.x, q.y, r.x, r.y)), Infinity);
        // Prefer a teammate who is both open AND upfield: picking purely
        // by openness always finds the deepest full-back and the attack
        // never crosses halfway.
        mates.sort(
          (a, b) =>
            openness(b) + (b.x - p.x) * forward * 0.5 - (openness(a) + (a.x - p.x) * forward * 0.5),
        );
        const target = mates.find((q) => (q.x - p.x) * forward > -60 && openness(q) > 40);
        if (target) {
          kickBall(match, p, PHYSICS.passPower, target.x - p.x, target.y - p.y);
        } else {
          moveTowards(p, upfield.x, upfield.y, PHYSICS.playerSpeed * 0.85, dt);
        }
      } else {
        moveTowards(p, upfield.x, upfield.y, PHYSICS.playerSpeed * 0.85, dt);
      }
    } else {
      moveTowards(p, upfield.x, upfield.y, PHYSICS.playerSpeed * 0.85, dt);
    }
    return;
  }
  const target = aiTarget(match, p);
  moveTowards(p, target.x, target.y, target.speed, dt);
  p.vx = (target.x - p.x) * 8;
  p.vy = (target.y - p.y) * 8;
}

// --- tackling -----------------------------------------------------------
// An opponent who stays tight on the ball's owner for 0.45 s wins the ball.
// The owner gets a short shield right after receiving it, so a crowd cannot
// strip the ball the instant it changes feet.
function contestPossession(match, dt) {
  const owner = match.ball.owner;
  if (!owner) return;
  if (match.elapsed < owner.immuneUntil) return;
  for (const p of match.players) {
    if (p.team === owner.team) continue;
    const d = distance(p.x, p.y, owner.x, owner.y);
    if (d < PHYSICS.tackleRadius) {
      p.pressTime += dt;
      if (p.pressTime >= 0.45) {
        owner.hasBall = false;
        owner.pressTime = 0;
        p.hasBall = true;
        p.pressTime = 0;
        p.immuneUntil = match.elapsed + 0.8;
        p.kickCooldown = 0.3;
        match.ball.owner = p;
        return;
      }
    } else if (p.pressTime > 0) {
      p.pressTime = Math.max(0, p.pressTime - dt);
    }
  }
}

// --- goalkeeper parry ---------------------------------------------------
// A fast ball that reaches the keeper is parried, not waved through: if a
// keeper is on the ball's path, the ball is deflected back upfield at half
// speed. Without this, close-range shots are unsavable because the loose-ball
// contest only awards slow balls.
function keeperParry(match) {
  const ball = match.ball;
  if (ball.owner) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 200) return;
  for (const keeper of match.players.filter((p) => p.keeper)) {
    if (keeper.parryCooldown > 0) continue;
    // The ball must nearly touch the keeper to be parried: a generous reach
    // lets the keeper smother even well-placed corner shots by standing
    // near their path.
    const reach = PHYSICS.keeperRadius + PHYSICS.ballRadius - 4;
    if (distance(keeper.x, keeper.y, ball.x, ball.y) > reach) continue;
    const away = keeper.team === 'home' ? 1 : -1;
    // Parry toward the wing, not back into the six-yard box: a deflection
    // straight upfield lands on an attacker's foot and becomes an instant
    // re-shot the keeper cannot stop twice in a row.
    const wing = ball.y - keeper.y >= 0 ? 1 : -1;
    ball.vx = away * 380;
    ball.vy = wing * 300 + ball.vy * 0.2;
    keeper.parryCooldown = 0.35;
    return;
  }
}

// --- goals and the clock ------------------------------------------------

function checkGoal(match) {
  const ball = match.ball;
  const mouth = goalMouth();
  const inMouth = ball.y > mouth.top && ball.y < mouth.bottom;
  if (!inMouth) return null;
  if (ball.x <= 0) return 'away'; // ball crossed the home goal line: away scores
  if (ball.x >= PITCH.width) return 'home';
  return null;
}

function onGoal(match, scoringTeam) {
  match.score[scoringTeam] += 1;
  match.lastScorer = scoringTeam;
  const name = scoringTeam === 'home' ? TEAMS.home.name : TEAMS.away.name;
  match.goalMessage = `GOAL! ${name} score — ${scoreText(match)}`;
  match.matchLog.push(`${clockText(match)} ${match.goalMessage}`);
  match.phase = PHASE.GOAL;
  match.phaseTime = 0;
  if (match.ball.owner) match.ball.owner.hasBall = false;
  match.ball.owner = null;
}

function finishMatch(match) {
  match.phase = PHASE.FULLTIME;
  match.phaseTime = 0;
  match.winner =
    match.score.home > match.score.away ? 'home' : match.score.away > match.score.home ? 'away' : 'draw';
  match.matchLog.push(`Full time: ${scoreText(match)}`);
}

// --- human control ------------------------------------------------------

export function applyHumanInput(match, input, dt) {
  const p = match.controlled;
  if (!p || match.phase !== PHASE.PLAY) return;
  let dx = 0;
  let dy = 0;
  if (input.left) dx -= 1;
  if (input.right) dx += 1;
  if (input.up) dy -= 1;
  if (input.down) dy += 1;
  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    const speed = PHYSICS.playerSpeed * (input.sprint ? PHYSICS.sprintMultiplier : 1);
    p.x += (dx / len) * speed * dt;
    p.y += (dy / len) * speed * dt;
    p.vx = (dx / len) * speed;
    p.vy = (dy / len) * speed;
  } else {
    p.vx = 0;
    p.vy = 0;
  }
  clampToPitch(p, PHYSICS.playerRadius);
  // Switch control to the home outfielder nearest the ball when it is loose
  // or won by a teammate, so the human always steers someone useful.
  if (match.ball.owner && match.ball.owner.team === 'home' && match.ball.owner !== p && !match.ball.owner.keeper) {
    match.controlled = match.ball.owner;
  }
  if (!match.ball.owner) {
    const nearest = match.players
      .filter((q) => q.team === 'home' && !q.keeper)
      .reduce((best, q) => {
        const d = distance(q.x, q.y, match.ball.x, match.ball.y);
        return !best || d < best.d ? { player: q, d } : best;
      }, null);
    if (nearest && nearest.player !== p) match.controlled = nearest.player;
  }
}

// --- the step function --------------------------------------------------

export function stepMatch(match, input, dt, autoplay = false) {
  if (match.paused) return;
  match.phaseTime += dt;
  if (match.phase === PHASE.TITLE || match.phase === PHASE.FULLTIME) return;
  if (match.phase === PHASE.KICKOFF) {
    if (match.phaseTime >= MATCH.kickoffPauseSeconds) {
      match.phase = PHASE.PLAY;
      match.phaseTime = 0;
    }
    return;
  }
  if (match.phase === PHASE.GOAL) {
    if (match.phaseTime >= MATCH.goalPauseSeconds) {
      const conceded = match.lastScorer === 'home' ? 'away' : 'home';
      resetPositions(match, conceded);
      match.phase = PHASE.KICKOFF;
      match.phaseTime = 0;
    }
    return;
  }
  // PLAY
  match.elapsed += dt;
  if (match.elapsed >= MATCH.seconds) {
    match.elapsed = MATCH.seconds;
    finishMatch(match);
    return;
  }
  for (const p of match.players) {
    if (p.kickCooldown > 0) p.kickCooldown -= dt;
    if (p.parryCooldown > 0) p.parryCooldown -= dt;
    clampToPitch(p, PHYSICS.playerRadius);
  }
  if (autoplay) {
    for (const p of match.players) aiAct(match, p, dt);
  } else {
    applyHumanInput(match, input, dt);
    for (const p of match.players) {
      if (p !== match.controlled) aiAct(match, p, dt);
    }
  }
  updateBall(match, dt);
  // Catchable balls are caught first: a keeper who can hold a slow ball
  // clears it calmly instead of parrying it back into a crowd. Only balls
  // too fast to catch get parried.
  contestLooseBall(match);
  keeperParry(match);
  contestPossession(match, dt);
  const scorer = checkGoal(match);
  if (scorer) onGoal(match, scorer);
}
