// config.js — NEON BREAKER tuning constants (one place, no magic numbers elsewhere).
(function (root) {
  'use strict';

  var CFG = {
    W: 1280,
    H: 720,

    // Playfield walls (inside the frame).
    WALL_L: 36,
    WALL_R: 1244,
    WALL_T: 84,
    WALL_B: 700,

    // Paddle.
    PADDLE_W: 148,
    PADDLE_W_WIDE: 220,
    PADDLE_H: 16,
    PADDLE_Y: 668,
    PADDLE_SPEED: 780,

    // Ball.
    BALL_R: 9,
    BALL_SPEED: 520,
    BALL_SPEED_MAX: 940,
    BALL_SPEED_PER_LEVEL: 22,
    BALL_SERVE_VX: 140,

    // Bricks.
    BRICK_W: 86,
    BRICK_H: 26,
    BRICK_GAP: 8,
    BRICK_TOP: 128,

    // Rules.
    LIVES_START: 3,
    LEVELS: 10,
    POWERUP_DROP_CHANCE: 0.16,
    POWERUP_FALL_SPEED: 190,
    COMBO_WINDOW: 4.0,
    COMBO_STEP: 4,
    COMBO_MULT_MAX: 6,
    LEVEL_CLEAR_BONUS: 500,
    LIFE_BONUS: 250,
    DOUBLE_SCORE_TIME: 12,

    // Laser (paddle cannon).
    LASER_CD: 0.28,
    LASER_SPEED: 900,
    LASER_LEN: 26,

    // Particles / juice.
    PARTICLE_MAX: 420,
    SHAKE_MAX: 9,

    // Colours (neon palette).
    COLORS: {
      bg0: '#05010f',
      bg1: '#0d0233',
      wall: '#2a1a6e',
      wallGlow: '#7b5cff',
      paddle: '#00f0ff',
      paddleWide: '#00ffa3',
      ball: '#ffffff',
      ballFire: '#ff9d00',
      text: '#eaf6ff',
      dim: '#8fa8d8',
      gold: '#ffd23e',
      pink: '#ff2e88',
      cyan: '#00f0ff',
      green: '#39ff88',
      orange: '#ff9d00',
      red: '#ff3b30',
      violet: '#b967ff'
    },

    // Brick hues per row (classic arcade rainbow, top row hottest).
    ROW_HUES: [0, 28, 52, 96, 160, 190, 220, 275, 315, 340],

    // Score per brick kind.
    SCORE: { normal: 50, tough: 120, hard: 200, bomb: 150, steel: 0, core: 1000 }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = CFG;
  root.NeonConfig = CFG;
})(typeof window !== 'undefined' ? window : globalThis);
