# Striker Showdown

[![Make.fun competition](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/menonpizzino538-cloud/makefun-best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/menonpizzino538-cloud/makefun-best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Entry for the [make.fun bounty: Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600) ($100, 50 places).

## The game

A complete 2D soccer game that runs offline in a desktop browser from its own
static files — no libraries, no network, plain JavaScript and Canvas.

**Crimson Strikers vs Azure Rovers, 5-a-side, two real minutes** shown on a
90-minute clock. You steer the ringed Crimson striker; your teammates and the
whole Azure side are driven by the same simple team AI. Kick off, dribble,
pass, shoot, and hear the whistle at full time.

- A striped pitch with two goals, centre circle, penalty boxes and spots
- Two teams of five (goalkeeper + four outfielders), a ball with friction,
  bounces and tackling
- Scoreboard with the score and a running clock; goals pause for a
  celebration, then the conceding team kicks off
- Full-time whistle, result screen and restart
- Synthesised sounds (kick, whistle, goal cheer) made with the Web Audio API

## How it plays

The match is a real game of soccer, not a shooting gallery. The team with the
ball pushes players ahead of the carrier, so there is always a forward pass
on; the defending side sends its nearest player to press the carrier, and a
press that stays tight wins the ball back. The kick-off is a lay-off pass,
not a dribble into the nearest opponent, so attacks build from the centre
instead of breaking down on the first touch.

Shooting aims at the corner farthest from the goalkeeper, and the keeper
answers with a dive — but a keeper reads a shot late, so a well-placed
diagonal shot from the edge of the box beats them while a flat shot straight
at them is parried away. Parries fly to the wing, not back into the
six-yard box, so a saved shot does not become an instant tap-in.

A scripted self-played match (`?sim=full`) finishes 3-1 with goals spread
across both halves, and every shot in the game is taken by the same code
that plays the match — there is no separate scripted scoring.

## Controls

| Key | Action |
| --- | ------ |
| WASD / arrow keys | Move (control switches to the Crimson player nearest the ball) |
| Space or mouse click | Shoot at the goal |
| X | Pass to the teammate furthest upfield |
| Shift | Sprint |
| P | Pause |
| R | Restart the match |
| Enter | Kick off / play again |

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` with `buildDossier` from
`vendor/makefun-game.ts`.

## Screenshots

Four real renders of the game running in desktop Chrome: the title screen, the
kick-off, a second-half attack at 47:32, and the full-time result.

## Scripted checks

```sh
# A whole self-played match in the browser; the page title reads
# "Striker Showdown | full time | 3 - 1" when the whistle blows.
google-chrome-stable --headless=new --window-size=1280,800 \
  --virtual-time-budget=20000 --dump-dom 'http://localhost:8080/?sim=full'

# The same match in Node (no browser needed); it ends at full time 3-1.
node -e "import('./game/src/world.js').then(async (w) => {
  const m = w.createMatch(); w.startMatch(m);
  for (let s = 0; s < 60 * 200 && m.phase !== 'fulltime'; s++)
    w.stepMatch(m, {}, 1 / 60, true);
  console.log(m.phase, m.score.home + '-' + m.score.away);
})"
```

## Licence

MIT — see [LICENSE](LICENSE).
