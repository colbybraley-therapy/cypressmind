/* ───────────────────────────────────────────────────────────────
   Wheel of Emotions – the moving painting
   Brings the Willowmere meadow itself to life:
     meadow.jpg         the painting with its sheep lifted out
     meadow-motion.png  what may move: red leaves, green grass, blue clouds
     meadow-leaves.png  the oak's leaves, for cutting clumps out of the painting
   A small shader bends the grass and drifts the clouds. The oak's leaf clumps
   and the sheep are drawn on top: the sheep graze, look up, wander, and hop
   if touched.
   Without WebGL the painting simply stays still.

   WheelMeadow.init(el)               el is the .scene-plate element
   WheelMeadow.frame(t, dt, wind, calm)
   WheelMeadow.poke(clientX, clientY)
─────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';

  var W = 1376, H = 768;                    // the painting's own size
  var ART = global.WHEEL_ART || {};
  var plate, glc, gl, loc = {}, ready = false;
  var cv, g, oakCv, oak, artImg = new Image(), leafMask = new Image(), turn = 0, stillDrawn = false;

  var FRAG = [
    'precision highp float;',
    'varying vec2 uv; uniform sampler2D art, motion; uniform float t, wind;',
    'float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }',
    'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }',
    'void main(){',
    '  vec2 px = uv * vec2(' + W + '., ' + H + '.);',
    '  vec3 m = texture2D(motion, uv).rgb;',
    // A breeze that travels across the field in soft fronts
    '  float front = noise(vec2(px.x * .0055 - t * .42, px.y * .011 + t * .05));',
    '  float push = .25 + front * .95 + abs(wind) * 1.5;',
    '  vec2 off = vec2(0.);',
    // Grass: small and quick far away, long and slow close up
    '  float near = smoothstep(362., 768., px.y);',
    '  float reach = mix(.9, 6., near);',
    // (two waves with fixed lengths, blended: changing the length by distance
    // would shear the grass into zigzags)
    '  float sway = noise(px * vec2(.012, .006)) * 6.3;',
    '  float wave = mix(sin(px.x * .12 - t * 2.6 + sway), sin(px.x * .04 - t * 1.7 + sway), near);',
    '  off.x += m.g * reach * (wave * .55 * push + front * .8 + wind * 1.3);',
    '  off.y += m.g * reach * .16 * wave * push;',
    // Trees: only the slowest lean here. The oak's leaves are drawn separately
    '  off += m.r * (vec2(noise(px * .006 + vec2(t * .3, 3.)), .5) - .5) * vec2(3.2, 0.) * push;',
    // Clouds: two overlapping drifts, faded into each other so they never jump
    '  float a = fract(t / 16.), b = fract(t / 16. + .5);',
    '  vec2 step1 = vec2(-34. * (a - .5), 0.) * m.b, step2 = vec2(-34. * (b - .5), 0.) * m.b;',
    '  vec3 c = texture2D(art, (px + off + step1) / vec2(' + W + '., ' + H + '.)).rgb;',
    '  if (m.b > .01) c = mix(c, texture2D(art, (px + off + step2) / vec2(' + W + '., ' + H + '.)).rgb, abs(a * 2. - 1.));',
    // Light catches the grass as it bows
    '  c *= 1. + m.g * (front - .5) * .34 * (.6 + abs(wind));',
    '  gl_FragColor = vec4(c, 1.);',
    '}'].join('\n');

  function startGL() {
    glc = document.createElement('canvas');
    gl = glc.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) return;
    var ok = true, prog = gl.createProgram();
    [[gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 uv; void main(){ uv = vec2(p.x, -p.y) * .5 + .5; gl_Position = vec4(p, 0., 1.); }'],
     [gl.FRAGMENT_SHADER, FRAG]].forEach(function (s) {
      var sh = gl.createShader(s[0]);
      gl.shaderSource(sh, s[1]); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { ok = false; console.warn('[WheelMeadow]', gl.getShaderInfoLog(sh)); }
      gl.attachShader(prog, sh);
    });
    gl.linkProgram(prog);
    if (!ok || !gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'p');
    gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
    ['art', 'motion', 't', 'wind'].forEach(function (n) { loc[n] = gl.getUniformLocation(prog, n); });

    var left = 2;
    [ART.art || 'meadow.jpg', ART.motion || 'meadow-motion.png'].forEach(function (src, unit) {
      var im = new Image();
      im.onload = function () {
        try {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
          [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (w) { gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); });
          [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR); });
        } catch (e) { console.warn('[WheelMeadow] still painting:', e.message); return; }
        if (--left === 0) {
          gl.uniform1i(loc.art, 0); gl.uniform1i(loc.motion, 1);
          plate.insertBefore(glc, plate.firstChild);
          ready = true; stillDrawn = false; size();
        }
      };
      im.src = src;
    });
    glc.addEventListener('webglcontextlost', function () { ready = false; glc.remove(); });
  }

  /* ── The flock ──
     Each sheep is a small 3D model: puffs of wool spread over a rounded body,
     a head on a neck that bends, and four legs. Every frame it is turned to
     its heading, shaded from the painting's sun (behind, upper left), sorted
     by depth and drawn, so it stays round from every side.
     Model units: x forward, y up from the ground, z to the sheep's left.  */
  var TILT = 0.3;                              // how far we look down on them
  var SUN = { x: -0.55, y: 0.78, z: 0.3 };
  var TONES = ['#75644f', '#8d7b64', '#a59379', '#bcab8f', '#d2c3a5', '#e5d8b9', '#f3e9cd', '#fcf5e0'];
  var puffs = TONES.map(function (c, i) {
    var s = document.createElement('canvas'); s.width = s.height = 64;
    var x = s.getContext('2d'), n = parseInt(c.slice(1), 16), rgb = (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
    var r = x.createRadialGradient(28, 24, 2, 32, 32, 31);
    r.addColorStop(0, 'rgba(' + rgb + ',1)'); r.addColorStop(0.62, 'rgba(' + rgb + ',.96)'); r.addColorStop(1, 'rgba(' + rgb + ',0)');
    x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    return s;
  });

  /* Spread evenly over an egg shape, fuller at the rump */
  var WOOL = [];
  (function () {
    for (var i = 0, n = 120; i < n; i++) {
      var y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996;
      var nx = Math.cos(a) * r, nz = Math.sin(a) * r, j = Math.sin(i * 12.9) * 0.05 + 1;
      WOOL.push({ x: nx * 90 * j, y: 100 + y * 37 * j - nx * 4, z: nz * (39 - nx * 4) * j, nx: nx, ny: y, nz: nz, r: 19 + (i * 7 % 5) * 1.9 });
    }
  })();

  function sheep(x, y, heading, size) {
    return { x: x, y: y, yaw: heading, want: heading, size: size, state: 'graze', until: 1 + Math.random() * 6,
             neck: 0, stride: Math.random() * 6, walk: 0, hop: 0, look: 0, p: Math.random() * 6.28, gx: x, gy: y };
  }
  // Heading: 0 faces right, a quarter turn faces us, a half turn faces left
  var flock = [sheep(505, 423, 2.7, 0.94), sheep(439, 439, 0.25, 1), sheep(530, 450, 2.9, 1.04), sheep(362, 451, 0.6, 1.06)];
  var FIELD = { x0: 250, x1: 590, y0: 420, y1: 455 };

  function near(a, b) { return Math.atan2(Math.sin(a - b), Math.cos(a - b)); }

  function think(s, dt, wind) {
    s.until -= dt;
    if (Math.abs(wind) > 0.55 && s.state !== 'look') { s.state = 'look'; s.until = 1.5 + Math.random() * 2; }
    if (s.state === 'walk') {
      if (Math.hypot(s.gx - s.x, (s.gy - s.y) * 2.5) > 3) { s.want = Math.atan2((s.gy - s.y) * 2.5, s.gx - s.x); return; }
      s.state = 'graze'; s.until = 5 + Math.random() * 8;
      return;
    }
    if (s.until > 0) return;
    if (Math.random() < 0.5) {
      var gx = Math.max(FIELD.x0, Math.min(FIELD.x1, s.x + (Math.random() - 0.5) * 170));
      var gy = Math.max(FIELD.y0, Math.min(FIELD.y1, s.y + (Math.random() - 0.5) * 24));
      var busy = flock.some(function (o) { return o !== s && Math.abs(o.gx - gx) < 46 && Math.abs(o.gy - gy) < 13; });
      if (busy || Math.abs(gx - s.x) < 24) { s.until = 1; return; }
      s.gx = gx; s.gy = gy; s.state = 'walk';
    } else {
      s.state = s.state === 'graze' ? 'look' : 'graze';
      s.until = s.state === 'look' ? 2 + Math.random() * 3 : 5 + Math.random() * 7;
      if (Math.random() < 0.4) s.want = s.yaw + (Math.random() - 0.5) * 1.1;     // shuffles round to fresh grass
    }
  }

  function drawSheep(s, t, dt, wind) {
    think(s, dt, wind);
    var off = near(s.want, s.yaw), turning = Math.abs(off) > 0.05;
    s.yaw += Math.max(-1.25 * dt, Math.min(1.25 * dt, off));
    var going = s.state === 'walk' && Math.abs(off) < 0.9;
    s.walk += ((going || (turning && dt) ? (going ? 1 : 0.55) : 0) - s.walk) * Math.min(1, dt * 5);
    s.stride += dt * 6 * s.walk;
    if (going) { s.x += Math.cos(s.yaw) * 9 * dt; s.y += Math.sin(s.yaw) * 3.6 * dt; }
    var up = s.state === 'graze' ? 0 : s.state === 'look' ? 1 : 0.6;
    s.neck += (up - s.neck) * Math.min(1, dt * 2.6);
    var glance = s.state === 'look' ? Math.sin(t * 0.55 + s.p) * 0.75 : 0;
    s.look += (glance - s.look) * Math.min(1, dt * 2);
    s.hop = Math.max(0, s.hop - dt * 1.9);
    var lift = Math.sin(s.hop * Math.PI) * 58, squash = s.hop ? 1 + Math.sin(s.hop * Math.PI) * 0.05 : 1;

    // Further up the field is further away
    var k = s.size * (0.66 + (s.y - 424) / 27 * 0.34) / 6;
    var c = Math.cos(s.yaw), n = Math.sin(s.yaw), ct = Math.cos(TILT), st = Math.sin(TILT);
    var bob = Math.abs(Math.sin(s.stride)) * 4 * s.walk + lift, parts = [];

    /* model point to screen: turn by heading, then tip toward us */
    function P(x, y, z) {
      var X = x * c + z * n, Z = x * n - z * c;               // Z runs toward the viewer
      return { x: X, y: -(y * ct) + Z * st, d: Z * ct + y * st };
    }
    function N(x, y, z) { return [x * c + z * n, y, x * n - z * c]; }
    function light(v) { return v[0] * SUN.x + v[1] * SUN.y + v[2] * SUN.z; }
    function ball(p, r, col, rim) {
      parts.push({ d: p.d, f: function () {
        var gr = g.createRadialGradient(p.x - r * 0.3, p.y - r * 0.42, r * 0.1, p.x, p.y, r);
        gr.addColorStop(0, col); gr.addColorStop(1, rim);
        g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, r, 0, 6.29); g.fill();
      } });
    }

    g.save();
    g.translate(s.x, s.y); g.scale(k, k);

    // Shadow, falling away from the sun and turning with the body
    g.save();
    g.translate(12, 2); g.scale(1, 0.34); g.rotate(Math.atan2(n, c));
    var sh = g.createRadialGradient(0, 0, 20, 0, 0, 104);
    sh.addColorStop(0, 'rgba(62,58,18,' + (0.55 - lift * 0.004) + ')'); sh.addColorStop(1, 'rgba(62,58,18,0)');
    g.fillStyle = sh; g.beginPath(); g.ellipse(0, 0, 108, 74, 0, 0, 6.29); g.fill();
    g.restore();

    // Legs: diagonal pairs step together, knees bend as they lift
    [[58, 21, 0], [58, -21, Math.PI], [-60, 21, Math.PI], [-60, -21, 0]].forEach(function (l) {
      var ph = s.stride + l[2], swing = Math.sin(ph) * 17 * s.walk, raise = Math.max(0, Math.cos(ph)) * 13 * s.walk;
      if (lift) { swing = l[0] > 0 ? 14 : -14; }
      var hip = P(l[0], 74 + bob, l[1]), knee = P(l[0] + swing * 0.5 + raise * 0.5, 36 + raise * 0.6 + lift, l[1]), foot = P(l[0] + swing, raise + lift, l[1]);
      parts.push({ d: Math.min(hip.d, foot.d) - 30, f: function () {
        var close = P(0, 0, l[1]).d > 0;
        g.lineCap = 'round'; g.lineJoin = 'round';
        g.strokeStyle = close ? '#6d5a45' : '#4f4030'; g.lineWidth = 14;
        g.beginPath(); g.moveTo(hip.x, hip.y); g.lineTo(knee.x, knee.y); g.stroke();
        g.lineWidth = 9.5; g.lineTo(foot.x, foot.y - 3); g.stroke();
        g.strokeStyle = '#2f251b'; g.lineWidth = 10.5; g.beginPath(); g.moveTo(foot.x, foot.y - 4); g.lineTo(foot.x, foot.y - 1); g.stroke();
      } });
    });

    // Wool
    var breath = 1 + Math.sin(t * 1.9 + s.p) * 0.012;
    function wool(x, y, z, nx, ny, nz, r) {
      var p = P(x, y * squash + bob, z), v = N(nx, ny, nz);
      if (v[2] * ct + v[1] * st < -0.35) return;              // round the far side
      // blend neighbouring tones, so shading glides over the fleece in a turn
      var tone = Math.max(0, Math.min(6.99, 2.5 + light(v) * 4.3 + Math.sin(nx * 28 + nz * 9) * 0.55)), lo = Math.floor(tone);
      parts.push({ d: p.d, f: function () {
        g.drawImage(puffs[lo], p.x - r, p.y - r, r * 2, r * 2);
        g.globalAlpha = tone - lo; g.drawImage(puffs[lo + 1], p.x - r, p.y - r, r * 2, r * 2); g.globalAlpha = 1;
      } });
    }
    // a solid core so nothing shows between the puffs
    var core = P(0, 100 + bob, 0);
    parts.push({ d: core.d - 40, f: function () {
      g.fillStyle = '#8d7b64'; g.beginPath(); g.ellipse(core.x, core.y, Math.hypot(88 * c, 38 * n), 38, 0, 0, 6.29); g.fill();
    } });
    WOOL.forEach(function (w) { wool(w.x, w.y, w.z * breath, w.nx, w.ny, w.nz, w.r); });

    // Neck and head. neck 0 = nose in the grass, 1 = looking about
    var e = s.neck, chew = s.state === 'graze' && Math.sin(t * 0.6 + s.p) > -0.4 ? Math.sin(t * 6 + s.p) * 2.2 : 0;
    var hx = 116 - e * 2, hy = 46 + e * 100 + chew + bob, hz = Math.sin(s.look) * 14 * e;
    for (var i = 1; i <= 3; i++) {
      var q = i / 4;
      wool(76 + (hx - 84) * q, 108 * (1 - q) + (hy - bob + 6) * q, hz * q, 0.4, 0.45, 0, 30 - i * 3);
    }
    var ly = s.look * e, fx = Math.cos(ly), fz = Math.sin(ly), drop = 1.15 - e * 0.72;       // which way the nose points
    var ux = fx * Math.cos(drop), uy = -Math.sin(drop), uz = fz * Math.cos(drop);
    ball(P(hx, hy, hz), 23, '#c0a98c', '#77624a');
    ball(P(hx + ux * 15, hy + uy * 15, hz + uz * 15), 18, '#ab947a', '#66523d');
    ball(P(hx + ux * 29, hy + uy * 29, hz + uz * 29), 13, '#86705a', '#453627');
    // woolly top
    wool(hx - 6 * fx, hy + 17 - bob, hz - 6 * fz, 0, 1, 0.1, 19);
    wool(hx + 5 * fx, hy + 15 - bob, hz + 5 * fz, 0.2, 0.9, 0, 14);
    // ears and eyes sit either side of the face, so they come and go as it turns
    [1, -1].forEach(function (side) {
      var sx = -fz * side, sz = fx * side;
      var a = P(hx + sx * 17, hy + 8, hz + sz * 17), b = P(hx + sx * 37 - fx * 4, hy + 3 + Math.sin(t * 1.3 + s.p + side) * 1.5, hz + sz * 37 - fz * 4);
      parts.push({ d: (a.d + b.d) / 2, f: function () {
        g.strokeStyle = '#4a3a2a'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
        g.strokeStyle = '#8f7258'; g.lineWidth = 4; g.stroke();
      } });
      var ex = P(hx + ux * 11 + sx * 15, hy + uy * 11 + 6, hz + uz * 11 + sz * 15), mid = P(hx + ux * 11, hy + uy * 11, hz + uz * 11);
      if (ex.d > mid.d - 3) parts.push({ d: ex.d + 12, f: function () {
        g.fillStyle = '#1c140d'; g.beginPath(); g.arc(ex.x, ex.y, 3.8, 0, 6.29); g.fill();
        g.fillStyle = 'rgba(255,246,220,.9)'; g.beginPath(); g.arc(ex.x - 1.2, ex.y - 1.4, 1.3, 0, 6.29); g.fill();
      } });
    });

    parts.sort(function (a, b) { return a.d - b.d; }).forEach(function (p) { p.f(); });
    g.restore();

    // Grass in front of the feet
    g.lineCap = 'round'; g.lineWidth = 1; g.globalAlpha = 0.42;
    for (var j = 0; j < 9; j++) {
      var bx = Math.round(s.x / 4) * 4 + (j - 4) * 26 * k, h = 3 + ((j * 7 + Math.round(s.x / 4)) % 5) * 0.7;
      g.strokeStyle = j % 2 ? '#c2b13f' : '#a59d35';
      g.beginPath(); g.moveTo(bx, s.y + 3); g.lineTo(bx + Math.sin(t * 2 + bx) * 1.2 + wind * 3, s.y + 3 - h); g.stroke();
    }
    g.globalAlpha = 1;
  }

  /* ── The oak ──
     Bending the painted leaves made them ripple like water, so instead clumps
     are cut from the painting and each rocks, stiffly, on its own twig. Now
     and then a single leaf lets go. */
  var CLUMPS = [1047,244,1023,246,1328,252,985,169,998,32,841,227,1183,110,1348,241,967,58,875,225,877,44,792,54,796,187,1023,155,1084,196,1274,97,978,232,826,53,770,180,1079,106,947,136,1358,171,1036,221,911,116,848,167,930,177,903,227,908,203,849,60,1373,240,1255,105,867,105,868,167,1002,249,1345,58,841,111,780,158,864,28,807,167,754,22,802,124,1303,135,1277,192,1209,58,778,136,758,0,1108,48,737,0,895,105,895,127,841,198,875,0,1375,206,796,143,922,81,805,38,1012,60,882,63,1262,178,860,202,819,108,798,8,1361,78,891,11,1018,136,943,97,990,211,1015,41,1002,160,1064,160,858,122,774,25,1316,237,844,148,939,72,1340,39,823,129,1001,228,1019,78,913,135,923,100,845,31,871,86,879,138,979,149,827,158,1190,59,879,183,1326,52,929,123,1358,215,959,111,779,6,904,88,1000,81,1201,25,890,30,1300,51,896,50,1340,223,885,158,958,75,1041,32,1033,202,890,213,1017,217,1067,187,1375,160,910,164,1320,216,968,128,908,20,1031,61,1062,49,898,184,1036,87,983,90,1062,82,817,9,1245,223,934,17,981,71,922,0,825,34,1348,18,1083,0,1000,129,1061,25,1332,72,1147,30,1189,40,1179,84,1115,19,901,69,921,62,1365,27,960,150,1057,102,1082,19,1091,178,1283,80,1224,15,1360,46,1313,66,1284,174,1164,112,1081,47,974,0,1326,26,1176,15];
  var R = 25, clumps = null, falling = [], nextFall = 4;
  var GREENS = ['#8d9c33', '#6d8427', '#a3ad45', '#56701f'];

  function cutClumps() {
    clumps = [];
    for (var i = 0; i < CLUMPS.length; i += 2) {
      var x = CLUMPS[i], y = CLUMPS[i + 1], s = document.createElement('canvas');
      s.width = s.height = R * 4;
      var c = s.getContext('2d');
      c.scale(2, 2); c.translate(R - x, R - y);
      c.drawImage(artImg, 0, 0, W, H);
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(leafMask, 690, 0);
      var gr = c.createRadialGradient(x, y, R * 0.6, x, y, R);
      gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.fillRect(x - R, y - R, R * 2, R * 2);
      var a = Math.atan2(205 - y, 1150 - x);                 // twigs lead back to the trunk
      clumps.push({ x: x, y: y, art: s, px: x + Math.cos(a) * R * 0.8, py: y + Math.sin(a) * R * 0.8,
        p: Math.random() * 6.28, q: 3.4 + Math.random() * 1.8 });
    }
  }

  function leafShape(c, s, color) {
    c.fillStyle = color;
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(s * 0.8, -s * 0.95, s * 1.9, 0); c.quadraticCurveTo(s * 0.8, s * 0.95, 0, 0); c.fill();
    c.fillStyle = 'rgba(28,38,8,.3)';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(s * 1.9, 0); c.quadraticCurveTo(s * 0.8, s * 0.95, 0, 0); c.fill();
  }

  function drawOak(t, dt, wind) {
    var c = oak;
    clumps.forEach(function (l) {
      // The breeze arrives from the left and passes through the crown
      var gust = Math.sin(t * 0.8 - l.x * 0.011) * 0.6 + Math.sin(t * 0.37 - l.x * 0.006 + l.y * 0.009) * 0.4;
      var stir = Math.max(0, gust) * 0.8 + 0.15 + Math.abs(wind);
      var a = gust * 0.028 + wind * 0.06 + Math.sin(t * l.q + l.p) * 0.026 * stir;
      c.save();
      c.translate(l.px, l.py); c.rotate(a); c.translate(-l.px, -l.py);
      c.drawImage(l.art, l.x - R, l.y - R, R * 2, R * 2);
      c.restore();
    });
    nextFall -= dt * (1 + Math.abs(wind) * 5);
    if (nextFall < 0 && falling.length < 6 && clumps.length) {
      var from = clumps[Math.floor(Math.random() * clumps.length)];
      nextFall = 3 + Math.random() * 5;
      falling.push({ x: from.x, y: from.y, to: 385 + Math.random() * 70, p: Math.random() * 6.28, s: 4 + Math.random() * 2.5, c: GREENS[Math.floor(Math.random() * 4)], rest: 3 });
    }
    falling = falling.filter(function (f) {
      var landed = f.y >= f.to;
      if (landed) f.rest -= dt;
      else { f.y += (15 + 7 * Math.sin(t * 2 + f.p)) * dt; f.x += (Math.cos(t * 2 + f.p) * 18 + wind * 70 - 5) * dt; f.a = Math.sin(t * 2 + f.p) * 0.9; f.flip = 0.35 + 0.65 * Math.abs(Math.cos(t * 1.4 + f.p)); }
      c.save(); c.globalAlpha = Math.min(1, f.rest);
      c.translate(f.x, f.y); c.rotate(f.a || 0); c.scale(1, landed ? 0.45 : f.flip); leafShape(c, f.s, f.c);
      c.restore();
      return f.rest > 0;
    });
  }

  function layer(area) {
    var c = document.createElement('canvas');
    c.style.cssText = 'left:' + area.x / W * 100 + '%;top:' + area.y / H * 100 + '%;width:' + area.w / W * 100 + '%;height:' + area.h / H * 100 + '%';
    plate.appendChild(c);
    return c;
  }
  function fit(c, area, perPx) { c.width = Math.round(area.w * perPx); c.height = Math.round(area.h * perPx); }
  function begin(ctx, c, area) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
    ctx.setTransform(c.width / area.w, 0, 0, c.height / area.h, -area.x * c.width / area.w, -area.y * c.height / area.h);
  }

  function size() {
    var r = Math.min(global.devicePixelRatio || 1, 2), w = plate.offsetWidth;
    if (!w) return;
    if (gl) {
      glc.width = Math.min(1720, Math.round(w * Math.min(r, 1.5))); glc.height = Math.round(glc.width * H / W);
      gl.viewport(0, 0, glc.width, glc.height);
    }
    fit(cv, FLOCK, Math.min(3, w * r / W));
    fit(oakCv, OAK, Math.min(1.6, w * r / W));
    stillDrawn = false;
  }

  /* The only parts of the painting each layer has to cover */
  var FLOCK = { x: 200, y: 370, w: 440, h: 110 }, OAK = { x: 640, y: 0, w: 736, h: 470 };

  global.WheelMeadow = {
    init: function (el) {
      plate = el;
      oakCv = layer(OAK); oak = oakCv.getContext('2d');
      cv = layer(FLOCK); g = cv.getContext('2d');
      var left = 2, got = function () { if (--left === 0) { cutClumps(); stillDrawn = false; } };
      artImg.onload = leafMask.onload = got;
      artImg.src = ART.art || 'meadow.jpg';
      leafMask.src = ART.leaves || 'meadow-leaves.png';
      startGL(); size();
      global.addEventListener('resize', size);
    },
    frame: function (t, dt, wind, calm) {
      if (calm && stillDrawn) return;
      if (!calm && (turn = 1 - turn)) return;          // thirty frames a second is plenty for a breeze
      var step = calm ? 0 : dt * 2;
      if (calm) wind = 0;
      if (ready) {
        gl.uniform1f(loc.t, t); gl.uniform1f(loc.wind, wind);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (clumps) { begin(oak, oakCv, OAK); drawOak(t, step, wind); }
      begin(g, cv, FLOCK);
      flock.sort(function (a, b) { return a.y - b.y; }).forEach(function (s) { drawSheep(s, t, step, wind); });
      stillDrawn = calm;
    },
    poke: function (cx, cy) {
      var r = plate.getBoundingClientRect(), x = (cx - r.left) / r.width * W, y = (cy - r.top) / r.height * H;
      flock.forEach(function (s) {
        if (Math.abs(x - s.x) < 26 && y > s.y - 44 && y < s.y + 12 && !s.hop) { s.hop = 1; s.state = 'look'; s.until = 3; s.want = 1.2 + Math.random() * 0.7; }
      });
    },
    _flock: flock,
  };
})(window);
