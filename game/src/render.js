// render.js — canvas drawing for NEON BREAKER. Reads the world, draws
// every frame. No game logic here: same world, same picture.
(function (root) {
  'use strict';

  var CFG = root.NeonConfig ||
    (typeof require !== 'undefined' ? require('./config.js') : null);

  var POWERUP_STYLE = {
    wide: { label: 'W', color: '#39ff88', name: 'WIDE' },
    multi: { label: '3', color: '#00f0ff', name: 'MULTI' },
    laser: { label: 'L', color: '#ffd23e', name: 'LASER' },
    slow: { label: 'S', color: '#b967ff', name: 'SLOW' },
    fire: { label: 'F', color: '#ff9d00', name: 'FIRE' },
    life: { label: '+', color: '#ff5d8f', name: 'LIFE' },
    sticky: { label: 'M', color: '#ff2e88', name: 'STICK' },
    double: { label: '2', color: '#ffd23e', name: '2X' }
  };

  function hsl(h, s, l) { return 'hsl(' + h + ',' + s + '%,' + l + '%)'; }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBackground(ctx, w, t) {
    var g = ctx.createLinearGradient(0, 0, 0, CFG.H);
    g.addColorStop(0, CFG.COLORS.bg1);
    g.addColorStop(1, CFG.COLORS.bg0);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CFG.W, CFG.H);
    // Starfield (fixed pseudo-random dots, twinkle by time).
    ctx.save();
    for (var i = 0; i < 90; i++) {
      var sx = (i * 137.5) % CFG.W;
      var sy = (i * 89.3) % CFG.H;
      var tw = 0.25 + 0.35 * Math.abs(Math.sin(t * 0.7 + i));
      ctx.globalAlpha = tw;
      ctx.fillStyle = i % 7 === 0 ? '#7b5cff' : '#cfe6ff';
      ctx.fillRect(sx, sy, i % 11 === 0 ? 3 : 2, i % 11 === 0 ? 3 : 2);
    }
    ctx.restore();
    // Horizon grid glow at the bottom.
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#7b5cff';
    ctx.lineWidth = 1;
    for (var gx = 0; gx <= CFG.W; gx += 64) {
      ctx.beginPath(); ctx.moveTo(gx, CFG.H - 90); ctx.lineTo(gx, CFG.H); ctx.stroke();
    }
    ctx.restore();
    // Walls.
    ctx.save();
    ctx.strokeStyle = CFG.COLORS.wallGlow;
    ctx.shadowColor = CFG.COLORS.wallGlow;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(CFG.WALL_L, CFG.WALL_T);
    ctx.lineTo(CFG.WALL_L, CFG.WALL_B);
    ctx.moveTo(CFG.WALL_R, CFG.WALL_T);
    ctx.lineTo(CFG.WALL_R, CFG.WALL_B);
    ctx.moveTo(CFG.WALL_L, CFG.WALL_T);
    ctx.lineTo(CFG.WALL_R, CFG.WALL_T);
    ctx.stroke();
    ctx.restore();
  }

  function drawBricks(ctx, w) {
    for (var i = 0; i < w.bricks.length; i++) {
      var b = w.bricks[i];
      var base = b.kind === 'steel' ? '#3a3f5c' :
        b.kind === 'core' ? '#ff2e88' : hsl(b.hue, 95, 58);
      var light = b.kind === 'steel' ? '#565d80' :
        b.kind === 'core' ? '#ff7ab8' : hsl(b.hue, 100, 72);
      ctx.save();
      ctx.shadowColor = base;
      ctx.shadowBlur = b.kind === 'core' ? 22 : 10;
      ctx.fillStyle = base;
      roundRect(ctx, b.x, b.y, b.w, b.h, 5);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = light;
      roundRect(ctx, b.x + 2, b.y + 2, b.w - 4, 7, 3);
      ctx.fill();
      // HP pips for tough bricks.
      if (b.maxHp > 1 && b.kind !== 'core') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(b.hp), b.x + b.w / 2, b.y + b.h / 2 + 4);
      }
      if (b.kind === 'core') {
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('CORE ' + b.hp, b.x + b.w / 2, b.y + b.h / 2 + 1);
      }
      if (b.kind === 'bomb') {
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 15px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✹', b.x + b.w / 2, b.y + b.h / 2 + 1);
      }
      ctx.restore();
    }
  }

  function drawPaddle(ctx, w) {
    var p = w.paddle;
    ctx.save();
    ctx.shadowColor = p.w > CFG.PADDLE_W ? CFG.COLORS.paddleWide : CFG.COLORS.paddle;
    ctx.shadowBlur = 18;
    var grad = ctx.createLinearGradient(p.x - p.w / 2, 0, p.x + p.w / 2, 0);
    grad.addColorStop(0, '#0088aa');
    grad.addColorStop(0.5, '#eafcff');
    grad.addColorStop(1, '#0088aa');
    ctx.fillStyle = grad;
    roundRect(ctx, p.x - p.w / 2, CFG.PADDLE_Y, p.w, p.h, 8);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Laser barrels while armed.
    if (p.laserT > 0) {
      ctx.fillStyle = '#ffd23e';
      ctx.fillRect(p.x - p.w / 2 + 7, CFG.PADDLE_Y - 10, 6, 10);
      ctx.fillRect(p.x + p.w / 2 - 13, CFG.PADDLE_Y - 10, 6, 10);
    }
    // Sticky glow.
    if (p.stickyT > 0) {
      ctx.strokeStyle = 'rgba(255,46,136,0.9)';
      ctx.lineWidth = 2;
      roundRect(ctx, p.x - p.w / 2 - 3, CFG.PADDLE_Y - 3, p.w + 6, p.h + 6, 10);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBalls(ctx, w, t) {
    for (var i = 0; i < w.balls.length; i++) {
      var b = w.balls[i];
      ctx.save();
      // Trail.
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = b.fire ? CFG.COLORS.ballFire : CFG.COLORS.cyan;
      ctx.lineWidth = b.r;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x - b.vx * 0.03, b.y - b.vy * 0.03);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.shadowColor = b.fire ? CFG.COLORS.ballFire : '#ffffff';
      ctx.shadowBlur = 20;
      var g = ctx.createRadialGradient(
        b.x - 3, b.y - 3, 1, b.x, b.y, b.r + 2);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.6, b.fire ? '#ffb84d' : '#bdf3ff');
      g.addColorStop(1, b.fire ? '#ff5d00' : '#00b7d4');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPowerups(ctx, w, t) {
    for (var i = 0; i < w.powerups.length; i++) {
      var pu = w.powerups[i];
      var st = POWERUP_STYLE[pu.kind];
      ctx.save();
      ctx.translate(pu.x, pu.y);
      ctx.shadowColor = st.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = 'rgba(5,1,20,0.9)';
      ctx.strokeStyle = st.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = st.color;
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.label, 0, 1);
      ctx.restore();
    }
  }

  function drawLasers(ctx, w) {
    ctx.save();
    ctx.strokeStyle = '#ffe27a';
    ctx.shadowColor = '#ffd23e';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (var i = 0; i < w.lasers.length; i++) {
      var l = w.lasers[i];
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(l.x, l.y + CFG.LASER_LEN);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles(ctx, w) {
    ctx.save();
    for (var i = 0; i < w.particles.length; i++) {
      var p = w.particles[i];
      ctx.globalAlpha = Math.max(p.life / p.maxLife, 0);
      ctx.fillStyle = hsl(p.hue, 100, 65);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.life / p.maxLife), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFloaters(ctx, w) {
    ctx.save();
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < w.floaters.length; i++) {
      var f = w.floaters[i];
      ctx.globalAlpha = Math.min(f.life * 1.4, 1);
      ctx.fillStyle = hsl(f.hue, 100, 70);
      ctx.shadowColor = hsl(f.hue, 100, 60);
      ctx.shadowBlur = 8;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  function drawHud(ctx, w, hiScore) {
    ctx.save();
    ctx.textBaseline = 'top';
    ctx.fillStyle = CFG.COLORS.text;
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('SCORE ' + String(w.score).padStart(6, '0'), 48, 22);
    ctx.textAlign = 'center';
    ctx.fillStyle = CFG.COLORS.dim;
    ctx.font = 'bold 18px monospace';
    ctx.fillText('HI ' + String(Math.max(hiScore, w.score)).padStart(6, '0'), CFG.W / 2, 26);
    ctx.textAlign = 'right';
    ctx.fillStyle = CFG.COLORS.text;
    ctx.font = 'bold 22px monospace';
    ctx.fillText('LEVEL ' + w.level + ' / ' + CFG.LEVELS, CFG.W - 48, 22);
    // Lives as little paddles.
    ctx.textAlign = 'left';
    ctx.fillStyle = CFG.COLORS.pink;
    ctx.font = 'bold 20px monospace';
    var lives = '';
    for (var i = 0; i < w.lives; i++) lives += '▬ ';
    ctx.fillText(lives, 48, 52);
    // Combo + double-score badges.
    if (w.mult > 1) {
      ctx.textAlign = 'center';
      ctx.fillStyle = CFG.COLORS.gold;
      ctx.shadowColor = CFG.COLORS.gold;
      ctx.shadowBlur = 10;
      ctx.font = 'bold 24px monospace';
      ctx.fillText('COMBO x' + w.mult, CFG.W / 2, 52);
      ctx.shadowBlur = 0;
    }
    if (w.doubleT > 0) {
      ctx.textAlign = 'right';
      ctx.fillStyle = CFG.COLORS.gold;
      ctx.font = 'bold 18px monospace';
      ctx.fillText('2X SCORE ' + Math.ceil(w.doubleT) + 's', CFG.W - 48, 52);
    }
    ctx.restore();
  }

  function centerText(ctx, text, y, font, color, glow) {
    ctx.save();
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 24; }
    ctx.fillStyle = color;
    ctx.fillText(text, CFG.W / 2, y);
    ctx.restore();
  }

  function drawOverlays(ctx, w, t, hiScore) {
    if (w.state === 'menu') {
      ctx.save();
      ctx.fillStyle = 'rgba(3,0,16,0.55)';
      ctx.fillRect(0, 0, CFG.W, CFG.H);
      ctx.restore();
      centerText(ctx, 'NEON', 218, 'bold 110px monospace', '#00f0ff', true);
      centerText(ctx, 'BREAKER', 318, 'bold 110px monospace', '#ff2e88', true);
      centerText(ctx, 'THE ARCADE BRICK-BREAKER', 392, 'bold 22px monospace', CFG.COLORS.text, false);
      centerText(ctx, '◀ ▶ / MOUSE — move    SPACE — launch / fire    P — pause    M — mute', 452, 'bold 18px monospace', CFG.COLORS.dim, false);
      var pulse = 0.8 + 0.2 * Math.sin(t * 3);
      ctx.save();
      ctx.globalAlpha = pulse;
      centerText(ctx, 'PRESS SPACE OR CLICK TO PLAY', 512, 'bold 26px monospace', CFG.COLORS.gold, true);
      ctx.restore();
      centerText(ctx, '10 LEVELS · POWER-UPS · COMBOS · BOSS CORE', 560, 'bold 16px monospace', CFG.COLORS.dim, false);
    } else if (w.state === 'pause') {
      ctx.save();
      ctx.fillStyle = 'rgba(3,0,16,0.6)';
      ctx.fillRect(0, 0, CFG.W, CFG.H);
      ctx.restore();
      centerText(ctx, 'PAUSED', 330, 'bold 72px monospace', CFG.COLORS.text, true);
      centerText(ctx, 'P — resume', 420, 'bold 20px monospace', CFG.COLORS.dim, false);
    } else if (w.state === 'levelclear') {
      centerText(ctx, 'LEVEL ' + w.level + ' CLEAR!', 300, 'bold 64px monospace', CFG.COLORS.green, true);
      centerText(ctx, 'BONUS +' + (CFG.LEVEL_CLEAR_BONUS + w.lives * CFG.LIFE_BONUS), 380, 'bold 28px monospace', CFG.COLORS.gold, false);
    } else if (w.state === 'gameover') {
      ctx.save();
      ctx.fillStyle = 'rgba(10,0,8,0.62)';
      ctx.fillRect(0, 0, CFG.W, CFG.H);
      ctx.restore();
      centerText(ctx, 'GAME OVER', 300, 'bold 84px monospace', CFG.COLORS.red, true);
      centerText(ctx, 'SCORE ' + w.score + '   ·   BEST ' + Math.max(hiScore, w.score), 390, 'bold 24px monospace', CFG.COLORS.text, false);
      centerText(ctx, 'BRICKS ' + w.stats.bricksBroken + ' · MAX COMBO x' + w.stats.maxCombo + ' · POWER-UPS ' + w.stats.powerupsCaught, 432, 'bold 18px monospace', CFG.COLORS.dim, false);
      centerText(ctx, 'PRESS SPACE TO PLAY AGAIN', 500, 'bold 22px monospace', CFG.COLORS.gold, false);
    } else if (w.state === 'victory') {
      ctx.save();
      ctx.fillStyle = 'rgba(3,0,16,0.55)';
      ctx.fillRect(0, 0, CFG.W, CFG.H);
      ctx.restore();
      centerText(ctx, 'YOU BEAT THE CORE!', 280, 'bold 64px monospace', CFG.COLORS.gold, true);
      centerText(ctx, 'ALL 10 LEVELS CLEARED', 360, 'bold 26px monospace', CFG.COLORS.text, false);
      centerText(ctx, 'SCORE ' + w.score + '   ·   BEST ' + Math.max(hiScore, w.score), 410, 'bold 24px monospace', CFG.COLORS.text, false);
      centerText(ctx, 'PRESS SPACE TO PLAY AGAIN', 480, 'bold 22px monospace', CFG.COLORS.gold, false);
    }
    // Transient centre message (LEVEL 1, BALL LOST...).
    if (w.messageT > 0 && w.message) {
      ctx.save();
      ctx.globalAlpha = Math.min(w.messageT, 1);
      centerText(ctx, w.message, CFG.H / 2 - 60, 'bold 40px monospace', CFG.COLORS.text, true);
      ctx.restore();
    }
    // "Serve" hint while a ball is stuck.
    if (w.state === 'play') {
      var stuck = false;
      for (var i = 0; i < w.balls.length; i++) if (w.balls[i].stuck) stuck = true;
      if (stuck) {
        ctx.save();
        ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 4);
        centerText(ctx, 'SPACE / CLICK TO LAUNCH', CFG.PADDLE_Y - 52, 'bold 20px monospace', CFG.COLORS.dim, false);
        ctx.restore();
      }
    }
  }

  function render(ctx, w, t, hiScore) {
    ctx.save();
    if (w.shakeT > 0 && w.shakeMag > 0) {
      var m = w.shakeMag * (w.shakeT / 0.3);
      ctx.translate((Math.random() - 0.5) * 2 * m, (Math.random() - 0.5) * 2 * m);
    }
    drawBackground(ctx, w, t);
    drawBricks(ctx, w);
    drawPowerups(ctx, w, t);
    drawLasers(ctx, w);
    drawPaddle(ctx, w);
    drawBalls(ctx, w, t);
    drawParticles(ctx, w);
    drawFloaters(ctx, w);
    ctx.restore();
    drawHud(ctx, w, hiScore);
    drawOverlays(ctx, w, t, hiScore);
  }

  var api = { render: render, POWERUP_STYLE: POWERUP_STYLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NeonRender = api;
})(typeof window !== 'undefined' ? window : globalThis);
