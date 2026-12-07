# Ember Strikers — Solar Cup Final

A 5-a-side top-down football game for the make.fun Best Soccer Game bounty.
Ember Strikers (red-orange) attack right; Tide Rovers (teal) attack left.
Two minutes, one trophy, no network, no files: every sound is synthesized
with WebAudio and everything on screen is drawn on canvas.

## How to play

- **Move:** WASD or arrow keys — **Aim:** mouse
- **Shoot:** left click or Space (slow down first: the ball must be under
  260 px/s or the shot is refused)
- **Pass:** X or right click — **Sprint:** Shift
- **Pause:** P — **Restart:** R — **Mute:** M — **Kick off:** Enter

The gold ring marks the player you control. Control passes automatically
to the Ember player nearest the ball (with a 30 px hysteresis so it never
flickers). Kiki #10, the captain, starts with the ball.

## The match

- 2:00 on the clock, 3-2-1 countdown, then play.
- A goal freezes play for a 2.6 s celebration with confetti, then the team
  that conceded kicks off again.
- At full time the result screen shows the winner and the match stats
  (shots, saves, touches per team).
- AI: the nearest player hunts the ball, the rest hold a formation that
  shifts with the ball. With the ball, a player shoots inside 330 px of
  goal, passes to a mate further up the pitch, or dribbles at goal and
  swerves around a defender in the way. Keepers hold the line (shuffled
  35% toward the ball), rush a close threat, and cut the angle on fast
  shots. Tackles happen naturally from body contact.

## Squads

- **Ember Strikers:** Bara 1 (GK), Sinta 2, Raka 3, Kiki 10 (C), Danu 9
- **Tide Rovers:** Ombak 1 (GK), Nara 4, Timo 5, Luna 11, Ivo 7

## Run it

```sh
node serve.ts        # http://localhost:8080
```

Screenshot mode stages one frame synchronously (no loop, no sound):

```sh
http://localhost:8080/?shot=kickoff&seed=7
http://localhost:8080/?shot=play&seed=7
http://localhost:8080/?shot=goal&seed=7
http://localhost:8080/?shot=fulltime&seed=7
```

`?seed=N` seeds the whole match (mulberry32) — the same seed replays
bit-for-bit. The `play`, `goal` and `fulltime` shots drive the controlled
player with an autopilot and try seeds upward from the given one (at most
6) until the scene's condition holds.

## Layout

- `game/src/random.js` — mulberry32 seeded RNG
- `game/src/config.js` — pitch, speeds, squads, formation
- `game/src/world.js` — the pure simulation (no DOM, no Math.random)
- `game/src/ai.js` — team AI decisions
- `game/src/render.js` — canvas drawing: stadium, pitch, players, screens
- `game/src/input.js` — keyboard + mouse
- `game/src/sound.js` — synthesized WebAudio (kick, whistle, cheer, crowd)
- `game/src/shots.js` — screenshot staging + autopilot
- `game/src/main.js` — browser entry, fixed 1/60 s accumulator loop
- `main.ts` — builds `/output` (game + screenshots + dossier.json)
- `serve.ts` — tiny static server for local play

## License

MIT — see `LICENSE`.
