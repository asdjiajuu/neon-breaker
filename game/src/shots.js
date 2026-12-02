// shots.js — staged scenes for screenshots. `?shot=start|action|power|boss`
// places the world into one frozen, good-looking moment, steps it a fixed
// number of frames so particles settle, then leaves the frame on the canvas
// for a headless screenshot.
(function (root) {
  'use strict';

  var World = root.NeonWorld ||
    (typeof require !== 'undefined' ? require('./world.js') : null);
  var CFG = root.NeonConfig ||
    (typeof require !== 'undefined' ? require('./config.js') : null);

  function stage(w, name) {
    if (name === 'start') {
      // Title screen over the live level-1 field (attract mode running).
      w.state = 'menu';
      w.bricks = World.buildLevel(w, 1);
      w.balls = [{
        x: 640, y: 300, vx: 260, vy: -300, r: CFG.BALL_R, fire: false, stuck: false
      }];
      w.paddle.x = 640;
      return 90;
    }
    if (name === 'action') {
      // Mid-rally: multi-ball, combo x3, explosion particles, level 3.
      w.state = 'play';
      w.level = 3;
      w.score = 2450;
      w.combo = 11;
      w.mult = 3;
      w.comboT = 3.5;
      w.bricks = World.buildLevel(w, 3);
      w.paddle.x = 560;
      w.balls = [
        { x: 560, y: 520, vx: 240, vy: -460, r: CFG.BALL_R, fire: false, stuck: false },
        { x: 700, y: 420, vx: -300, vy: -380, r: CFG.BALL_R, fire: true, stuck: false },
        { x: 430, y: 380, vx: 180, vy: 420, r: CFG.BALL_R, fire: false, stuck: false }
      ];
      // A brick bursting right now.
      var b = w.bricks[12];
      if (b) World.damageBrick(w, b, 1, true);
      w.balls[0].y = 520;
      return 24;
    }
    if (name === 'power') {
      // Laser cannons armed, a power-up falling, wide paddle, level 5.
      w.state = 'play';
      w.level = 5;
      w.score = 5890;
      w.bricks = World.buildLevel(w, 5);
      w.paddle.x = 620;
      w.paddle.w = CFG.PADDLE_W_WIDE;
      w.paddle.wideT = 8;
      w.paddle.laserT = 8;
      w.balls = [
        { x: 620, y: 600, vx: 200, vy: -480, r: CFG.BALL_R, fire: false, stuck: false }
      ];
      w.lasers = [
        { x: 520, y: 420, vy: -CFG.LASER_SPEED },
        { x: 720, y: 420, vy: -CFG.LASER_SPEED }
      ];
      w.powerups = [
        { x: 700, y: 300, vy: CFG.POWERUP_FALL_SPEED, kind: 'multi', t: 0.4 },
        { x: 480, y: 200, vy: CFG.POWERUP_FALL_SPEED, kind: 'life', t: 1.1 }
      ];
      w.doubleT = 8;
      return 24;
    }
    if (name === 'boss') {
      // Level 10: the CORE with its guard wall, fireball in flight.
      w.state = 'play';
      w.level = 10;
      w.score = 12450;
      w.lives = 2;
      w.bricks = World.buildLevel(w, 10);
      w.paddle.x = 640;
      w.balls = [
        { x: 640, y: 480, vx: -160, vy: -500, r: CFG.BALL_R, fire: true, stuck: false }
      ];
      var core = null;
      for (var i = 0; i < w.bricks.length; i++) {
        if (w.bricks[i].kind === 'core') core = w.bricks[i];
      }
      if (core) { core.hp = 7; }
      w.message = 'FINAL LEVEL — BREAK THE CORE!';
      w.messageT = 2.0;
      return 30;
    }
    return 0;
  }

  var api = { stage: stage };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NeonShots = api;
})(typeof window !== 'undefined' ? window : globalThis);
