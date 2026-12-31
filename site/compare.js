// Two-ink cutaway plate. A vintage Macintosh, its opened logic board, keys,
// mouse and model plug are drawn once in grayscale and screened through an
// ordered-dither plate, like the microphone on the home page. Only the red
// connections, screen waveform and probe marks move.
(() => {
  const canvas = document.querySelector('#machine');
  if (!canvas) return;
  const g = canvas.getContext('2d');
  const W = 640, H = 420, S = 2, IW = W * S, IH = H * S;
  const layer = document.createElement('canvas');
  layer.width = IW; layer.height = IH;
  const c = layer.getContext('2d', { willReadFrequently: true });
  const { sin, cos, PI, exp, abs, min, hypot, floor } = Math;
  const TAU = PI * 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  let seed = 4202;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  // ---------- geometry shared by the plate and the live overlay ----------
  const ROWS = [
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1, 1, 2],
    [1, 1, 1, 1, 4, 1, 1, 1, 1]
  ];
  const KEYS = [];
  for (let r = 0; r < ROWS.length; r++) {
    const units = ROWS[r], v = [.17, .39, .61, .83][r], gap = 2.8, inset = 11;
    const total = units.reduce((a, b) => a + b, 0);
    const cy = 321 + v * 64, h = 11.6 + v * 3.4;
    const L = 150 + (72 - 150) * v + inset, R = 352 + (430 - 352) * v - inset;
    const u = (R - L - gap * (units.length - 1)) / total;
    let x = L;
    for (let i = 0; i < units.length; i++) {
      const w = u * units[i] + gap * (units[i] - 1);
      KEYS.push({ x, y: cy - h / 2, w, h, ret: r === 2 && i === units.length - 1 });
      x += w + gap;
    }
  }
  const RET = KEYS.find(k => k.ret);
  const RX = RET.x + RET.w / 2, RY = RET.y + RET.h / 2;
  const PLUG = { x: 568, y: 190, rot: -.31 };
  const HEX = { x: 222, y: 232, w: 26, h: 17 };
  const CPU = { x: 262, y: 229, w: 58, h: 34 };
  const LOG = { x: 384, y: 246, w: 30, h: 18 };
  const PORT = { x: 426, y: 236, w: 17, h: 18 };

  // ---------- drawing helpers ----------
  const rr = (ctx, x, y, w, h, r, fill) => {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = fill; ctx.fill();
  };
  const disk = (ctx, x, y, r, fill) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = fill; ctx.fill();
  };
  const poly = (ctx, pts, fill) => {
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  };
  const line = (ctx, pts, color, w, cap = 'round') => {
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = cap; ctx.lineJoin = 'round';
    ctx.stroke();
  };
  const stops = (grad, list) => {
    list.forEach((v, i) => grad.addColorStop(i / (list.length - 1), 'rgb(' + [v, v, v] + ')'));
    return grad;
  };
  const vgrad = (ctx, y0, y1, list) => stops(ctx.createLinearGradient(0, y0, 0, y1), list);
  const lgrad = (ctx, x0, y0, x1, y1, list) => stops(ctx.createLinearGradient(x0, y0, x1, y1), list);

  // ======================= the static plate =======================
  c.scale(S, S);

  // chassis: top face
  c.beginPath();
  c.moveTo(190, 46); c.lineTo(222, 24); c.quadraticCurveTo(228, 19, 238, 19);
  c.lineTo(484, 19); c.quadraticCurveTo(498, 19, 504, 25); c.lineTo(470, 46); c.closePath();
  c.fillStyle = lgrad(c, 190, 19, 470, 46, [226, 212, 194, 170, 144, 120, 94]); c.fill();
  for (let k = 0; k < 7; k++) {
    const xb = 334 + k * 16, yb = 25.5, xf = xb - 16, yf = 40.5;
    line(c, [[xb, yb], [xf, yf]], '#2c2c2c', 1.7, 'butt');
    line(c, [[xb + 2, yb], [xf + 2, yf]], '#e6e2dc', .7, 'butt');
  }

  // chassis: right side face
  poly(c, [[470, 46], [504, 25], [504, 268], [492, 281], [470, 296]], vgrad(c, 25, 296, [120, 94, 68, 48, 34, 24]));
  line(c, [[471, 48], [471, 294]], 'rgba(255,255,255,.24)', 1.2, 'butt');
  for (let k = 0; k < 3; k++) {
    const y0 = 234 + k * 8;
    line(c, [[478, y0], [499, y0 - 13]], '#1c1c1c', 2.2, 'round');
    line(c, [[478, y0 + 2], [499, y0 - 11]], '#8c8c8c', .8, 'round');
  }

  // chassis: front face
  rr(c, 170, 46, 300, 250, 18, lgrad(c, 170, 46, 470, 296, [241, 227, 208, 184, 158, 132, 106, 82, 60]));
  c.save(); c.beginPath(); c.roundRect(170, 46, 300, 250, 18); c.clip();
  const bot = c.createLinearGradient(0, 266, 0, 296);
  bot.addColorStop(0, 'rgba(20,20,22,0)'); bot.addColorStop(1, 'rgba(20,20,22,.48)');
  c.fillStyle = bot; c.fillRect(170, 266, 300, 30);
  const sideg = c.createLinearGradient(432, 0, 470, 0);
  sideg.addColorStop(0, 'rgba(28,28,30,0)'); sideg.addColorStop(1, 'rgba(28,28,30,.38)');
  c.fillStyle = sideg; c.fillRect(432, 46, 38, 250);
  const topg = c.createLinearGradient(0, 46, 0, 68);
  topg.addColorStop(0, 'rgba(255,255,255,.5)'); topg.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = topg; c.fillRect(170, 46, 300, 22);
  c.restore();
  c.beginPath(); c.roundRect(174.5, 50.5, 291, 241, 15);
  c.strokeStyle = 'rgba(44,40,38,.55)'; c.lineWidth = 1; c.stroke();

  // recessed opening for the open machine
  rr(c, 183, 57, 274, 228, 15, lgrad(c, 183, 57, 457, 285, [124, 82, 48, 28, 44, 76]));
  rr(c, 187, 61, 266, 220, 12, vgrad(c, 61, 281, [24, 17, 13, 17, 23]));
  c.beginPath(); c.roundRect(187, 61, 266, 220, 12);
  c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 1; c.stroke();

  // lower lip details: speaker grooves and the power lamp seat
  for (let k = 0; k < 5; k++) line(c, [[194 + k * 4, 284], [194 + k * 4, 291]], '#2c2624', 1.2, 'round');
  disk(c, 440, 287, 4.4, '#1c1a1a'); disk(c, 440, 287, 3, '#3c3836');

  // ---------- CRT bezel and glass ----------
  rr(c, 199, 67, 242, 142, 18, lgrad(c, 199, 67, 441, 209, [150, 112, 78, 52, 36, 26, 18]));
  c.beginPath(); c.roundRect(200.5, 68.5, 239, 139, 17);
  c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1; c.stroke();
  rr(c, 209, 74, 222, 128, 16, lgrad(c, 209, 74, 431, 202, [8, 26, 42, 30, 14]));
  disk(c, 205, 86, 1.7, '#141414'); disk(c, 205, 191, 1.7, '#141414');
  rr(c, 214, 79, 212, 118, 12, '#1d1c20');
  c.save(); c.beginPath(); c.roundRect(214, 79, 212, 118, 12); c.clip();
  const scr = c.createRadialGradient(320, 134, 6, 320, 134, 140);
  scr.addColorStop(0, 'rgb(92,92,100)'); scr.addColorStop(.5, 'rgb(58,58,64)'); scr.addColorStop(1, 'rgb(28,28,33)');
  c.fillStyle = scr; c.fillRect(214, 79, 212, 118);
  for (let y = 82; y < 197; y += 3.2) { c.fillStyle = 'rgba(10,10,14,.22)'; c.fillRect(214, y, 212, 1); }
  c.beginPath(); c.ellipse(268, 92, 70, 20, -.35, 0, TAU);
  c.strokeStyle = 'rgba(235,232,230,.2)'; c.lineWidth = 2; c.stroke();
  c.restore();

  // ---------- open logic board ----------
  rr(c, 197, 213, 246, 63, 4, lgrad(c, 197, 213, 443, 276, [184, 164, 142, 122, 102, 88]));
  c.beginPath(); c.roundRect(197, 213, 246, 63, 4);
  c.strokeStyle = '#151515'; c.lineWidth = 1.2; c.stroke();
  for (let k = 0; k < 9; k++) {
    c.fillStyle = k % 2 ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.08)';
    c.fillRect(200, 216 + k * 7, 240, 1);
  }
  for (const [hx, hy] of [[205, 220], [437, 220], [205, 270], [390, 272]]) {
    disk(c, hx, hy, 2.4, '#151515'); disk(c, hx, hy, 1.2, '#cfcbc6');
  }

  // copper traces printed on the board
  const copper = (pts, w = 1.15) => line(c, pts, 'rgba(252,250,246,.74)', w, 'round');
  copper([[202, 244], [216, 244], [230, 244], [244, 236], [256, 238]]);
  copper([[202, 250], [220, 250], [230, 256], [252, 256]]);
  copper([[250, 238], [262, 238]]);
  copper([[276, 263], [276, 268], [298, 268]]);
  copper([[300, 263], [300, 268], [320, 244]]);
  copper([[320, 234], [332, 228], [352, 228], [364, 234], [382, 238]]);
  copper([[320, 252], [346, 252], [358, 260], [366, 260]]);
  copper([[354, 244], [372, 244], [382, 250]]);
  copper([[366, 266], [376, 268], [384, 262]]);
  copper([[414, 252], [442, 252]], 1.4);
  copper([[414, 248], [424, 248]]);
  copper([[374, 254], [382, 258]]);
  copper([[212, 228], [222, 228]]);
  copper([[330, 264], [352, 270], [380, 270]]);
  for (const [px, py] of [[202, 244], [202, 250], [252, 256], [382, 238], [366, 260], [330, 264]]) {
    disk(c, px, py, 1.7, '#f4f1ec'); disk(c, px, py, .75, '#2a2622');
  }

  // chip pins
  const pins = (x0, x1, y, up, n, len, w) => {
    for (let i = 0; i < n; i++) {
      const px = lerp(x0, x1, n === 1 ? .5 : i / (n - 1));
      rr(c, px - w / 2, up ? y - len : y, w, len, .8,
        vgrad(c, up ? y - len : y, up ? y : y + len, up ? [244, 206, 156] : [176, 224, 242]));
    }
  };

  // hex / speech chip
  pins(227, 243, HEX.y, true, 4, 4, 2.6);
  pins(227, 243, HEX.y + HEX.h, false, 4, 4, 2.6);
  rr(c, HEX.x, HEX.y, HEX.w, HEX.h, 2.2, lgrad(c, HEX.x, HEX.y, HEX.x + HEX.w, HEX.y + HEX.h, [124, 82, 48, 28, 18]));
  c.beginPath(); c.roundRect(HEX.x + .5, HEX.y + .5, HEX.w - 1, HEX.h - 1, 2);
  c.strokeStyle = 'rgba(255,255,255,.24)'; c.lineWidth = .8; c.stroke();
  disk(c, HEX.x + 4.5, HEX.y + 4, 1.3, '#ddd9d3');
  disk(c, HEX.x, HEX.y + 8.5, 2.4, '#161616');
  line(c, [[HEX.x + 9, 240], [HEX.x + 21, 240]], 'rgba(244,240,234,.4)', .8, 'butt');
  line(c, [[HEX.x + 9, 243.5], [HEX.x + 17, 243.5]], 'rgba(244,240,234,.28)', .8, 'butt');

  // blood controller chip
  pins(268, 314, CPU.y, true, 10, 4.6, 2.7);
  pins(268, 314, CPU.y + CPU.h, false, 10, 4.6, 2.7);
  rr(c, CPU.x, CPU.y, CPU.w, CPU.h, 3, lgrad(c, CPU.x, CPU.y, CPU.x + CPU.w, CPU.y + CPU.h, [132, 88, 52, 30, 22, 16]));
  c.beginPath(); c.roundRect(CPU.x + .6, CPU.y + .6, CPU.w - 1.2, CPU.h - 1.2, 2.6);
  c.strokeStyle = 'rgba(255,255,255,.26)'; c.lineWidth = .9; c.stroke();
  rr(c, CPU.x + 5, CPU.y + 4, CPU.w - 10, CPU.h - 8, 2, lgrad(c, CPU.x + 5, CPU.y + 4, CPU.x + CPU.w - 5, CPU.y + CPU.h - 4, [74, 46, 30, 21]));
  c.beginPath(); c.roundRect(CPU.x + 5, CPU.y + 4, CPU.w - 10, CPU.h - 8, 2);
  c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = .9; c.stroke();
  disk(c, CPU.x, CPU.y + 17, 3.2, '#141414');

  // capacitor cans
  for (const [cx, cy, hh] of [[336, 228, 14], [347, 230, 12], [358, 228, 14]]) {
    rr(c, cx - 4.5, cy, 9, hh, 2, lgrad(c, cx - 4.5, 0, cx + 4.5, 0, [228, 176, 112, 58, 98, 192, 238]));
    c.save();
    c.beginPath(); c.ellipse(cx, cy, 4.5, 2.1, 0, 0, TAU); c.fillStyle = '#dcd8d2'; c.fill();
    c.strokeStyle = 'rgba(20,18,16,.7)'; c.lineWidth = .8; c.stroke();
    c.beginPath(); c.ellipse(cx, cy, 2.7, 1.1, 0, 0, TAU);
    c.strokeStyle = 'rgba(20,18,16,.4)'; c.stroke();
    c.restore();
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(cx - 4.5, cy + hh - 2, 9, 2);
  }

  // resistors and crystal
  for (const [mx, my] of [[330, 238], [331, 242], [368, 236], [369, 240], [334, 268], [340, 268], [346, 268]]) {
    rr(c, mx, my, 6, 1.8, .6, '#e6e2dc'); rr(c, mx, my, 1.2, 1.8, .3, '#2a2a2a'); rr(c, mx + 4.8, my, 1.2, 1.8, .3, '#2a2a2a');
  }
  rr(c, 368, 250, 11, 5, 2.4, lgrad(c, 368, 250, 379, 255, [246, 210, 168, 120, 76]));
  c.beginPath(); c.roundRect(368, 250, 11, 5, 2.4); c.strokeStyle = 'rgba(20,18,16,.6)'; c.lineWidth = .7; c.stroke();

  // replay log chip and its ticker tape
  pins(390, 408, LOG.y, true, 4, 3.8, 2.4);
  pins(390, 408, LOG.y + LOG.h, false, 4, 3.8, 2.4);
  rr(c, LOG.x, LOG.y, LOG.w, LOG.h, 2.2, lgrad(c, LOG.x, LOG.y, LOG.x + LOG.w, LOG.y + LOG.h, [122, 80, 46, 28, 18]));
  c.beginPath(); c.roundRect(LOG.x + .5, LOG.y + .5, LOG.w - 1, LOG.h - 1, 2);
  c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = .8; c.stroke();
  disk(c, LOG.x + 4.5, LOG.y + 4, 1.2, '#ddd9d3');
  line(c, [[LOG.x + 9, 255], [LOG.x + 25, 255]], 'rgba(244,240,234,.4)', .8, 'butt');
  line(c, [[LOG.x + 9, 258.5], [LOG.x + 20, 258.5]], 'rgba(244,240,234,.28)', .8, 'butt');
  c.save(); c.translate(413, 262); c.rotate(-.09);
  rr(c, 0, -4.5, 35, 9, 1.6, vgrad(c, -4.5, 4.5, [238, 212, 176, 138]));
  for (let x = 3.5; x < 33; x += 3.6) {
    disk(c, x, -2.4, .8, '#2a2a2a'); disk(c, x, 2.4, .8, '#2a2a2a');
  }
  c.fillStyle = 'rgba(24,22,20,.55)'; c.fillRect(6, -1.5, 15, 1); c.fillRect(6, 1, 10, 1);
  c.restore();

  // model port on the right edge of the board
  rr(c, PORT.x, PORT.y, PORT.w, PORT.h, 3, lgrad(c, PORT.x, PORT.y, PORT.x + PORT.w, PORT.y + PORT.h, [246, 208, 162, 116, 74, 40]));
  c.beginPath(); c.roundRect(PORT.x + .5, PORT.y + .5, PORT.w - 1, PORT.h - 1, 2.6);
  c.strokeStyle = 'rgba(255,255,255,.42)'; c.lineWidth = .8; c.stroke();
  rr(c, PORT.x + 4, PORT.y + 4, 9, 10, 1.6, vgrad(c, PORT.y + 4, PORT.y + 14, [30, 10, 24]));
  for (let k = 0; k < 3; k++) disk(c, PORT.x + 6 + k * 2.5, PORT.y + 9, .8, '#ece8e2');

  // ribbon from the board down to the keyboard
  const rib = new Path2D('M316 273 C316 292 302 302 298 326');
  c.lineCap = 'butt';
  c.strokeStyle = lgrad(c, 316, 273, 298, 326, [228, 188, 146, 106, 68]);
  c.lineWidth = 26; c.stroke(rib);
  for (const off of [-9, -4.5, 0, 4.5, 9]) {
    c.save(); c.translate(off * .8, 0);
    c.strokeStyle = 'rgba(24,20,18,.5)'; c.lineWidth = .8; c.stroke(rib);
    c.restore();
  }
  rr(c, 299, 269, 34, 7, 2, vgrad(c, 269, 276, [226, 182, 124, 72]));

  // ---------- keyboard ----------
  rr(c, 70, 388, 364, 17, 7, vgrad(c, 388, 405, [152, 104, 66, 38, 20]));
  c.beginPath();
  c.moveTo(151, 320); c.quadraticCurveTo(146, 320, 142, 324);
  c.lineTo(67, 385); c.quadraticCurveTo(61, 393, 72, 394);
  c.lineTo(432, 394); c.quadraticCurveTo(441, 393, 435, 384);
  c.lineTo(357, 324); c.quadraticCurveTo(352, 320, 346, 320); c.closePath();
  c.fillStyle = lgrad(c, 320, 320, 250, 394, [236, 216, 188, 158, 128, 102]); c.fill();
  line(c, [[152, 321], [345, 321]], 'rgba(255,255,255,.55)', 1.2, 'round');
  line(c, [[151, 323.5], [69, 387]], 'rgba(30,28,26,.35)', .8, 'butt');
  line(c, [[347, 323.5], [433, 387]], 'rgba(30,28,26,.35)', .8, 'butt');

  for (const k of KEYS) {
    rr(c, k.x + .6, k.y + 2.2, k.w, k.h, 2.4, 'rgba(20,16,14,.44)');
    rr(c, k.x, k.y, k.w, k.h, 2.4, vgrad(c, k.y, k.y + k.h, k.ret ? [255, 208, 144, 90, 50] : [198, 142, 94, 58, 36]));
    const top = k.ret
      ? lgrad(c, k.x, k.y, k.x + k.w, k.y + k.h, [255, 251, 243, 234, 216, 198])
      : lgrad(c, k.x, k.y, k.x + k.w, k.y + k.h, [253, 237, 212, 182, 152, 128]);
    rr(c, k.x + 1.2, k.y + .7, k.w - 2.4, k.h - 3.2, 1.8, top);
    line(c, [[k.x + 3.4, k.y + 1.6], [k.x + k.w - 3.4, k.y + 1.6]], 'rgba(255,255,255,.6)', .7, 'round');
    if (!k.ret && k.w > 12) {
      const lw = min(6, k.w * .32), mx = k.x + k.w / 2, my = k.y + k.h * .5 - .6;
      line(c, [[mx - lw / 2, my], [mx + lw / 2, my]], 'rgba(26,22,20,.5)', 1.1, 'round');
    }
  }

  // keyboard cord and the one-button mouse
  const cord = new Path2D('M430 384 C452 376 448 398 470 392 C492 386 486 372 506 372 C522 372 514 354 534 356');
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = '#0e0d0d'; c.lineWidth = 4.2; c.stroke(cord);
  c.strokeStyle = '#bab5af'; c.lineWidth = 2.1; c.stroke(cord);
  c.save(); c.translate(-.5, -.6); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = .7; c.stroke(cord); c.restore();

  c.save(); c.translate(556, 371); c.rotate(-.06); c.translate(-556, -371);
  rr(c, 527, 353, 58, 37, 13, lgrad(c, 527, 353, 585, 390, [244, 228, 206, 180, 150, 118, 88]));
  c.save(); c.beginPath(); c.roundRect(527, 353, 58, 37, 13); c.clip();
  const mb = c.createLinearGradient(0, 374, 0, 390);
  mb.addColorStop(0, 'rgba(20,18,18,0)'); mb.addColorStop(1, 'rgba(20,18,18,.62)');
  c.fillStyle = mb; c.fillRect(527, 374, 58, 16);
  c.restore();
  rr(c, 533, 356, 46, 14, 6.5, vgrad(c, 356, 370, [255, 246, 232, 210, 184]));
  c.beginPath(); c.roundRect(533, 356, 46, 14, 6.5);
  c.strokeStyle = 'rgba(40,34,30,.45)'; c.lineWidth = .8; c.stroke();
  line(c, [[531, 372.5], [582, 371.5]], 'rgba(30,26,24,.5)', 1, 'round');
  c.restore();

  // ---------- the model plug, outside the case ----------
  disk(c, 473, 246, 5.6, '#1a1a1c');
  disk(c, 473, 246, 4, lgrad(c, 468, 242, 478, 250, [212, 152, 92, 44]));
  disk(c, 473, 246, 2.3, '#0d0d0f');
  const cable = new Path2D('M473 246 C500 250 504 220 516 206 C524 197 530 197 542 196');
  c.lineCap = 'round';
  c.strokeStyle = '#121112'; c.lineWidth = 5; c.stroke(cable);
  c.strokeStyle = '#c6c0b8'; c.lineWidth = 2.6; c.stroke(cable);
  c.save(); c.translate(-.5, -.8); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = .7; c.stroke(cable); c.restore();
  c.save(); c.translate(PLUG.x, PLUG.y); c.rotate(PLUG.rot);
  rr(c, -31, -5, 8, 10, 2.5, vgrad(c, -5, 5, [196, 126, 70, 38]));
  rr(c, -27, -16, 54, 32, 9, vgrad(c, -16, 16, [246, 226, 200, 166, 128, 92, 62]));
  c.beginPath(); c.roundRect(-26.5, -15.5, 53, 31, 8.5);
  c.strokeStyle = 'rgba(255,255,255,.48)'; c.lineWidth = .9; c.stroke();
  rr(c, -20, -10, 40, 20, 4.5, vgrad(c, -10, 10, [54, 28, 16, 28, 46]));
  for (let k = 0; k < 5; k++) { disk(c, -13 + k * 6.5, .5, 1.8, '#ece8e2'); disk(c, -13 + k * 6.5, .5, .75, '#2a2a2a'); }
  c.restore();

  // ---------- ordered dither: two inks, one plate ----------
  const plate = c.getImageData(0, 0, IW, IH), px = plate.data;
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) {
    const k = 4 * (y * IW + x);
    if (!px[k + 3]) continue;
    const tone = px[k] + 35 * (rand() - .5) > 16 * bayer[(x >> 1 & 3) + (y >> 1 & 3) * 4] + 11 ? 233 : 12;
    px[k] = tone; px[k + 1] = tone - 2; px[k + 2] = tone - 4;
  }
  c.putImageData(plate, 0, 0);

  // ======================= the live overlay =======================
  const DROP = new Path2D('M26 3Q29 -2 32 3L53 36A28 28 0 1 1 5 36Z');
  const prep = path => {
    const seg = []; let len = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], d = hypot(b[0] - a[0], b[1] - a[1]);
      seg.push({ a, b, d, at: len }); len += d;
    }
    return { seg, len };
  };
  const at = (P, s) => {
    s = ((s % P.len) + P.len) % P.len;
    for (const q of P.seg) {
      if (s <= q.at + q.d) {
        const k = (s - q.at) / q.d;
        return [q.a[0] + (q.b[0] - q.a[0]) * k, q.a[1] + (q.b[1] - q.a[1]) * k];
      }
    }
    const l = P.seg[P.seg.length - 1];
    return [l.b[0], l.b[1]];
  };

  const TRACES = {
    listen: {
      tag: '01 · listen',
      text: 'Local speech. Hex and an English Parakeet model transcribe on your Mac. Clear commands can match locally, with no model server.',
      path: [[202, 245], [216, 245], [230, 245], [244, 238], [258, 242], [272, 240]],
      halo: [236, 240, 24, 18]
    },
    decide: {
      tag: '02 · decide',
      text: 'Blood controller. Local matching decides clear commands on your Mac before any model call.',
      path: [[283, 229], [283, 218], [302, 218], [316, 230], [330, 234], [336, 234]],
      halo: [291, 246, 38, 25]
    },
    model: {
      tag: '03 · model',
      text: 'Your model. A configured provider sees the transcript, recent actions and a JPEG of the main display. Local commands send nothing.',
      path: [[318, 246], [350, 246], [392, 244], [434, 245], [473, 246], [496, 247], [512, 228], [520, 208], [528, 200], [542, 196]],
      halo: [PLUG.x, PLUG.y, 34, 24]
    },
    confirm: {
      tag: '04 · confirm',
      text: 'Confirm first. Clicks, typing, Return, undo and model-proposed launches or keys wait for spoken “confirm” or Control–Option–Return within 15 seconds.',
      path: [[318, 276], [314, 294], [302, 310], [298, 322], [310, 338], [334, 352], [RX, RY]],
      halo: [RX, RY, 33, 16]
    },
    replay: {
      tag: '05 · replay',
      text: 'Replay. bloody replay writes the event log as JSON Lines with sequence numbers, times, approvals and provider durations. It never reissues actions.',
      path: [[318, 252], [342, 254], [362, 256], [380, 254], [398, 256]],
      halo: [398, 256, 25, 17]
    }
  };
  const ORDER = ['listen', 'decide', 'model', 'confirm', 'replay'];
  ORDER.forEach(id => { TRACES[id].P = prep(TRACES[id].path); });
  const SPOTS = [
    { id: 'listen', x: 236, y: 240, r: 36 },
    { id: 'decide', x: 291, y: 246, r: 44 },
    { id: 'model', x: PLUG.x, y: PLUG.y, r: 46 },
    { id: 'model', x: 434, y: 245, r: 26 },
    { id: 'confirm', x: RX, y: RY, r: 50 },
    { id: 'confirm', x: 556, y: 369, r: 40 },
    { id: 'replay', x: 398, y: 256, r: 38 }
  ];
  const CHIPS = { listen: HEX, decide: CPU, replay: LOG };

  // static red furniture: crop marks, ground stipple, wireframe rules
  let gseed = 911;
  const grand = () => (gseed = gseed * 16807 % 2147483647) / 2147483647;
  const GROUND = Array.from({ length: 190 }, () => ({
    x: 40 + grand() * 560, y: 410 + grand() * 4 - 2,
    s: .8 + grand() * 1.7, a: .2 + grand() * .45
  }));
  const ARC_DOTS = [];
  for (let r = 0; r < 4; r++) {
    const rad = 238 + r * 16, n = Math.round(rad * .86);
    for (let i = 0; i < n; i++) {
      const a = -2.86 + (i / n) * 2.72;
      ARC_DOTS.push([320 + cos(a) * rad, 168 + sin(a) * rad * .8, i / n]);
    }
  }

  const state = { chosen: 'listen', probe: null, tick: 0, motion: true, onScreen: true, running: false, last: -1e9 };
  const currentId = () => state.probe || state.chosen;

  function ring(cx, cy, rx, ry, t) {
    g.save();
    g.strokeStyle = 'rgba(244, 38, 69, .9)';
    g.lineWidth = 1.25;
    for (let k = 0; k < 4; k++) {
      const a0 = t * .8 + k * PI / 2, a1 = a0 + .5;
      g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, a0, a1); g.stroke();
    }
    g.fillStyle = '#f42645';
    const step = floor(t * 2.2);
    for (let k = 0; k < 28; k++) {
      const a = k / 28 * TAU + t * .3;
      g.globalAlpha = .3 + .6 * ((k * 7 + step) % 5) / 4;
      g.fillRect(cx + cos(a) * (rx + 6.5) - 1, cy + sin(a) * (ry + 6.5) - 1, 2, 2);
    }
    g.restore();
    g.globalAlpha = 1;
  }

  function draw(t) {
    g.setTransform(S, 0, 0, S, 0, 0);
    g.clearRect(0, 0, W, H);

    // faint red signal arcs behind the plate
    g.fillStyle = '#f42645';
    for (const [x, y, u] of ARC_DOTS) {
      g.globalAlpha = .1 + .14 * abs(sin(u * 14 - t * .7));
      g.fillRect(x - .9, y - .9, 1.8, 1.8);
    }
    // ground stipple and registration crops
    for (const q of GROUND) {
      g.globalAlpha = q.a; g.fillStyle = '#f42645';
      g.fillRect(q.x, q.y, q.s, q.s);
    }
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(234,230,227,.22)'; g.lineWidth = 1;
    for (const [x, y, sx, sy] of [[14, 14, 1, 1], [626, 14, -1, 1], [14, 406, 1, -1], [626, 406, -1, -1]]) {
      g.beginPath(); g.moveTo(x + 12 * sx, y); g.lineTo(x, y); g.lineTo(x, y + 12 * sy); g.stroke();
      g.fillStyle = '#f42645'; g.fillRect(x - 1.5, y - 1.5, 3, 3);
    }

    g.drawImage(layer, 0, 0, W, H);

    // power lamp
    g.globalAlpha = .55 + .4 * sin(t * 1.6);
    disk(g, 440, 287, 2.2, '#f42645');
    g.globalAlpha = 1;

    // blood mark on the controller
    g.save(); g.translate(285.4, 237.8); g.scale(.195, .195);
    g.fillStyle = '#f42645'; g.fill(DROP); g.restore();

    // return legend on the Return key
    const kx = RET.x, ky = RET.y, kw = RET.w, kh = RET.h;
    line(g, [[kx + kw * .68, ky + kh * .32], [kx + kw * .68, ky + kh * .58], [kx + kw * .3, ky + kh * .58]], '#f42645', 1.4);
    line(g, [[kx + kw * .42, ky + kh * .44], [kx + kw * .28, ky + kh * .58], [kx + kw * .42, ky + kh * .72]], '#f42645', 1.4);

    // LED on the external model plug
    g.save(); g.translate(PLUG.x, PLUG.y); g.rotate(PLUG.rot);
    g.globalAlpha = .7 + .3 * sin(t * 2.2);
    disk(g, 19, -9.5, 2.1, '#f42645');
    g.restore(); g.globalAlpha = 1;

    // CRT waveform and its small screen marks
    g.save();
    g.beginPath(); g.roundRect(215, 80, 210, 116, 12); g.clip();
    g.fillStyle = 'rgba(244, 38, 69, .06)'; g.fillRect(215, 80, 210, 116);
    const mid = 142;
    g.fillStyle = '#f42645';
    for (let i = 0; i < 62; i++) {
      const u = i / 61, x = 220 + i * 3.25;
      const env = .22 + .62 * exp(-(((u - .5) * 3.1) ** 2)) + .2 * sin(u * 9 - t * 1.1) ** 2;
      const amp = 3 + 34 * env * (.3 + .7 * abs(sin(u * 11 - t * 2.4 + i * .06)));
      for (let y = 0; y < amp; y += 2.1) {
        g.globalAlpha = .95 - .62 * y / amp;
        g.fillRect(x, mid - y, 1.8, 1.4); g.fillRect(x, mid + y, 1.8, 1.4);
      }
    }
    g.globalAlpha = .55;
    for (let i = 0; i < 8; i++) g.fillRect(226 + i * 23.5, 187, i % 2 ? 5 : 9, 1);
    g.globalAlpha = .85;
    g.fillRect(222, 88, 9, 1.5); g.fillRect(222, 88, 1.5, 6);
    g.fillRect(410.5, 88, 9, 1.5); g.fillRect(418, 88, 1.5, 6);
    if (floor(t * 1.5) % 2 === 0) g.fillRect(236, 97, 9, 2.2);
    g.restore();

    // active connection
    const id = currentId(), T = TRACES[id], P = T.P;
    g.save();
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(244, 38, 69, .28)'; g.lineWidth = 1.6;
    g.beginPath();
    T.path.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
    g.stroke();
    const pulses = 4;
    for (let k = 0; k < pulses; k++) {
      const s = t * 30 + k * P.len / pulses + 2;
      for (let j = 0; j < 5; j++) {
        const q = at(P, s - j * 2.8);
        g.globalAlpha = 1 - j * .17;
        g.fillStyle = '#f42645';
        g.fillRect(q[0] - 1.25, q[1] - 1.25, 2.5, 2.5);
      }
    }
    g.restore(); g.globalAlpha = 1;

    // part outlines and the probe ring
    const chip = CHIPS[id];
    if (chip) {
      g.strokeStyle = 'rgba(244, 38, 69, .85)'; g.lineWidth = 1.3;
      g.beginPath(); g.roundRect(chip.x - 1.5, chip.y - 1.5, chip.w + 3, chip.h + 3, 3.6); g.stroke();
    }
    if (id === 'model') {
      g.strokeStyle = 'rgba(244, 38, 69, .85)'; g.lineWidth = 1.3;
      g.beginPath(); g.roundRect(PORT.x - 1.5, PORT.y - 1.5, PORT.w + 3, PORT.h + 3, 4); g.stroke();
    }
    if (id === 'confirm') {
      g.strokeStyle = 'rgba(244, 38, 69, .9)'; g.lineWidth = 1.4;
      g.beginPath(); g.roundRect(RET.x - 1.6, RET.y - 1.6, RET.w + 3.2, RET.h + 3.2, 3.4); g.stroke();
      g.globalAlpha = .75 + .25 * sin(t * 2.4);
      disk(g, 556, 362.5, 2.4, '#f42645');
      g.globalAlpha = 1;
    }
    ring(T.halo[0], T.halo[1], T.halo[2], T.halo[3], t);
  }

  function animate(ts) {
    if (!state.motion || !state.onScreen) { state.running = false; return; }
    if (ts - state.last >= 40) {
      state.tick += .042; state.last = ts; draw(state.tick);
    }
    requestAnimationFrame(animate);
  }
  function kick() {
    if (!state.running && state.motion && state.onScreen) {
      state.running = true; state.last = -1e9; requestAnimationFrame(animate);
    }
  }

  // ---------- page wiring: tabs, readout, motion toggle, pointer probe ----------
  const tabs = [...document.querySelectorAll('#traces button')];
  const tag = document.getElementById('probe-tag');
  const copy = document.getElementById('probe-text');
  const motionBtn = document.getElementById('motion');

  function paintState() {
    const id = currentId(), T = TRACES[id];
    tabs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.trace === id)));
    if (tag) tag.textContent = T.tag;
    if (copy) copy.textContent = T.text;
    draw(state.tick);
  }
  function choose(id) {
    state.chosen = id; state.probe = null; paintState();
  }
  tabs.forEach(b => b.addEventListener('click', () => choose(b.dataset.trace)));
  tabs.forEach((b, i) => b.addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
    next.focus(); choose(next.dataset.trace);
  }));

  function local(e) {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H];
  }
  function hit(x, y) {
    let best = null, bd = 1e9;
    for (const s of SPOTS) {
      const d = hypot(x - s.x, y - s.y);
      if (d < s.r && d < bd) { bd = d; best = s.id; }
    }
    return best;
  }
  canvas.addEventListener('pointermove', e => {
    const [x, y] = local(e), id = hit(x, y);
    canvas.style.cursor = id ? 'pointer' : 'crosshair';
    if (id !== state.probe) { state.probe = id; paintState(); }
  });
  const release = () => { if (state.probe) { state.probe = null; paintState(); } };
  canvas.addEventListener('pointerleave', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('click', e => {
    const [x, y] = local(e), id = hit(x, y);
    if (id) choose(id);
    else choose(ORDER[(ORDER.indexOf(state.chosen) + 1) % ORDER.length]);
  });

  function setMotion(on) {
    state.motion = on;
    if (motionBtn) {
      motionBtn.setAttribute('aria-pressed', String(!on));
      const label = motionBtn.querySelector('span');
      if (label) label.textContent = on ? 'pause motion' : 'play motion';
    }
    document.body.classList.toggle('still', !on);
    if (on) kick(); else draw(state.tick);
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (motionBtn) motionBtn.addEventListener('click', () => setMotion(!state.motion));
  setMotion(!reduced.matches);
  if (reduced.addEventListener) reduced.addEventListener('change', e => setMotion(!e.matches));

  new IntersectionObserver(([e]) => {
    state.onScreen = e.isIntersecting;
    if (state.onScreen) kick();
  }, { threshold: .05 }).observe(canvas);

  paintState();
})();
