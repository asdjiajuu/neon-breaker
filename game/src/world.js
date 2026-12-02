// world.js — NEON BREAKER logic. Pure: no DOM, no audio, no clock.
// Every random choice comes from the seeded rng, so a fixed seed replays
// the same game. main.js owns input, rendering and sound; tests require
// this file directly.
(function (root) {
  'use strict';

  var CFG = root.NeonConfig ||
    (typeof require !== 'undefined' ? require('./config.js') : null);
  var Rng = root.NeonRng ||
    (typeof require !== 'undefined' ? require('./rng.js') : null);

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // Kinds: normal 1hp, tough 2hp, hard 3hp, steel unbreakable,
  // bomb 1hp (blasts neighbours), core 12hp (level-10 boss brick).
  var BREAKABLE = { normal: true, tough: true, hard: true, bomb: true, core: true };

  function brickScore(kind) { return CFG.SCORE[kind] || 0; }

  // -- level layouts -------------------------------------------------------
  // A layout is rows of characters; '.' empty, '#' normal, 'T' tough,
  // 'H' hard, 'S' steel, 'B' bomb, 'C' core. Rows are centred on the field.
  var LAYOUTS = [
    // 1 — Classic rows.
    [
      '#############',
      '#############',
      '#############',
      '#############',
      '#############'
    ],
    // 2 — Pyramid.
    [
      '......#......',
      '.....###.....',
      '....#####....',
      '...#######...',
      '..#########..',
      '.###########.',
      '#############'
    ],
    // 3 — Checkerboard with tough anchors.
    [
      'T#.#.#.#.#.#T',
      '#.#.#.#.#.#.#',
      '.#.#.#T#.#.#.',
      '#.#.#.#.#.#.#',
      'T#.#.#.#.#.#T'
    ],
    // 4 — Fortress: steel corners, tough core ring.
    [
      'S...........S',
      '.TTTTT.TTTTT.',
      '.T#########T.',
      '.T#HHHHHHH#T.',
      '.T#H#####H#T.',
      '.T#########T.',
      '.TTTTTTTTTTT.'
    ],
    // 5 — Diamonds.
    [
      '......#......',
      '.....###.....',
      '....#T#T#....',
      '...#TTTTT#...',
      '....#T#T#....',
      '.....###.....',
      '......#......',
      '.............',
      '#.#.#.#.#.#.#'
    ],
    // 6 — Columns with steel gaps.
    [
      '#.S.#.S.#.S.#',
      '#.#.#.#.#.#.#',
      'H.#.H.#.H.#.H',
      '#.#.#.#.#.#.#',
      '#.S.#.S.#.S.#',
      'T.#.T.#.T.#.T'
    ],
    // 7 — Rings.
    [
      '.###########.',
      '.#TTTTTTTTT#.',
      '.#T#######T#.',
      '.#T#HHHHH#T#.',
      '.#T#H###H#T#.',
      '.#T#HHHHH#T#.',
      '.#T#######T#.',
      '.#TTTTTTTTT#.',
      '.###########.'
    ],
    // 8 — Twin towers + bombs.
    [
      '###...B...###',
      '###.......###',
      'TTT...H...TTT',
      '###.......###',
      '###...B...###',
      '.H.........H.',
      '.###########.'
    ],
    // 9 — Dense wall, bombs threaded through.
    [
      '#############',
      '#B#H#H#H#H#B#',
      '#############',
      '##T##T##T##T#',
      '#############',
      '#H#B###B###B#',
      '#############'
    ],
    // 10 — BOSS: the CORE. One 12hp core brick drifts across the top,
    // guarded by tough wings and steel teeth.
    [
      '......C......',
      '...TTTTTTT...',
      '..T#######T..',
      '.S#HHHHHHH#S.',
      '.###########.',
      '.............',
      '##B#######B##'
    ]
  ];

  function buildLevel(w, n) {
    var rows = LAYOUTS[(n - 1) % LAYOUTS.length];
    var bricks = [];
    var gridW = 0;
    for (var r = 0; r < rows.length; r++) gridW = Math.max(gridW, rows[r].length);
    var totalW = gridW * (CFG.BRICK_W + CFG.BRICK_GAP) - CFG.BRICK_GAP;
    var x0 = (CFG.W - totalW) / 2;
    for (var y = 0; y < rows.length; y++) {
      for (var x = 0; x < rows[y].length; x++) {
        var ch = rows[y][x];
        if (ch === '.' || ch === ' ') continue;
        var kind = ch === '#' ? 'normal' : ch === 'T' ? 'tough' :
          ch === 'H' ? 'hard' : ch === 'S' ? 'steel' :
          ch === 'B' ? 'bomb' : 'core';
        var hp = kind === 'tough' ? 2 : kind === 'hard' ? 3 :
          kind === 'core' ? 12 : 1;
        bricks.push({
          x: x0 + x * (CFG.BRICK_W + CFG.BRICK_GAP),
          y: CFG.BRICK_TOP + y * (CFG.BRICK_H + CFG.BRICK_GAP),
          w: CFG.BRICK_W, h: CFG.BRICK_H,
          hp: hp, maxHp: hp, kind: kind,
          hue: CFG.ROW_HUES[y % CFG.ROW_HUES.length],
          row: y, col: x
        });
      }
    }
    return bricks;
  }

  function ballSpeed(w) {
    return Math.min(
      CFG.BALL_SPEED + (w.level - 1) * CFG.BALL_SPEED_PER_LEVEL,
      CFG.BALL_SPEED_MAX);
  }

  function serveBall(w) {
    var speed = ballSpeed(w);
    var a = -Math.PI / 2 + (w.rng() - 0.5) * 0.7;
    w.balls = [{
      x: w.paddle.x, y: CFG.PADDLE_Y - CFG.BALL_R - 1,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      r: CFG.BALL_R, fire: false, stuck: true
    }];
  }

  function createWorld(seed) {
    var w = {
      seed: seed,
      rng: Rng.mulberry32(seed),
      state: 'menu', // menu | play | pause | levelclear | gameover | victory
      stateT: 0,
      level: 1,
      score: 0,
      lives: CFG.LIVES_START,
      combo: 0,
      comboT: 0,
      mult: 1,
      doubleT: 0,
      paddle: {
        x: CFG.W / 2, w: CFG.PADDLE_W, h: CFG.PADDLE_H,
        wideT: 0, laserT: 0, stickyT: 0, laserCd: 0, moveDir: 0
      },
      balls: [],
      bricks: [],
      powerups: [],
      lasers: [],
      particles: [],
      floaters: [],
      shakeT: 0,
      shakeMag: 0,
      levelTime: 0,
      attractT: 0,
      message: '',
      messageT: 0,
      events: [], // sound cues consumed by main.js: 'paddle','brick','wall','power','lose','clear','boss','laser','life'
      stats: { bricksBroken: 0, powerupsCaught: 0, ballsLost: 0, maxCombo: 0 }
    };
    w.bricks = buildLevel(w, 1);
    serveBall(w);
    return w;
  }

  // -- juice ---------------------------------------------------------------
  function burst(w, x, y, hue, n, speed) {
    for (var i = 0; i < n; i++) {
      if (w.particles.length >= CFG.PARTICLE_MAX) return;
      var a = w.rng() * Math.PI * 2;
      var s = (0.3 + w.rng() * 0.7) * speed;
      w.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 0.4 + w.rng() * 0.5, maxLife: 0.9,
        size: 2 + w.rng() * 4, hue: hue, kind: 'spark'
      });
    }
  }

  function floater(w, x, y, text, hue) {
    w.floaters.push({ x: x, y: y, text: text, hue: hue, life: 1.0 });
  }

  function shake(w, mag, t) {
    w.shakeMag = Math.max(w.shakeMag, mag);
    w.shakeT = Math.max(w.shakeT, t);
  }

  function addScore(w, base, x, y) {
    var pts = base * w.mult * (w.doubleT > 0 ? 2 : 1);
    w.score += pts;
    if (x !== undefined) floater(w, x, y, '+' + pts, 52);
    return pts;
  }

  // -- bricks ---------------------------------------------------------------
  function breakableLeft(w) {
    var n = 0;
    for (var i = 0; i < w.bricks.length; i++) {
      if (BREAKABLE[w.bricks[i].kind]) n++;
    }
    return n;
  }

  function damageBrick(w, brick, dmg, byBall) {
    if (brick.kind === 'steel') {
      w.events.push('wall');
      return false;
    }
    brick.hp -= dmg;
    burst(w, brick.x + brick.w / 2, brick.y + brick.h / 2, brick.hue, 6, 160);
    if (brick.hp > 0) {
      w.events.push('brick');
      return false;
    }
    // Destroyed.
    var cx = brick.x + brick.w / 2, cy = brick.y + brick.h / 2;
    burst(w, cx, cy, brick.hue, 22, 320);
    shake(w, brick.kind === 'core' ? 9 : 3, 0.18);
    w.stats.bricksBroken++;
    w.combo++;
    w.comboT = CFG.COMBO_WINDOW;
    if (w.combo > w.stats.maxCombo) w.stats.maxCombo = w.combo;
    w.mult = Math.min(1 + Math.floor(w.combo / CFG.COMBO_STEP), CFG.COMBO_MULT_MAX);
    addScore(w, brickScore(brick.kind), cx, cy);
    w.events.push(brick.kind === 'core' ? 'boss' : 'brick');
    if (brick.kind === 'bomb') {
      // Chain-blast neighbours (no score for the chain, just the blast).
      var victims = [];
      for (var i = 0; i < w.bricks.length; i++) {
        var o = w.bricks[i];
        if (o === brick || o.kind === 'steel') continue;
        var dx = Math.abs((o.x + o.w / 2) - cx);
        var dy = Math.abs((o.y + o.h / 2) - cy);
        if (dx < CFG.BRICK_W * 1.6 && dy < CFG.BRICK_H * 2.2) victims.push(o);
      }
      for (var j = 0; j < victims.length; j++) {
        var v = victims[j];
        v.hp = 0;
        burst(w, v.x + v.w / 2, v.y + v.h / 2, v.hue, 10, 260);
        w.stats.bricksBroken++;
        addScore(w, brickScore(v.kind), v.x + v.w / 2, v.y + v.h / 2);
      }
      w.bricks = w.bricks.filter(function (b) { return b.hp > 0; });
    } else {
      w.bricks = w.bricks.filter(function (b) { return b !== brick; });
    }
    // Power-up drop.
    if (byBall && w.rng() < CFG.POWERUP_DROP_CHANCE) {
      var kinds = ['wide', 'multi', 'laser', 'slow', 'fire', 'life', 'sticky', 'double'];
      var kind = kinds[Math.floor(w.rng() * kinds.length)];
      w.powerups.push({ x: cx, y: cy, vy: CFG.POWERUP_FALL_SPEED, kind: kind, t: 0 });
    }
    if (breakableLeft(w) === 0) levelCleared(w);
    return true;
  }

  function levelCleared(w) {
    var bonus = CFG.LEVEL_CLEAR_BONUS + w.lives * CFG.LIFE_BONUS;
    w.score += bonus;
    w.events.push('clear');
    floater(w, CFG.W / 2, CFG.H / 2 - 40, 'LEVEL BONUS +' + bonus, 52);
    if (w.level >= CFG.LEVELS) {
      w.state = 'victory';
      w.stateT = 0;
    } else {
      w.state = 'levelclear';
      w.stateT = 0;
    }
  }

  function nextLevel(w) {
    w.level++;
    w.bricks = buildLevel(w, w.level);
    w.powerups = [];
    w.lasers = [];
    w.combo = 0; w.comboT = 0; w.mult = 1;
    w.paddle.w = CFG.PADDLE_W;
    w.paddle.wideT = 0; w.paddle.laserT = 0; w.paddle.stickyT = 0;
    w.paddle.x = CFG.W / 2;
    w.levelTime = 0;
    serveBall(w);
    w.state = 'play';
    w.stateT = 0;
    w.message = 'LEVEL ' + w.level;
    w.messageT = 1.6;
  }

  // -- power-ups ------------------------------------------------------------
  function applyPowerup(w, kind) {
    var p = w.paddle;
    w.stats.powerupsCaught++;
    w.events.push('power');
    if (kind === 'wide') {
      p.w = CFG.PADDLE_W_WIDE;
      p.wideT = 12;
      floater(w, p.x, CFG.PADDLE_Y - 30, 'WIDE PADDLE!', 160);
    } else if (kind === 'multi') {
      var src = w.balls[0];
      if (src) {
        for (var k = 0; k < 2; k++) {
          var a = Math.atan2(src.vy, src.vx) + (k === 0 ? 0.5 : -0.5);
          var sp = Math.hypot(src.vx, src.vy);
          w.balls.push({
            x: src.x, y: src.y,
            vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            r: CFG.BALL_R, fire: src.fire, stuck: false
          });
        }
      }
      floater(w, p.x, CFG.PADDLE_Y - 30, 'MULTI-BALL!', 190);
    } else if (kind === 'laser') {
      p.laserT = 10;
      floater(w, p.x, CFG.PADDLE_Y - 30, 'LASER CANNONS!', 0);
    } else if (kind === 'slow') {
      for (var i = 0; i < w.balls.length; i++) {
        var b = w.balls[i];
        var s = Math.hypot(b.vx, b.vy);
        var ns = Math.max(s * 0.62, CFG.BALL_SPEED * 0.7);
        b.vx *= ns / s; b.vy *= ns / s;
      }
      floater(w, p.x, CFG.PADDLE_Y - 30, 'SLOW-MO!', 220);
    } else if (kind === 'fire') {
      for (var j = 0; j < w.balls.length; j++) w.balls[j].fire = true;
      floater(w, p.x, CFG.PADDLE_Y - 30, 'FIREBALL!', 28);
    } else if (kind === 'life') {
      w.lives++;
      floater(w, p.x, CFG.PADDLE_Y - 30, 'EXTRA LIFE!', 96);
    } else if (kind === 'sticky') {
      p.stickyT = 12;
      floater(w, p.x, CFG.PADDLE_Y - 30, 'STICKY PADDLE!', 275);
    } else if (kind === 'double') {
      w.doubleT = CFG.DOUBLE_SCORE_TIME;
      floater(w, p.x, CFG.PADDLE_Y - 30, 'DOUBLE SCORE!', 52);
    }
  }

  // -- collisions -----------------------------------------------------------
  function collideBallBrick(w, b, px, py) {
    for (var i = 0; i < w.bricks.length; i++) {
      var br = w.bricks[i];
      if (b.x + b.r < br.x || b.x - b.r > br.x + br.w ||
        b.y + b.r < br.y || b.y - b.r > br.y + br.h) continue;
      // Decide bounce axis from where the ball came from.
      var fromLeft = px + b.r <= br.x;
      var fromRight = px - b.r >= br.x + br.w;
      var fromTop = py + b.r <= br.y;
      var fromBottom = py - b.r >= br.y + br.h;
      if (fromLeft || fromRight) b.vx = -b.vx;
      else if (fromTop || fromBottom) b.vy = -b.vy;
      else {
        // Deep overlap: bounce on the smaller penetration.
        var ox = Math.min(b.x + b.r - br.x, br.x + br.w - (b.x - b.r));
        var oy = Math.min(b.y + b.r - br.y, br.y + br.h - (b.y - b.r));
        if (ox < oy) b.vx = -b.vx; else b.vy = -b.vy;
      }
      var destroyed = damageBrick(w, br, b.fire ? 99 : 1, true);
      if (!destroyed && br.kind === 'steel') {
        // Steel: nudge the ball out so it cannot stick inside the brick.
        if (fromLeft) b.x = br.x - b.r - 0.5;
        else if (fromRight) b.x = br.x + br.w + b.r + 0.5;
        else if (fromTop) b.y = br.y - b.r - 0.5;
        else if (fromBottom) b.y = br.y + br.h + b.r + 0.5;
      }
      return true;
    }
    return false;
  }

  function collideBallPaddle(w, b, py) {
    var p = w.paddle;
    if (b.vy <= 0) return false;
    if (py + b.r < CFG.PADDLE_Y || b.y - b.r > CFG.PADDLE_Y + p.h) return false;
    if (b.x < p.x - p.w / 2 - b.r || b.x > p.x + p.w / 2 + b.r) return false;
    var off = clamp((b.x - p.x) / (p.w / 2), -1, 1);
    var speed = Math.hypot(b.vx, b.vy);
    var angle = -Math.PI / 2 + off * (Math.PI * 0.42);
    b.vx = Math.cos(angle) * speed;
    b.vy = Math.sin(angle) * speed;
    b.y = CFG.PADDLE_Y - b.r - 0.5;
    w.combo = 0;
    w.mult = 1;
    w.events.push('paddle');
    burst(w, b.x, CFG.PADDLE_Y, 190, 4, 120);
    if (p.stickyT > 0) {
      b.stuck = true;
      b.vx = 0; b.vy = 0;
    }
    return true;
  }

  function loseBall(w, idx) {
    w.balls.splice(idx, 1);
    w.stats.ballsLost++;
    w.combo = 0;
    w.mult = 1;
    if (w.balls.length === 0) {
      w.lives--;
      w.events.push('lose');
      shake(w, 6, 0.3);
      if (w.lives <= 0) {
        w.state = 'gameover';
        w.stateT = 0;
      } else {
        w.paddle.w = CFG.PADDLE_W;
        w.paddle.wideT = 0; w.paddle.laserT = 0; w.paddle.stickyT = 0;
        w.paddle.x = CFG.W / 2;
        serveBall(w);
        w.message = 'BALL LOST — ' + w.lives + (w.lives === 1 ? ' LIFE' : ' LIVES') + ' LEFT';
        w.messageT = 1.6;
      }
    }
  }

  // -- step -----------------------------------------------------------------
  function step(w, dt, input) {
    input = input || {};
    w.stateT += dt;
    w.levelTime += dt;
    if (w.messageT > 0) w.messageT -= dt;
    if (w.comboT > 0) {
      w.comboT -= dt;
      if (w.comboT <= 0) { w.combo = 0; w.mult = 1; }
    }
    if (w.doubleT > 0) w.doubleT -= dt;
    if (w.shakeT > 0) {
      w.shakeT -= dt;
      if (w.shakeT <= 0) w.shakeMag = 0;
    }
    var p = w.paddle;
    if (p.wideT > 0) { p.wideT -= dt; if (p.wideT <= 0) p.w = CFG.PADDLE_W; }
    if (p.laserT > 0) p.laserT -= dt;
    if (p.stickyT > 0) p.stickyT -= dt;
    if (p.laserCd > 0) p.laserCd -= dt;

    // Particles and floaters always animate.
    for (var i = w.particles.length - 1; i >= 0; i--) {
      var pt = w.particles[i];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vx *= (1 - 1.6 * dt); pt.vy *= (1 - 1.6 * dt);
      pt.life -= dt;
      if (pt.life <= 0) w.particles.splice(i, 1);
    }
    for (var j = w.floaters.length - 1; j >= 0; j--) {
      var fl = w.floaters[j];
      fl.y -= 34 * dt;
      fl.life -= dt;
      if (fl.life <= 0) w.floaters.splice(j, 1);
    }

    if (w.state === 'menu') {
      // Attract mode: the paddle chases the ball on its own.
      w.attractT += dt;
      var ab = w.balls[0];
      if (ab) {
        var target = clamp(ab.x, CFG.WALL_L + p.w / 2, CFG.WALL_R - p.w / 2);
        p.x += clamp(target - p.x, -CFG.PADDLE_SPEED * 0.7 * dt, CFG.PADDLE_SPEED * 0.7 * dt);
      }
      stepBalls(w, dt, true);
      if (input.serve) startGame(w);
      return;
    }

    if (w.state === 'levelclear') {
      stepBalls(w, dt, true);
      if (w.stateT > 2.4) nextLevel(w);
      return;
    }
    if (w.state === 'gameover' || w.state === 'victory') {
      stepBalls(w, dt, true);
      if (input.serve && w.stateT > 1.0) restart(w);
      return;
    }
    if (w.state === 'pause') {
      if (input.pause) { w.state = 'play'; w.stateT = 0; }
      return;
    }

    // --- play ---
    if (input.pause) { w.state = 'pause'; w.stateT = 0; return; }

    // Paddle movement: mouse wins, else keys.
    if (typeof input.mouseX === 'number') {
      p.x = clamp(input.mouseX, CFG.WALL_L + p.w / 2, CFG.WALL_R - p.w / 2);
    } else {
      var dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      p.moveDir = dir;
      p.x = clamp(p.x + dir * CFG.PADDLE_SPEED * dt,
        CFG.WALL_L + p.w / 2, CFG.WALL_R - p.w / 2);
    }

    // Laser fire.
    if (input.fire && p.laserT > 0 && p.laserCd <= 0) {
      p.laserCd = CFG.LASER_CD;
      w.lasers.push({ x: p.x - p.w / 2 + 10, y: CFG.PADDLE_Y - 6, vy: -CFG.LASER_SPEED });
      w.lasers.push({ x: p.x + p.w / 2 - 10, y: CFG.PADDLE_Y - 6, vy: -CFG.LASER_SPEED });
      w.events.push('laser');
    }

    // Serve a stuck ball.
    if (input.serve) {
      for (var s = 0; s < w.balls.length; s++) {
        var sb = w.balls[s];
        if (sb.stuck) {
          sb.stuck = false;
          var sp = ballSpeed(w);
          var a = -Math.PI / 2 + (w.rng() - 0.5) * 0.7;
          sb.vx = Math.cos(a) * sp;
          sb.vy = Math.sin(a) * sp;
        }
      }
    }

    // Stuck balls ride the paddle.
    for (var k = 0; k < w.balls.length; k++) {
      var bk = w.balls[k];
      if (bk.stuck) { bk.x = p.x; bk.y = CFG.PADDLE_Y - bk.r - 1; }
    }

    stepBalls(w, dt, false);
    stepLasers(w, dt);
    stepPowerups(w, dt);

    // The level-10 core brick drifts.
    if (w.level === 10) {
      for (var c = 0; c < w.bricks.length; c++) {
        var core = w.bricks[c];
        if (core.kind === 'core') {
          core.x = (CFG.W - core.w) / 2 + Math.sin(w.levelTime * 0.7) * 320;
        }
      }
    }
  }

  function stepBalls(w, dt, ghost) {
    for (var i = w.balls.length - 1; i >= 0; i--) {
      var b = w.balls[i];
      if (b.stuck) continue;
      var px = b.x, py = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      // Walls.
      if (b.x - b.r < CFG.WALL_L) { b.x = CFG.WALL_L + b.r; b.vx = Math.abs(b.vx); w.events.push('wall'); }
      if (b.x + b.r > CFG.WALL_R) { b.x = CFG.WALL_R - b.r; b.vx = -Math.abs(b.vx); w.events.push('wall'); }
      if (b.y - b.r < CFG.WALL_T) { b.y = CFG.WALL_T + b.r; b.vy = Math.abs(b.vy); w.events.push('wall'); }
      // Paddle and bricks only in real play; attract / intermission balls
      // are ghosts that just bounce around the field.
      if (!ghost) collideBallPaddle(w, b, py);
      if (!ghost) collideBallBrick(w, b, px, py);
      if (w.state !== 'play' && w.state !== 'menu') return;
      // Fell out.
      if (b.y - b.r > CFG.WALL_B + 30) {
        if (ghost) {
          // Attract mode: recycle the ball.
          b.y = CFG.WALL_T + 60;
          b.vy = Math.abs(b.vy);
        } else {
          loseBall(w, i);
          if (w.state !== 'play') return;
        }
      }
    }
  }

  function stepLasers(w, dt) {
    for (var i = w.lasers.length - 1; i >= 0; i--) {
      var l = w.lasers[i];
      l.y += l.vy * dt;
      if (l.y < CFG.WALL_T) { w.lasers.splice(i, 1); continue; }
      for (var j = 0; j < w.bricks.length; j++) {
        var br = w.bricks[j];
        if (l.x >= br.x && l.x <= br.x + br.w && l.y >= br.y && l.y <= br.y + br.h) {
          damageBrick(w, br, 1, false);
          w.lasers.splice(i, 1);
          break;
        }
      }
      if (w.state !== 'play') return;
    }
  }

  function stepPowerups(w, dt) {
    var p = w.paddle;
    for (var i = w.powerups.length - 1; i >= 0; i--) {
      var pu = w.powerups[i];
      pu.t += dt;
      pu.y += pu.vy * dt;
      pu.x += Math.sin(pu.t * 3) * 24 * dt;
      if (pu.y > CFG.WALL_B + 20) { w.powerups.splice(i, 1); continue; }
      if (pu.y > CFG.PADDLE_Y - 8 && pu.y < CFG.PADDLE_Y + p.h + 8 &&
        pu.x > p.x - p.w / 2 - 12 && pu.x < p.x + p.w / 2 + 12) {
        applyPowerup(w, pu.kind);
        w.powerups.splice(i, 1);
      }
    }
  }

  function startGame(w) {
    w.state = 'play';
    w.stateT = 0;
    w.level = 1;
    w.score = 0;
    w.lives = CFG.LIVES_START;
    w.combo = 0; w.comboT = 0; w.mult = 1;
    w.bricks = buildLevel(w, 1);
    w.powerups = [];
    w.lasers = [];
    w.paddle.w = CFG.PADDLE_W;
    w.paddle.x = CFG.W / 2;
    w.levelTime = 0;
    serveBall(w);
    w.message = 'LEVEL 1';
    w.messageT = 1.6;
  }

  function restart(w) {
    w.stats = { bricksBroken: 0, powerupsCaught: 0, ballsLost: 0, maxCombo: 0 };
    startGame(w);
  }

  var api = {
    createWorld: createWorld,
    step: step,
    buildLevel: buildLevel,
    damageBrick: damageBrick,
    applyPowerup: applyPowerup,
    breakableLeft: breakableLeft,
    startGame: startGame,
    serveBall: serveBall,
    clamp: clamp
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NeonWorld = api;
})(typeof window !== 'undefined' ? window : globalThis);
