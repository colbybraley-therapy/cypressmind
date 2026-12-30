/* ───────────────────────────────────────────────────────────────
   Zen Breathing Garden – sound
   Synthesised with Web Audio, so there are no files to load. Each space has
   only its own quiet sound, and nothing plays over it:
     koi      small, muted ripples lapping     sky   a light breeze
     flower   the fountain trickling           tea   a few birds in the garden
     sand     nothing but the rake             lantern   embers settling
     bamboo   wind passing through bamboo      hub   still air, a far-off bird
─────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';
  var LEVEL = 1.4, AHEAD = 2.5;
  var ctx, master, noise, bed = null, spot = 'hub', muted = false, scrape;
  try { muted = localStorage.getItem('cm-garden-muted') === '1'; } catch (e) {}
  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* Must first be called from a tap: browsers block audio until then */
  function unlock() {
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      setup(new AC());
      setInterval(function () { if (bed && ctx.state === 'running') plan(ctx.currentTime + AHEAD); }, 700);
      document.addEventListener('visibilitychange', function () { if (document.hidden) ctx.suspend(); else ctx.resume(); });
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  function setup(c) {
    ctx = c; master = ctx.createGain(); master.gain.value = muted ? 0 : LEVEL; master.connect(ctx.destination);
    // soft, even noise: the raw material for wind, water and sand
    var n = Math.round(ctx.sampleRate * 7), d, i, b0 = 0, b1 = 0, b2 = 0, w;
    noise = ctx.createBuffer(1, n, ctx.sampleRate); d = noise.getChannelData(0);
    for (i = 0; i < n; i++) { w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16; }
    for (i = 0; i < 6000; i++) d[i] = d[i] * (i / 6000) + d[n - 6000 + i] * (1 - i / 6000);
    place(spot);
  }

  /* A steady strand of filtered noise. Its loudness is moved by the planner */
  function strand(out, type, freq, q, level) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = level;
    s.connect(f); f.connect(g); g.connect(out); s.start(0, Math.random() * 5);
    return { src: s, f: f.frequency, g: g.gain };
  }
  function note(out, at, f0, f1, dur, level, rise) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + (rise || 0.006)); g.gain.setTargetAtTime(0, at + (rise || 0.006), dur * 0.3);
    o.connect(g); g.connect(out); o.start(at); o.stop(at + dur * 2);
  }
  function through(out, type, freq) { var f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.connect(out); return f; }

  /* A far bird: a short phrase of whistled notes, softened by distance */
  function bird(b, at, level) {
    var kind = Math.floor(Math.random() * 3), base = rnd(2300, 3300), n, i, t = at;
    if (kind === 0) for (i = 0, n = 2 + Math.floor(rnd(0, 2)); i < n; i++, t += 0.26) note(b.out, t, base * 1.12, base * 0.9, 0.15, level, 0.03);
    else if (kind === 1) for (i = 0, n = 4 + Math.floor(rnd(0, 4)); i < n; i++, t += 0.105) note(b.out, t, base * (1 + (i % 2) * 0.1), base * (1.14 + (i % 2) * 0.1), 0.06, level * (0.6 + 0.4 * Math.sin((i + 1) / (n + 1) * Math.PI)), 0.015);
    else { note(b.out, t, base * 0.86, base, 0.24, level * 0.8, 0.06); note(b.out, t + 0.36, base * 1.1, base * 0.98, 0.3, level * 0.7, 0.05); }
  }

  /* Each space: start() lays down its strands; next(b, t) plays one small
     event at time t and returns how long until the one after it */
  var SPACES = {
    hub: {
      start: function (b) { b.air = strand(b.out, 'lowpass', 340, 0.2, 0.022); b.out = through(b.out, 'lowpass', 3000); },
      first: 7, next: function (b, t) { bird(b, t, 0.0045); return rnd(11, 22); },
    },
    koi: {
      start: function (b) { b.a = strand(b.out, 'lowpass', 300, 0.3, 0.02); b.b = strand(b.out, 'bandpass', 560, 0.7, 0); b.soft = through(b.out, 'lowpass', 700); },
      first: 0.3, next: function (b, t) {                             // one small wave reaches the stones and slips back
        var up = rnd(0.5, 0.9), back = rnd(0.7, 1.1), k = rnd(0.05, 0.1);
        b.b.g.setTargetAtTime(k, t, up * 0.45); b.b.f.setTargetAtTime(rnd(480, 680), t, up * 0.5);
        b.b.g.setTargetAtTime(0.006, t + up, back * 0.5); b.b.f.setTargetAtTime(330, t + up, back * 0.6);
        if (Math.random() < 0.4) note(b.soft, t + up + rnd(0, 0.3), rnd(230, 330), rnd(360, 480), 0.09, 0.013, 0.012);
        return up + back + rnd(0.2, 1.3);
      },
    },
    flower: {
      start: function (b) { b.fall = strand(b.out, 'bandpass', 1500, 0.5, 0.013); b.pool = strand(b.out, 'lowpass', 420, 0.3, 0.014); b.soft = through(b.out, 'lowpass', 2400); },
      first: 0.1, next: function (b, t) {                             // drops: tiny bubbles that rise in pitch as they close
        var f = 420 * Math.pow(2, rnd(0, 1.7)), d = rnd(0.025, 0.07);
        note(b.soft, t, f, f * rnd(1.15, 1.5), d, rnd(0.004, 0.017), 0.004);
        return Math.random() < 0.2 ? rnd(0.12, 0.3) : rnd(0.025, 0.11);
      },
    },
    sand: { start: function () {} },
    bamboo: {
      start: function (b) { b.low = strand(b.out, 'bandpass', 420, 0.5, 0.012); b.leaf = strand(b.out, 'bandpass', 2700, 0.5, 0.003); b.pipe = strand(b.out, 'bandpass', 610, 9, 0.01); },
      first: 0.4, next: function (b, t) {                             // a gust: the stalks hum, then the leaves answer
        var up = rnd(1.6, 3), k = rnd(0.45, 1);
        b.low.g.setTargetAtTime(0.045 * k, t, up * 0.5); b.leaf.g.setTargetAtTime(0.026 * k, t + 0.5, up * 0.5); b.pipe.g.setTargetAtTime(0.06 * k, t, up * 0.5); b.pipe.f.setTargetAtTime(rnd(540, 700), t, up);
        b.low.g.setTargetAtTime(0.012, t + up, 1.5); b.leaf.g.setTargetAtTime(0.003, t + up + 0.4, 1.3); b.pipe.g.setTargetAtTime(0.008, t + up, 1.4);
        if (Math.random() < 0.45) { var f = rnd(300, 430), at = t + up * rnd(0.6, 1.1); note(b.out, at, f, f * 0.97, 0.1, 0.012); if (Math.random() < 0.5) note(b.out, at + rnd(0.14, 0.3), f * 1.19, f * 1.16, 0.09, 0.007); }
        return up + rnd(2.5, 5);
      },
    },
    lantern: {
      start: function (b) { b.a = strand(b.out, 'lowpass', 190, 0.3, 0.035); b.soft = through(b.out, 'lowpass', 1800); },
      first: 2, next: function (b, t) { for (var i = 0, n = 1 + Math.floor(rnd(0, 3)); i < n; i++) note(b.soft, t + i * rnd(0.05, 0.2), rnd(700, 1500), rnd(300, 600), 0.014, rnd(0.006, 0.014), 0.002); return rnd(1.6, 5); },
    },
    sky: {
      start: function (b) { b.a = strand(b.out, 'lowpass', 380, 0.2, 0.02); b.b = strand(b.out, 'bandpass', 850, 0.4, 0.004); },
      first: 0.5, next: function (b, t) { var up = rnd(2.4, 4), k = rnd(0.5, 1); b.a.g.setTargetAtTime(0.055 * k, t, up * 0.5); b.b.g.setTargetAtTime(0.02 * k, t, up * 0.5); b.b.f.setTargetAtTime(rnd(700, 1050), t, up); b.a.g.setTargetAtTime(0.018, t + up, 2); b.b.g.setTargetAtTime(0.004, t + up, 2); return up + rnd(3, 6); },
    },
    tea: {
      start: function (b) { b.a = strand(b.out, 'lowpass', 320, 0.2, 0.01); b.out = through(b.out, 'lowpass', 3600); },
      first: 1.2, next: function (b, t) { bird(b, t, rnd(0.007, 0.015)); return Math.random() < 0.3 ? rnd(0.9, 1.8) : rnd(3, 7); },
    },
  };

  function plan(until) {
    var S = SPACES[bed.id]; if (!S.next) return;
    if (bed.at < ctx.currentTime) bed.at = ctx.currentTime + 0.05;
    while (bed.at < until) bed.at += S.next(bed, bed.at);
  }
  function place(id) {
    spot = SPACES[id] ? id : 'hub';
    if (!ctx) return;
    var t = ctx.currentTime, old = bed, g = ctx.createGain(), S = SPACES[spot];
    if (old) { old.gate.gain.cancelScheduledValues(t); old.gate.gain.setTargetAtTime(0, t, 0.45); setTimeout(function () { old.gate.disconnect(); for (var k in old) if (old[k] && old[k].src) old[k].src.stop(); }, 3500); }
    g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(1, t, 1); g.connect(master);
    bed = { id: spot, gate: g, out: g, at: t + (S.first || 0) };
    scrape = spot === 'sand' ? [strand(through(g, 'lowpass', 3200), 'bandpass', 2000, 0.4, 0)] : null;
    if (scrape) { bed.s0 = scrape[0]; }
    S.start(bed); plan(t + AHEAD);
  }

  /* The rake is only heard while it is moving: a soft hush that swells in and
     fades away, with no scratch to it */
  function grain() {
    if (!ctx || !scrape) return;
    var t = ctx.currentTime;
    var g = scrape[0].g; g.cancelScheduledValues(t); g.setTargetAtTime(0.008, t, 0.3); g.setTargetAtTime(0, t + 0.15, 0.3);
  }
  function drop() { if (ctx) { var o = through(bed.gate, 'lowpass', 800), t = ctx.currentTime + 0.01; note(o, t, 240, 420, 0.1, 0.035, 0.012); note(o, t + 0.16, 300, 460, 0.07, 0.014, 0.012); } }
  var SCALE = [392, 440, 523.3, 587.3, 659.3, 784];
  function chime(i) { if (ctx) { var t = ctx.currentTime + 0.01, f = SCALE[i % 6]; note(bed.gate, t, f, f, 1.5, 0.018, 0.04); } }
  function bowl(f, level) { if (ctx) [[1, 1], [1.004, 0.7], [2.71, 0.25]].forEach(function (p) { note(bed.gate, ctx.currentTime + 0.01, f * p[0], f * p[0], 5 / p[0], level * p[1], 0.05); }); }

  global.GardenSound = {
    unlock: unlock, place: place, drop: drop, chime: chime, grain: grain, bowl: bowl,
    setMuted: function (m) {
      muted = m; try { localStorage.setItem('cm-garden-muted', m ? '1' : '0'); } catch (e) {}
      if (ctx) master.gain.setTargetAtTime(m ? 0 : LEVEL, ctx.currentTime, 0.05);
    },
    isMuted: function () { return muted; },
    rest: function () { if (ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 1.2); },   // the session is over: fade to silence
    _setup: setup, _plan: plan,                                       // so a test can render a space to a file
  };
})(window);
