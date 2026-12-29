/* ───────────────────────────────────────────────────────────────
   Wheel of Emotions – living backdrop
   The Willowmere meadow sits behind the wheel. Each emotion family has its
   own weather, which answers to touch, and the evening turns to night for
   the closing. No scene flashes, and none is meant to frighten: every
   feeling gets something worth looking at.

   WheelScene.mood(name, intensity)   change the weather
   WheelScene.gust(0..1)              wind from the spinning wheel
   WheelScene.sparks(x, y, vx, vy, c) a bright fleck off the rim
   WheelScene.setCalm(bool)           fewer, slower particles
─────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';

  /* Colour wash over the painting (top, bottom), multiplied */
  var GRADES = {
    dusk:         ['#978cc8', '#a29cb8'],
    joy:          ['#ffe0a0', '#f2d9a0'],
    trust:        ['#8cc4a8', '#8dbd98'],
    fear:         ['#5a53a0', '#6a639c'],
    surprise:     ['#e09aa6', '#c494ac'],
    sadness:      ['#5c86bc', '#6689ac'],
    disgust:      ['#a3a95e', '#8c9864'],
    anger:        ['#8f3f55', '#a85a4c'],
    anticipation: ['#e6ac74', '#cda681'],
    body:         ['#76808f', '#7c8490'],
    night:        ['#1d2260', '#353266'],
  };

  var cv, g, W = 0, H = 0, dpr = 1;
  var layers = [], front = 0, bg = null;
  var mood = 'dusk', level = 1, moodAt = 0, amount = 1;
  var calm = false, wind = 0, windTo = 0, heat = 1;
  var bits = [], blades = [], stars = [];
  var spawnDebt = 0, last = 0, clock = 0;
  var finger = { x: 0, y: 0, down: false };
  var lanternColors = ['#F5C842'], lanternsOut = 0;
  var sprites = {};

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function glow(color) {
    if (sprites[color]) return sprites[color];
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d');
    var n = parseInt(color.slice(1), 16);
    var rgb = (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
    var r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,0.95)');
    r.addColorStop(0.16, 'rgba(' + rgb + ',0.85)');
    r.addColorStop(0.45, 'rgba(' + rgb + ',0.25)');
    r.addColorStop(1, 'rgba(' + rgb + ',0)');
    x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    return (sprites[color] = c);
  }

  var papers = {};
  function paper(color) {
    if (!papers[color]) { papers[color] = new Image(); papers[color].src = global.WheelLantern.uri(color, true); }
    return papers[color];
  }

  function puff() {
    if (sprites.puff) return sprites.puff;
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var x = c.getContext('2d');
    for (var i = 0; i < 26; i++) {
      var a = Math.random() * 6.28, d = Math.random() * 62, r = rnd(34, 62);
      var px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d * 0.6;
      var gr = x.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, 'rgba(214,206,240,0.11)');
      gr.addColorStop(1, 'rgba(214,206,240,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    }
    return (sprites.puff = c);
  }

  /* ── particles: each has x y vx vy r life max kind color ── */
  function add(p) {
    p.t = 0; p.seed = Math.random() * 6.28;
    p.mood = p.mood || mood;
    bits.push(p);
  }

  function burst(x, y, n, colors, speed, kind) {
    if (calm) n = Math.ceil(n / 3);
    for (var i = 0; i < n; i++) {
      var a = (i / n) * 6.28 + rnd(-0.2, 0.2), s = speed * rnd(0.45, 1);
      add({ kind: kind || 'mote', x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
            r: rnd(5, 11), max: rnd(0.9, 1.7), drag: 2.2, color: colors[i % colors.length] });
    }
  }

  var STARBURST = ['#F4855A', '#F5C842', '#8fd0ff', '#d9a0ff', '#8fe0a0'];

  /* What each mood sends out, and how many a second at intensity 2 */
  var EMIT = {
    dusk: { rate: 3, make: function () {
      add({ kind: 'fly', x: rnd(0, W), y: rnd(H * 0.35, H), vx: rnd(-8, 8), vy: rnd(-12, -2), r: rnd(5, 10), max: rnd(4, 8), color: '#ffe9a0' });
    } },
    joy: { rate: 16, make: function () {
      if (Math.random() < 0.25) {
        add({ kind: 'petal', x: rnd(-20, W), y: -10, vx: rnd(10, 40), vy: rnd(22, 46), r: rnd(4, 8), max: 14, color: ['#ffd9e6', '#fff0b8', '#ffc94d'][Math.floor(rnd(0, 3))] });
      } else {
        add({ kind: 'fly', x: rnd(0, W), y: H + 10, vx: rnd(-14, 14), vy: rnd(-90, -34), r: rnd(6, 15), max: rnd(5, 10), color: '#ffd24d' });
      }
    } },
    trust: { rate: 5, make: function () {
      add({ kind: 'link', x: rnd(0, W), y: rnd(H * 0.1, H * 0.95), vx: rnd(-14, 14), vy: rnd(-12, 12), r: rnd(9, 15), max: rnd(9, 14), color: '#9be8a4' });
    } },
    fear: { rate: 2.4, make: function () {
      var l = Math.random() < 0.5;
      add({ kind: 'mist', x: l ? -200 : W + 200, y: rnd(H * 0.25, H), vx: (l ? 1 : -1) * rnd(26, 60), vy: rnd(-3, 3), r: rnd(170, 330), max: 26, color: '#ffffff' });
    } },
    surprise: { rate: 1.1, make: function () {
      burst(rnd(W * 0.08, W * 0.92), rnd(H * 0.08, H * 0.7), 16, STARBURST, 190, 'star');
    } },
    sadness: { rate: 120, make: function () {
      var floor = rnd(H * 0.55, H * 1.02);
      add({ kind: 'rain', x: rnd(-40, W + 20), y: -20, vx: 22, vy: rnd(430, 600), r: rnd(9, 20), max: 5, floor: floor, color: '#cfe6ff' });
    } },
    disgust: { rate: 5, make: function () {
      add({ kind: 'bubble', x: rnd(0, W), y: H + 30, vx: 0, vy: rnd(-52, -22), r: rnd(9, 30), max: rnd(9, 16), color: '#c6d160' });
    } },
    anger: { rate: 46, make: function () {
      add({ kind: 'ember', x: rnd(0, W), y: H + 8, vx: rnd(-16, 16), vy: rnd(-250, -90), r: rnd(3.5, 10), max: rnd(2, 4.6), color: Math.random() < 0.4 ? '#ffb347' : '#ff6a4d' });
    } },
    anticipation: { rate: 15, make: function () {
      if (Math.random() < 0.3) {
        add({ kind: 'streak', x: -160, y: rnd(H * 0.05, H * 0.85), vx: rnd(330, 560), vy: rnd(-12, 12), r: rnd(70, 170), max: 6, color: '#fff0d0' });
      } else {
        add({ kind: 'seed', x: -20, y: rnd(H * 0.2, H), vx: rnd(60, 150), vy: rnd(-34, -6), r: rnd(6, 11), max: 15, color: '#fff6df' });
      }
    } },
    body: { rate: 4, make: function () {
      add({ kind: 'fly', x: rnd(0, W), y: rnd(0, H), vx: rnd(-6, 6), vy: rnd(-9, 4), r: rnd(5, 11), max: rnd(5, 9), color: '#dfe6ee' });
    } },
    night: { rate: 2.6, make: function () {
      if (lanternsOut >= 46) return;
      lanternsOut++;
      add({ kind: 'lantern', x: rnd(W * 0.02, W * 0.98), y: H * rnd(0.52, 0.72), vx: rnd(-5, 7), vy: rnd(-26, -12), r: rnd(6, 17), max: 60, color: lanternColors[Math.floor(rnd(0, lanternColors.length))] });
    } },
  };

  /* Touching the scene: each kind of weather answers in its own way */
  function touchAt(x, y) {
    switch (mood) {
      case 'joy':          add({ kind: 'bloom', x: x, y: y, vx: 0, vy: 0, r: rnd(20, 34), max: 3.4, color: ['#ffd24d', '#ffc2d6', '#ffffff'][Math.floor(rnd(0, 3))] }); burst(x, y, 7, ['#ffd24d'], 90); break;
      case 'trust':        for (var i = 0; i < 3; i++) add({ kind: 'link', x: x + rnd(-24, 24), y: y + rnd(-24, 24), vx: rnd(-20, 20), vy: rnd(-20, 20), r: 13, max: 9, color: '#c9ffce' }); break;
      case 'fear':         add({ kind: 'fly', x: x, y: y, vx: 0, vy: -5, r: 32, max: 7, color: '#ffe6a8' }); break;
      case 'surprise':     burst(x, y, 24, STARBURST, 250, 'star'); break;
      case 'sadness':      for (var k = 0; k < 3; k++) add({ kind: 'ripple', x: x, y: y, vx: 0, vy: 0, r: 60 + k * 34, max: 1.5 + k * 0.5, color: '#dff0ff' }); break;
      case 'disgust':      popNear(x, y); break;
      case 'anger':        burst(x, y, 10, ['#ffb347', '#ff6a4d'], 100); break;
      case 'anticipation': for (var s = 0; s < 9; s++) add({ kind: 'seed', x: x, y: y, vx: rnd(40, 190), vy: rnd(-110, 10), r: rnd(6, 11), max: 9, color: '#fff6df' }); break;
      case 'body':         add({ kind: 'ring', x: x, y: y, vx: 0, vy: 0, r: 150, max: 3.2, color: '#eef3f8' }); break;
      default:             burst(x, y, 6, ['#ffe9a0'], 60);
    }
  }

  function popNear(x, y) {
    var hit = false;
    bits.forEach(function (p) {
      if (p.kind === 'bubble' && Math.hypot(p.x - x, p.y - y) < p.r + 46) {
        p.t = p.max; hit = true;
        burst(p.x, p.y, 8, ['#e6ee9a'], 90);
      }
    });
    if (!hit) for (var i = 0; i < 4; i++) add({ kind: 'bubble', x: x + rnd(-16, 16), y: y, vx: 0, vy: rnd(-60, -30), r: rnd(7, 18), max: 6, color: '#c6d160' });
  }

  /* ── frame ── */
  function step(p, dt) {
    p.t += dt * (p.mood === mood ? 1 : 3);      // old weather clears quickly
    if (p.drag) { p.vx *= 1 - Math.min(1, p.drag * dt); p.vy *= 1 - Math.min(1, p.drag * dt); }

    var slow = calm ? 0.5 : 1;
    if (p.kind === 'ember') slow *= 0.35 + heat * 0.65;
    p.x += (p.vx + (p.kind === 'rain' ? 0 : wind * 150)) * dt * slow;
    p.y += p.vy * dt * slow;

    if (p.kind === 'fly' || p.kind === 'seed' || p.kind === 'ember' || p.kind === 'lantern') p.x += Math.sin(clock * 1.3 + p.seed) * 14 * dt;
    if (p.kind === 'bubble') p.x += Math.sin(clock * 1.7 + p.seed) * 22 * dt;
    if (p.kind === 'petal') p.x += Math.sin(clock * 2 + p.seed) * 30 * dt;

    if (finger.down) {
      var dx = finger.x - p.x, dy = finger.y - p.y, d = Math.hypot(dx, dy) || 1;
      if (p.kind === 'mist' && d < 300) { p.x -= dx / d * 190 * dt; p.y -= dy / d * 110 * dt; }       // light pushes fog back
      else if ((p.kind === 'fly' || p.kind === 'link' || p.kind === 'seed') && d < 260 && d > 26) { p.x += dx / d * 95 * dt; p.y += dy / d * 95 * dt; }
    }
    if (p.kind === 'rain' && p.y > p.floor) {
      p.t = p.max;
      if (Math.random() < 0.5) add({ kind: 'ripple', x: p.x, y: p.floor, vx: 0, vy: 0, r: rnd(10, 26), max: 0.9, color: '#cfe6ff', mood: p.mood });
    }
  }

  function draw(p) {
    var k = p.t / p.max, a = Math.min(1, k * 6) * Math.min(1, (1 - k) * 3);
    if (a <= 0) return;
    var r = p.r;
    g.globalCompositeOperation = 'lighter';
    switch (p.kind) {
      case 'fly': case 'mote': case 'link': case 'ember':
        var tw = p.kind === 'ember' ? 0.8 : 0.65 + 0.35 * Math.sin(clock * 1.8 + p.seed);
        g.globalAlpha = a * tw;
        g.drawImage(glow(p.color), p.x - r * 1.6, p.y - r * 1.6, r * 3.2, r * 3.2);
        break;
      case 'star':
        g.globalAlpha = a; g.strokeStyle = p.color; g.lineWidth = 2; g.lineCap = 'round';
        g.beginPath();
        for (var i = 0; i < 4; i++) {
          var q = i * 0.785 + p.seed + p.t, l = i % 2 ? r * 0.45 : r;
          g.moveTo(p.x - Math.cos(q) * l, p.y - Math.sin(q) * l);
          g.lineTo(p.x + Math.cos(q) * l, p.y + Math.sin(q) * l);
        }
        g.stroke();
        break;
      case 'mist':
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = a * 0.75;
        g.drawImage(puff(), p.x - r, p.y - r * 0.6, r * 2, r * 1.2);
        break;
      case 'rain':
        g.globalAlpha = a * 0.7; g.strokeStyle = p.color; g.lineWidth = 1.5; g.lineCap = 'round';
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - r * 0.05, p.y - r); g.stroke();
        break;
      case 'ripple':
        g.globalAlpha = (1 - k) * 0.6; g.strokeStyle = p.color; g.lineWidth = 1.6;
        g.beginPath(); g.ellipse(p.x, p.y, r * Math.sqrt(k), r * 0.36 * Math.sqrt(k), 0, 0, 6.29); g.stroke();
        break;
      case 'ring':
        g.globalAlpha = (1 - k) * 0.5; g.strokeStyle = p.color; g.lineWidth = 2;
        g.beginPath(); g.arc(p.x, p.y, r * Math.sqrt(k), 0, 6.29); g.stroke();
        break;
      case 'bubble':
        g.globalCompositeOperation = 'source-over';
        var wob = Math.sin(clock * 3 + p.seed) * 0.08;
        g.globalAlpha = a * 0.24; g.fillStyle = p.color;
        g.beginPath(); g.ellipse(p.x, p.y, r * (1 + wob), r * (1 - wob), 0, 0, 6.29); g.fill();
        g.globalAlpha = a * 0.75; g.strokeStyle = '#eef3b8'; g.lineWidth = 1.4; g.stroke();
        g.beginPath(); g.arc(p.x - r * 0.35, p.y - r * 0.38, r * 0.17, 0, 6.29); g.fillStyle = '#ffffff'; g.fill();
        break;
      case 'petal':
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = a * 0.9; g.fillStyle = p.color;
        g.beginPath(); g.ellipse(p.x, p.y, r, r * (0.25 + 0.35 * Math.abs(Math.sin(clock * 2 + p.seed))), clock + p.seed, 0, 6.29); g.fill();
        break;
      case 'bloom':
        g.globalCompositeOperation = 'source-over';
        var open = 1 - Math.pow(1 - Math.min(1, k * 4), 3);
        g.globalAlpha = Math.min(1, (1 - k) * 3) * 0.95; g.fillStyle = p.color;
        for (var b = 0; b < 6; b++) {
          var an = b * 1.047 + p.seed + k * 0.5;
          g.beginPath(); g.ellipse(p.x + Math.cos(an) * r * 0.55 * open, p.y + Math.sin(an) * r * 0.55 * open, r * 0.48 * open, r * 0.27 * open, an, 0, 6.29); g.fill();
        }
        g.fillStyle = '#e79a1e'; g.beginPath(); g.arc(p.x, p.y, r * 0.24 * open, 0, 6.29); g.fill();
        break;
      case 'seed':
        g.globalAlpha = a * 0.85; g.strokeStyle = p.color; g.lineWidth = 1;
        g.beginPath();
        for (var s = 0; s < 7; s++) {
          var sa = -2.6 + s * 0.35 + Math.sin(clock + p.seed) * 0.2;
          g.moveTo(p.x, p.y); g.lineTo(p.x + Math.cos(sa) * r, p.y + Math.sin(sa) * r);
        }
        g.moveTo(p.x, p.y); g.lineTo(p.x - 2, p.y + r * 0.9); g.stroke();
        break;
      case 'streak':
        var lg = g.createLinearGradient(p.x - r, 0, p.x, 0);
        lg.addColorStop(0, 'rgba(255,240,208,0)'); lg.addColorStop(1, 'rgba(255,240,208,0.5)');
        g.globalAlpha = a; g.strokeStyle = lg; g.lineWidth = 2;
        g.beginPath(); g.moveTo(p.x - r, p.y); g.quadraticCurveTo(p.x - r / 2, p.y - 12, p.x, p.y); g.stroke();
        break;
      case 'lantern':
        g.globalAlpha = a * 0.5; g.drawImage(glow(p.color), p.x - r * 3, p.y - r * 3, r * 6, r * 6);
        g.globalCompositeOperation = 'source-over';
        var im = paper(p.color);
        if (im.complete && im.naturalWidth) {
          g.save();
          g.globalAlpha = a * (0.88 + 0.12 * Math.sin(clock * 5 + p.seed));
          g.translate(p.x, p.y); g.rotate(Math.sin(clock * 0.9 + p.seed) * 0.09);
          g.drawImage(im, -r * 0.9, -r * 1.3, r * 1.8, r * 2.85);
          g.restore();
        }
        break;
    }
  }

  /* Big soft lights that sit under the particles */
  function drawAir(sinceMood) {
    var inn = Math.min(1, sinceMood / 1.4), i, gr;
    g.globalCompositeOperation = 'lighter';
    if (mood === 'joy') {
      for (i = 0; i < 7; i++) {
        var a = 0.12 + i * 0.21 + Math.sin(clock * 0.18 + i) * 0.05, L = Math.hypot(W, H);
        gr = g.createRadialGradient(0, 0, 0, 0, 0, L);
        gr.addColorStop(0, 'rgba(255,214,110,0.30)'); gr.addColorStop(1, 'rgba(255,214,110,0)');
        g.globalAlpha = inn * (0.5 + 0.25 * Math.sin(clock * 0.5 + i * 1.7)); g.fillStyle = gr;
        g.beginPath(); g.moveTo(0, 0);
        g.lineTo(Math.cos(a) * L, Math.sin(a) * L); g.lineTo(Math.cos(a + 0.1) * L, Math.sin(a + 0.1) * L);
        g.fill();
      }
    }
    if (mood === 'anger') {
      gr = g.createLinearGradient(0, H, 0, H * 0.35);
      gr.addColorStop(0, 'rgba(255,96,60,0.55)'); gr.addColorStop(1, 'rgba(255,96,60,0)');
      g.globalAlpha = inn * heat * (0.8 + 0.12 * Math.sin(clock * 0.9)); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    if (mood === 'body') {
      // One slow breath: about four seconds in, six out
      var c = clock % 10, br = c < 4 ? c / 4 : 1 - (c - 4) / 6;
      br = br * br * (3 - 2 * br);
      g.strokeStyle = '#e8eef5';
      for (i = 0; i < 4; i++) {
        g.globalAlpha = inn * (0.34 - i * 0.07); g.lineWidth = 2;
        g.beginPath(); g.arc(W / 2, H * 0.48, Math.min(W, H) * (0.24 + i * 0.05 + br * (0.08 + i * 0.035)), 0, 6.29); g.stroke();
      }
    }
    if (mood === 'fear' && finger.down) {
      g.globalAlpha = 0.6; g.drawImage(glow('#ffdf9a'), finger.x - 170, finger.y - 170, 340, 340);
    }
    if (mood === 'night') {
      stars.forEach(function (s) {
        g.globalAlpha = inn * s.a * (0.7 + 0.3 * Math.sin(clock * 0.8 + s.p));
        g.fillStyle = '#fff'; g.beginPath(); g.arc(s.x * W, s.y * H, s.r, 0, 6.29); g.fill();
      });
    }
  }

  function drawLinks() {
    var l = bits.filter(function (p) { return p.kind === 'link'; });
    var reach = Math.min(190, W * 0.3);
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#c4f5c9'; g.lineWidth = 1.5;
    for (var i = 0; i < l.length; i++) for (var j = i + 1; j < l.length; j++) {
      var d = Math.hypot(l[i].x - l[j].x, l[i].y - l[j].y);
      if (d < reach) {
        g.globalAlpha = (1 - d / reach) * 0.6 * Math.min(1, l[i].t, l[j].t, l[i].max - l[i].t, l[j].max - l[j].t);
        if (g.globalAlpha > 0) { g.beginPath(); g.moveTo(l[i].x, l[i].y); g.lineTo(l[j].x, l[j].y); g.stroke(); }
      }
    }
  }

  function drawGrass() {
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    blades.forEach(function (b) {
      var sway = Math.sin(clock * 1.1 + b.p) * (calm ? 2 : 6) + wind * 48 * (0.8 + 0.2 * Math.sin(clock * 9 + b.p));
      var x = b.x * W, y = H + 4;
      g.fillStyle = b.c;
      g.beginPath(); g.moveTo(x - b.w, y);
      g.quadraticCurveTo(x - b.w * 0.4 + sway * 0.3, y - b.h * 0.6, x + b.lean + sway, y - b.h);
      g.quadraticCurveTo(x + b.w * 0.6 + sway * 0.3, y - b.h * 0.55, x + b.w, y);
      g.fill();
    });
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now; clock += dt;
    wind += (windTo - wind) * Math.min(1, dt * 2.5);
    // Pressing and holding cools the anger scene down; letting go lets it warm again
    heat += ((mood === 'anger' && finger.down ? 0.12 : 1) - heat) * Math.min(1, dt * (finger.down ? 0.8 : 0.5));

    WheelMeadow.frame(clock, dt, wind, calm);

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);

    var e = EMIT[mood];
    spawnDebt += e.rate * amount * (mood === 'anger' ? heat : 1) * (calm ? 0.35 : 1) * Math.min(1.3, 0.35 + W / 1200) * dt;
    while (spawnDebt > 1) { spawnDebt--; if (bits.length < 420) e.make(); }

    drawAir(clock - moodAt);
    if (mood === 'trust') drawLinks();
    for (var i = 0; i < bits.length; i++) step(bits[i], dt);
    bits = bits.filter(function (p) { return p.t < p.max && p.x > -420 && p.x < W + 420 && p.y > -80 && p.y < H + 340; });
    for (var j = 0; j < bits.length; j++) draw(bits[j]);
    drawGrass();
    requestAnimationFrame(frame);
  }

  function size() {
    dpr = Math.min(global.devicePixelRatio || 1, 1.5);
    W = global.innerWidth; H = global.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    var n = Math.round(Math.min(130, 40 + W / 12)), tall = Math.min(78, H * 0.09);
    blades = [];
    for (var i = 0; i < n; i++) blades.push({ x: (i + Math.random()) / n, h: rnd(tall * 0.35, tall), w: rnd(2, 4.5), lean: rnd(-12, 12), p: Math.random() * 6.28, c: ['#16261f', '#1b3026', '#22392b'][i % 3] });
  }

  function setGrade(name) {
    var c = GRADES[name] || GRADES.dusk;
    front = 1 - front;
    layers[front].style.background = 'linear-gradient(' + c[0] + ',' + c[1] + ')';
    layers[front].style.opacity = 1;
    layers[1 - front].style.opacity = 0;
  }

  global.WheelScene = {
    init: function (root) {
      bg = root.querySelector('.scene-art');
      layers = Array.prototype.slice.call(root.querySelectorAll('.scene-grade'));
      cv = root.querySelector(':scope > canvas');
      WheelMeadow.init(root.querySelector('.scene-plate')); g = cv.getContext('2d');
      for (var i = 0; i < 130; i++) stars.push({ x: Math.random(), y: Math.pow(Math.random(), 1.5) * 0.55, r: rnd(0.5, 1.7), a: rnd(0.3, 1), p: Math.random() * 6.28 });
      size(); setGrade('dusk');
      global.addEventListener('resize', size);
      requestAnimationFrame(function (t) { last = t; frame(t); });
    },
    mood: function (name, intensity) {
      mood = EMIT[name] ? name : 'dusk';
      level = intensity || 2;
      amount = [0.55, 0.55, 1, 1.5][level];
      moodAt = clock; heat = 1; spawnDebt = 0;
      setGrade(mood);
      bg.classList.toggle('near', mood !== 'dusk' && mood !== 'night');
      if (mood === 'fear') for (var i = 0; i < 9; i++) add({ kind: 'mist', x: rnd(0, W), y: rnd(H * 0.3, H), vx: rnd(-34, 34), vy: 0, r: rnd(170, 330), max: 18, color: '#ffffff' });
      if (mood === 'trust') for (var j = 0; j < 14; j++) EMIT.trust.make();
      if (mood === 'disgust') for (var k = 0; k < 8; k++) add({ kind: 'bubble', x: rnd(0, W), y: rnd(H * 0.5, H), vx: 0, vy: rnd(-50, -22), r: rnd(9, 26), max: 12, color: '#c6d160' });
    },
    gust: function (v) { windTo = calm ? 0 : v; },
    sparks: function (x, y, vx, vy, color) {
      if (!calm) add({ kind: 'mote', x: x, y: y, vx: vx, vy: vy, r: rnd(3, 7), max: rnd(0.5, 1.1), drag: 1.6, color: color });
    },
    burst: function (x, y, color, n) { burst(x, y, n || 22, [color, '#fff4d0'], 260); },
    press: function (x, y) { finger.x = x; finger.y = y; finger.down = true; touchAt(x, y); WheelMeadow.poke(x, y); },
    move: function (x, y) { finger.x = x; finger.y = y; },
    release: function () { finger.down = false; },
    lanternColors: function (c) { if (c.length) lanternColors = c; },
    setCalm: function (c) { calm = c; bg.classList.toggle('still', c); },
  };
})(window);
