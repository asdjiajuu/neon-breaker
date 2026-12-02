// audio.js — all sound effects synthesized with WebAudio. No assets,
// no network. Silently inert when there is no browser audio (Node tests).
(function (root) {
  'use strict';

  function createAudio() {
    var ctx = null;
    var muted = false;
    var api = {
      get muted() { return muted; },
      toggleMute: function () {
        muted = !muted;
        return muted;
      },
      ensure: function () {
        if (typeof window === 'undefined') return;
        if (!ctx) {
          try {
            var AC = window.AudioContext || window.webkitAudioContext;
            if (AC) ctx = new AC();
          } catch (e) { ctx = null; }
        }
        if (ctx && ctx.state === 'suspended') ctx.resume();
      },
      // One short oscillator blip: freq sweep, tiny gain envelope.
      blip: function (f0, f1, dur, type, vol) {
        if (muted || !ctx) return;
        try {
          var t = ctx.currentTime;
          var o = ctx.createOscillator();
          var g = ctx.createGain();
          o.type = type || 'square';
          o.frequency.setValueAtTime(f0, t);
          o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
          g.gain.setValueAtTime(vol || 0.08, t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          o.connect(g).connect(ctx.destination);
          o.start(t);
          o.stop(t + dur + 0.02);
        } catch (e) { /* audio is best-effort */ }
      },
      play: function (name) {
        if (muted || !ctx) return;
        if (name === 'paddle') api.blip(320, 520, 0.07, 'square', 0.06);
        else if (name === 'brick') api.blip(660, 340, 0.06, 'triangle', 0.09);
        else if (name === 'wall') api.blip(180, 140, 0.05, 'square', 0.04);
        else if (name === 'laser') api.blip(880, 220, 0.12, 'sawtooth', 0.05);
        else if (name === 'lose') { api.blip(320, 60, 0.5, 'sawtooth', 0.09); }
        else if (name === 'clear') {
          [523, 659, 784, 1047].forEach(function (f, i) {
            setTimeout(function () { api.blip(f, f, 0.16, 'triangle', 0.09); }, i * 90);
          });
        } else if (name === 'boss') {
          api.blip(120, 40, 0.4, 'sawtooth', 0.12);
          api.blip(1200, 300, 0.25, 'square', 0.06);
        } else if (name === 'power') {
          [440, 554, 659, 880].forEach(function (f, i) {
            setTimeout(function () { api.blip(f, f, 0.1, 'sine', 0.08); }, i * 55);
          });
        } else if (name === 'life') {
          [392, 523, 659, 784, 1047].forEach(function (f, i) {
            setTimeout(function () { api.blip(f, f, 0.14, 'triangle', 0.08); }, i * 70);
          });
        }
      }
    };
    return api;
  }

  var api = { createAudio: createAudio };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NeonAudio = api;
})(typeof window !== 'undefined' ? window : globalThis);
