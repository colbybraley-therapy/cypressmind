/* ───────────────────────────────────────────────────────────────
   Zen Breathing Garden – the main room and its seven spaces
   Each one is a painting that moves, and each guided breath moves it.
   See garden-life.js for what a room supplies. Positions are in painting
   pixels (1376 x 768), so they stay put at every screen size.
─────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';
  var L = global.GardenLife, rooms = L.rooms, TAU = Math.PI * 2;
  var S = function () { return global.GardenSound || { drop: function () {}, chime: function () {}, grain: function () {}, bowl: function () {} }; };
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function mix(a, b, k) { return a + (b - a) * k; }
  function smooth(a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }
  function rgbOf(hex) { var n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
  function picture(file) { var im = new Image(); im.src = L.src(file); return im; }
  function has(im) { return im && im.complete && im.naturalWidth; }

  /* Soft light, drawn once per colour and then stamped */
  var glows = {};
  function glow(g, x, y, r, rgb, a) {
    var s = glows[rgb];
    if (!s) {
      s = glows[rgb] = document.createElement('canvas'); s.width = s.height = 128;
      var c = s.getContext('2d'), gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(' + rgb + ',1)'); gr.addColorStop(0.25, 'rgba(' + rgb + ',.55)');
      gr.addColorStop(0.55, 'rgba(' + rgb + ',.16)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
      c.fillStyle = gr; c.fillRect(0, 0, 128, 128);
    }
    g.globalAlpha = clamp(a, 0, 1); g.drawImage(s, x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
  }
  function lit(g, f) { g.globalCompositeOperation = 'lighter'; f(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }

  /* Dust, pollen and fireflies: drifting points of light */
  function motes(n, box, rgb, size) {
    var list = [];
    for (var i = 0; i < n; i++) list.push({ x: rnd(box[0], box[2]), y: rnd(box[1], box[3]), p: rnd(0, TAU), v: rnd(0.4, 1.2), z: rnd(0.4, 1.5) });
    return function (R, g, strength, wind) {
      lit(g, function () {
        list.forEach(function (m) {
          m.x += (Math.sin(R.t * 0.4 * m.v + m.p) * 7 + (wind || 0) * 26) * m.z * R.dt; m.y -= (4 + 5 * m.v) * m.z * R.dt;
          if (m.y < box[1]) { m.y = box[3]; m.x = rnd(box[0], box[2]); }
          if (m.x > box[2]) m.x = box[0]; if (m.x < box[0]) m.x = box[2];
          var a = (0.45 + 0.55 * Math.sin(R.t * m.v * 1.6 + m.p)) * strength;
          if (a > 0) glow(g, m.x + R.par.x * m.z * 1.6, m.y + R.par.y * m.z * 1.6, size * m.z, rgb, a);
        });
      });
    };
  }

  /* Petals and leaves that tumble in the air: a cupped shape turned about two
     axes, so they are seen from the front, the edge and the back */
  function flurry(n, kind, box) {
    var list = [];
    function fresh(p, any) {
      p.x = rnd(box[0], box[2]); p.y = any ? rnd(box[1], box[3]) : box[1] - 20; p.z = rnd(0.55, 1.35);
      p.a = rnd(0, TAU); p.b = rnd(0, TAU); p.c = rnd(0, TAU); p.vx = 0; p.vy = 0;
      p.sa = rnd(0.6, 1.7); p.sb = rnd(-1, 1); p.hue = Math.random(); return p;
    }
    for (var i = 0; i < n; i++) list.push(fresh({}, true));
    var api = function (R, g, wind) {
      list.forEach(function (p) {
        var flat = Math.abs(Math.cos(p.a));
        p.vx += ((wind || 0) * 40 + Math.sin(p.a) * 26 - p.vx) * R.dt * 1.4;
        p.vy += (30 - flat * 13 - p.vy) * R.dt * 1.8;
        p.x += p.vx * p.z * R.dt; p.y += p.vy * p.z * R.dt; p.a += p.sa * R.dt * (1 + Math.abs(wind || 0)); p.b += p.sb * R.dt;
        if (p.y > box[3] + 20 || p.x > box[2] + 60 || p.x < box[0] - 60) fresh(p);
        kind(g, p, smooth(box[1] - 20, box[1] + 40, p.y) * (1 - smooth(box[3] - 60, box[3], p.y)));
      });
    };
    api.push = function (x, y, r, f) { list.forEach(function (p) { var dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1; if (d < r) { p.vx += dx / d * f * (1 - d / r); p.vy += dy / d * f * (1 - d / r); p.sa = rnd(1, 3); } }); };
    return api;
  }
  function petal(g, p, a) {
    var c = Math.cos(p.a), back = c < 0, w = 9 * p.z, h = 6.5 * p.z * Math.max(0.12, Math.abs(c));
    g.save(); g.translate(p.x, p.y); g.rotate(p.b); g.globalAlpha = a;
    var gr = g.createLinearGradient(-w, -h, w, h), k = p.hue < 0.7;
    gr.addColorStop(0, back ? (k ? '#d9788f' : '#d8c9b4') : (k ? '#ffd9de' : '#fffaf0')); gr.addColorStop(1, back ? (k ? '#b9566f' : '#b8a68c') : (k ? '#ee8fa5' : '#eddcc0'));
    g.fillStyle = gr; g.beginPath(); g.moveTo(-w, 0); g.bezierCurveTo(-w * 0.5, -h * 1.5, w * 0.7, -h * 1.3, w, -h * 0.15); g.lineTo(w * 0.8, 0); g.lineTo(w, h * 0.2); g.bezierCurveTo(w * 0.7, h * 1.3, -w * 0.5, h * 1.5, -w, 0); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(-w * 0.8, 0); g.quadraticCurveTo(0, -h * 0.5, w * 0.7, 0); g.stroke();
    g.restore(); g.globalAlpha = 1;
  }
  function blade(g, p, a) {
    var c = Math.cos(p.a), w = 19 * p.z, h = 4.2 * p.z * Math.max(0.16, Math.abs(c)), warm = p.hue < 0.45;
    g.save(); g.translate(p.x, p.y); g.rotate(p.b + Math.sin(p.a) * 0.4); g.globalAlpha = a;
    var top = c > 0 ? (warm ? '#e0b45a' : '#9db04f') : (warm ? '#a87a34' : '#5d7331'), low = c > 0 ? (warm ? '#b8863a' : '#6d8538') : (warm ? '#7c5722' : '#3e5222');
    g.fillStyle = top; g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(-w * 0.2, -h * 2, w, 0); g.lineTo(-w, 0); g.fill();
    g.fillStyle = low; g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(-w * 0.2, h * 2, w, 0); g.lineTo(-w, 0); g.fill();
    g.restore(); g.globalAlpha = 1;
  }

  /* Steam: puffs that widen, thin out and curl as they rise */
  function steam(x, y, h, n, rgb, k) {
    return function (R, g, amount) {
      lit(g, function () {
        for (var i = 0; i < n; i++) {
          var u = (R.t * 0.13 * (1 + (i % 3) * 0.17) + i / n) % 1;
          var sx = x + Math.sin(u * 5 + i * 1.7 + R.t * 0.5) * 17 * u * k + R.par.x * 0.6, r = (7 + u * 30) * k;
          glow(g, sx, y - u * h + R.par.y * 0.6, r, rgb, Math.sin(Math.PI * Math.pow(u, 0.6)) * 0.13 * amount);
        }
      });
    };
  }

  function light(R, seed) { return 0.86 + 0.09 * Math.sin(R.t * 2.3 + seed) + 0.05 * Math.sin(R.t * 7.1 + seed * 3.1); }

  /* ═══════════════════ THE MAIN ROOM ═══════════════════
     Every doorway is a window onto something moving. A small lantern drifts
     from door to door and lights each name in turn. */
  var DOORS = { koi: [140, 370], flower: [455, 395], sand: [688, 400], bamboo: [890, 420], lantern: [1066, 330], sky: [1256, 250], tea: [1262, 500] };
  var ORDER = ['koi', 'flower', 'sand', 'bamboo', 'lantern', 'sky', 'tea'];
  var hubDust = motes(26, [60, 90, 1340, 700], '255,205,130', 4), hubPetals = flurry(7, petal, [70, 250, 210, 480]), hubLeaves = flurry(4, petal, [1190, 200, 1335, 400]);
  var incense = steam(1064, 432, 120, 9, '255,220,180', 0.35);
  var guide = { x: 688, y: 200, i: 2, stay: 5, lit: 0, drag: 0 };
  rooms.hub = {
    fixedView: true,
    art: { art: 'hub.jpg', mask: 'hub-mask.png' },
    frag: [
      'uniform sampler2D mask; uniform float fl; uniform vec3 door;',
      'float lamp(vec2 p, vec2 c, float r){ float d = length(p - c) / r; return exp(-d * d * 2.2); }',
      'void main(){ vec2 px = here();',
      // the side walls stand nearer than the back wall
      '  float near = smoothstep(260., 0., px.x) + smoothstep(1040., 1376., px.x) + smoothstep(560., 768., px.y) + smoothstep(140., 0., px.y);',
      '  vec2 q = px - par * (.15 + min(near, 1.2) * .7); vec3 m = texture2D(mask, q / SZ).rgb;',
      '  vec2 off = vec2(0.); float br = noise(vec2(q.x * .01 - t * .35, t * .12));',
      // what lies outside is further off, so it slides the other way
      '  off += (m.r + m.g) * -par * .8;',
      '  off.x += m.r * (sin(q.x * .035 + t * .9 + q.y * .012) * .7 + (br - .5) * 2.6) * smoothstep(560., 300., q.y);',
      '  float w = sin(q.x * .5 + q.y * .9 + t * 1.9) + sin(q.x * .23 - q.y * .6 - t * 1.3); off += m.g * vec2(w * 1.1, w * .5);',
      // the curtain hangs from its rail and swings most at the hem
      '  float hang = clamp((q.y - 280.) / 140., 0., 1.), side = q.x < 688. ? 0. : 1.7;',
      '  float sw = sin(t * .8 + side) * .6 + sin(t * 1.37 + side * 2.) * .4;',
      '  off.x += m.b * hang * hang * (sw * 5. + 2.); off.y += m.b * hang * hang * abs(sw) * 1.4;',
      '  vec3 c = paint(q + off);',
      '  c *= 1. + m.b * hang * .16 * sin(q.x * .16 + sw * 2.4 + t * .7);',
      '  c += m.g * pow(max(0., noise(q * vec2(.13, .3) + vec2(t * .5, -t * .3)) - .55), 2.) * vec3(2.6, 1.9, 1.1);',
      // lamplight, alive on the walls and the floor
      '  float l = lamp(q, vec2(688., 150.), 230.) * .5 + lamp(q, vec2(690., 660.), 250.) * .55 + lamp(q, vec2(1062., 355.), 120.) * .8 + lamp(q, vec2(1205., 495.), 90.) + lamp(q, vec2(108., 463.), 50.);',
      '  c *= 1. + l * fl; float d = length((px - door.xy) * vec2(1., .8)); c = glow(c, vec3(1., .74, .4) * exp(-d * d / 9000.) * .3 * door.z * (.4 + c.g));',
      '  gl_FragColor = vec4(c, 1.); }'].join('\n'),
    uniforms: function (R) { var d = DOORS[ORDER[guide.i]]; return { fl: (light(R, 0) - 0.86) * 1.3 + 0.03, door: [d[0], d[1], guide.lit] }; },
    enter: function (R) { guide.lit = 0; guide.stay = 3.2; if (R.first !== false) { R.first = false; guide.i = 2; guide.x = 688; guide.y = 205; } },
    step: function (R) {
      var over = Math.max(0, (1376 - R.view.w) / 2), d = DOORS[ORDER[guide.i]], dt = R.real, go = R.calm ? 3 : 0.9;
      guide.stay -= dt; guide.drag = Math.max(0, guide.drag - dt);
      if (guide.stay < 0 && !guide.hold) { guide.i = (guide.i + 1) % ORDER.length; guide.stay = 5.6; }
      guide.x += (d[0] - guide.x) * Math.min(1, dt * go); guide.y += (d[1] - 40 - guide.y) * Math.min(1, dt * go);
      guide.lit += ((Math.abs(d[0] - guide.x) < 46 ? 1 : 0) - guide.lit) * Math.min(1, dt * 3);
      // when the room is wider than the screen, turn to follow the light
      if (!guide.drag) R.pan += (clamp(guide.x - 688, -over, over) - R.pan) * Math.min(1, dt * 0.8);
      R.pan = clamp(R.pan, -over, over);
      if (R.onHub) R.onHub(R, ORDER[guide.i], guide.lit, over);
    },
    drag: function (R, x, y, prev) { if (R.view.w < 1370) { R.pan -= x - prev.x; guide.drag = 9; prev.x = x; look(R); } },
    draw: function (R, g) {
      if (R.live) {
        g.save(); g.beginPath(); g.moveTo(64, 234); g.lineTo(212, 272); g.lineTo(212, 480); g.lineTo(64, 480); g.closePath(); g.clip(); hubPetals(R, g, 0.5); g.restore();
        g.save(); g.beginPath(); g.moveTo(1186, 212); g.lineTo(1338, 160); g.lineTo(1338, 410); g.lineTo(1186, 410); g.closePath(); g.clip(); hubLeaves(R, g, -0.6); g.restore();
        incense(R, g, 1); hubDust(R, g, 0.5, 0);
        lit(g, function () { glow(g, 688 + R.par.x * 0.2, 152, 120, '255,190,100', 0.2 * light(R, 0)); });
      }
      var y = guide.y + Math.sin(R.now / 900) * (R.calm ? 0 : 7), x = guide.x, k = 0.36, a = R.calm ? 0 : Math.sin(R.now / 1300) * 0.06;
      lit(g, function () { glow(g, x, y, 105, '255,196,110', 0.5 * light(R, 2)); glow(g, x, y, 46, '255,232,180', 0.5); });
      if (has(lanArt)) { g.save(); g.translate(x, y - 34); g.rotate(a); g.drawImage(lanArt, 775, 0, 164, 233, -82 * k, 0, 164 * k, 233 * k); g.restore(); }
    },
  };
  function look(R) { R.view.x = (1376 - R.view.w) / 2 + R.pan; }
  rooms.hub.hold = function (id) { guide.hold = !!id; if (id) guide.i = ORDER.indexOf(id); else guide.stay = 2; };
  rooms.hub.turn = function (id) { guide.i = ORDER.indexOf(id); guide.stay = 6; guide.drag = 0; };
  rooms.hub.doors = DOORS;

  /* ═══════════════════ KOI COURTYARD ═══════════════════
     Ten koi with real bodies swim under moving water. While breathing they
     gather and circle the ring of light, which grows and shrinks with it. */
  var KN = 14, KU = [], koi = [], drops = [], koiP, koiBuf, fbo, fboTex, fboW, fboH, leaves = [], leafArt = picture('maple-leaf.webp');
  (function () { for (var i = 0; i < 3; i++) leaves.push({ x: rnd(260, 1120), y: rnd(200, 560), a: rnd(0, 6), va: rnd(-0.12, 0.12), z: rnd(0.13, 0.2), p: rnd(0, 6) }); })();
  // base colour, patch colour, how much is patched, black marks, metallic
  var COATS = [[[.97, .93, .86], [.93, .27, .10], .50, 0, 0], [[.95, .42, .10], [.98, .58, .20], .35, .1, 0], [[.97, .92, .84], [.92, .26, .09], .62, 0, 0], [[.94, .40, .09], [.96, .90, .82], .30, .42, 0], [[.90, .66, .14], [.98, .80, .30], .40, 0, 1],
    [[.97, .93, .87], [.90, .24, .09], .42, .34, 0], [[.96, .92, .85], [.95, .36, .14], .45, 0, 0], [[.93, .38, .09], [.12, .10, .11], .24, .3, 0], [[.98, .95, .90], [.93, .30, .12], .30, 0, 0], [[.96, .90, .82], [.91, .30, .10], .56, .16, 0]];
  COATS.forEach(function (c, i) {
    var a = i / 10 * TAU, k = { x: 688 + Math.cos(a) * rnd(170, 360), y: 372 + Math.sin(a) * rnd(100, 190), h: a + 1.6 + rnd(-0.5, 0.5), v: 34, L: rnd(108, 146), p: rnd(0, TAU), w: rnd(0, 50), coat: c, turn: 0, beat: 1, lane: rnd(-1, 1), J: [] };
    for (var j = 0; j <= KN; j++) k.J.push([k.x - Math.cos(k.h) * k.L * j / KN, k.y - Math.sin(k.h) * k.L * j / KN]);
    koi.push(k);
  });
  function ringR(R) { return (40 + R.full * 200) * Math.min(1, R.view.w / 500); }   // smaller on a phone, so it stays in view

  function swim(R) {
    var ring = R.on || R.done, rr = ringR(R), dt = R.dt;
    koi.forEach(function (k, i) {
      var want = k.h, dx, dy, speed = 36 + 10 * Math.sin(k.w * 1.3), bait = null;
      k.w += dt * 0.35;
      drops.forEach(function (d) { if (d.lure && d.age < 5 && Math.hypot(d.x - k.x, d.y - k.y) < 330) bait = d; });
      if (bait) {
        dx = bait.x - k.x; dy = bait.y - k.y; var near = Math.hypot(dx, dy);
        want = near > 46 ? Math.atan2(dy, dx) : k.h + 1.2; speed = near > 70 ? 86 : 26;
      } else if (ring) {
        dx = k.x - 688; dy = (k.y - 384) / 0.82; var r = Math.hypot(dx, dy), goal = rr + 34 + (i % 3) * 25 + k.lane * 8;
        // circle the ring, easing in or out to stay beside it
        want = Math.atan2(dy, dx) + Math.PI / 2 - clamp((goal - r) / 90, -1.15, 1.15);
        speed = 50 + Math.abs(goal - r) * 0.25;
      } else {
        want = k.h + Math.sin(k.w * 1.9 + k.p) * 0.55 + Math.sin(k.w * 0.7 + k.p * 2) * 0.4;
      }
      // stay off the stones
      var ex = (k.x + Math.cos(k.h) * 60 - 700) / 470, ey = (k.y + Math.sin(k.h) * 60 - 372) / 250, e = ex * ex + ey * ey;
      if (e > 0.86) want = Math.atan2(372 - k.y, 700 - k.x) + (Math.sin(k.p) > 0 ? 0.5 : -0.5);
      koi.forEach(function (o) { if (o !== k) { var ox = k.x - o.x, oy = k.y - o.y, od = Math.hypot(ox, oy); if (od < 62) { var away = Math.atan2(oy, ox); want += Math.sin(away - k.h) * (1 - od / 62) * 0.9; } } });
      var off = Math.atan2(Math.sin(want - k.h), Math.cos(want - k.h));
      k.turn += (clamp(off * 1.5, -1.5, 1.5) - k.turn) * Math.min(1, dt * 2.4);
      k.h += k.turn * dt; k.v += (speed - k.v) * Math.min(1, dt * 1.2);
      k.beat += (0.55 + k.v / 60 + Math.abs(k.turn) * 0.5 - k.beat) * Math.min(1, dt * 3);
      k.p += dt * 3.1 * k.beat;
      k.x += Math.cos(k.h) * k.v * dt; k.y += Math.sin(k.h) * k.v * dt;
      // the spine follows the head, so the body bends through every turn
      var J = k.J, seg = k.L / KN; J[0][0] = k.x; J[0][1] = k.y;
      for (var j = 1; j <= KN; j++) { var ax = J[j][0] - J[j - 1][0], ay = J[j][1] - J[j - 1][1], d = Math.hypot(ax, ay) || 1; J[j][0] = J[j - 1][0] + ax / d * seg; J[j][1] = J[j - 1][1] + ay / d * seg; }
    });
  }

  var KOI_V = 'attribute vec2 p; attribute vec4 q; uniform vec4 vw; varying vec4 f; void main(){ f = q; vec2 n = (p - vw.xy) / vw.zw * 2. - 1.; gl_Position = vec4(n.x, -n.y, 0., 1.); }';
  var KOI_F = [
    'varying vec4 f; uniform vec3 base, patch_; uniform vec4 coat; uniform float flap, px1;',
    'void main(){ float u = f.x, v = f.y, av = abs(v); vec2 dir = f.zw;',
    // outline from above: blunt nose, broad shoulders, narrow wrist, fanned tail
    '  float head = sqrt(max(0., 1. - pow(1. - min(u / .23, 1.), 2.))); float w = .098 * head * mix(1., .17, smoothstep(.26, .82, u));',
    '  float aa = px1; float body = smoothstep(aa, -aa, av - w) * step(0., u) * step(u, .86);',
    '  float z = sqrt(max(0., 1. - pow(av / max(w, .001), 2.)));',
    // coat
    '  float n1 = noise(vec2(u * 6. + coat.w, v * 13. + coat.w * 3.)), n2 = noise(vec2(u * 9. - coat.w, v * 16. + 9.));',
    '  vec3 c = mix(base, patch_, smoothstep(-.035, .035, coat.x - n1 * 1.02 + .02)); c = mix(c, vec3(.10, .09, .10), smoothstep(-.03, .03, coat.y - n2) * step(.12, u));',
    // scales, catching light along the back
    '  vec2 sc = vec2(u * 46., v * 78.); sc.x += .5 * mod(floor(sc.y), 2.); vec2 s2 = fract(sc) - .5; float scale = smoothstep(.2, .55, length(s2 + vec2(-.22, 0.)));',
    '  c *= 1. - scale * .17 * smoothstep(.17, .28, u) * (1. - smoothstep(.75, .85, u)) * (1. + coat.z);',
    // a round body, lit from the upper right
    '  vec2 nrm = vec2(-dir.y, dir.x) * (v / max(w, .001)); float l = .40 + .62 * z + .26 * dot(nrm, vec2(.55, -.75)); c *= l;',
    '  c += vec3(1., .95, .82) * pow(max(0., z - .1 + .24 * dot(nrm, vec2(.55, -.75))), 9.) * (.26 + coat.z * .3);',
    '  c *= 1. - .35 * smoothstep(.02, .0, abs(u - .185 - av * .35)) * step(.02, av);',
    '  float eye = smoothstep(.014, .009, length(vec2((u - .068), av - .054) )); c = mix(c, vec3(.05), eye); c += smoothstep(.006, .002, length(vec2(u - .064, av - .057))) * .7;',
    '  vec4 o = vec4(c, 1.) * body;',
    // fins: thin, ribbed and see-through
    '  vec3 fc = mix(base, vec3(1., .96, .9), .45); vec2 a = vec2(u - .235, av - w * .82); float th = .72 + flap; vec2 pf = vec2(cos(th) * a.x + sin(th) * a.y, -sin(th) * a.x + cos(th) * a.y);',
    '  float pw = .052 * smoothstep(0., .1, pf.x); float pec = smoothstep(aa, -aa, abs(pf.y) - pw) * smoothstep(.142 + aa, .142 - aa, pf.x + abs(pf.y) * .5) * step(0., pf.x);',
    '  vec2 b = vec2(u - .52, av - w * .8); float t2 = .5 - flap * .5; vec2 vf = vec2(cos(t2) * b.x + sin(t2) * b.y, -sin(t2) * b.x + cos(t2) * b.y); float pel = smoothstep(aa, -aa, abs(vf.y) - .026 * smoothstep(0., .06, vf.x)) * smoothstep(.08 + aa, .08 - aa, vf.x) * step(0., vf.x);',
    '  float rib = .72 + .28 * sin(atan(pf.y, pf.x + .02) * 34.); float fin = max(pec * rib, pel * .8) * .74;',
    '  float tu = clamp((u - .77) / .23, 0., 1.), tw = .014 + .086 * pow(tu, .8); float notch = 1. - .34 * (1. - smoothstep(0., .07, av)); float tail = smoothstep(aa, -aa, av - tw) * smoothstep(notch, notch - .07, tu) * step(.77, u);',
    '  float tr = .7 + .3 * sin(v / (tw + .01) * 17.); vec3 tc = mix(c * 0. + mix(base, patch_, .3), fc, tu * .6); fin = max(fin, tail * tr * mix(.95, .62, tu)); fc = mix(fc, tc, tail);',
    '  float dor = smoothstep(.010, .004, abs(v - flap * .02 * (u - .3))) * smoothstep(.33, .4, u) * smoothstep(.66, .56, u); o.rgb = mix(o.rgb, fc * .8 * body, dor * .55);',
    '  o += vec4(fc * .8, 1.) * fin * (1. - o.a); gl_FragColor = o; }'].join('\n');

  rooms.koi = {
    art: { art: 'koi-pond.jpg', water: 'koi-water.jpg', mask: 'koi-mask.png' },
    frag: [
      'uniform sampler2D water, mask, fish; uniform vec4 d0, d1, d2, d3, d4, d5; uniform vec4 ring;',
      // one spreading ripple: where, how old, how strong. Returns the slope of the surface
      'vec2 rip(vec2 p, vec4 d){ if (d.w <= 0.) return vec2(0.); vec2 v = p - d.xy; float r = length(v) + .01, f = d.z * 92.; float e = exp(-pow((r - f) / (16. + d.z * 9.), 2.)); return v / r * cos((r - f) * .21) * e * d.w * exp(-d.z * .75); }',
      // light bent into a net by the surface
      'float net(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = hash2(i + g); o = .5 + .42 * sin(t * .55 + 6.283 * o); vec2 r = g + o - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }',
      'void main(){ vec2 px = here() - par * .35;',
      '  vec2 grad = rip(px, d0) + rip(px, d1) + rip(px, d2) + rip(px, d3) + rip(px, d4) + rip(px, d5);',
      '  grad += .2 * vec2(cos(px.x * .021 + px.y * .013 + t * .8) + cos(px.x * -.034 + px.y * .021 + t * 1.1), cos(px.y * .027 - px.x * .012 - t * .7) + cos(px.y * .041 + px.x * .02 + t * .9));',
      '  vec2 v = (px - ring.xy) * vec2(1., 1.18); float r = length(v) + .01, k = (r - ring.z) / 20.; float band = exp(-k * k) * ring.w; grad += v / r * -k * band * 1.1;',
      '  vec2 m = texture2D(mask, px / SZ).rg; m = texture2D(mask, px / SZ).rg;',
      '  vec2 q = px + grad * 7.; vec3 c = texture2D(water, q / SZ).rgb;',
      '  vec2 e = (px - vec2(690., 372.)) / vec2(560., 320.); float mid = smoothstep(1.02, .25, length(e));',
      '  float side = .45 + .55 * smoothstep(1000., 420., px.x); vec2 cq = q * .0175 + grad * .12 + .35 * vec2(noise(q * .008 + t * .05), noise(q * .008 + 9. - t * .05));',
      '  float n = net(cq), line = (pow(smoothstep(.17, .0, n), 1.6) * .8 + pow(smoothstep(.5, .0, n), 3.) * .3); float sun = mid * side * (.62 + full * .5) + band * .5;',
      '  vec3 amber = vec3(1., .78, .32);',
      '  c = c * (1. + full * .12) + amber * line * sun * .55 + amber * .05 * sun;',
      // the koi, their shadows on the floor, and the water between us and them
      '  vec2 fu = gl_FragCoord.xy / vec2(ring2(), bufH); vec2 un = vec2(1., -1.) / (vec2(ring2(), bufH) * view.z);',
      '  vec2 so = vec2(-15., 24.); float sh = 0.; for (int i = 0; i < 4; i++) { vec2 j = vec2(i < 2 ? -4. : 4., (i == 0 || i == 2) ? -4. : 4.); sh += texture2D(fish, fu - (so + j - grad * 5.) * un).a; } c *= 1. - sh * .15;',
      '  float ps = texture2D(mask, (px + vec2(12., -24.) + grad * 3.) / SZ).g; c *= 1. - ps * .48;',
      '  vec4 fi = texture2D(fish, fu + grad * 4.5 * un); vec3 fc = fi.rgb * (.92 + line * sun * .5) ; fc = mix(fc, vec3(.05, .16, .14) * fi.a, .13); c = c * (1. - fi.a) + fc;',
      // sky on the surface
      '  float spec = max(0., dot(grad, vec2(.5, -.7))); c += vec3(1., .86, .62) * pow(spec, 1.6) * .16; c = glow(c, vec3(1., .76, .4) * (band * .44 + exp(-k * k * 7.) * ring.w * .42 + exp(-abs(k) * .42) * ring.w * .15));',
      // lily pads ride the surface; the stones do not move
      '  vec2 bob = grad * 2.6 + vec2(sin(t * .5 + px.x * .006), cos(t * .43 + px.x * .005)) * 1.6; float pd = texture2D(mask, (px + bob) / SZ).g; vec3 pc = paint(px + bob); c = mix(c, pc * (1. + dot(grad, vec2(.3, -.5)) * .3), pd * (1. - m.r));',
      '  c = mix(c, paint(px) * (1. + .05 * full), m.r); gl_FragColor = vec4(c, 1.); }'].join('\n').replace(/ring2\(\)/g, 'bufW').replace('uniform vec4 ring;', 'uniform vec4 ring; uniform float bufW;'),
    uniforms: function (R) {
      var u = { ring: [688, 384, ringR(R), koiGlow], bufW: fboW };
      for (var i = 0; i < 6; i++) { var d = drops[i]; u['d' + i] = d ? [d.x, d.y, d.age, d.amp] : [0, 0, 0, 0]; }
      return u;
    },
    step: function (R) {
      koiGlow += ((R.on ? 1 : R.done ? 0.35 : 0) - koiGlow) * Math.min(1, R.real * 1.5);
      if (R.dt) swim(R);
      drops.forEach(function (d) { d.age += R.real; }); drops = drops.filter(function (d) { return d.age < 6; });
      if (R.dt && Math.random() < R.dt * 0.12) ripple(rnd(300, 1080), rnd(180, 580), 0.35);
    },
    change: function (R, kind) { if (kind === 'in' || kind === 'out') ripple(688, 384, 0.55); },
    before: function (R, kit, tex) {
      var gl = kit.gl;
      if (koiP === undefined) { koiP = kit.compile(KOI_V, kit.HEAD + KOI_F); koiBuf = gl.createBuffer(); }
      if (!fbo) { fbo = gl.createFramebuffer(); fboTex = gl.createTexture(); }
      if (fboW !== kit.canvas.width || fboH !== kit.canvas.height) {
        fboW = kit.canvas.width; fboH = kit.canvas.height; gl.activeTexture(gl.TEXTURE0); kit.params(fboTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fboW, fboH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, fboW, fboH); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      tex.fish = fboTex;
      if (!koiP) return;
      gl.useProgram(koiP.prog); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindBuffer(gl.ARRAY_BUFFER, koiBuf); gl.enableVertexAttribArray(1);
      var qa = gl.getAttribLocation(koiP.prog, 'q'), M = 28, v = new Float32Array((M + 1) * 12);
      gl.enableVertexAttribArray(qa); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(qa, 4, gl.FLOAT, false, 24, 8);
      kit.set(koiP, 'vw', [R.view.x - R.par.x * 0.35, R.view.y - R.par.y * 0.35, R.view.w, R.view.h]);
      koi.forEach(function (k) {
        var P = [], i, o = 0, u, j, f, a, b;
        for (i = 0; i <= M; i++) {
          u = -0.03 + i / M * 1.04; f = clamp(u, 0, 0.9999) * KN; j = Math.floor(f); a = k.J[j]; b = k.J[j + 1]; f -= j;
          var x = mix(a[0], b[0], f), y = mix(a[1], b[1], f), tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1;
          if (u < 0) { x -= tx / tl * -u * k.L * -1 * -1; y -= ty / tl * -u * k.L; }
          // the swimming wave: still at the head, widest at the tail
          var s = Math.sin(k.p - u * 5.2) * k.L * 0.052 * u * u * Math.min(1.5, 0.45 + k.beat * 0.55);
          P.push([x - ty / tl * s, y + tx / tl * s, u]);
        }
        for (i = 0; i <= M; i++) {
          a = P[Math.max(0, i - 1)]; b = P[Math.min(M, i + 1)]; var dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, W2 = 0.27; dx /= l; dy /= l;
          [-1, 1].forEach(function (sd) { v[o++] = P[i][0] - dy * sd * W2 * k.L; v[o++] = P[i][1] + dx * sd * W2 * k.L; v[o++] = P[i][2]; v[o++] = sd * W2; v[o++] = dx; v[o++] = dy; });
        }
        gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW);
        kit.set(koiP, 'base', k.coat[0]); kit.set(koiP, 'patch_', k.coat[1]); kit.set(koiP, 'coat', [k.coat[2], k.coat[3], k.coat[4], k.lane * 7 + 20]);
        kit.set(koiP, 'flap', Math.sin(k.p * 0.5) * 0.24 - Math.abs(k.turn) * 0.15); kit.set(koiP, 'px1', R.view.w / fboW / k.L);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, (M + 1) * 2);
      });
      gl.disable(gl.BLEND);
    },
    tap: function (R, x, y) { if (Math.pow((x - 690) / 520, 2) + Math.pow((y - 375) / 290, 2) < 1) { ripple(x, y, 1, true); S().drop(); } },
    drag: function (R, x, y) { var d = drops[drops.length - 1]; if (!d || d.age > 0.16) rooms.koi.trail(x, y); },
    trail: function (x, y) { ripple(x, y, 0.45, true); },
    draw: function (R, g) {
      if (!R.live) { stillRing(R, g); return; }
      leaves.forEach(function (l) {
        l.x += (5 + Math.sin(R.t * 0.3 + l.p) * 4) * R.dt; l.y += Math.sin(R.t * 0.23 + l.p * 2) * 3 * R.dt; l.a += l.va * R.dt;
        drops.forEach(function (d) { var dx = l.x - d.x, dy = l.y - d.y, r = Math.hypot(dx, dy) || 1; if (Math.abs(r - d.age * 92) < 26) { l.x += dx / r * 26 * d.amp * R.dt; l.y += dy / r * 26 * d.amp * R.dt; l.a += 0.5 * R.dt; } });
        if (l.x > 1190) { l.x = 200; l.y = rnd(240, 520); }
        var a = smooth(190, 270, l.x) * (1 - smooth(1110, 1185, l.x));
        if (!has(leafArt)) return;
        g.save(); g.globalAlpha = a * 0.4; g.translate(l.x - 9, l.y + 14); g.rotate(l.a); g.scale(l.z, l.z); g.fillStyle = '#04100e'; g.beginPath(); g.arc(0, 10, 88, 0, TAU); g.globalAlpha = a * 0.16; g.fill(); g.restore();
        g.save(); g.globalAlpha = a; g.translate(l.x, l.y); g.rotate(l.a); g.transform(1, Math.sin(R.t * 0.8 + l.p) * 0.05, 0, 1, 0, 0); g.scale(l.z, l.z); g.drawImage(leafArt, -140, -140, 280, 280 * leafArt.naturalHeight / leafArt.naturalWidth); g.restore();
      });
    },
  };
  var koiGlow = 0;
  function ripple(x, y, amp, lure) { drops.push({ x: x, y: y, age: 0, amp: amp, lure: lure }); if (drops.length > 6) drops.shift(); }
  function stillRing(R, g) { if (!R.on && !R.done) return; g.strokeStyle = 'rgba(255,225,160,.9)'; g.lineWidth = 4; g.beginPath(); g.arc(R.view.cx, R.view.cy, ringR(R), 0, TAU); g.stroke(); }

  /* ═══════════════════ FLOWER GARDEN ═══════════════════
     The blossoms sway, the fountain really runs, butterflies visit. Each thing
     a client notices can be marked with a touch, which opens a bloom. */
  var petals = flurry(16, petal, [-20, -10, 1396, 770]), pollen = motes(34, [0, 180, 1376, 768], '255,220,140', 4.5);
  var FALLS = [[633, 265, 334, 1], [652, 259, 336, 1.1], [727, 260, 336, 1.1], [752, 265, 331, 1.2], [595, 354, 468, 1.3], [647, 350, 478, 1.4], [743, 350, 475, 1.4], [790, 354, 468, 1.5], [622, 383, 457, 0.6], [768, 381, 456, 0.6]];
  var SENSE = ['255,196,84', '255,128,164', '176,150,255', '255,226,170', '255,158,84'], blooms = [];
  var flies = [0, 1, 2].map(function (i) { return { x: 300 + i * 380, y: 420, tx: 400, ty: 400, p: i * 2, rest: 0, h: 0, c: [['#8f6bd6', '#cdb4ff'], ['#e58a2f', '#ffd58a'], ['#5b8fd8', '#bfe0ff']][i] }; });
  function butterfly(R, g, f) {
    f.rest -= R.dt;
    var dx = f.tx - f.x, dy = f.ty - f.y, d = Math.hypot(dx, dy);
    if (f.rest < 0 && d < 8) { if (f.land) { f.land = false; f.rest = rnd(2.5, 6); } else { f.land = Math.random() < 0.6; var left = Math.random() < 0.5; f.tx = left ? rnd(60, 420) : rnd(960, 1310); f.ty = rnd(300, 640); } }
    var fly = f.rest < 0;
    if (fly) { f.x += (dx / (d || 1) * 62 + Math.sin(R.t * 2.1 + f.p) * 34) * R.dt; f.y += (dy / (d || 1) * 62 + Math.cos(R.t * 3.3 + f.p) * 40) * R.dt; f.h += (Math.atan2(dy, dx) - f.h) * Math.min(1, R.dt * 2); }
    f.p += R.dt; var open = fly ? Math.cos(f.p * 17) * 1.15 : 0.95 + Math.sin(f.p * 1.6) * 0.35, k = 0.62 + (f.y - 300) / 900, w = Math.max(0.12, Math.abs(Math.cos(open)));
    g.save(); g.translate(f.x + R.par.x, f.y + R.par.y); g.rotate(f.h * 0.25 + (Math.cos(f.h) < 0 ? -0.35 : 0.35)); g.scale(k, k);
    [-1, 1].forEach(function (s) {
      g.save(); g.scale(s * w, 1); g.transform(1, Math.sin(open) * -0.35, 0, 1, 0, 0);
      var gr = g.createRadialGradient(2, 0, 1, 10, -4, 24); gr.addColorStop(0, f.c[1]); gr.addColorStop(0.75, f.c[0]); gr.addColorStop(1, '#2a1c33'); g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, -2); g.bezierCurveTo(6, -24, 28, -22, 23, -7); g.bezierCurveTo(21, -1, 8, 1, 0, 1); g.fill();
      g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(9, 0, 21, 5, 16, 15); g.bezierCurveTo(12, 22, 3, 12, 0, 4); g.fill();
      g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(20, -13, 1.6, 0, TAU); g.arc(14, 12, 1.4, 0, TAU); g.fill(); g.restore();
    });
    g.fillStyle = '#2b2026'; g.beginPath(); g.ellipse(0, 0, 1.7, 9, 0, 0, TAU); g.fill();
    g.strokeStyle = '#2b2026'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, -8); g.quadraticCurveTo(-3, -14, -6, -15); g.moveTo(0, -8); g.quadraticCurveTo(3, -14, 6, -15); g.stroke(); g.restore();
  }
  /* A cupped flower that opens: petals are bent in depth, nearest drawn last */
  function bloom(g, b, now) {
    var a = (now - b.at) / 1000, o = 1 - Math.pow(1 - clamp(a / 1.7, 0, 1), 3), fade = clamp((b.life - a) / 2.5, 0, 1), i;
    if (fade <= 0) return false;
    lit(g, function () { glow(g, b.x, b.y, 95 * o, b.rgb, 0.42 * fade * (0.85 + 0.15 * Math.sin(a * 2 + b.x))); if (a < 1.4) glow(g, b.x, b.y, 40 + a * 130, b.rgb, 0.3 * (1 - a / 1.4)); });
    g.save(); g.translate(b.x, b.y); g.scale(b.k * (0.25 + 0.75 * o), b.k * (0.25 + 0.75 * o)); g.globalAlpha = fade;
    [[8, 1, 0, 0.62], [6, 0.68, 0.4, 0.46]].forEach(function (row) {
      var ps = [];
      for (i = 0; i < row[0]; i++) { var th = i / row[0] * TAU + row[2] + b.r + (1 - o) * 1.2; ps.push(th); }
      ps.sort(function (p, q) { return Math.sin(p) - Math.sin(q); });
      ps.forEach(function (th) {
        var len = 25 * row[1] * mix(0.35, 1, o), ex = Math.cos(th) * len, ey = Math.sin(th) * len * 0.56 - (1 - o) * 13 - 4 * row[1], px = -Math.sin(th) * 10 * row[1], py = Math.cos(th) * 10 * row[1] * 0.56;
        var gr = g.createLinearGradient(0, 0, ex, ey); gr.addColorStop(0, 'rgba(' + b.dark + ',1)'); gr.addColorStop(0.5, 'rgba(' + b.rgb + ',1)'); gr.addColorStop(0.92, 'rgba(' + b.rgb + ',1)'); gr.addColorStop(1, '#fffaf0'); g.fillStyle = gr;
        g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(ex * 0.3 + px, ey * 0.3 + py, ex * 0.9 + px * 0.9, ey * 0.9 + py * 0.9, ex, ey); g.bezierCurveTo(ex * 0.9 - px * 0.9, ey * 0.9 - py * 0.9, ex * 0.3 - px, ey * 0.3 - py, 0, 0); g.fill();
        g.strokeStyle = 'rgba(' + b.dark + ',.35)'; g.lineWidth = 0.6; g.stroke();
      });
    });
    g.fillStyle = '#ffe9a0'; for (i = 0; i < 7; i++) { g.beginPath(); g.arc(Math.cos(i * 0.9) * 3.4, -4 + Math.sin(i * 0.9) * 2, 1.3, 0, TAU); g.fill(); }
    g.restore(); g.globalAlpha = 1; return true;
  }
  rooms.flower = {
    art: { art: 'flower-garden.jpg' },
    frag: [
      'uniform float gust, warm;',
      'void main(){ vec2 px = here();',
      // nearness: the blossoms that frame the view stand close to us
      '  float l = smoothstep(420., 40., px.x), r = smoothstep(980., 1330., px.x), low = smoothstep(330., 768., px.y), top = smoothstep(300., 0., px.y);',
      '  float hang = top * max(smoothstep(700., 480., px.x), smoothstep(840., 960., px.x)); float bush = max(max(l, r) * smoothstep(120., 300., px.y), low * smoothstep(120., 300., abs(px.x - 690.)));',
      '  float near = max(bush, hang); vec2 q = px - par * (.12 + near * 1.15);',
      // whole clusters nod together on their stems. Nothing ripples
      '  float cl = noise(q * .0068) * 6.283, fr = noise(vec2(q.x * .0035 - t * .22, 2.)); float push = .55 + fr * .9 + gust;',
      '  q.x += bush * (sin(t * 1.05 + cl) * 2.3 + sin(t * .61 + cl * 1.7) * 1.7) * push * smoothstep(800., 520., q.y + 60. * l);',
      '  q.y += bush * sin(t * .83 + cl * 1.3) * 1.1 * push;',
      '  q.x += hang * (.35 + q.y / 170.) * (sin(t * .9 + q.x * .012) * 3.1 + sin(t * .53 + q.x * .006) * 2.2) * push;',
      // rings in the basin
      '  vec2 b = (q - vec2(690., 470.)) / vec2(190., 24.); float pool = smoothstep(1., .75, length(b)) * step(452., q.y);',
      '  float rg = 0.; for (int i = 0; i < 4; i++) { float fi = float(i); vec2 o = vec2(i == 0 ? 595. : i == 1 ? 647. : i == 2 ? 743. : 790., i == 0 || i == 3 ? 469. : 477.); float d = length((q - o) * vec2(1., 4.6)); rg += sin(d * .42 - t * 6. + fi) * exp(-d * .035); }',
      '  q += pool * vec2(rg * .9, rg * .45); vec3 c = paint(q); c += pool * vec3(1., .82, .5) * max(0., rg) * .13;',
      // the low sun, and its light coming and going across the petals
      '  float s = length((px - vec2(845., 250.)) * vec2(1., 1.25)); float br = .5 + .5 * sin(t * .35);',
      '  c *= 1. + near * (fr - .45) * .30 + warm * .10; c = glow(c, vec3(1., .72, .36) * (exp(-s / 150.) * (.20 + .06 * br + warm * .14) + exp(-s / 420.) * (.10 + warm * .10)));',
      '  float an = atan(px.y - 250., px.x - 845.); float ray = noise(vec2(an * 9., t * .06)) * noise(vec2(an * 21. + 4., -t * .05)); c = glow(c, vec3(1., .78, .45) * ray * exp(-s / 480.) * .34 * smoothstep(30., 160., s));',
      '  gl_FragColor = vec4(c, 1.); }'].join('\n'),
    uniforms: function (R) { gust = Math.max(0, gust - R.real * 0.5); warmth += ((R.sense || 0) / 5 - warmth) * Math.min(1, R.real); return { gust: gust, warm: warmth }; },
    enter: function (R) { blooms = []; R.sense = 0; warmth = 0; },
    tap: function (R, x, y) {
      var i = Math.min(4, R.sense || 0), rgb = SENSE[i], dk = rgb.split(',').map(function (v) { return Math.round(v * 0.62); }).join(',');
      blooms.push({ x: x, y: y, at: R.now, rgb: rgb, dark: dk, k: 1 + clamp(y / 768, 0, 1) * 1.1, r: rnd(0, 6), life: 45 }); if (blooms.length > 15) blooms.shift();
      petals.push(x, y, 230, 170); gust = Math.min(1, gust + 0.4); S().chime(blooms.length + i);
    },
    drag: function (R, x, y) { petals.push(x, y, 120, 40); },
    sense: function (R, n) { R.sense = n; gust = 1; S().chime(n + 1); },
    draw: function (R, g) {
      if (R.live) {
        lit(g, function () {
          FALLS.forEach(function (f, n) {
            var px = R.par.x * 0.12, py = R.par.y * 0.12, h = f[2] - f[1];
            for (var i = 0; i < 9; i++) {
              var u = (R.t * (1.15 + (i % 3) * 0.09) + i / 9 + n * 0.37) % 1, y = f[1] + u * u * h, len = 5 + u * 15;
              g.strokeStyle = 'rgba(255,238,200,' + (0.55 * f[3] * (1 - u * 0.3)) + ')'; g.lineWidth = 0.7 + f[3] * 0.6 * ((i * 7 % 5) / 5);
              var x = f[0] + Math.sin(i * 5.1 + n) * 1.6 * (0.4 + u) + px; g.beginPath(); g.moveTo(x, y + py); g.lineTo(x, Math.min(f[2], y + len) + py); g.stroke();
            }
            for (i = 0; i < 6; i++) { var v = (R.t * 1.7 + i / 6 + n * 0.21) % 1, a = i * 1.05 + n; glow(g, f[0] + Math.cos(a) * 13 * v * f[3] + px, f[2] - Math.sin(v * Math.PI) * 9 * f[3] + py, 1.8 + f[3], '255,240,210', (1 - v) * 0.8); }
          });
        });
        pollen(R, g, 0.55 + 0.35 * warmth, gust); petals(R, g, 0.25 + gust);
      }
      blooms = blooms.filter(function (b) { return bloom(g, b, R.now); });
      if (R.live) flies.forEach(function (f) { butterfly(R, g, f); });
    },
  };
  var gust = 0, warmth = 0;

  /* ═══════════════════ SAND GARDEN ═══════════════════
     The sand has real height. The rake combs a square around the circle, one
     side for each part of the breath, and a finger can rake it too. */
  var hc, hx, dirty = true, sandTex, rake = { x: 772, y: 442, a: -0.42, lift: 0, tx: 772, ty: 442, ta: -0.42 }, puffsS = [], lastSand = null, HS = 1.25;
  function sandReset() {
    if (!hc) { hc = document.createElement('canvas'); hc.width = 1376 * HS; hc.height = 768 * HS; hx = hc.getContext('2d'); }
    hx.setTransform(1, 0, 0, 1, 0, 0); hx.fillStyle = 'rgb(128,0,0)'; hx.fillRect(0, 0, hc.width, hc.height); hx.setTransform(HS, 0, 0, HS, 0, 0); dirty = true; lastSand = null;
  }
  /* The square lies on the ground, so it narrows as it goes away from us */
  function corner(ring, i) {
    var k = (150 + ring * 36) * Math.min(1, L.R.view.w / 540), sx = [-1, 1, 1, -1][i], sy = [1, 1, -1, -1][i], y = sy * k * 0.8, w = 1 + y / 768 * 0.36;
    return [690 + sx * k * w, 379 + y];
  }
  function comb(pts, tines, gap) {
    if (pts.length < 2) return;
    var half = (tines - 1) / 2, i, N = pts.map(function (p, j) { var a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1; return [-dy / d, dx / d * 0.86]; });
    function line(off, w, col, cap) { hx.lineCap = cap || 'round'; hx.lineJoin = 'round'; hx.strokeStyle = col; hx.lineWidth = w; hx.beginPath(); pts.forEach(function (p, j) { hx.lineTo(p[0] + N[j][0] * off, p[1] + N[j][1] * off); }); hx.stroke(); }
    line(0, tines * gap + 9, 'rgb(158,255,0)', 'butt'); line(0, tines * gap + 1, 'rgb(150,255,0)', 'butt');
    for (i = 0; i < tines; i++) { var o = (i - half) * gap; line(o, gap * 0.8, 'rgb(112,255,0)'); line(o, gap * 0.5, 'rgb(74,255,0)'); line(o, gap * 0.22, 'rgb(48,255,0)'); }
    dirty = true;
  }
  function drawRake(g, r, far) {
    var k = 0.95 + (r.y - 380) / 768 * 0.4, up = r.lift * 26, bw = 34 * k, c = Math.cos(r.a), s = Math.sin(r.a) * 0.86, i;
    var hx1 = r.x + 118 * k + r.lean * 10, hy1 = r.y + 172 * k;
    g.lineCap = 'round';
    function bar(ox, oy, col, w) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(r.x - c * bw + ox, r.y - s * bw + oy); g.lineTo(r.x + c * bw + ox, r.y + s * bw + oy); g.stroke(); }
    var sx = -10 - up * 0.7, sy = 8 + up * 0.35;                    // shadow falls away from the sun
    g.globalAlpha = 0.34; bar(sx, sy, '#6b3f22', 11 * k); g.lineWidth = 6 * k; g.beginPath(); g.moveTo(r.x + sx, r.y + sy); g.quadraticCurveTo((r.x + hx1) / 2 - 26, (r.y + hy1) / 2 + 20, hx1 - 14, hy1 + 9); g.stroke(); g.globalAlpha = 1;
    for (i = -3; i <= 3; i++) { var tx = r.x + c * bw * i / 3.3, ty = r.y + s * bw * i / 3.3; g.strokeStyle = '#4a2c16'; g.lineWidth = 3.4 * k; g.beginPath(); g.moveTo(tx, ty - 14 * k - up); g.lineTo(tx, ty - up); g.stroke(); g.strokeStyle = '#a8713f'; g.lineWidth = 1.2 * k; g.beginPath(); g.moveTo(tx + 0.8, ty - 13 * k - up); g.lineTo(tx + 0.8, ty - 1 - up); g.stroke(); }
    var by = -16 * k - up;
    bar(0, by + 2.4, '#4d2d15', 11 * k); bar(0, by, '#8a5a30', 9.5 * k); bar(1, by - 2.4, '#c78d54', 3.6 * k); bar(1, by - 3.4, 'rgba(255,221,170,.55)', 1.2 * k);
    var ax = r.x, ay = r.y + by - 1;
    [['#4d2d15', 9, 1.6], ['#8f5f34', 7.4, 0], ['#cf965b', 2.8, -1.7], ['rgba(255,224,176,.5)', 1, -2.5]].forEach(function (p) { g.strokeStyle = p[0]; g.lineWidth = p[1] * k; g.beginPath(); g.moveTo(ax, ay + p[2]); g.lineTo(hx1, hy1 - up * 1.4 - 24 + p[2]); g.stroke(); });
    g.strokeStyle = '#d9b27c'; g.lineWidth = 2.2; for (i = 0; i < 3; i++) { g.beginPath(); g.moveTo(ax - 5 + i * 4, ay - 5); g.lineTo(ax - 2 + i * 4, ay + 5); g.stroke(); }
  }
  rake.lean = 0;
  rooms.sand = {
    art: { art: 'sand-bare.jpg', flat_: 'sand-smooth.jpg', mask: 'sand-mask.png' },
    frag: [
      'uniform sampler2D flat_, mask, sand; uniform vec3 tip;',
      'void main(){ vec2 px = here(); vec2 q = px - par * .25; float bed = texture2D(mask, q / SZ).r; vec2 e = 1.15 / SZ; vec2 u = q / SZ;',
      '  vec2 h = texture2D(sand, u).rg; float gx = texture2D(sand, u + vec2(e.x, 0.)).r - texture2D(sand, u - vec2(e.x, 0.)).r, gy = texture2D(sand, u + vec2(0., e.y)).r - texture2D(sand, u - vec2(0., e.y)).r;',
      '  float cov = h.g * bed; vec3 c = mix(paint(q), texture2D(flat_, u).rgb, cov);',
      // low sun from the upper right: far walls of each furrow catch it
      '  float lit = dot(vec2(gx, gy), vec2(-.62, .95)); float grain = hash(floor(q * 1.6)) - .5;',
      '  float sh = clamp(.80 + lit * 1.05 + (h.r - .52) * .85, 0., 1.2); c *= mix(vec3(1.), mix(vec3(.60, .47, .43), vec3(1.10, 1.07, 1.03), sh / 1.05) + grain * .06, cov);',
      // cloud light passing slowly over the ground
      '  float cl = noise(vec2(q.x * .0022 - t * .045, q.y * .003 + t * .012)); c *= .93 + cl * .15 + full * .035;',
      '  float d = length((q - tip.xy) * vec2(1., 1.2)); c = glow(c, vec3(1., .70, .34) * exp(-d * d / 2600.) * .42 * tip.z);',
      '  gl_FragColor = vec4(c, 1.); }'].join('\n'),
    before: function (R, kit, tex) {
      var gl = kit.gl; if (!hc) sandReset();
      if (!sandTex) { sandTex = gl.createTexture(); dirty = true; }
      if (dirty) { gl.activeTexture(gl.TEXTURE0); kit.params(sandTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, hc); dirty = false; }
      tex.sand = sandTex;
    },
    uniforms: function (R) { return { tip: [rake.x, rake.y, R.on ? 0.55 + 0.35 * R.full : 0] }; },
    enter: function () { sandReset(); rake.tx = rake.x = 772; rake.ty = rake.y = 442; rake.ta = rake.a = -0.42; rake.lift = 0; },
    change: function (R, kind) { if (kind === '' && !R.done) sandReset(); },
    step: function (R) {
      var dt = R.real, r = rake, k = Math.min(1, dt * 7);
      if (R.on) {
        var i = R.step % 4, ring = Math.min(2, Math.floor(R.step / 4)), a = corner(ring, i), b = corner(ring, (i + 1) % 4), p = L.ease(R.p);
        var x = mix(a[0], b[0], p), y = mix(a[1], b[1], p), key = R.step, first = !lastSand || lastSand.key !== key;
        // tines sit across the direction of travel
        r.tx = x; r.ty = y; r.ta = (i % 2) ? 0 : 1.25; r.up = first && R.p < 0.1 ? 0.5 : 0;
        if (first) lastSand = { x: a[0], y: a[1], key: key, from: [a[0] - (b[0] - a[0]) / Math.hypot(b[0] - a[0], b[1] - a[1]) * 20, a[1] - (b[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]) * 20] };
        if (Math.hypot(x - lastSand.x, y - lastSand.y) > 1.5) { comb([lastSand.from, [x, y]], 5, 7.6); if (R.dt && Math.random() < 0.5) puffsS.push({ x: x + rnd(-14, 14), y: y + rnd(-6, 6), t: 0, vx: rnd(-9, 9) }); lastSand.x = x; lastSand.y = y; S().grain(); }
        r.x += (r.tx - r.x) * Math.min(1, dt * 16); r.y += (r.ty - r.y) * Math.min(1, dt * 16);
      } else if (!r.held) {
        r.up = 0; if (R.done && !r.free) { r.tx = 905; r.ty = 470; r.ta = -0.42; }
        r.x += (r.tx - r.x) * Math.min(1, dt * 2); r.y += (r.ty - r.y) * Math.min(1, dt * 2);
      }
      r.a += (r.ta - r.a) * k * 0.6; r.lift += ((r.up || 0) - r.lift) * k; r.lean += ((r.tx - r.x) * 0.1 - r.lean) * k;
    },
    tap: function (R, x, y) { rake.last = { x: x, y: y }; rake.path = [[x, y]]; if (!R.on) { rake.held = rake.free = true; rake.tx = rake.x = x; rake.ty = rake.y = y; } },
    drag: function (R, x, y) {
      var l = rake.last; if (!l) return; var d = Math.hypot(x - l.x, y - l.y); if (d < 4) return;
      rake.path.push([x, y]); if (rake.path.length > 60) rake.path.splice(0, rake.path.length - 20);
      if (R.on) comb(rake.path, 1, 10);                              // a fingertip, while the rake is busy
      else { comb(rake.path, 5, 7.6); rake.x = rake.tx = x; rake.y = rake.ty = y; var t = Math.atan2(y - l.y, x - l.x) + Math.PI / 2; while (t > 1.6) t -= Math.PI; while (t < -1.6) t += Math.PI; rake.ta = clamp(t, -1.25, 1.25); }
      rake.last = { x: x, y: y }; S().grain();
    },
    lift: function () { rake.held = false; rake.last = null; },
    reset: function () { rake.free = false; rake.tx = 772; rake.ty = 442; rake.ta = -0.42; sandReset(); },
    draw: function (R, g) {
      if (!R.live) { if (R.on) { lit(g, function () { glow(g, rake.x, rake.y, 44, '255,200,110', 0.9); }); } return; }
      g.save(); g.translate(R.par.x * 0.25, R.par.y * 0.25);
      puffsS = puffsS.filter(function (p) { p.t += R.dt; p.x += p.vx * R.dt; g.fillStyle = 'rgba(255,236,208,' + 0.7 * (1 - p.t / 0.6) + ')'; g.beginPath(); g.arc(p.x, p.y - Math.sin(p.t / 0.6 * Math.PI) * 8, 1.2, 0, TAU); g.fill(); return p.t < 0.6; });
      if (R.on) lit(g, function () { glow(g, rake.x, rake.y - 4, 30 + R.full * 18, '255,205,120', 0.35 + R.full * 0.25); });
      drawRake(g, rake); g.restore();
    },
  };

  /* ═══════════════════ BAMBOO GROVE ═══════════════════
     The hand fills with light, one finger for each breath, while the grove
     leans in the breeze and the sun reaches further in. */
  var falling = flurry(15, blade, [-20, -30, 1396, 770]), gnats = motes(38, [120, 120, 1260, 740], '255,226,140', 5);
  var handArt = picture('hand.webp'), handCv, handCx, sparks = [], FINGERS;
  // each finger's edge, traced from the artwork: up one side, down the other
  FINGERS = [[[[-137,141],[-142,132],[-146,123],[-150,114],[-154,105],[-158,96],[-163,87],[-169,79],[-175,71],[-180,62],[-184,53],[-189,44],[-194,36],[-201,28],[-207,20],[-213,12],[-209,3]],[[-209,3],[-201,-2],[-192,-3],[-183,-2],[-174,2],[-166,6],[-158,12],[-151,18],[-145,25],[-140,33],[-135,41],[-130,49],[-124,57],[-118,64],[-113,72],[-105,77],[-95,76]]],[[[-95,76],[-85,62],[-81,45],[-79,28],[-79,9],[-79,-10],[-81,-27],[-85,-45],[-88,-62],[-92,-79],[-94,-97],[-96,-115],[-98,-133],[-100,-151],[-100,-169],[-95,-186],[-80,-193]],[[-80,-193],[-71,-187],[-66,-176],[-61,-165],[-59,-153],[-57,-141],[-55,-129],[-52,-117],[-49,-105],[-46,-94],[-43,-82],[-40,-70],[-38,-58],[-35,-47],[-33,-35],[-28,-24],[-17,-20]]],[[[-17,-20],[-9,-29],[-7,-43],[-7,-57],[-6,-70],[-7,-84],[-7,-98],[-6,-112],[-4,-125],[-3,-139],[-2,-152],[-1,-166],[0,-179],[2,-193],[5,-205],[10,-217],[22,-223]],[[22,-223],[32,-221],[40,-211],[42,-197],[42,-183],[42,-169],[40,-155],[40,-141],[40,-127],[41,-113],[42,-99],[41,-85],[40,-72],[39,-58],[38,-44],[39,-29],[45,-19]]],[[[45,-19],[55,-22],[60,-33],[63,-44],[65,-56],[69,-68],[72,-80],[76,-91],[80,-102],[83,-114],[86,-126],[88,-138],[90,-150],[93,-161],[97,-173],[102,-183],[114,-187]],[[114,-187],[125,-181],[130,-169],[129,-155],[127,-142],[125,-128],[123,-115],[121,-102],[118,-89],[116,-75],[114,-62],[110,-50],[107,-37],[103,-24],[100,-12],[98,2],[103,13]]],[[[103,13],[112,13],[119,7],[124,-1],[130,-9],[135,-16],[140,-24],[146,-31],[151,-39],[156,-47],[160,-55],[164,-63],[168,-71],[173,-79],[178,-87],[184,-94],[192,-98]],[[192,-98],[202,-94],[207,-85],[204,-75],[201,-64],[197,-53],[193,-42],[187,-32],[182,-22],[177,-12],[172,-2],[166,8],[160,18],[155,28],[150,38],[145,48],[140,59]]]];
  function along(line, t) { var f = clamp(t, 0, 1) * (line.length - 1), i = Math.min(line.length - 2, Math.floor(f)); f -= i; return [mix(line[i][0], line[i + 1][0], f), mix(line[i][1], line[i + 1][1], f)]; }
  function bone(i, t) { var a = along(FINGERS[i][0], t), b = along(FINGERS[i][1], 1 - t); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
  rooms.bamboo = {
    art: { art: 'bamboo-grove.jpg' },
    frag: [
      'void main(){ vec2 px = here(); vec2 c0 = px - vec2(700., 360.); float near = smoothstep(80., 640., length(c0 * vec2(1., .9)));',
      '  vec2 q = px - par * (.1 + near * 1.25);',
      // stalks are stiff: each part of the grove leans as one, from the ground up
      '  float up = smoothstep(700., 0., q.y); float lean = sin(t * .5 + noise(vec2(q.x * .0045, 1.)) * 6.283) * 2.6 + (noise(vec2(q.x * .003 - t * .16, 5.)) - .5) * 5.; q.x += up * up * lean * (.6 + near);',
      '  vec3 c = paint(q);',
      // sunlight falling between the stalks from the upper right
      '  vec2 s = px - vec2(1190., -260.); float an = atan(s.x, s.y) + par.x * .002; float ray = smoothstep(.34, .85, noise(vec2(an * 17., t * .07))) * .75 + smoothstep(.4, .9, noise(vec2(an * 39. + 7., -t * .05))) * .4;',
      '  float reach = smoothstep(1150., 240., length(s) - full * 170.) * smoothstep(120., 560., px.x); c = glow(c, vec3(1., .76, .38) * ray * reach * (.20 + full * .24));',
      '  float mist = fbm(vec2(px.x * .0042 - t * .035, px.y * .011 + t * .01)); c = glow(c, vec3(.95, .80, .50) * smoothstep(.42, .85, mist) * smoothstep(210., 0., abs(px.y - 420.)) * .22);',
      '  c *= .95 + full * .10; gl_FragColor = vec4(c, 1.); }'].join('\n'),
    change: function (R, kind, was) { if (kind === 'out' && R.live) falling.push(688, 400, 700, 60); if (kind === 'in' && R.step === 0) sparks = []; },
    draw: function (R, g) {
      var wind = R.kind === 'out' ? 0.9 : 0.15;
      if (R.live) {
        lit(g, function () {                                         // the bamboo spout
          for (var i = 0; i < 7; i++) { var u = (R.t * 1.3 + i / 7) % 1, x = 790 - u * 9, y = 402 + u * u * 14; g.strokeStyle = 'rgba(255,240,205,.75)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 0.8, y + 4); g.stroke(); }
          for (i = 0; i < 3; i++) { u = (R.t * 0.7 + i / 3) % 1; g.strokeStyle = 'rgba(255,235,190,' + 0.45 * (1 - u) + ')'; g.lineWidth = 0.8; g.beginPath(); g.ellipse(780, 417, 3 + u * 20, 1 + u * 3.6, 0, 0, TAU); g.stroke(); }
        });
        falling(R, g, wind); gnats(R, g, 0.75, wind * 0.4);
      }
      var F = FINGERS; if (!R.on && !R.done) return;
      var V = R.view, k = 0.42 * V.h / 480, ox = V.cx, oy = V.y + V.h * 0.55, step = R.done ? 5 : Math.floor(R.step / 2), out = R.step % 2 === 1, p = L.ease(R.p), i, j, q;
      if (has(handArt)) {
        var w = 423, h = 423 * 1295 / 1113, X0 = -215, Y0 = -225, D = 1.5;
        if (!handCv) { handCv = document.createElement('canvas'); handCv.width = w * D; handCv.height = h * D; handCx = handCv.getContext('2d'); }
        var c = handCx; c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, w * D, h * D); c.drawImage(handArt, 0, 0, w * D, h * D);
        // light held inside the hand: only where the hand is
        c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(24,16,4,.1)'; c.fillRect(0, 0, w * D, h * D); c.setTransform(D, 0, 0, D, -X0 * D, -Y0 * D);
        c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
        for (i = 0; i <= Math.min(4, step); i++) {
          var full = i < step, to = full ? 1 : out ? 1 : p; if (to < 0.01) continue;
          for (j = 0; j <= 12; j++) { q = bone(i, 0.05 + j / 12 * to * 0.9); glow(c, q[0], q[1], 44, '255,186,88', full ? 0.2 : 0.24); glow(c, q[0], q[1], 20, '255,238,190', 0.16); c.globalCompositeOperation = 'lighter'; }
        }
        var palm = (step + (out ? p : 0)) / 5; c.globalAlpha = 0.75 * palm; var pg = c.createRadialGradient(0, 110, 5, 0, 110, 135); pg.addColorStop(0, 'rgba(255,205,110,.9)'); pg.addColorStop(1, 'rgba(255,170,70,0)'); c.fillStyle = pg; c.fillRect(-215, -225, w, h); c.globalAlpha = 1;
        // trim anything that spilled past the edge of the hand
        c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'destination-in'; c.drawImage(handArt, 0, 0, w * D, h * D);
        c.globalCompositeOperation = 'destination-out'; var wr = c.createLinearGradient(0, h * D * 0.84, 0, h * D); wr.addColorStop(0, 'rgba(0,0,0,0)'); wr.addColorStop(1, 'rgba(0,0,0,1)'); c.fillStyle = wr; c.fillRect(0, h * D * 0.8, w * D, h * D * 0.2 + 1);
        lit(g, function () { glow(g, ox, oy + 60 * k, 330 * k, '255,180,80', 0.16 + 0.18 * palm + 0.06 * R.full); });
        g.globalAlpha = 0.93; g.drawImage(handCv, ox + X0 * k, oy + Y0 * k, w * k, h * k); g.globalAlpha = 1;
      }
      lit(g, function () {
        // the traced line
        g.lineCap = g.lineJoin = 'round';
        for (i = 0; i <= Math.min(4, step); i++) for (var side = 0; side < 2; side++) {
          var end = i < step || (out && side === 0) ? 1 : side === (out ? 1 : 0) ? p : 0; if (end <= 0) continue;
          g.beginPath(); for (j = 0; j <= 24; j++) { q = along(F[i][side], j / 24 * end); g.lineTo(ox + q[0] * k, oy + q[1] * k); }
          g.strokeStyle = 'rgba(255,170,70,.28)'; g.lineWidth = 11 * k; g.stroke(); g.strokeStyle = 'rgba(255,232,176,.85)'; g.lineWidth = 3.4 * k; g.stroke();
        }
        for (i = 0; i < Math.min(5, step); i++) { q = F[i][1][0]; glow(g, ox + q[0] * k, oy + q[1] * k, 26 * k * (1 + 0.12 * Math.sin(R.now / 700 + i)), '255,222,150', 0.8); }
        if (R.on && F[step]) {
          q = along(F[step][out ? 1 : 0], p); var x = ox + q[0] * k, y = oy + q[1] * k;
          if (R.dt) sparks.push({ x: x, y: y, vx: rnd(-12, 12), vy: rnd(-22, 4), t: 0 });
          glow(g, x, y, 62, '255,190,90', 0.75); glow(g, x, y, 24, '255,246,220', 1); g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(x, y, 5.5, 0, TAU); g.fill();
        }
        sparks = sparks.filter(function (s) { s.t += R.dt; s.x += s.vx * R.dt; s.y += s.vy * R.dt; glow(g, s.x, s.y, 7, '255,214,130', 0.7 * (1 - s.t)); return s.t < 1; });
      });
    },
    tap: function (R, x, y) { for (var i = 0; i < 10; i++) sparks.push({ x: x, y: y, vx: rnd(-50, 50), vy: rnd(-60, 20), t: 0 }); falling.push(x, y, 220, 150); },
    drag: function (R, x, y) { sparks.push({ x: x, y: y, vx: rnd(-14, 14), vy: rnd(-24, 4), t: 0 }); falling.push(x, y, 110, 40); },
  };

  /* ═══════════════════ LANTERN ALCOVE ═══════════════════
     The chosen calm colour is drawn in as light and fills the stones. The
     colour being let go leaves as smoke and rises through the rafters. */
  var LAN = [ // cut from the painting: where in lanterns.webp, where on the wall, where it hangs from
    [775, 0, 164, 233, 751, 55, 109, 155, 806, 10], [600, 0, 175, 264, 568, 70, 117, 176, 627, 60], [250, 441, 198, 277, 416, 254, 132, 185, 482, 0], [348, 0, 252, 223, 465, 172, 168, 149, 547, 68],
    [0, 441, 250, 351, 822, 129, 167, 234, 906, 58], [448, 441, 366, 277, 944, 0, 244, 185, 1066, -240], [0, 0, 348, 441, 302, 0, 232, 294, 418, -260]];
  var lanArt = picture('lanterns.webp'), bowlSteam = steam(845, 462, 130, 12, '255,214,160', 0.9), embers = motes(24, [380, 60, 1000, 740], '255,190,110', 4), calmHex = '#F0D89C', goHex = '#9D9890', taken = 0, tint = 0, poke = LAN.map(function () { return { v: 0, a: 0 }; });
  rooms.lantern = {
    art: { art: 'lantern-bare.jpg' },
    frag: [
      'uniform vec3 calm, gone; uniform vec4 orb; uniform vec4 st; uniform float fl;',
      'void main(){ vec2 px = here(); float near = smoothstep(170., 690., abs(px.x - 688.)); vec2 q = px - par * (.1 + near * 1.1); vec3 c = paint(q); float lum = dot(c, vec3(.35, .5, .15));',
      '  c *= .92 + fl * .16; vec2 v = px - orb.xy; float d = length(v), r = orb.z, on = orb.w;',
      // the room slowly takes on the calm colour
      '  c = mix(c, lum * (calm * 1.75 + .12), st.z * .5);',
      '  vec3 lc = mix(gone, calm, st.x); c += (lum + .05) * lc * on * 1.9 * exp(-d / (r * 1.5 + 60.)) * (.6 + full * .7);',
      // drawn in: threads of light that spiral toward the centre
      '  float an = atan(v.y, v.x), dl = log(d + 20.); float sp = fbm(vec2(an * 1.9099 + dl * 1.6, dl * 4.2 + t * 1.15)); float s2 = fbm(vec2(an * 3.8197 - dl * 1.2 + 4., dl * 6. + t * 1.6));',
      '  float seam = smoothstep(3.1416, 2.6, abs(an)); float in_ = smoothstep(.5, .92, sp * .72 + s2 * .42) * smoothstep(r * 3.4 + 160., r * .9, d) * smoothstep(r * .7, r * 1.15, d) * mix(.35, 1., seam);',
      '  c = glow(c, calm * in_ * st.y * on * .85);',
      // let go: smoke that leaves the top of the light and thins as it rises
      '  float h = (orb.y - px.y) / 380.; float wob = (fbm(vec2(px.y * .008 + t * .55, 3.)) - .5) * 190. * max(h, 0.); float w = r * .72 + max(h, 0.) * 150.; float sm = fbm(vec2((px.x + wob) * .013, px.y * .010 + t * .85)); sm = smoothstep(.36, .8, sm) * exp(-pow((v.x + wob) / w, 2.)) * smoothstep(-.12, .2, h) * smoothstep(1.05, .35, h);',
      '  c = mix(c, gone * (.55 + .5 * sm), sm * st.w * on * .8);',
      // the light itself: a round, slow-turning ball
      '  if (d < r * 1.06) { vec2 n = v / r; float z = sqrt(max(0., 1. - dot(n, n))); vec3 N = vec3(n, z); float ro = t * .16; vec2 sw = vec2(N.x * cos(ro) + N.z * sin(ro), N.y); float cd = fbm(sw * 1.9 + vec2(t * .12, -t * .09) + fbm(sw * 1.6 - t * .1) * .9);',
      '    float sun = .5 + .5 * dot(N, normalize(vec3(-.45, -.6, .66))); float sw2 = smoothstep(.18, .84, cd); vec3 bc = lc * mix(.62, 1.26, sw2) * mix(.56, 1.12, sun) + vec3(1., .97, .9) * (pow(sw2, 4.) * .16 + pow(max(0., dot(N, normalize(vec3(-.42, -.56, .72)))), 16.) * .34); bc += lc * pow(1. - z, 3.) * .75; c = mix(c, min(bc, 1.), on * (1. - smoothstep(.94, 1.02, d / r)) * .97); }',
      '  c = glow(c, lc * exp(-max(0., d - r) / (r * .26 + 12.)) * .5 * on * smoothstep(r * .9, r * 1.04, d));',
      '  gl_FragColor = vec4(c, 1.); }'].join('\n'),
    uniforms: function (R) {
      var b = R.on || R.done, inn = R.kind === 'in' ? Math.sin(Math.PI * clamp(R.p, 0, 1)) : 0, out = R.kind === 'out' ? Math.sin(Math.PI * Math.pow(clamp(R.p, 0, 1), 0.7)) : 0;
      return { calm: rgbOf(calmHex), gone: rgbOf(goHex), orb: [R.view.cx, R.view.cy, (0.1 + 0.17 * R.full) * Math.min(R.view.w * 1.25, R.view.h), taken], st: [R.done ? 1 : R.full, inn, tint, out], fl: light(R, 1) - 0.86 };
    },
    colors: function (c, r) { calmHex = c; goHex = r; },
    enter: function () { taken = 0; tint = 0; calmHex = '#F0D89C'; },
    step: function (R) {
      taken += ((R.on ? 1 : R.done ? 0.85 : 0) - taken) * Math.min(1, R.real * 1.6);
      tint += ((R.done ? 1 : R.on ? (R.step / 2 + 0.5) / 5 : 0) - tint) * Math.min(1, R.real * 0.7);
    },
    tap: function (R, x, y) { LAN.forEach(function (l, i) { if (x > l[4] && x < l[4] + l[6] && y > l[5] && y < l[5] + l[7]) { poke[i].v += (x < l[8] ? -1 : 1) * -0.55; S().chime(i); } }); if (x > 770 && x < 920 && y > 440 && y < 550) S().bowl(262, 0.16); },
    draw: function (R, g) {
      if (!R.live) { if (R.on || R.done) lit(g, function () { var c = rgbOf(R.full > 0.5 ? calmHex : goHex).map(function (v) { return Math.round(v * 255); }).join(','); glow(g, R.view.cx, R.view.cy, 120 + R.full * 200, c, 0.9); }); return; }
      bowlSteam(R, g, 1.2);
      var cc = rgbOf(calmHex).map(function (v) { return Math.round(v * 255); }).join(',');
      LAN.forEach(function (l, i) {
        var P = poke[i], dt = R.dt; P.v += (-P.a * 5 - P.v * 0.55) * dt; P.a += P.v * dt;
        var a = P.a * 0.5 + (R.calm ? 0 : Math.sin(R.t * (0.62 + i * 0.05) + i * 1.9) * 0.013 + (R.kind === 'out' ? Math.sin(R.t * 1.7 + i) * 0.006 : 0));
        var z = [0.2, 0.25, 0.5, 0.35, 0.6, 1.2, 1.2][i], f = light(R, i * 2.7), cx = l[8], cy = l[5] + l[7] * 0.55;
        g.save(); g.translate(cx + R.par.x * z, l[9] + R.par.y * z); g.rotate(a); g.translate(-cx, -l[9]);
        if (l[9] >= 0 && i !== 2) { g.strokeStyle = '#1b110b'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(cx, l[9]); g.lineTo(cx, l[5] + 24); g.stroke(); }
        if (has(lanArt)) g.drawImage(lanArt, l[0], l[1], l[2], l[3], l[4], l[5], l[6], l[7]);
        g.globalCompositeOperation = 'lighter';
        glow(g, cx, cy, l[7] * 0.62, '255,190,90', 0.30 * f); if (tint > 0.02) glow(g, cx, cy, l[7] * 0.95, cc, 0.5 * tint * f);
        g.restore();
      });
      embers(R, g, 0.6, 0);
    },
  };

  /* ═══════════════════ SKY PLATFORM ═══════════════════
     A seated figure made of light shows which muscles to tighten. The part
     being held glows and draws tight; letting go sends the light outward. */
  var PTS = [], birds = [], wave = 9, mode = 0, squeeze = 0;
  (function () {
    function cap(a, b, r0, r1, n, reg) {
      for (var i = 0; i < n; i++) { var u = Math.random(), th = rnd(0, TAU), ph = Math.acos(rnd(-1, 1)), r = mix(r0, r1, u); PTS.push({ x: mix(a[0], b[0], u) + Math.sin(ph) * Math.cos(th) * r, y: mix(a[1], b[1], u) + Math.cos(ph) * r, z: mix(a[2], b[2], u) + Math.sin(ph) * Math.sin(th) * r * 0.85, cx: mix(a[0], b[0], u), cy: mix(a[1], b[1], u), cz: mix(a[2], b[2], u), g: reg, s: rnd(0.5, 1.25), p: rnd(0, TAU), nx: Math.sin(ph) * Math.cos(th), ny: Math.cos(ph) }); }
    }
    cap([0, 1.34, 0.02], [0, 1.29, 0.03], 0.105, 0.115, 210, 3); cap([0, 1.2, 0], [0, 1.1, 0], 0.05, 0.06, 30, 2);
    [-1, 1].forEach(function (s) {
      cap([0.03 * s, 1.06, 0], [0.23 * s, 1.02, 0], 0.07, 0.08, 75, 2); cap([0.25 * s, 1.0, 0], [0.36 * s, 0.68, 0.06], 0.062, 0.05, 95, 2); cap([0.36 * s, 0.67, 0.07], [0.44 * s, 0.41, 0.3], 0.047, 0.035, 80, 2); cap([0.44 * s, 0.4, 0.31], [0.43 * s, 0.37, 0.4], 0.045, 0.03, 60, 1);
      cap([0.13 * s, 0.2, 0.02], [0.56 * s, 0.17, 0.3], 0.105, 0.075, 150, 0); cap([0.56 * s, 0.14, 0.32], [0.06 * s, 0.08, 0.42], 0.068, 0.045, 125, 0); cap([0.04 * s, 0.07, 0.44], [-0.1 * s, 0.06, 0.4], 0.04, 0.035, 38, 0);
      cap([0.08 * s, 0.98, 0.0], [0.07 * s, 0.76, 0.02], 0.12, 0.105, 95, 5);
    });
    cap([0, 0.68, 0.02], [0, 0.32, 0.02], 0.125, 0.15, 190, 1);
  })();
  function lookOf(reg, step) { return step === 4 ? 1 : (reg === step ? 1 : 0); }
  function figK(R) { return 262 * Math.min(1, R.view.w / 420); }
  /* Rounded limbs blended into one body and lit from behind by the low sun.
     It is worked out in a small picture of its own, which keeps it quick. */
  var FIG = 384, figP, figB, figT;
  var FIG_F = [
    'uniform vec4 pose; uniform vec4 held; uniform vec4 held2;',       // yaw, shoulder lift, squeeze, release; how lit each part is
    'float cap(vec3 p, vec3 a, vec3 b, float r0, float r1){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h) - mix(r0, r1, h); }',
    'float sm(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }',
    'vec4 parts(vec3 p){ p.x = abs(p.x); float up = pose.y;',
    '  float head = length((p - vec3(0., 1.335, .025)) * vec3(1.12, .90, 1.)) - .118; float neck = cap(p, vec3(0., 1.02, 0.), vec3(0., 1.22, .01), .062, .05);',
    '  float chest = cap(p, vec3(.075, .93, 0.), vec3(.05, .70, .01), .128, .118); float belly = cap(p, vec3(.03, .66, .01), vec3(.05, .28, .0), .118, .155);',
    '  float sho = cap(p, vec3(.03, 1.02 + up * .5, -.01), vec3(.215, .985 + up, 0.), .062, .076); float arm = cap(p, vec3(.235, .97 + up, 0.), vec3(.335, .66 + up * .4, .05), .067, .05);',
    '  float fore = cap(p, vec3(.335, .66 + up * .4, .05), vec3(.43, .39, .31), .05, .033); float hand = cap(p, vec3(.43, .375, .32), vec3(.415, .335, .41), .042, .027);',
    '  float thigh = cap(p, vec3(.13, .19, .02), vec3(.55, .17, .29), .118, .078); float shin = cap(p, vec3(.55, .14, .31), vec3(.05, .085, .43), .07, .048);',
    '  float legs = sm(thigh, shin, .06); float mid = sm(belly, hand, .01); float top = sm(sm(sho, sm(arm, fore, .04), .06), neck, .07);',
    '  return vec4(legs, min(mid, 9.), sm(top, chest, .10), head); }',
    'float body(vec3 p){ vec4 d = parts(p); return sm(sm(sm(d.y, d.z, .09), d.x, .06), d.w, .035); }',
    'void main(){ vec2 s = (gl_FragCoord.xy / bufH) * 1.65 - vec2(.825, .06); float cy = cos(pose.x), sy = sin(pose.x);',
    '  float z = .75, d = 1.; vec3 P = vec3(0.); float hit = 0., near = 1.;',
    '  for (int i = 0; i < 34; i++) { vec3 q = vec3(s.x, s.y + z * .1, z); P = vec3(q.x * cy - q.z * sy, q.y, q.x * sy + q.z * cy); d = body(P); near = min(near, d); if (d < .004) { hit = 1.; break; } z -= d * .96; if (z < -.75) break; }',
    '  float a = 1. - smoothstep(.002, .012, near); if (a <= 0.) { gl_FragColor = vec4(0.); return; }',
    '  vec2 e = vec2(.006, 0.); vec3 n = normalize(vec3(body(P + e.xyy) - body(P - e.xyy), body(P + e.yxy) - body(P - e.yxy), body(P + e.yyx) - body(P - e.yyx)));',
    '  vec3 N = vec3(n.x * cy + n.z * sy, n.y, -n.x * sy + n.z * cy);',   // back to how we see it
    '  float rim = pow(1. - clamp(N.z, 0., 1.), 2.4); float over = .5 + .5 * N.y;',
    '  vec3 c = mix(vec3(.17, .085, .20), vec3(.44, .25, .40), over) * (.62 + .5 * N.z); c += vec3(1., .62, .34) * rim * (.45 + .75 * over);',
    '  vec4 w = parts(P); w = exp(-max(w, 0.) * 26.); w /= w.x + w.y + w.z + w.w + .001; float k = dot(w, held);',
    '  vec3 tight = vec3(1., .33, .20), ease_ = vec3(1., .74, .34); vec3 L = mix(ease_, tight, pose.z) ; c = mix(c, c * .55 + L * (.42 + .5 * N.z * N.z), k * (.38 + .5 * max(pose.z, pose.w))); c += ease_ * dot(w, held2) * .16;',
    '  gl_FragColor = vec4(c * a, a); }'].join('\n');
  rooms.sky = {
    before: function (R, kit, tex) {
      var gl = kit.gl, i, step = R.done ? -1 : Math.min(4, R.step >> 2), on = [0, 0, 0, 0], was = [0, 0, 0, 0];
      if (figP === undefined) {
        figP = kit.compile('attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }', kit.HEAD + FIG_F); figB = gl.createFramebuffer(); figT = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); kit.params(figT);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, FIG, FIG, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, figB); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, figT, 0);
      }
      tex.fig = figT; if (!figP || (!R.on && !R.done)) return;
      R.data.yaw = R.calm ? 0.2 : Math.sin(R.t * 0.22) * 0.42;
      if (R.on) for (i = 0; i < 4; i++) { on[i] = lookOf(i, step); was[i] = i < step ? 1 : 0; } else was = [2, 2, 2, 2];
      gl.bindFramebuffer(gl.FRAMEBUFFER, figB); gl.viewport(0, 0, FIG, FIG); gl.useProgram(figP.prog);
      kit.quad(); kit.set(figP, 'bufH', FIG);
      kit.set(figP, 'pose', [R.data.yaw, step === 2 || step === 4 ? 0.055 * squeeze : 0, squeeze, R.kind === 'out' ? Math.sin(Math.PI * clamp(R.p, 0, 1)) : 0]); kit.set(figP, 'held', on); kit.set(figP, 'held2', was);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    art: { art: 'sky-platform.jpg', mask: 'sky-mask.png' },
    frag: [
      'uniform sampler2D mask, fig; uniform vec3 st; uniform vec4 who;',
      'void main(){ vec2 px = here(); float deck = smoothstep(455., 768., px.y); vec2 q = px - par * (.08 + deck * 1.0 + smoothstep(420., 688., abs(px.x - 688.)) * .35 * step(px.y, 455.)); float sky = texture2D(mask, q / SZ).r;',
      // two copies of the clouds drift and fade into each other, so nothing jumps
      '  float a = fract(t / 26.), b = fract(t / 26. + .5); vec2 dir = vec2(1., -.10 * (q.x - 688.) / 688.); float far = .35 + .65 * smoothstep(340., 0., q.y);',
      '  vec2 pull = normalize(vec2(690., 330.) - q + .01) * st.x * 16. * sky; float room = smoothstep(0., 30., 330. - q.y);',
      '  vec3 c = paint(q - pull); if (sky > .01) { vec3 c1 = paint(q - pull - dir * 70. * (a - .5) * far * room), c2 = paint(q - pull - dir * 70. * (b - .5) * far * room); c = mix(c, mix(c1, c2, abs(a * 2. - 1.)), sky); }',
      '  float d = length((px - vec2(690., 322.)) * vec2(1., 1.35)); float m = fbm(vec2(px.x * .0045 - t * .028, px.y * .013)); float val = (1. - sky) * smoothstep(455., 430., px.y) * smoothstep(300., 420., px.y);',
      '  c = glow(c, vec3(.98, .62, .52) * val * smoothstep(.36, .8, m) * (.36 + st.y * .3));',
      '  float an = atan(px.y - 330., px.x - 690.); float ray = noise(vec2(an * 8., t * .05)) * noise(vec2(an * 19. + 5., -t * .06)); c = glow(c, vec3(1., .74, .42) * (ray * exp(-d / 430.) * (.22 + st.y * .55) + exp(-d / 170.) * (.12 + st.y * .34 + .04 * sin(t * .4))) * (sky * .7 + .3));',
      // held: the evening closes in. Let go: warmth rolls out over everything
      '  float g = dot(c, vec3(.33)); c = mix(c, vec3(g * .8, g * .62, g * .78), st.x * .34); c *= 1. - st.x * .22 * smoothstep(120., 760., d);',
      '  float wv = st.z * 520.; float bw = exp(-pow((d - wv) / (60. + wv * .1), 2.)) * smoothstep(2.6, .2, st.z); c = glow(c, vec3(1., .80, .50) * bw * .34);',
      // the figure and its long shadow on the boards
      '  vec2 sh = (px - vec2(who.x, who.y + 14.)) / vec2(who.z * .78, who.z * .20); c *= 1. - .5 * who.w * smoothstep(1., .1, length(sh)); vec2 fu = vec2((px.x - who.x) / who.z + .825, (who.y - px.y) / who.z + .06) / 1.65;',
      '  if (fu.x > 0. && fu.x < 1. && fu.y > 0. && fu.y < 1.) { vec4 f = texture2D(fig, fu) * who.w; c = c * (1. - f.a) + f.rgb; }',
      '  gl_FragColor = vec4(c, 1.); }'].join('\n'),
    uniforms: function (R) { return { st: [squeeze, mode, wave], who: [R.view.cx + R.par.x * 0.8, 704, figK(R), R.data.show || 0] }; },
    enter: function () { wave = 9; mode = squeeze = 0; birds = []; },
    change: function (R, kind) { if (kind === 'out' || kind === 'rest') { wave = 0; if (R.dt) for (var i = 0; i < 5; i++) birds.push({ x: rnd(500, 860), y: rnd(300, 350), vx: rnd(-1, 1) > 0 ? rnd(26, 60) : rnd(-60, -26), vy: rnd(-24, -12), p: rnd(0, 6), z: rnd(0.5, 1), t: 0 }); } },
    step: function (R) {
      wave += R.real; var tight = R.kind === 'in' ? L.ease(R.p) : R.kind === 'full' ? 1 : 0;
      squeeze += (tight - squeeze) * Math.min(1, R.real * (tight ? 8 : 3));
      mode += ((R.kind === 'out' ? Math.sin(Math.PI * clamp(R.p, 0, 1)) : R.done ? 0.35 : 0) - mode) * Math.min(1, R.real * 4);
    },
    tap: function (R, x, y) { if (R.dt) for (var i = 0; i < 3; i++) birds.push({ x: x, y: Math.min(y, 340), vx: rnd(-50, 50), vy: rnd(-24, -12), p: rnd(0, 6), z: rnd(0.5, 1), t: 0 }); },
    draw: function (R, g) {
      birds = birds.filter(function (b) {
        b.t += R.dt; b.x += b.vx * R.dt; b.y += b.vy * R.dt; b.p += R.dt * 9; var f = Math.sin(b.p) * 5 * b.z, a = clamp(b.t * 2, 0, 1) * clamp((9 - b.t) / 2, 0, 1);
        g.strokeStyle = 'rgba(62,34,58,' + 0.8 * a + ')'; g.lineWidth = 1.7 * b.z; g.lineCap = 'round'; g.beginPath(); g.moveTo(b.x - 9 * b.z, b.y - f); g.quadraticCurveTo(b.x - 4 * b.z, b.y - 2 - f * 0.4, b.x, b.y); g.quadraticCurveTo(b.x + 4 * b.z, b.y - 2 - f * 0.4, b.x + 9 * b.z, b.y - f); g.stroke(); return b.t < 9;
      });
      if (!R.on && !R.done) return;
      var step = R.done ? -1 : Math.min(4, R.step >> 2), show = (R.data.show = Math.min(1, (R.data.show || 0) + R.real * 0.8)), yaw = R.data.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw), K = figK(R), X = R.view.cx + R.par.x * 0.8, Y = 704, rel = R.kind === 'out' ? R.p : 0;
      // a dark, soft body so the light reads against the bright sky
      lit(g, function () {
        
        for (var i = 0; i < PTS.length; i++) {
          var p = PTS[i], h = step < 0 ? 0 : lookOf(p.g === 5 ? (step === 4 ? 4 : -9) : p.g, step), k = 1, dx = 0, dy = 0, rgb = '255,206,140', a = 0.2, r = 3 * p.s;
          if (h) {
            k = 1 - 0.24 * squeeze; a = 0.55 + squeeze * 0.45; r *= 1.15 + squeeze * 0.4;
            if (squeeze > 0.35) { rgb = '255,128,92'; dx = Math.sin(R.now / 24 + p.p) * 0.9 * squeeze * (R.calm ? 0 : 1); }
            if (rel) { var o = Math.sin(Math.PI * Math.min(1, rel * 1.05)); k = 1 + o * 0.75; dy = -o * 20 * p.s; a = 0.9 - 0.4 * rel; rgb = rel < 0.25 ? '255,190,120' : '255,236,190'; }
          } else if (R.done) { a = 0.34 + 0.16 * Math.sin(R.now / 900 + p.y * 3); rgb = '255,226,170'; }
          else if (step >= 0 && (p.g < step && p.g < 4)) { a = 0.3; rgb = '255,226,170'; }
          var x = p.cx + (p.x - p.cx) * k, y = p.cy + (p.y - p.cy) * k, z = p.cz + (p.z - p.cz) * k, zz = z * c - x * s;
          if (step === 2 || step === 4) if (p.g === 2) y += 0.05 * squeeze;     // shoulders rise toward the ears
          glow(g, X + (x * c + z * s) * K + dx, Y - y * K + zz * 26 + dy + Math.sin(R.now / 1100) * 1.5 * (y - 0.3), r * (1 + zz * 0.35), rgb, a * show * (0.72 + zz * 0.6) * (0.85 + 0.15 * Math.sin(R.now / 500 + p.p)));
        }
      });
      g.globalAlpha = 1;
    },
  };

  /* ═══════════════════ TEA ROOM ═══════════════════
     A living candle, tea steam and leaf shadows on the paper screens. Every
     word a client finds rises from the pot in the steam. */
  var potSteam = steam(650, 566, 175, 15, '255,236,212', 1), cupA = steam(612, 604, 70, 7, '255,236,212', 0.6), cupB = steam(815, 606, 70, 7, '255,236,212', 0.6), stick = steam(353, 512, 150, 9, '235,220,205', 0.36);
  var teaDust = motes(30, [240, 230, 1140, 720], '255,214,150', 4), teaPetals = flurry(16, petal, [40, 160, 1330, 640]), words = [], VIEW_OUT = [[[64, 175], [213, 232], [213, 560], [64, 672]], [[1174, 212], [1312, 165], [1312, 665], [1174, 600]], [[502, 346], [680, 346], [680, 506], [502, 506]], [[698, 346], [876, 346], [876, 506], [698, 506]]];
  rooms.tea = {
    art: { art: 'tea-bare.jpg', mask: 'tea-mask.png' },
    frag: [
      'uniform sampler2D mask; uniform float fl;',
      'void main(){ vec2 px = here(); float near = smoothstep(300., 0., px.x) + smoothstep(1076., 1376., px.x) + smoothstep(560., 768., px.y) + smoothstep(200., 0., px.y); vec2 q = px - par * (.12 + min(near, 1.2) * .75);',
      '  vec3 m = texture2D(mask, q / SZ).rgb; float br = noise(vec2(q.x * .006 - t * .22, t * .1)); vec2 off = m.r * (-par * .9 + vec2(sin(t * .7 + q.x * .02) * .9 + (br - .5) * 3.4, 0.) * smoothstep(640., 300., q.y)); vec3 c = paint(q + off);',
      // branches outside throw soft, stiff shadows on the paper
      '  vec2 s = vec2(q.x * .030 + q.y * .021, q.y * .052 - q.x * .017) + vec2(sin(t * .6) * .10 + br * .25, sin(t * .43) * .05); float tw = noise(s * 1.4 + 3.) * .5 + noise(s * 3.1) * .32 + noise(s * 6.3 + 8.) * .18; float leaf = smoothstep(.44, .64, tw) * smoothstep(.30, .62, noise(q * .008 + 11.)); float edge = smoothstep(560., 120., q.y) * .55 + .35;',
      '  c *= 1. - m.g * leaf * .30 * edge; c = glow(c, vec3(1., .74, .40) * m.g * (1. - leaf) * .10 * (.7 + .3 * sin(t * .35)));',
      '  float d = length((px - vec2(690., 372.)) * vec2(1., 1.2)); float an = atan(px.y - 340., px.x - 690.); float ray = noise(vec2(an * 7., t * .05)) * noise(vec2(an * 17. + 3., -t * .04)); c = glow(c, vec3(1., .74, .40) * (exp(-d / 150.) * .16 + ray * exp(-d / 380.) * .30));',
      // candlelight breathing on the table, the pot and the floor
      '  vec2 k = (q - vec2(545., 560.)) * vec2(1., 1.5); c *= 1. + exp(-dot(k, k) / 38000.) * (.18 + fl * 1.6); gl_FragColor = vec4(c, 1.); }'].join('\n'),
    uniforms: function (R) { return { fl: light(R, 3) - 0.86 }; },
    enter: function () { words = []; },
    word: function (R, text) { if (text) { side = -side; if (words.length > 5) words.shift(); words.push({ s: text, t: 0, x: (words.length % 3 - 1) * 190, p: rnd(0, 6), side: side }); S().chime(words.length); } puff = 1; },
    tap: function (R, x, y) { if (Math.hypot(x - 715, y - 590) < 90) { puff = 1; S().drop(); } else S().chime(Math.floor(x / 230)); },
    draw: function (R, g) {
      if (!R.live) return;
      g.save(); g.beginPath(); VIEW_OUT.forEach(function (p) { p.forEach(function (v, i) { if (i) g.lineTo(v[0], v[1]); else g.moveTo(v[0], v[1]); }); g.closePath(); }); g.clip(); teaPetals(R, g, 0.4); g.restore();
      puff = Math.max(0, puff - R.real * 0.35);
      potSteam(R, g, 1.4 + puff * 2.4); cupA(R, g, 1.2); cupB(R, g, 1.2); stick(R, g, 1.5); teaDust(R, g, 0.5, 0);
      // the flame: an outer body, a bright core and a blue foot, leaning in the draught
      var f = light(R, 3), x = 545 + R.par.x * 0.4, y = 493 + R.par.y * 0.4, lean = R.calm ? 0 : Math.sin(R.t * 1.3) * 2 + Math.sin(R.t * 4.7) * 1.1, h = 33 * (0.92 + (f - 0.86) * 1.6);
      g.strokeStyle = '#3a2414'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y + 2); g.lineTo(x + 0.6, y - 5); g.stroke();
      lit(g, function () { glow(g, x, y - 14, 105 * f, '255,170,70', 0.42); glow(g, x, y - 14, 34, '255,214,120', 0.55); });
      [[6.2, 1, 'rgba(255,150,40,.85)', 'rgba(255,196,90,.95)'], [3.9, 0.72, 'rgba(255,214,110,.95)', 'rgba(255,250,225,1)']].forEach(function (l) {
        var hh = h * l[1], w = l[0], gr = g.createLinearGradient(0, y, 0, y - hh); gr.addColorStop(0, l[2]); gr.addColorStop(0.45, l[3]); gr.addColorStop(1, 'rgba(255,190,80,.25)'); g.fillStyle = gr;
        g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - w * 1.5, y - hh * 0.22, x - w * 0.75 + lean * 0.5, y - hh * 0.62, x + lean, y - hh); g.bezierCurveTo(x + w * 0.75 + lean * 0.5, y - hh * 0.62, x + w * 1.5, y - hh * 0.22, x, y); g.fill();
      });
      lit(g, function () { glow(g, x, y - 1, 6, '90,130,255', 0.4); });
      g.textAlign = 'center'; g.font = 'italic 26px "Playfair Display", Georgia, serif';
      words = words.filter(function (w) {
        w.t += R.real; var u = w.t / 9, a = smooth(0, 0.12, u) * (1 - smooth(0.62, 1, u)), half = Math.min(270, R.cw * 0.46) / R.view.s, room = R.view.w / 2 - half, wide = room > 110, wx = (wide ? mix(655, 688 + w.side * (half + room * 0.5), smooth(0, 0.42, u)) : 655 + w.x * 0.5) + Math.sin(w.t * 0.8 + w.p) * 12 * u, wy = 548 - Math.pow(u, 0.9) * (wide ? 285 : 40);
        g.save(); g.translate(wx, wy); g.rotate(Math.sin(w.t * 0.6 + w.p) * 0.05); var k = 0.7 + u * 0.4; g.scale(k, k);
        lit(g, function () { glow(g, 0, -8, 80, '255,206,130', 0.5 * a); }); g.globalAlpha = a; g.fillStyle = '#4b2410'; g.shadowColor = 'rgba(255,240,205,.95)'; g.shadowBlur = 14; g.fillText(w.s, 0, 0); g.restore(); return u < 1;
      });
      g.globalAlpha = 1;
    },
  };
  var puff = 0, side = 1;
})(window);
