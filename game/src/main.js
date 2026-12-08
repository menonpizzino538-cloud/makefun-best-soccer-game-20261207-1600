// Striker Showdown — bootstrap and the game loop. This file wires input, the
// match, the renderer and the sounds together and owns the animation frame.

import { attachInput, createInput } from './input.js';
import { render } from './render.js';
import { createSound, playClick, playGoal, playKick, playWhistle } from './sound.js';
import { applyShot, parseShotParams } from './shots.js';
import { PHASE, createMatch, playerPass, playerShoot, scoreText, startMatch, stepMatch } from './world.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const ratio = window.devicePixelRatio || 1;
  const width = Math.floor(window.innerWidth * ratio);
  const height = Math.floor(window.innerHeight * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

const input = createInput();
attachInput(input, canvas);
const sound = createSound();
const match = createMatch();
const params = parseShotParams(window.location.search);

// A frozen screenshot scene, or a self-playing match for scripted play-tests.
let frozen = false;
if (params.shot) {
  applyShot(match, params.shot);
  frozen = true;
} else if (params.sim) {
  // Synchronous full match: same step function as live play, just without
  // waiting for animation frames. Guarded so a bug can never hang the page.
  startMatch(match);
  let guard = 0;
  while (match.phase !== PHASE.FULLTIME && guard < 60 * 200) {
    stepMatch(match, input, 1 / 60, true);
    guard++;
  }
  match.simSteps = guard;
} else if (params.autoplay) {
  startMatch(match);
}

let lastPhase = match.phase;
let lastScore = scoreText(match);
let lastTime = performance.now();

function announce() {
  // Screen-reader status and a machine-readable title for scripted checks.
  const phase = match.phase === PHASE.FULLTIME ? 'full time' : match.phase;
  statusLine.textContent = `Striker Showdown, ${phase}, score ${scoreText(match)}`;
  document.title = `Striker Showdown | ${phase} | ${scoreText(match)}`;
}

function handlePhaseSounds() {
  if (match.phase === lastPhase && scoreText(match) === lastScore) return;
  if (match.phase === PHASE.GOAL) playGoal(sound);
  else if (match.phase === PHASE.FULLTIME && lastPhase !== PHASE.FULLTIME) playWhistle(sound, true);
  else if (match.phase === PHASE.PLAY && lastPhase === PHASE.KICKOFF) playWhistle(sound, false);
  lastPhase = match.phase;
  lastScore = scoreText(match);
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  fitCanvas();
  if (!frozen) {
    if (input.startQueued) {
      input.startQueued = false;
      if (match.phase === PHASE.TITLE || match.phase === PHASE.FULLTIME) {
        playClick(sound);
        startMatch(match);
      }
    }
    if (input.restartQueued) {
      input.restartQueued = false;
      playClick(sound);
      startMatch(match);
    }
    if (input.pauseQueued) {
      input.pauseQueued = false;
      if (match.phase === PHASE.PLAY) match.paused = !match.paused;
    }
    if (match.phase === PHASE.PLAY && !match.paused) {
      if (input.shootQueued) {
        input.shootQueued = false;
        if (playerShoot(match)) playKick(sound);
      }
      if (input.passQueued) {
        input.passQueued = false;
        if (playerPass(match)) playKick(sound);
      }
    } else {
      input.shootQueued = false;
      input.passQueued = false;
    }
    // Autoplay steps the match faster than real time for scripted play-tests.
    const steps = params.autoplay ? params.speed : 1;
    for (let i = 0; i < steps; i++) stepMatch(match, input, dt, params.autoplay);
    handlePhaseSounds();
    announce();
  }
  render(ctx, canvas, match);
  requestAnimationFrame(frame);
}

fitCanvas();
announce();
requestAnimationFrame(frame);
