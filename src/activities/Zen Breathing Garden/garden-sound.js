/* ───────────────────────────────────────────────────────────────
   Zen Breathing Garden – sound
   Synthesised with Web Audio, so there are no files to load. Each space has
   a quiet bed (water, breeze, embers, birds), and the guided breath is heard
   as soft air that rises on the way in and falls on the way out.
─────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';
  var ctx, master, noise, bed = null, spot = 'hub', chirp = 0, muted = false;
  try { muted = localStorage.getItem('cm-garden-muted') === '1'; } catch (e) {}

  /* Must first be called from a tap: browsers block audio until then */
  function unlock() {
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55; master.connect(ctx.destination);
      var n = ctx.sampleRate * 4, d, i, b = 0;
      noise = ctx.createBuffer(1, n, ctx.sampleRate); d = noise.getChannelData(0);
      for (i = 0; i < n; i++) { b = b * 0.96 + (Math.random() * 2 - 1) * 0.3; d[i] = b; }
      for (i = 0; i < 4000; i++) d[i] = d[i] * (i / 4000) + d[n - 4000 + i] * (1 - i / 4000);   // seamless loop
      place(spot);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function hiss(type, freq, q, gain, wobble, rate) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
    var o = ctx.createOscillator(), og = ctx.createGain();
    o.frequency.value = rate || 0.09; og.gain.value = wobble * gain; o.connect(og); og.connect(g.gain);
    s.connect(f); f.connect(g); s.start(0, Math.random() * 3); o.start();
    return { out: g, stop: function (t) { s.stop(t); o.stop(t); } };
  }

  var BEDS = {
    hub:     function () { return [hiss('lowpass', 420, 0.3, 0.11, 0.4), hiss('bandpass', 1500, 1.2, 0.018, 0.5, 0.21)]; },
    koi:     function () { return [hiss('bandpass', 620, 0.8, 0.09, 0.35, 0.17), hiss('bandpass', 1900, 1.4, 0.035, 0.6, 0.31)]; },
    flower:  function () { return [hiss('bandpass', 2300, 0.6, 0.075, 0.2, 0.4), hiss('bandpass', 900, 0.8, 0.07, 0.3, 0.13)]; },
    sand:    function () { return [hiss('lowpass', 520, 0.3, 0.09, 0.6, 0.07)]; },
    bamboo:  function () { return [hiss('bandpass', 1100, 0.5, 0.07, 0.8, 0.08), hiss('bandpass', 2600, 1.1, 0.02, 0.4, 0.33)]; },
    lantern: function () { return [hiss('lowpass', 240, 0.4, 0.17, 0.3, 0.11)]; },
    sky:     function () { return [hiss('bandpass', 480, 0.4, 0.13, 0.8, 0.06)]; },
    tea:     function () { return [hiss('lowpass', 380, 0.3, 0.09, 0.3, 0.1), hiss('bandpass', 3100, 2, 0.012, 0.6, 0.5)]; },
  };

  function place(id) {
    spot = id;
    if (!ctx) return;
    var t = ctx.currentTime;
    if (bed) { bed.g.gain.setTargetAtTime(0, t, 0.6); bed.parts.forEach(function (p) { p.stop(t + 4); }); }
    var g = ctx.createGain(); g.gain.value = 0; g.connect(master); g.gain.setTargetAtTime(1, t, 1.2);
    bed = { g: g, parts: (BEDS[id] || BEDS.hub)() };
    bed.parts.forEach(function (p) { p.out.connect(g); });
  }

  function tone(freq, at, dur, gain, type) {
    if (!ctx) return;
    var t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.06, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  /* A singing bowl: a few partials that beat slowly against each other */
  function bowl(f, gain) { [[1, 1], [1.004, 0.8], [2.71, 0.35], [2.72, 0.25], [5.1, 0.08]].forEach(function (p) { tone(f * p[0], 0, 6.5 / Math.sqrt(p[0]), gain * p[1]); }); }

  function air(from, to, dur, gain) {
    if (!ctx) return;
    var t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.7;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.5); g.gain.linearRampToValueAtTime(0.0001, t + dur * 0.98);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 3); s.stop(t + dur + 0.05);
  }

  /* Follows the guided breath. dur is how long this part lasts, in seconds */
  function breath(kind, dur) {
    if (!ctx) return;
    if (kind === 'in') { air(330, 1150, dur || 4, 0.3); tone(196, 0, 3, 0.028); }
    else if (kind === 'out') { air(1000, 260, dur || 4, 0.34); tone(146.8, 0, 3.4, 0.028); }
    else if (kind === 'rest') bowl(196, 0.09);
  }

  var SCALE = [392, 440, 523.3, 587.3, 659.3, 784];
  function drop() { tone(700 + Math.random() * 500, 0, 0.16, 0.06); tone(SCALE[Math.floor(Math.random() * 6)], 0.04, 1.6, 0.035); }
  function chime(i) { var f = SCALE[i % 6]; tone(f, 0, 2.2, 0.06); tone(f * 2.01, 0, 1.4, 0.02); }
  function grain() { if (ctx && ctx.currentTime - chirp > 0.12) { chirp = ctx.currentTime; air(1500, 1100, 0.2, 0.12); } }

  global.GardenSound = {
    unlock: unlock, place: place, breath: breath, drop: drop, chime: chime, grain: grain, bowl: bowl,
    setMuted: function (m) {
      muted = m; try { localStorage.setItem('cm-garden-muted', m ? '1' : '0'); } catch (e) {}
      if (ctx) master.gain.setTargetAtTime(m ? 0 : 0.55, ctx.currentTime, 0.05);
    },
    isMuted: function () { return muted; },
  };
})(window);
