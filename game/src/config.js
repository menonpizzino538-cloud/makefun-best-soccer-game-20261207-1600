// Striker Showdown — tuning constants for the pitch, the teams and the match.
// Every number lives here so the rest of the game reads like the rules of soccer,
// not a pile of magic numbers.

export const PITCH = {
  width: 1050,
  height: 680,
  margin: 46, // green surround between the pitch edge and the canvas edge
  lineWidth: 3,
  goalWidth: 150, // mouth of each goal, in pitch units
  goalDepth: 34,
};

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Crimson Strikers',
    short: 'CRI',
    colour: '#e5484d',
    dark: '#a32e32',
    attacksRight: true,
  },
  away: {
    key: 'away',
    name: 'Azure Rovers',
    short: 'AZU',
    colour: '#3a86ff',
    dark: '#2456b8',
    attacksRight: false,
  },
};

export const PLAYERS_PER_TEAM = 5; // one goalkeeper and four outfield players

export const PHYSICS = {
  playerRadius: 15,
  keeperRadius: 17,
  ballRadius: 8,
  playerSpeed: 265, // pitch units per second
  sprintMultiplier: 1.45,
  keeperSpeed: 235,
  ballFriction: 0.99, // per-physics-tick velocity retention (tick = 1/60 s)
  ballMaxSpeed: 900,
  kickPower: 680, // speed given to the ball by a shot
  passPower: 380,
  tackleRadius: 30, // how close a player must be to win the ball
  dribbleOffset: 20, // ball sits this far ahead of its owner while dribbling
};

export const MATCH = {
  seconds: 120, // a full match lasts two real minutes
  clockMinutes: 90, // shown as a 90-minute clock
  goalPauseSeconds: 2.2, // celebration pause before the next kick-off
  kickoffPauseSeconds: 1.0,
};

// Deterministic shot presets (?shot=start|kickoff|play|end) pin the scoreboard clock
// to these values so screenshots are stable and readable.
export const SHOT_CLOCKS = {
  start: '00:00',
  kickoff: '00:00',
  play: '47:32',
  end: '90:00',
};
