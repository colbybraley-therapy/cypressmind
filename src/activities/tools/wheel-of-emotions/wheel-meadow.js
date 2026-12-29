/* ───────────────────────────────────────────────────────────────
   Wheel of Emotions – the moving painting
   Brings the Willowmere meadow itself to life:
     meadow.jpg         the painting with its sheep lifted out
     meadow-motion.png  what may move: red leaves, green grass, blue clouds
     meadow-sheep.png   the four painted sheep, bodies and heads apart
   A small shader bends the leaves and grass and drifts the clouds. The sheep
   are drawn on top: they graze, look up, wander, and hop if touched.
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
  var cv, g, sheet = new Image(), turn = 0, stillDrawn = false;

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
    // Leaves: whole boughs lean while the leaves on them flutter
    '  vec2 bough = vec2(noise(px * .012 + vec2(t * .35, 3.)), noise(px * .012 + vec2(9., t * .3))) - .5;',
    '  vec2 leaf = vec2(noise(px * .085 + vec2(t * 1.5, t * .6)), noise(px * .085 + vec2(5. - t * .5, t * 1.4))) - .5;',
    '  off += m.r * push * (bough * 7.5 + leaf * 4.6) + vec2(m.r * wind * 4., 0.);',
    // Clouds: two overlapping drifts, faded into each other so they never jump
    '  float a = fract(t / 16.), b = fract(t / 16. + .5);',
    '  vec2 step1 = vec2(-34. * (a - .5), 0.) * m.b, step2 = vec2(-34. * (b - .5), 0.) * m.b;',
    '  vec3 c = texture2D(art, (px + off + step1) / vec2(' + W + '., ' + H + '.)).rgb;',
    '  if (m.b > .01) c = mix(c, texture2D(art, (px + off + step2) / vec2(' + W + '., ' + H + '.)).rgb, abs(a * 2. - 1.));',
    // Light catches the grass as it bows, and glints between turning leaves
    '  c *= 1. + m.g * (front - .5) * .34 * (.6 + abs(wind)) + m.r * (leaf.x + leaf.y) * .34;',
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
     Measured on a 6x enlargement of the painting, relative to the ground
     under each sheep. "from" is where its pieces sit in the sheet. */
  var K = 6;
  function sheep(o) {
    o.x = o.home; o.face = o.dir; o.turnTo = o.dir;
    o.state = 'graze'; o.until = 1 + Math.random() * 6;
    o.head = 0; o.stride = 0; o.hop = 0; o.p = Math.random() * 6.28; o.walk = 0;
    return o;
  }
  var flock = [
    sheep({ home: 505, y: 424, lo: 452, hi: 548, dir: -1, w: 130, h: 124, sy: 411, cx: 68, foot: 128, neck: [44, 34], up: 0.0, down: 0.3, legs: [[34, 108], [52, 114], [80, 114], [94, 104]] }),
    sheep({ home: 439, y: 440, lo: 392, hi: 482, dir: 1, w: 276, h: 199, sy: 212, cx: 112, foot: 190, neck: [214, 128], up: -0.6, down: 0.08, legs: [[36, 128], [62, 130], [138, 148], [164, 152]] }),
    sheep({ home: 530, y: 451, lo: 500, hi: 588, dir: -1, w: 255, h: 184, sy: 535, cx: 146, foot: 182, neck: [76, 112], up: 0.6, down: -0.08, legs: [[106, 142], [140, 144], [202, 130], [226, 130]] }),
    sheep({ home: 367, y: 451, lo: 246, hi: 388, dir: 1, w: 206, h: 212, sy: 0, cx: 96, foot: 226, neck: [136, 56], up: -0.08, down: 0.34, legs: [[46, 166], [84, 190], [110, 192], [142, 192]] }),
  ];

  function think(s, dt, wind) {
    s.until -= dt;
    if (Math.abs(wind) > 0.55 && s.state !== 'look') { s.state = 'look'; s.until = 1.5 + Math.random() * 2; }
    if (s.until > 0 && s.state !== 'walk') return;
    if (s.state === 'walk') {
      var d = s.goal - s.x;
      if (Math.abs(d) > 1) return;
      s.state = 'graze'; s.until = 4 + Math.random() * 7;
    } else if (Math.random() < 0.55) {
      s.goal = s.lo + Math.random() * (s.hi - s.lo);
      if (Math.abs(s.goal - s.x) < 14) { s.state = 'graze'; s.until = 3; return; }
      s.state = 'walk'; s.turnTo = s.goal > s.x ? 1 : -1;
    } else {
      s.state = s.state === 'graze' ? 'look' : 'graze';
      s.until = s.state === 'look' ? 2 + Math.random() * 3 : 4 + Math.random() * 6;
    }
  }

  function drawSheep(s, t, dt, wind) {
    think(s, dt, wind);
    var walking = s.state === 'walk' && Math.abs(s.face - s.turnTo) < 0.3;
    s.walk += ((walking ? 1 : 0) - s.walk) * Math.min(1, dt * 4);
    if (walking) { s.x += s.turnTo * 9 * dt; s.stride += dt * 5.4; }
    s.face += (s.turnTo - s.face) * Math.min(1, dt * 5);
    var want = s.state === 'graze' ? s.down + Math.sin(t * 5 + s.p) * 0.045 * (Math.sin(t * 0.7 + s.p) > -0.3 ? 1 : 0)
             : s.state === 'look' ? s.up + Math.sin(t * 0.9 + s.p) * 0.07 : s.up * 0.45 + Math.sin(s.stride * 2) * 0.05;
    s.head += (want - s.head) * Math.min(1, dt * 3);
    s.hop = Math.max(0, s.hop - dt * 1.9);
    var lift = Math.sin(s.hop * Math.PI) * 62;

    g.save();
    g.translate(s.x, s.y); g.scale(1 / K, 1 / K);
    g.fillStyle = 'rgba(74,72,18,' + (0.34 - lift * 0.003) + ')';
    g.beginPath(); g.ellipse(8, -2, s.w * 0.48, 11, 0, 0, 6.29); g.fill();

    // Turning is a squeeze through edge-on, never quite flat
    var f = s.face * s.dir;
    g.scale(Math.abs(f) < 0.22 ? (f < 0 ? -0.22 : 0.22) : f, 1);
    g.translate(-s.cx, -s.foot - lift);

    var bob = Math.abs(Math.sin(s.stride)) * 5 * s.walk;
    s.legs.forEach(function (l, i) {
      var sw = Math.sin(s.stride + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.8 : 0)) * 0.42 * s.walk + (lift ? (i > 1 ? 0.35 : -0.35) : 0);
      var len = s.foot - l[1] + 1, fx = l[0] + Math.sin(sw) * len, fy = l[1] - bob + Math.cos(sw) * len;
      g.strokeStyle = i % 2 ? '#5b4833' : '#77614a'; g.lineCap = 'round';
      g.lineWidth = s.w > 150 ? 13 : 9;
      g.beginPath(); g.moveTo(l[0], l[1] - 14 - bob); g.lineTo((l[0] + fx) / 2, (l[1] + fy) / 2); g.stroke();
      g.lineWidth *= 0.7;
      g.beginPath(); g.moveTo((l[0] + fx) / 2, (l[1] + fy) / 2); g.lineTo(fx, fy); g.stroke();
    });

    g.save();
    g.translate(s.cx, s.foot); g.scale(1, 1 + Math.sin(t * 1.9 + s.p) * 0.012); g.translate(-s.cx, -s.foot - bob);
    g.drawImage(sheet, 0, s.sy, s.w, s.h, 0, 0, s.w, s.h);
    g.translate(s.neck[0], s.neck[1]); g.rotate(s.head); g.translate(-s.neck[0], -s.neck[1]);
    g.drawImage(sheet, s.w, s.sy, s.w, s.h, 0, 0, s.w, s.h);
    g.restore();
    g.restore();

    // Grass in front of the feet
    g.lineCap = 'round'; g.lineWidth = 1; g.globalAlpha = 0.55;
    for (var i = 0; i < 9; i++) {
      var gx = Math.round(s.x / 4) * 4 + (i - 4) * s.w / 58, h = 3 + ((i * 7 + Math.round(s.x / 4)) % 5) * 0.7;
      g.strokeStyle = i % 2 ? '#c2b13f' : '#a59d35';
      g.beginPath(); g.moveTo(gx, s.y + 1.5); g.lineTo(gx + Math.sin(t * 2 + gx) * 1.2 + wind * 3, s.y + 1.5 - h); g.stroke();
    }
    g.globalAlpha = 1;
  }

  function size() {
    var r = Math.min(global.devicePixelRatio || 1, 2), w = plate.offsetWidth;
    if (!w) return;
    if (gl) {
      glc.width = Math.min(1720, Math.round(w * Math.min(r, 1.5))); glc.height = Math.round(glc.width * H / W);
      gl.viewport(0, 0, glc.width, glc.height);
    }
    cv.width = Math.min(2752, Math.round(w * r)) * 0.32; cv.height = cv.width * 110 / 440;
    stillDrawn = false;
  }

  /* The flock only ever uses this part of the painting */
  var AREA = { x: 200, y: 360, w: 440, h: 110 };

  global.WheelMeadow = {
    init: function (el) {
      plate = el;
      cv = document.createElement('canvas'); g = cv.getContext('2d');
      cv.style.cssText = 'left:' + AREA.x / W * 100 + '%;top:' + AREA.y / H * 100 + '%;width:' + AREA.w / W * 100 + '%;height:' + AREA.h / H * 100 + '%';
      plate.appendChild(cv);
      sheet.onload = function () { stillDrawn = false; };
      sheet.src = ART.sheep || 'meadow-sheep.png';
      startGL(); size();
      global.addEventListener('resize', size);
    },
    frame: function (t, dt, wind, calm) {
      if (calm && stillDrawn) return;
      if (!calm && (turn = 1 - turn)) return;          // thirty frames a second is plenty for a breeze
      if (ready) {
        gl.uniform1f(loc.t, t); gl.uniform1f(loc.wind, calm ? 0 : wind);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (sheet.complete && sheet.naturalWidth) {
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
        var k = cv.width / AREA.w;
        g.setTransform(k, 0, 0, k, -AREA.x * k, -AREA.y * k);
        flock.forEach(function (s) { drawSheep(s, t, calm ? 0 : dt * 2, wind); });
      }
      stillDrawn = calm;
    },
    poke: function (cx, cy) {
      var r = plate.getBoundingClientRect(), x = (cx - r.left) / r.width * W, y = (cy - r.top) / r.height * H;
      flock.forEach(function (s) {
        if (Math.abs(x - s.x) < 30 && y > s.y - 48 && y < s.y + 14 && !s.hop) { s.hop = 1; s.state = 'look'; s.until = 3; }
      });
    },
    _flock: flock,
  };
})(window);
