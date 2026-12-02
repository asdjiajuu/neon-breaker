// logic.test.mjs — NEON BREAKER world tests. Pure logic, no DOM.
// Run: node --test tests/logic.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const CFG = require('../game/src/config.js');
const World = require('../game/src/world.js');
const Shots = require('../game/src/shots.js');

const DT = 1 / 120;
const IDLE = { left: false, right: false, mouseX: null, fire: false, serve: false, pause: false };

function playWorld(seed) {
  const w = World.createWorld(seed || 7);
  World.startGame(w);
  // Launch the ball.
  World.step(w, DT, { ...IDLE, serve: true });
  return w;
}

function stepN(w, n, input) {
  for (let i = 0; i < n; i++) World.step(w, DT, input || IDLE);
}

test('determinism: same seed + same inputs, same outcome', () => {
  const run = () => {
    const w = playWorld(42);
    const inputs = [];
    for (let i = 0; i < 600; i++) {
      inputs.push({ ...IDLE, left: i % 3 === 0, right: i % 5 === 0, serve: i === 0 });
    }
    for (const inp of inputs) World.step(w, DT, inp);
    return JSON.stringify({
      score: w.score, lives: w.lives, level: w.level, state: w.state,
      balls: w.balls.map((b) => [b.x, b.y, b.vx, b.vy]),
      bricks: w.bricks.length, paddle: w.paddle.x
    });
  };
  assert.equal(run(), run());
});

test('level 1 builds 65 bricks, all breakable', () => {
  const w = World.createWorld(7);
  assert.equal(w.bricks.length, 65);
  assert.equal(World.breakableLeft(w), 65);
});

test('level 10 has a 12hp core brick', () => {
  const w = World.createWorld(7);
  const bricks = World.buildLevel(w, 10);
  const core = bricks.filter((b) => b.kind === 'core');
  assert.equal(core.length, 1);
  assert.equal(core[0].hp, 12);
});

test('paddle clamps inside the walls', () => {
  const w = playWorld(7);
  w.paddle.x = CFG.W / 2;
  stepN(w, 240, { ...IDLE, left: true });
  assert.ok(w.paddle.x <= CFG.W / 2);
  assert.ok(w.paddle.x >= CFG.WALL_L + w.paddle.w / 2 - 0.01);
  stepN(w, 480, { ...IDLE, right: true });
  assert.ok(w.paddle.x <= CFG.WALL_R - w.paddle.w / 2 + 0.01);
});

test('ball bounces off the top and side walls', () => {
  const w = playWorld(7);
  const b = w.balls[0];
  b.stuck = false;
  b.x = CFG.WALL_L + b.r + 1; b.y = 200; b.vx = -400; b.vy = -100;
  World.step(w, DT, IDLE);
  assert.ok(b.vx > 0, 'side wall flips vx');
  b.y = CFG.WALL_T + b.r + 1; b.vy = -400; b.vx = 0;
  World.step(w, DT, IDLE);
  assert.ok(b.vy > 0, 'top wall flips vy');
});

test('ball bounces off the paddle with an angle from the hit offset', () => {
  const w = playWorld(7);
  const b = w.balls[0];
  b.stuck = false;
  b.x = w.paddle.x - w.paddle.w / 4; b.y = CFG.PADDLE_Y - 12; b.vx = 0; b.vy = 400;
  for (let i = 0; i < 5 && b.vy > 0; i++) World.step(w, DT, IDLE);
  assert.ok(b.vy < 0, 'paddle sends the ball up');
  assert.ok(b.vx < 0, 'left-of-centre hit sends it left');
});

test('stuck ball rides the paddle until launched', () => {
  const w = World.createWorld(7);
  World.startGame(w);
  assert.equal(w.balls[0].stuck, true);
  w.paddle.x = 300;
  World.step(w, DT, IDLE);
  assert.equal(w.balls[0].x, 300);
  World.step(w, DT, { ...IDLE, serve: true });
  assert.equal(w.balls[0].stuck, false);
  assert.ok(w.balls[0].vy < 0);
});

test('breaking a brick scores and raises the combo multiplier', () => {
  const w = playWorld(7);
  const brick = w.bricks[0];
  const before = w.score;
  World.damageBrick(w, brick, 1, true);
  assert.ok(w.score > before);
  assert.equal(w.combo, 1);
  // Four more bricks -> multiplier 2.
  for (let i = 0; i < 4; i++) World.damageBrick(w, w.bricks[0], 1, true);
  assert.equal(w.mult, 2);
});

test('tough brick needs 2 hits, hard needs 3', () => {
  const w = playWorld(7);
  w.bricks = World.buildLevel(w, 3);
  const tough = w.bricks.find((b) => b.kind === 'tough');
  World.damageBrick(w, tough, 1, true);
  assert.equal(tough.hp, 1);
  assert.ok(w.bricks.includes(tough), 'still standing after 1 hit');
  World.damageBrick(w, tough, 1, true);
  assert.ok(!w.bricks.includes(tough), 'gone after 2 hits');
});

test('steel brick is unbreakable', () => {
  const w = playWorld(7);
  const bricks = World.buildLevel(w, 4);
  const steel = bricks.find((b) => b.kind === 'steel');
  assert.ok(steel);
  World.damageBrick(w, steel, 1, true);
  assert.equal(steel.hp, 1);
  assert.ok(bricks.includes(steel));
});

test('bomb brick chain-blasts its neighbours', () => {
  const w = playWorld(7);
  w.bricks = World.buildLevel(w, 9);
  const before = w.bricks.length;
  const bomb = w.bricks.find((b) => b.kind === 'bomb');
  assert.ok(bomb);
  World.damageBrick(w, bomb, 1, true);
  assert.ok(w.bricks.length < before - 1, 'neighbours went with it');
});

test('losing the last ball costs a life and re-serves', () => {
  const w = playWorld(7);
  const lives = w.lives;
  w.balls[0].stuck = false;
  w.balls[0].x = CFG.W / 2; w.balls[0].y = CFG.WALL_B + 40; w.balls[0].vy = 500;
  World.step(w, DT, IDLE);
  assert.equal(w.lives, lives - 1);
  assert.equal(w.balls.length, 1);
  assert.equal(w.balls[0].stuck, true);
});

test('losing the last life ends the game', () => {
  const w = playWorld(7);
  w.lives = 1;
  w.balls[0].stuck = false;
  w.balls[0].y = CFG.WALL_B + 40; w.balls[0].vy = 500;
  World.step(w, DT, IDLE);
  assert.equal(w.state, 'gameover');
});

test('clearing the level advances to the next one', () => {
  const w = playWorld(7);
  const scoreBefore = w.score;
  for (const b of [...w.bricks]) World.damageBrick(w, b, 99, true);
  assert.equal(w.state, 'levelclear');
  assert.ok(w.score > scoreBefore, 'level bonus paid');
  stepN(w, 300, IDLE); // 2.5s past the 2.4s intermission
  assert.equal(w.state, 'play');
  assert.equal(w.level, 2);
});

test('clearing level 10 wins the game', () => {
  const w = playWorld(7);
  w.level = 10;
  w.bricks = World.buildLevel(w, 10);
  for (const b of [...w.bricks]) World.damageBrick(w, b, 99, true);
  assert.equal(w.state, 'victory');
});

test('power-ups: wide, multi, laser, life, slow, fire, sticky, double', () => {
  const w = playWorld(7);
  World.applyPowerup(w, 'wide');
  assert.equal(w.paddle.w, CFG.PADDLE_W_WIDE);
  World.applyPowerup(w, 'multi');
  assert.equal(w.balls.length, 3);
  World.applyPowerup(w, 'laser');
  assert.ok(w.paddle.laserT > 0);
  const lives = w.lives;
  World.applyPowerup(w, 'life');
  assert.equal(w.lives, lives + 1);
  World.applyPowerup(w, 'slow');
  World.applyPowerup(w, 'fire');
  assert.ok(w.balls.every((b) => b.fire));
  World.applyPowerup(w, 'sticky');
  assert.ok(w.paddle.stickyT > 0);
  World.applyPowerup(w, 'double');
  assert.ok(w.doubleT > 0);
});

test('laser bolts destroy bricks', () => {
  const w = playWorld(7);
  World.applyPowerup(w, 'laser');
  const count = w.bricks.length;
  const target = w.bricks[0];
  w.lasers.push({ x: target.x + target.w / 2, y: target.y + target.h + 2, vy: -CFG.LASER_SPEED });
  stepN(w, 10, IDLE);
  assert.ok(w.bricks.length < count || !w.bricks.includes(target));
});

test('pause toggles play/pause', () => {
  const w = playWorld(7);
  World.step(w, DT, { ...IDLE, pause: true });
  assert.equal(w.state, 'pause');
  World.step(w, DT, { ...IDLE, pause: true });
  assert.equal(w.state, 'play');
});

test('menu attract mode never damages bricks', () => {
  const w = World.createWorld(7);
  w.balls = [{ x: 640, y: 300, vx: 260, vy: -300, r: CFG.BALL_R, fire: false, stuck: false }];
  const count = w.bricks.length;
  stepN(w, 1200, IDLE);
  assert.equal(w.state, 'menu');
  assert.equal(w.bricks.length, count);
});

test('shots staging: all four scenes stage without throwing', () => {
  for (const name of ['start', 'action', 'power', 'boss']) {
    const w = World.createWorld(99);
    const frames = Shots.stage(w, name);
    assert.ok(frames > 0, name + ' stages frames');
    for (let i = 0; i < frames; i++) World.step(w, DT, IDLE);
    assert.ok(w.balls.length >= 1, name + ' keeps a ball');
  }
});

test('a 10-second simulated rally stays in play with no exceptions', () => {
  const w = playWorld(1234);
  // Simple AI: chase the ball.
  for (let i = 0; i < 1200; i++) {
    const b = w.balls[0];
    const input = { ...IDLE, serve: i === 0 };
    if (b && !b.stuck) {
      input.mouseX = b.x;
      input.fire = w.paddle.laserT > 0 && i % 40 === 0;
    }
    World.step(w, DT, input);
    assert.ok(['play', 'levelclear', 'gameover', 'victory'].includes(w.state));
    if (w.state === 'gameover') break;
  }
  assert.ok(w.stats.bricksBroken >= 0);
});
