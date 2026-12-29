/* ───────────────────────────────────────────────────────────────
   Wheel of Emotions – sound
   Everything is synthesised with Web Audio, so there are no files to load.
   The pointer clicks on every peg it passes, like a prize wheel. Each family
   has its own landing chord, and the closing has a short melody.
─────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';

  var ctx = null, master = null, noise = null, clicks = {}, lastClick = 0;
  var muted = false;
  try { muted = localStorage.getItem('cm-wheel-muted') === '1'; } catch (e) {}

  /* Must first be called from a tap: browsers block audio until then */
  function unlock() {
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.6;
      master.connect(ctx.destination);
      var len = ctx.sampleRate * 2;
      noise = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noise.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function tone(freq, at, dur, gain, type) {
    if (!ctx) return;
    var t = ctx.currentTime + at;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.08, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function air(from, to, dur, gain) {
    if (!ctx) return;
    var t = ctx.currentTime;
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  /* A click is a stiff flapper snapping off a peg: a very short knock that
     rings at a few fixed pitches, then a quieter tap as the flapper springs
     back. Each voice lists [pitch in Hz, loudness, ring time in ms]. */
  var VOICES = {
    classic: { modes: [[430, 0.3, 11], [1420, 0.75, 7], [2650, 0.8, 4.5], [4300, 0.45, 2.6]], snap: 0.55, back: 0.32 },
    wood:    { modes: [[310, 0.5, 16], [880, 0.9, 11], [1730, 0.5, 6], [2900, 0.2, 3]], snap: 0.25, back: 0.25 },
    crisp:   { modes: [[1900, 0.5, 4.5], [3600, 0.8, 3.2], [5900, 0.6, 2]], snap: 0.8, back: 0.4 },
  };
  var voice = 'classic';

  /* Four slightly different takes of each, so a run never sounds stamped out */
  function takes(name) {
    if (clicks[name]) return clicks[name];
    var v = VOICES[name], sr = ctx.sampleRate, n = Math.floor(sr * 0.09), out = [];
    for (var k = 0; k < 4; k++) {
      var b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), peak = 0, i;
      var bend = 1 + (k - 1.5) * 0.022, gap = 0.012 + k * 0.0012;
      for (i = 0; i < n; i++) {
        var t = i / sr, s = 0;
        [[0, 1], [gap, v.back]].forEach(function (hit) {
          var u = t - hit[0];
          if (u < 0) return;
          v.modes.forEach(function (m) { s += hit[1] * m[1] * Math.sin(6.2832 * m[0] * bend * u) * Math.exp(-u * 1000 / m[2]); });
          s += hit[1] * v.snap * (Math.random() * 2 - 1) * Math.exp(-u * 1000 / 0.9);
        });
        d[i] = s * Math.min(1, t / 0.0002);
        peak = Math.max(peak, Math.abs(d[i]));
      }
      for (i = 0; i < n; i++) d[i] /= peak;
      out.push(b);
    }
    return (clicks[name] = out);
  }

  /* speed: 0 (nearly stopped) to 1 (full spin). At full speed the pegs pass
     faster than an ear can separate, so clicks are held to about 22 a second. */
  function click(speed) {
    if (!ctx) return;
    var t = ctx.currentTime;
    if (t - lastClick < 0.045) return;
    lastClick = t;
    var s = ctx.createBufferSource(), g = ctx.createGain(), set = takes(voice);
    s.buffer = set[Math.floor(Math.random() * set.length)];
    s.playbackRate.value = 1 + speed * 0.06;
    g.gain.value = (0.62 - speed * 0.24) * (0.9 + Math.random() * 0.2);
    s.connect(g); g.connect(master); s.start();
  }

  var CHORDS = {
    joy:          [261.6, 329.6, 392.0, 523.3],
    trust:        [196.0, 293.7, 392.0],
    fear:         [220.0, 261.6, 329.6],
    surprise:     [293.7, 370.0, 440.0, 554.4],
    sadness:      [174.6, 207.7, 261.6],
    disgust:      [185.0, 233.1, 277.2],
    anger:        [110.0, 130.8, 164.8],
    anticipation: [196.0, 261.6, 293.7, 392.0],
    body:         [146.8, 220.0, 293.7],
  };

  function land(family) {
    var step = family === 'sadness' || family === 'body' ? 0.16 : 0.08;
    (CHORDS[family] || CHORDS.trust).forEach(function (f, i) {
      tone(f, i * step, 2.6, 0.11, 'triangle');
      tone(f * 2, i * step, 1.6, 0.025);
    });
  }

  function touch() {
    var notes = [392, 440, 523.3, 587.3, 659.3];
    tone(notes[Math.floor(Math.random() * notes.length)], 0, 0.7, 0.035);
  }

  function heard() {
    air(300, 900, 0.7, 0.12);                      // the word lifts away
    setTimeout(function () { air(500, 2200, 0.5, 0.1); }, 650);   // the flame takes
    tone(523.3, 0.95, 1.6, 0.07);
    tone(784.0, 1.15, 1.8, 0.05);
    tone(1046.5, 3.4, 1.2, 0.03);                  // it hangs on the cord
  }

  function closing() {
    [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 659.3].forEach(function (f, i) {
      tone(f, i * 0.26, 2.2, 0.08, 'triangle');
    });
    [130.8, 196.0, 261.6].forEach(function (f) { tone(f, 0.2, 6, 0.05); });
  }

  function setMuted(m) {
    muted = m;
    try { localStorage.setItem('cm-wheel-muted', m ? '1' : '0'); } catch (e) {}
    if (ctx) master.gain.setTargetAtTime(m ? 0 : 0.6, ctx.currentTime, 0.03);
  }

  global.WheelSound = {
    unlock: unlock, click: click, land: land, touch: touch,
    heard: heard, closing: closing,
    voice: function (name) { if (VOICES[name]) voice = name; },
    setMuted: setMuted, isMuted: function () { return muted; },
  };
})(window);
