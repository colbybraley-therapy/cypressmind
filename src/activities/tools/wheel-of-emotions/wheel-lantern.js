/* ───────────────────────────────────────────────────────────────
   Wheel of Emotions – paper lantern artwork
   One drawing, tinted per family, in two states: "dark" paper and "lit"
   from inside. The page crossfades the two, so a lantern can be seen to
   catch light and then flicker. The night scene uses the lit one too.

   WheelLantern.uri(color, lit)  SVG data URI (viewBox 120 x 190)
   WheelLantern.make(color)      a .lantern element
─────────────────────────────────────────────────────────────── */
(function (global) {
  'use strict';
  var cache = {};

  function mix(a, b, k) {
    var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), out = '#';
    [16, 8, 0].forEach(function (s) {
      var v = Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k);
      out += (v < 16 ? '0' : '') + v.toString(16);
    });
    return out;
  }

  /* Half-width of the paper at height y: full in the middle, drawn in at the caps */
  function half(y) {
    var k = (y - 88) / 62;
    return 50 * Math.pow(1 - Math.pow(Math.abs(k), 2.6) * 0.72, 0.8);
  }

  function art(c, lit) {
    var body = '', ribs = '', y, w, i;
    var left = [], right = [];
    for (y = 34; y <= 142; y += 4) { w = half(y); left.push((60 - w).toFixed(1) + ' ' + y); right.unshift((60 + w).toFixed(1) + ' ' + y); }
    body = 'M' + left.join('L') + 'Q60 153 ' + right.join('L') + 'Q60 25 ' + left[0] + 'Z';

    // Bamboo hoops: each is a curve seen slightly from below, with a lit
    // edge under it, which is what makes the paper read as round
    for (i = 0; i < 9; i++) {
      y = 41 + i * 11.6; w = half(y);
      var sag = 3 + i * 0.75;
      var d = 'M' + (60 - w) + ' ' + y + 'Q60 ' + (y + sag * 2) + ' ' + (60 + w) + ' ' + y;
      ribs += '<path d="' + d + '" stroke="' + mix(c, '#2a1638', lit ? 0.42 : 0.66) + '" stroke-opacity=".62" stroke-width="1.5"/>' +
              '<path d="' + d + '" transform="translate(0 2)" stroke="#fff" stroke-opacity="' + (lit ? 0.34 : 0.1) + '" stroke-width="1.6"/>';
    }

    var deep = mix(c, '#2a1638', lit ? 0.42 : 0.74), mid = lit ? mix(c, '#ffffff', 0.08) : mix(c, '#3a2850', 0.5);
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 190" width="240" height="380"><defs>' +
      '<radialGradient id="p" gradientUnits="userSpaceOnUse" cx="60" cy="100" r="68">' +
        (lit ? '<stop offset="0" stop-color="#fffdf0"/><stop offset=".22" stop-color="#fff0c0"/><stop offset=".56" stop-color="' + mid + '"/><stop offset="1" stop-color="' + deep + '"/>'
             : '<stop offset="0" stop-color="' + mid + '"/><stop offset="1" stop-color="' + deep + '"/>') +
      '</radialGradient>' +
      '<linearGradient id="r" x1="0" x2="1"><stop offset="0" stop-color="#1a0f30" stop-opacity=".62"/><stop offset=".24" stop-color="#1a0f30" stop-opacity="0"/><stop offset=".72" stop-color="#1a0f30" stop-opacity="0"/><stop offset="1" stop-color="#1a0f30" stop-opacity=".7"/></linearGradient>' +
      '<linearGradient id="w" x1="0" x2="1"><stop offset="0" stop-color="#2c1a10"/><stop offset=".34" stop-color="#a5713c"/><stop offset=".55" stop-color="#6d4522"/><stop offset="1" stop-color="#20120a"/></linearGradient>' +
      '<linearGradient id="t" x1="0" x2="1"><stop offset="0" stop-color="' + mix(c, '#2a1638', 0.6) + '"/><stop offset=".4" stop-color="' + mix(c, '#ffffff', 0.2) + '"/><stop offset="1" stop-color="' + mix(c, '#2a1638', 0.65) + '"/></linearGradient>' +
      '</defs><g fill="none" stroke-linecap="round">' +
      // cord and loop
      '<path d="M60 0V12" stroke="#4a3222" stroke-width="2.4"/><circle cx="60" cy="15" r="4.4" stroke="#d9ab5c" stroke-width="2.2"/>' +
      // paper
      '<path d="' + body + '" fill="url(#p)"/>' + ribs +
      '<path d="' + body + '" fill="url(#r)"/>' +
      '<path d="M27 52Q17 86 27 122" stroke="#fff" stroke-opacity="' + (lit ? 0.34 : 0.16) + '" stroke-width="5"/>' +
      // caps: a turned wooden ring, top and bottom
      '<path d="M33 27Q60 36 87 27V34Q60 44 33 34Z" fill="url(#w)"/><ellipse cx="60" cy="27" rx="27" ry="5.6" fill="#b98449"/><ellipse cx="60" cy="26.6" rx="19" ry="3.4" fill="#3a2314"/>' +
      '<path d="M35 142Q60 152 85 142V149Q60 160 35 149Z" fill="url(#w)"/><path d="M36 143Q60 153 84 143" stroke="' + (lit ? '#ffe2a0' : '#a5713c') + '" stroke-opacity=".8" stroke-width="1.3"/>' +
      // tassel
      '<path d="M60 154V162" stroke="#d9ab5c" stroke-width="2"/><circle cx="60" cy="163" r="4" fill="#d9ab5c"/><circle cx="58.8" cy="161.8" r="1.4" fill="#fff3c9"/>' +
      '<path d="M55 166Q60 163 65 166L68 188Q60 191 52 188Z" fill="url(#t)"/><path d="M57 168L55.500 187M60 168V188M63 168L64.500 187" stroke="#1a0f30" stroke-opacity=".35" stroke-width="1"/>' +
      '</g></svg>';
  }

  function uri(color, lit) {
    var k = color + (lit ? 1 : 0);
    return cache[k] || (cache[k] = 'data:image/svg+xml,' + encodeURIComponent(art(color, lit)));
  }

  function make(color) {
    var l = document.createElement('div');
    l.className = 'lantern';
    l.style.setProperty('--c', color);
    ['dark', 'lit'].forEach(function (s) {
      var im = new Image();
      im.className = s; im.alt = ''; im.draggable = false;
      im.src = uri(color, s === 'lit');
      l.appendChild(im);
    });
    return l;
  }

  global.WheelLantern = { uri: uri, make: make };
})(window);
