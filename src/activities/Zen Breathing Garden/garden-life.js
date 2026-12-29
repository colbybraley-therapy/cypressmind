/* ───────────────────────────────────────────────────────────────
   Zen Breathing Garden – the engine that makes the paintings live
   One WebGL canvas and one loop serve whichever space is open, so only one
   scene is ever being drawn. Each space (garden-rooms.js) supplies:
     art      { name: file }     pictures it needs from images/live/
     frag     a shader body      paints the moving scene
     uniforms(R)                 values for that shader
     draw(R, g)                  anything drawn on top, in painting pixels
     tap / drag(R, x, y)         what touch does
   Everything is measured in painting pixels: 1376 x 768.
   If WebGL is missing, the still painting shows and the breath guide still works.

   GardenLife.init({ breath })   breath() -> { kind, p, step } or null
   GardenLife.enter(id) / resize() / setCalm(bool)
─────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';
  var W = 1376, H = 768;
  var rooms = {}, gl, glc, snap, quad, programs = {}, textures = {};
  var cur = null, scene = null, over = null, g = null, last = 0, quality = 1, slow = 0;
  var opts = {}, booted = false;

  /* What every room can read */
  var R = {
    W: W, H: H, t: 0, dt: 0, now: 0, calm: false,
    full: 0,             // how full the lungs are, 0 to 1
    kind: '', p: 0, step: 0, on: false,
    view: { x: 0, y: 0, w: W, h: H, s: 1 },
    pan: 0,              // hub only: how far the view has been turned
    par: { x: 0, y: 0 }, // a little parallax from the pointer and a slow drift
    aim: { x: 0, y: 0 },
    data: {},
  };

  var HEAD = [
    'precision highp float;',
    'uniform vec4 view; uniform float t, full, bufH; uniform vec2 par;',
    'uniform sampler2D art;',
    'const vec2 SZ = vec2(1376., 768.);',
    'float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }',
    'vec2 hash2(vec2 p){ float n = hash(p); return vec2(n, hash(p + n + 7.1)); }',
    'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }',
    'float fbm(vec2 p){ return noise(p) * .55 + noise(p * 2.03 + 7.) * .29 + noise(p * 4.1 + 3.) * .16; }',
    'vec3 paint(vec2 p){ return texture2D(art, p / SZ).rgb; }',
    'vec2 here(){ return view.xy + vec2(gl_FragCoord.x, bufH - gl_FragCoord.y) * view.z; }',
    'vec3 glow(vec3 c, vec3 l){ return 1. - (1. - min(c, 1.)) * (1. - clamp(l, 0., 1.)); }',
    ''].join('\n');
  var VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';

  function compile(vs, fs) {
    var prog = gl.createProgram(), ok = true;
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) {
      var sh = gl.createShader(s[0]);
      gl.shaderSource(sh, s[1]); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { ok = false; console.warn('[GardenLife]', gl.getShaderInfoLog(sh)); }
      gl.attachShader(prog, sh);
    });
    gl.bindAttribLocation(prog, 0, 'p');
    gl.linkProgram(prog);
    if (!ok || !gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    return { prog: prog, loc: {} };
  }
  function set(P, name, v) {
    var l = P.loc[name];
    if (l === undefined) l = P.loc[name] = gl.getUniformLocation(P.prog, name);
    if (l === null) return;
    if (typeof v === 'number') gl.uniform1f(l, v);
    else if (v.length === 2) gl.uniform2fv(l, v);
    else if (v.length === 3) gl.uniform3fv(l, v);
    else gl.uniform4fv(l, v);
  }
  function params(tex) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (w) { gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); });
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR); });
  }
  function src(file) { return (global.GARDEN_ART && global.GARDEN_ART[file]) || 'images/live/' + file; }

  function texture(file) {
    var T = textures[file];
    if (T) { T.used = R.now; return T; }
    T = textures[file] = { ready: false, used: R.now, tex: null };
    var im = new Image();
    im.onload = function () {
      if (!gl || textures[file] !== T) return;
      T.tex = gl.createTexture(); params(T.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
      T.ready = true;
    };
    im.onerror = function () { console.warn('[GardenLife] missing picture', file); };
    im.src = src(file);
    return T;
  }
  /* Paintings are large. Let go of ones not seen for a while. */
  function tidy() {
    Object.keys(textures).forEach(function (f) {
      var T = textures[f];
      if (T.ready && R.now - T.used > 25000 && !(rooms.hub && Object.keys(rooms.hub.art).some(function (k) { return rooms.hub.art[k] === f; }))) {
        gl.deleteTexture(T.tex); delete textures[f];
      }
    });
  }

  function startGL() {
    glc = document.createElement('canvas'); glc.className = 'life-canvas';
    snap = document.createElement('canvas'); snap.className = 'life-canvas';
    gl = glc.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) return;
    quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    glc.addEventListener('webglcontextlost', function () { gl = null; glc.remove(); if (scene) scene.classList.remove('live'); });
  }

  function size() {
    if (!scene) return;
    var w = scene.clientWidth, h = scene.clientHeight, dpr = global.devicePixelRatio || 1;
    if (!w || !h) return;
    R.cw = w; R.ch = h;
    var k = Math.min(dpr, 1.5) * quality;
    k = Math.min(k, 2048 / Math.max(w, h));
    if (glc) { glc.width = Math.round(w * k); glc.height = Math.round(h * k); }
    R.glk = k;
    if (over) {
      R.dpr = Math.min(dpr, 2) * Math.max(0.75, quality);
      over.width = Math.round(w * R.dpr); over.height = Math.round(h * R.dpr);
      g = over.getContext('2d');
    }
  }

  function look() {
    var room = rooms[cur], z = room.fixedView ? 1 : 1.028 + R.full * 0.014;
    var s = Math.max(R.cw / W, R.ch / H) * z;
    R.view.s = s; R.view.w = R.cw / s; R.view.h = R.ch / s;
    R.view.x = (W - R.view.w) / 2 + (room.fixedView ? R.pan : 0);
    R.view.y = (H - R.view.h) / 2;
    R.view.cx = R.view.x + R.view.w / 2; R.view.cy = R.view.y + R.view.h / 2;
  }

  function ease(p) { return (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, p)))) / 2; }

  function breathe(dt) {
    var b = opts.breath && opts.breath(cur), want = 0, kind = b ? b.kind : '';
    R.p = b ? b.p : 0; R.step = b ? b.step : 0; R.on = !!b && kind !== 'rest'; R.done = kind === 'rest';
    if (kind === 'in') want = ease(b.p);
    else if (kind === 'full') want = 1;
    else if (kind === 'out') want = 1 - ease(b.p);
    else if (!b || kind === 'rest') want = R.calm ? 0.12 : 0.12 + 0.08 * Math.sin(R.now / 1900);
    // follow closely while guiding, but never jump
    R.full += (want - R.full) * Math.min(1, dt * (R.on ? 14 : 1.6));
    var key = cur + kind + R.step;
    if (key !== R.key) {
      R.key = key;
      if (global.GardenSound) GardenSound.breath(kind, b && b.dur);
      if (rooms[cur].change) rooms[cur].change(R, kind, R.kind);
    }
    R.kind = kind;
  }

  /* A pass over the whole picture. tex: { sampler: glTexture } */
  function pass(P, uni, tex) {
    gl.useProgram(P.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    set(P, 'view', [R.view.x, R.view.y, R.view.w / glc.width, 0]);
    set(P, 'bufH', glc.height); set(P, 't', R.t); set(P, 'full', R.full); set(P, 'par', [R.par.x, R.par.y]);
    for (var n in uni) set(P, n, uni[n]);
    var unit = 0;
    for (var k in tex) {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex[k]);
      var l = P.loc[k] === undefined ? (P.loc[k] = gl.getUniformLocation(P.prog, k)) : P.loc[k];
      if (l) gl.uniform1i(l, unit);
      unit++;
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function paintGL() {
    if (!gl || !cur) return false;
    var room = rooms[cur], P = programs[cur], tex = {}, ok = true, k;
    if (P === undefined) P = programs[cur] = compile(VERT, HEAD + room.frag);
    if (!P) return false;
    for (k in room.art) { var T = texture(room.art[k]); if (!T.ready) ok = false; tex[k] = T.tex; }
    if (!ok) return false;
    if (room.before) room.before(R, kit, tex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, glc.width, glc.height);
    pass(P, room.uniforms ? room.uniforms(R) : {}, tex);
    return true;
  }
  var kit = {
    get gl() { return gl; }, get canvas() { return glc; },
    compile: compile, set: set, params: params, HEAD: HEAD,
    quad: function () { gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); },
  };

  function frame(now) {
    requestAnimationFrame(frame);
    if (!cur || !scene || document.hidden) { last = now; return; }
    var raw = (now - last) / 1000, dt = Math.min(0.05, raw || 0.016);
    last = now;
    R.now = now; R.dt = R.calm ? 0 : dt; R.real = dt; R.t += R.dt;
    // If the device can't keep up, draw a little smaller rather than stutter
    if (raw < 0.25) {
      slow = slow * 0.97 + raw * 0.03;
      if (slow > 0.027 && quality > 0.55 && now - (R.eased || 0) > 2500) { quality *= 0.85; R.eased = now; slow = 0.017; size(); }
    }
    R.par.x += (R.aim.x * 7 + (R.calm ? 0 : Math.sin(R.t * 0.13) * 3) - R.par.x) * Math.min(1, dt * 1.8);
    R.par.y += (R.aim.y * 3.5 + (R.calm ? 0 : Math.sin(R.t * 0.17 + 1) * 1.4) - R.par.y) * Math.min(1, dt * 1.8);
    if (R.calm) { R.par.x = R.par.y = 0; }
    breathe(dt);
    if (rooms[cur].step) rooms[cur].step(R);
    look();
    var live = paintGL();
    if (live !== R.live) { R.live = live; scene.classList.toggle('live', live); }
    if (g) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, over.width, over.height);
      var k = R.view.s * R.dpr;
      g.setTransform(k, 0, 0, k, -R.view.x * k, -R.view.y * k);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      rooms[cur].draw(R, g);
    }
    if (now - (R.tidied || 0) > 8000 && gl) { R.tidied = now; tidy(); }
  }

  function toArt(e) {
    var b = scene.getBoundingClientRect();
    return { x: R.view.x + (e.clientX - b.left) / R.view.s, y: R.view.y + (e.clientY - b.top) / R.view.s };
  }
  function onScene(e) {
    return scene && scene.contains(e.target) && !e.target.closest('button, input, textarea, .advance-link, .reflect-panel, .color-picker, .sensory-step, .tea-alphabet, .hub-zone');
  }
  function listen() {
    var down = false, prev;
    addEventListener('pointermove', function (e) {
      R.aim.x = -(e.clientX / innerWidth - 0.5) * 2; R.aim.y = -(e.clientY / innerHeight - 0.5) * 2;
      if (!down || !cur) return;
      var p = toArt(e);
      if (rooms[cur].drag) rooms[cur].drag(R, p.x, p.y, prev);
      prev = p;
    });
    addEventListener('pointerdown', function (e) {
      if (global.GardenSound) GardenSound.unlock();
      if (!cur || !onScene(e)) return;
      down = true; prev = toArt(e);
      if (rooms[cur].tap) rooms[cur].tap(R, prev.x, prev.y);
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { addEventListener(n, function () { down = false; if (cur && rooms[cur].lift) rooms[cur].lift(R); }); });
  }

  function enter(id) {
    if (!rooms[id]) return;
    if (scene && cur !== id && gl) {
      // Leave a still behind so the old space can fade out as it was
      if (paintGL()) {
        snap.width = glc.width; snap.height = glc.height;
        snap.getContext('2d').drawImage(glc, 0, 0);
        glc.parentNode.insertBefore(snap, glc);
      }
    }
    cur = id; R.live = null; R.key = ''; R.full = 0.12; R.data = {};
    scene = document.getElementById(id === 'hub' ? 'hub' : 'room-' + id);
    over = scene.querySelector('.room-canvas');
    if (glc && gl) {
      var bg = scene.querySelector('.room-bg');
      if (bg) bg.insertAdjacentElement('afterend', glc); else scene.insertBefore(glc, scene.firstChild);
    }
    size(); look();
    if (rooms[id].enter) rooms[id].enter(R);
    if (global.GardenSound) GardenSound.place(id);
  }

  global.GardenLife = {
    rooms: rooms, R: R, ease: ease, src: src,
    init: function (o) { if (booted) return; booted = true; opts = o || {}; startGL(); listen(); requestAnimationFrame(frame); },
    enter: enter, resize: function () { size(); },
    setCalm: function (c) { R.calm = c; },
    /* Fetch a room's pictures into the browser's cache, not onto the graphics chip */
    warm: function (id) { for (var k in rooms[id].art) (new Image()).src = src(rooms[id].art[k]); },
  };
})(window);
