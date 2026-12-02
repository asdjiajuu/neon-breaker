// main.js — NEON BREAKER glue: input, fixed-step loop, sound cues,
// high score, and the `?shot=` staging hook for screenshots.
(function () {
  'use strict';

  var CFG = window.NeonConfig;
  var World = window.NeonWorld;
  var Render = window.NeonRender;
  var Audio = window.NeonAudio;
  var Shots = window.NeonShots;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  canvas.width = CFG.W;
  canvas.height = CFG.H;

  var params = new URLSearchParams(window.location.search);
  var seedParam = params.get('seed');
  var seed = seedParam ? parseInt(seedParam, 10) >>> 0 : (Date.now() % 2147483647);
  var shot = params.get('shot');

  var world = World.createWorld(seed);
  var audio = Audio.createAudio();
  var hiScore = 0;
  try { hiScore = parseInt(window.localStorage.getItem('neon-breaker-hi') || '0', 10) || 0; } catch (e) { hiScore = 0; }

  var keys = {};
  var mouseX = null;
  var mouseSeen = false;
  var lastT = performance.now();
  var acc = 0;
  var STEP = 1 / 120;
  var shotFrames = 0;
  var shotReady = false;

  if (shot) {
    shotFrames = Shots.stage(world, shot);
    world.events.length = 0;
  }

  function saveHi() {
    if (world.score > hiScore) {
      hiScore = world.score;
      try { window.localStorage.setItem('neon-breaker-hi', String(hiScore)); } catch (e) { /* ignore */ }
    }
  }

  function drainEvents() {
    for (var i = 0; i < world.events.length; i++) {
      var e = world.events[i];
      if (e === 'paddle') audio.play('paddle');
      else if (e === 'brick') audio.play('brick');
      else if (e === 'wall') audio.play('wall');
      else if (e === 'laser') audio.play('laser');
      else if (e === 'lose') audio.play('lose');
      else if (e === 'clear') audio.play('clear');
      else if (e === 'boss') audio.play('boss');
      else if (e === 'power' || e === 'life') audio.play(e === 'life' ? 'life' : 'power');
    }
    world.events.length = 0;
  }

  function readInput() {
    return {
      left: !!keys.ArrowLeft || !!keys.KeyA,
      right: !!keys.ArrowRight || !!keys.KeyD,
      mouseX: mouseSeen ? mouseX : null,
      fire: !!keys.Space,
      serve: consumeServe(),
      pause: consumePause()
    };
  }

  var serveQueued = false;
  var pauseQueued = false;
  function consumeServe() { var v = serveQueued; serveQueued = false; return v; }
  function consumePause() { var v = pauseQueued; pauseQueued = false; return v; }

  window.addEventListener('keydown', function (ev) {
    if (ev.code === 'Space' || ev.code.startsWith('Arrow')) ev.preventDefault();
    if (ev.repeat) return;
    keys[ev.code] = true;
    audio.ensure();
    if (ev.code === 'Space') serveQueued = true;
    if (ev.code === 'KeyP') pauseQueued = true;
    if (ev.code === 'KeyM') audio.toggleMute();
    if (ev.code === 'KeyR' && (world.state === 'gameover' || world.state === 'victory')) serveQueued = true;
  });
  window.addEventListener('keyup', function (ev) { keys[ev.code] = false; });

  function pointerX(ev) {
    var r = canvas.getBoundingClientRect();
    return (ev.clientX - r.left) * (CFG.W / r.width);
  }
  canvas.addEventListener('mousemove', function (ev) { mouseX = pointerX(ev); mouseSeen = true; });
  canvas.addEventListener('mousedown', function (ev) {
    mouseX = pointerX(ev); mouseSeen = true;
    audio.ensure();
    serveQueued = true;
  });
  canvas.addEventListener('touchstart', function (ev) {
    ev.preventDefault();
    var t = ev.touches[0];
    mouseX = pointerX(t); mouseSeen = true;
    audio.ensure();
    serveQueued = true;
  }, { passive: false });
  canvas.addEventListener('touchmove', function (ev) {
    ev.preventDefault();
    mouseX = pointerX(ev.touches[0]); mouseSeen = true;
  }, { passive: false });

  function frame(now) {
    var dt = Math.min((now - lastT) / 1000, 0.1);
    lastT = now;
    if (shot) {
      // Staged screenshot: step a fixed number of frames, then hold.
      if (shotFrames > 0) {
        World.step(world, STEP, { left: false, right: false, mouseX: null, fire: false, serve: false, pause: false });
        shotFrames--;
        if (shotFrames === 0) {
          shotReady = true;
          window.__shotReady = true;
        }
      }
      Render.render(ctx, world, now / 1000, hiScore);
      if (!shotReady) requestAnimationFrame(frame);
      return;
    }
    acc += dt;
    var n = 0;
    while (acc >= STEP && n < 12) {
      World.step(world, STEP, readInput());
      drainEvents();
      saveHi();
      acc -= STEP;
      n++;
    }
    if (n === 12) acc = 0;
    Render.render(ctx, world, now / 1000, hiScore);
    requestAnimationFrame(frame);
  }

  window.__neon = { world: world, CFG: CFG };
  requestAnimationFrame(frame);
})();
