// Rendering: a pseudo-3D road under an aurora sky. Segments are projected
// back to front with fog and hill clipping; karts, item boxes, shells and
// roadside dressing are drawn as scaled vector sprites in segment order,
// so nearer things correctly overlap farther ones. All art is procedural —
// no image files, no network.

import { CIRCUITS, ROAD, VIEW } from './config.js';
import { segmentAt } from './track.js';

const W = VIEW.width;
const H = VIEW.height;

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = ROAD.cameraDepth / Math.max(1, p.camera.z);
  p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
  p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD.roadWidth * W / 2);
}

function overlap(x1, w1, x2, w2, percent = 1) {
  const half1 = w1 * percent / 2;
  const half2 = w2 * percent / 2;
  return !(x1 + half1 < x2 - half2 || x1 - half1 > x2 + half2);
}

// --- sky ------------------------------------------------------------------
function drawSky(ctx, circuit, race, skyOffset, hillOffset) {
  const gradient = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  gradient.addColorStop(0, circuit.skyTop);
  gradient.addColorStop(0.55, circuit.skyMid);
  gradient.addColorStop(1, circuit.skyLow);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);

  // Stars, twinkling on race time.
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 130; i++) {
    const x = ((i * 173.3 + skyOffset * 0.12) % W + W) % W;
    const y = (i * 97.7) % (H * 0.42);
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(race.time * 1.7 + i));
    ctx.globalAlpha = twinkle * 0.85;
    ctx.fillRect(x, y, i % 7 === 0 ? 2.4 : 1.4, i % 7 === 0 ? 2.4 : 1.4);
  }
  ctx.globalAlpha = 1;

  // Aurora ribbons: three translucent sine curtains drifting slowly.
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const y = 58 + band * 44
        + Math.sin(x * 0.004 + race.time * 0.22 + band * 1.9) * 34
        + Math.sin(x * 0.011 - race.time * 0.13 + band) * 13;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let x = W; x >= 0; x -= 16) {
      const y = 150 + band * 46
        + Math.sin(x * 0.004 + race.time * 0.22 + band * 1.9) * 34;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const fade = ctx.createLinearGradient(0, 30, 0, 300);
    fade.addColorStop(0, `${circuit.aurora[band]}0.34)`);
    fade.addColorStop(1, `${circuit.aurora[band]}0)`);
    ctx.fillStyle = fade;
    ctx.fill();
  }

  // Moon with a halo.
  const moonX = W * 0.82 - skyOffset * 0.05;
  const moonY = 96;
  const halo = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 92);
  halo.addColorStop(0, 'rgba(255,246,214,0.55)');
  halo.addColorStop(1, 'rgba(255,246,214,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(moonX - 92, moonY - 92, 184, 184);
  ctx.fillStyle = '#fff6d6';
  ctx.beginPath(); ctx.arc(moonX, moonY, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(214,196,150,0.7)';
  for (const [dx, dy, r] of [[-9, -4, 6], [10, 9, 4.5], [4, -13, 3.6]]) {
    ctx.beginPath(); ctx.arc(moonX + dx, moonY + dy, r, 0, Math.PI * 2); ctx.fill();
  }

  // Parallax ridges and floating isles, sliding against the curves.
  drawRidge(ctx, circuit.mountainFar, H * 0.52 - hillOffset * 0.25, 92, skyOffset * 0.35, 0.011);
  drawIsles(ctx, circuit, skyOffset, race.time);
  drawRidge(ctx, circuit.mountainNear, H * 0.6 - hillOffset * 0.5, 64, skyOffset * 0.7, 0.017);
}

function drawRidge(ctx, colour, baseY, amp, offset, freq) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 12) {
    const y = baseY
      - Math.abs(Math.sin((x + offset) * freq)) * amp
      - Math.sin((x + offset) * freq * 2.7) * amp * 0.22;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

function drawIsles(ctx, circuit, skyOffset, time) {
  for (let i = 0; i < 6; i++) {
    const x = ((i * 331 + 140 - skyOffset * 0.5) % (W + 320) + W + 320) % (W + 320) - 160;
    const y = 190 + (i % 3) * 62 + Math.sin(time * 0.5 + i * 2.1) * 5;
    const w = 92 + (i % 3) * 34;
    ctx.fillStyle = circuit.mountainNear;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x + w / 2, y);
    ctx.lineTo(x + w * 0.16, y + 40);
    ctx.lineTo(x - w * 0.1, y + 52);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = circuit.grassDark;
    ctx.fillRect(x - w / 2, y - 7, w, 8);
    // A lantern tree on each isle.
    ctx.strokeStyle = '#241b3a';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x, y - 34); ctx.stroke();
    const glow = ctx.createRadialGradient(x, y - 42, 2, x, y - 42, 26);
    glow.addColorStop(0, 'rgba(255,205,110,0.95)');
    glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 26, y - 68, 52, 52);
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(x, y - 42, 6, 0, Math.PI * 2); ctx.fill();
  }
}

// --- karts ------------------------------------------------------------------
/** Draw one kart from behind: wheels, body, driver, spoiler, exhausts. */
export function drawKart(ctx, x, y, w, racer, opts = {}) {
  const h = w * 0.78;
  const def = racer.def;
  const tilt = opts.tilt || 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  if (opts.spin) ctx.rotate(opts.spin);
  // Shadow.
  ctx.fillStyle = 'rgba(10,8,30,0.4)';
  ctx.beginPath(); ctx.ellipse(0, -h * 0.02, w * 0.52, h * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  // Boost flames behind the exhausts.
  if (opts.flames) {
    for (const side of [-1, 1]) {
      const fx = side * w * 0.17;
      const flicker = 0.8 + 0.35 * Math.sin(opts.time * 46 + side * 2);
      const flame = ctx.createLinearGradient(fx, -h * 0.16, fx, h * 0.24 * flicker);
      flame.addColorStop(0, '#fff3b0');
      flame.addColorStop(0.45, opts.flameColour || '#ff9f1c');
      flame.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(fx - w * 0.07, -h * 0.14);
      ctx.lineTo(fx + w * 0.07, -h * 0.14);
      ctx.lineTo(fx, h * 0.26 * flicker);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Rear wheels (big) and front wheels peeking out.
  for (const [wx, wy, ww, wh] of [
    [-0.44, -0.2, 0.2, 0.4], [0.44, -0.2, 0.2, 0.4],
    [-0.4, -0.52, 0.15, 0.28], [0.4, -0.52, 0.15, 0.28],
  ]) {
    ctx.fillStyle = '#191924';
    roundRect(ctx, (wx - ww / 2) * w, (wy - wh / 2) * h - h * 0.02, ww * w, wh * h, w * 0.045);
    ctx.fill();
    ctx.fillStyle = '#3d405b';
    ctx.beginPath();
    ctx.ellipse(wx * w, wy * h, ww * w * 0.3, wh * h * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = def.trim;
    ctx.beginPath();
    ctx.ellipse(wx * w, wy * h, ww * w * 0.14, wh * h * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Body: nose cone, side pods, seat back.
  ctx.fillStyle = def.body;
  ctx.beginPath();
  ctx.moveTo(-w * 0.34, -h * 0.08);
  ctx.lineTo(-w * 0.3, -h * 0.52);
  ctx.quadraticCurveTo(0, -h * 0.66, w * 0.3, -h * 0.52);
  ctx.lineTo(w * 0.34, -h * 0.08);
  ctx.quadraticCurveTo(0, h * 0.03, -w * 0.34, -h * 0.08);
  ctx.fill();
  ctx.fillStyle = def.trim;
  ctx.fillRect(-w * 0.07, -h * 0.6, w * 0.14, h * 0.52); // centre stripe
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(-w * 0.3, -h * 0.5, w * 0.09, h * 0.36); // sheen
  // Exhaust pipes.
  ctx.fillStyle = '#8d99ae';
  for (const side of [-1, 1]) {
    roundRect(ctx, side * w * 0.17 - w * 0.045, -h * 0.2, w * 0.09, h * 0.13, w * 0.02);
    ctx.fill();
  }
  // Spoiler on struts.
  ctx.fillStyle = def.trim;
  ctx.fillRect(-w * 0.3, -h * 0.78, w * 0.06, h * 0.2);
  ctx.fillRect(w * 0.24, -h * 0.78, w * 0.06, h * 0.2);
  roundRect(ctx, -w * 0.44, -h * 0.86, w * 0.88, h * 0.13, w * 0.04);
  ctx.fill();
  ctx.fillStyle = def.body;
  ctx.fillRect(-w * 0.44, -h * 0.86, w * 0.88, h * 0.045);
  // Driver: suit, arms to the wheel, helmet with stripe and visor shadow.
  ctx.fillStyle = def.trim;
  roundRect(ctx, -w * 0.17, -h * 0.78, w * 0.34, h * 0.34, w * 0.1);
  ctx.fill();
  ctx.strokeStyle = def.trim;
  ctx.lineWidth = w * 0.085;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-w * 0.15, -h * 0.66); ctx.lineTo(-w * 0.24, -h * 0.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.15, -h * 0.66); ctx.lineTo(w * 0.24, -h * 0.5); ctx.stroke();
  ctx.fillStyle = def.helmet;
  ctx.beginPath(); ctx.arc(0, -h * 0.92, w * 0.185, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = def.body;
  ctx.beginPath(); ctx.arc(0, -h * 0.92, w * 0.185, Math.PI * 1.08, Math.PI * 1.92); ctx.fill();
  ctx.fillRect(-w * 0.045, -h * 1.1, w * 0.09, h * 0.2);
  ctx.fillStyle = 'rgba(20,20,40,0.25)';
  ctx.beginPath(); ctx.arc(0, -h * 0.88, w * 0.16, Math.PI * 0.15, Math.PI * 0.85); ctx.fill();
  // Number plate.
  if (w > 46) {
    ctx.fillStyle = '#fffdf5';
    roundRect(ctx, -w * 0.11, -h * 0.34, w * 0.22, h * 0.17, w * 0.03);
    ctx.fill();
    ctx.fillStyle = '#22223b';
    ctx.font = `900 ${Math.round(w * 0.15)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(racer.slot + 1), 0, -h * 0.245);
  }
  // Bubble shield / aurora star aura.
  if (opts.shield) {
    ctx.strokeStyle = 'rgba(110,231,255,0.85)';
    ctx.lineWidth = Math.max(2, w * 0.02);
    ctx.fillStyle = 'rgba(110,231,255,0.13)';
    ctx.beginPath(); ctx.arc(0, -h * 0.48, w * 0.58, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  if (opts.star) {
    ctx.strokeStyle = 'rgba(255,228,94,0.9)';
    ctx.lineWidth = Math.max(2, w * 0.025);
    ctx.beginPath(); ctx.arc(0, -h * 0.48, w * 0.6, opts.time * 6, opts.time * 6 + Math.PI * 1.5);
    ctx.stroke();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// --- roadside sprites ---------------------------------------------------------
const SPRITE_WIDTH = {
  lamp: 620, pine: 2400, crystal: 1500, banner: 1100,
  stand: 4400, arch: 5600, bridgeSign: 1500,
};

function drawSprite(ctx, kind, x, y, w, circuit, time) {
  const h = w * 1.5;
  if (kind === 'lamp') {
    ctx.strokeStyle = '#241b3a';
    ctx.lineWidth = Math.max(1.5, w * 0.07);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h * 0.82); ctx.stroke();
    const glow = ctx.createRadialGradient(x, y - h * 0.9, 1, x, y - h * 0.9, w * 0.85);
    glow.addColorStop(0, 'rgba(255,214,140,0.9)');
    glow.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - w * 0.85, y - h * 0.9 - w * 0.85, w * 1.7, w * 1.7);
    ctx.fillStyle = '#ffe3a3';
    ctx.beginPath(); ctx.arc(x, y - h * 0.9, w * 0.17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e84118';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.24, y - h * 0.99);
    ctx.lineTo(x + w * 0.24, y - h * 0.99);
    ctx.lineTo(x, y - h * 1.14);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'pine') {
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(x - w * 0.045, y - h * 0.22, w * 0.09, h * 0.22);
    for (let tier = 0; tier < 3; tier++) {
      const tw = w * (0.52 - tier * 0.13);
      const ty = y - h * (0.18 + tier * 0.26);
      ctx.fillStyle = tier % 2 ? circuit.grassDark : '#1d5c43';
      ctx.beginPath();
      ctx.moveTo(x - tw, ty);
      ctx.lineTo(x + tw, ty);
      ctx.lineTo(x, ty - h * 0.42);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(x, y - h * 0.98, w * 0.045, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'crystal') {
    for (const [dx, scale, colour] of [[-0.22, 0.62, '#6ee7ff'], [0.05, 1, '#b388ff'], [0.3, 0.5, '#5effbe']]) {
      const cw = w * 0.3 * scale;
      const ch = h * 0.72 * scale;
      ctx.fillStyle = colour;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.moveTo(x + dx * w - cw / 2, y);
      ctx.lineTo(x + dx * w, y - ch);
      ctx.lineTo(x + dx * w + cw / 2, y);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.moveTo(x + dx * w, y - ch);
      ctx.lineTo(x + dx * w + cw / 2, y);
      ctx.lineTo(x + dx * w, y);
      ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'banner') {
    ctx.strokeStyle = '#241b3a';
    ctx.lineWidth = Math.max(1.5, w * 0.05);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
    const wave = Math.sin(time * 5 + x * 0.01) * w * 0.06;
    ctx.fillStyle = '#ff5d8f';
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.quadraticCurveTo(x + w * 0.5, y - h * 0.94 + wave, x + w * 0.78, y - h * 0.86);
    ctx.quadraticCurveTo(x + w * 0.4, y - h * 0.8 + wave, x, y - h * 0.74);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(x + w * 0.3, y - h * 0.87, w * 0.09, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'stand') {
    const sh = w * 0.42;
    ctx.fillStyle = '#2d2a55';
    ctx.fillRect(x - w / 2, y - sh, w, sh);
    ctx.fillStyle = '#e84118';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.56, y - sh);
    ctx.lineTo(x + w * 0.56, y - sh);
    ctx.lineTo(x + w * 0.42, y - sh * 1.32);
    ctx.lineTo(x - w * 0.42, y - sh * 1.32);
    ctx.closePath(); ctx.fill();
    const crowd = ['#ffd166', '#ff5d8f', '#6ee7ff', '#7ee787', '#f5f6fa', '#ff9f43'];
    for (let row = 0; row < 4; row++) {
      for (let seat = 0; seat < 16; seat++) {
        ctx.fillStyle = crowd[(row * 16 + seat) % crowd.length];
        const bob = Math.sin(time * 6 + seat * 1.3 + row) * sh * 0.012;
        ctx.beginPath();
        ctx.arc(x - w * 0.44 + seat * w * 0.058, y - sh * (0.82 - row * 0.2) + bob, w * 0.02, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (kind === 'arch') {
    const ah = w * 0.34;
    ctx.fillStyle = '#241b3a';
    ctx.fillRect(x - w * 0.5, y - ah, w * 0.055, ah);
    ctx.fillRect(x + w * 0.445, y - ah, w * 0.055, ah);
    const band = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    band.addColorStop(0, '#ff5d8f');
    band.addColorStop(0.5, '#ffb03a');
    band.addColorStop(1, '#6ee7ff');
    ctx.fillStyle = band;
    roundRect(ctx, x - w * 0.54, y - ah * 1.24, w * 1.08, ah * 0.3, w * 0.03);
    ctx.fill();
    if (w > 220) {
      ctx.fillStyle = '#1d1d47';
      ctx.font = `900 ${Math.round(w * 0.062)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★ AURORA COMET KART ★', x, y - ah * 1.08);
    }
    // Chequered flags strung under the arch.
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 ? '#f5f6fa' : '#22223b';
      const fx = x - w * 0.44 + i * w * 0.08;
      ctx.fillRect(fx, y - ah * 0.92 + Math.sin(i) * 2, w * 0.07, ah * 0.13);
    }
  } else if (kind === 'bridgeSign') {
    ctx.strokeStyle = '#241b3a';
    ctx.lineWidth = Math.max(1.5, w * 0.05);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h * 0.55); ctx.stroke();
    ctx.fillStyle = '#ffb03a';
    roundRect(ctx, x - w * 0.5, y - h * 0.92, w, h * 0.4, w * 0.06);
    ctx.fill();
    ctx.fillStyle = '#3a2403';
    ctx.font = `900 ${Math.round(w * 0.21)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BRIDGE →', x, y - h * 0.71);
  }
}

function drawItemBox(ctx, x, y, w, time, index) {
  const bob = Math.sin(time * 3.4 + index * 1.7) * w * 0.09;
  const spin = Math.abs(Math.sin(time * 2.2 + index));
  const bw = w * (0.42 + spin * 0.58);
  const glow = ctx.createRadialGradient(x, y + bob, 1, x, y + bob, w * 1.15);
  glow.addColorStop(0, 'rgba(110,231,255,0.5)');
  glow.addColorStop(1, 'rgba(110,231,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - w * 1.15, y + bob - w * 1.15, w * 2.3, w * 2.3);
  const face = ctx.createLinearGradient(x - bw / 2, y + bob - w / 2, x + bw / 2, y + bob + w / 2);
  face.addColorStop(0, '#a5f3fc');
  face.addColorStop(0.5, '#38bdf8');
  face.addColorStop(1, '#818cf8');
  ctx.fillStyle = face;
  roundRect(ctx, x - bw / 2, y + bob - w / 2, bw, w, w * 0.14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(1.5, w * 0.045);
  roundRect(ctx, x - bw / 2, y + bob - w / 2, bw, w, w * 0.14);
  ctx.stroke();
  if (w > 26) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(w * 0.62)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', x, y + bob + w * 0.03);
  }
}

// --- particles ---------------------------------------------------------------
export class Particles {
  constructor() { this.list = []; }
  spawn(x, y, vx, vy, life, size, colour, gravity = 0) {
    this.list.push({ x, y, vx, vy, life, age: 0, size, colour, gravity });
  }
  burst(x, y, count, colours, speed = 260, size = 5, life = 0.8) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (i % 5) * 0.37;
      this.spawn(x, y, Math.cos(angle) * speed * (0.4 + (i % 7) / 9),
        Math.sin(angle) * speed * 0.7 - 90, life, size, colours[i % colours.length], 520);
    }
  }
  confetti() {
    const colours = ['#ff5d8f', '#ffb03a', '#6ee7ff', '#7ee787', '#b388ff', '#ffe45e'];
    for (let i = 0; i < 150; i++) {
      this.spawn((i * 89) % W, -20 - (i % 40) * 14, ((i % 9) - 4) * 22,
        130 + (i % 7) * 34, 3.4, 5 + (i % 4), colours[i % colours.length], 60);
    }
  }
  step(ctx, dt) {
    this.list = this.list.filter((p) => (p.age += dt) < p.life);
    for (const p of this.list) {
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      ctx.fillStyle = p.colour;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.62);
    }
    ctx.globalAlpha = 1;
  }
}

// --- the road -----------------------------------------------------------------
export class Renderer {
  constructor() {
    this.skyOffset = 0;
    this.hillOffset = 0;
    this.particles = new Particles();
    this.shake = 0;
  }

  draw(ctx, race, dt) {
    const circuit = CIRCUITS[race.circuitIndex];
    const player = race.player;
    const track = race.track;
    const baseSegment = segmentAt(track, player.total);
    const basePercent = ((player.total % ROAD.segmentLength) + ROAD.segmentLength)
      % ROAD.segmentLength / ROAD.segmentLength;
    const playerSegment = segmentAt(track, player.total + ROAD.playerZ);
    const playerPercent = (((player.total + ROAD.playerZ) % ROAD.segmentLength)
      + ROAD.segmentLength) % ROAD.segmentLength / ROAD.segmentLength;
    const playerY = playerSegment.p1.world.y
      + (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;
    let maxY = H;

    this.skyOffset += baseSegment.curve * (player.speed / RACE_MAX) * dt * 26;
    this.hillOffset += ((playerY / 46) - this.hillOffset) * Math.min(1, dt * 2);
    drawSky(ctx, circuit, race, this.skyOffset, this.hillOffset);
    // Ground plane under the horizon, so hill crests reveal grass, not sky.
    ctx.fillStyle = circuit.grassDark;
    ctx.fillRect(0, H * 0.545, W, H * 0.455);

    // Work in ring coordinates: position within the lap, segments that wrap
    // past the start line project one lap-length ahead.
    const posInLap = ((player.total % track.length) + track.length) % track.length;
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);
    const cameraZ = posInLap - ROAD.playerZ;
    const cameraX = player.offset * ROAD.roadWidth;
    const cameraY = playerY + ROAD.cameraHeight;
    const drawn = [];

    for (let n = 0; n < ROAD.drawDistance; n++) {
      const segment = track.segments[(baseSegment.index + n) % track.segments.length];
      segment.looped = segment.index < baseSegment.index;
      segment.fog = Math.exp(-ROAD.fogDensity * Math.pow(n / ROAD.drawDistance, 2));
      segment.clip = maxY;
      const zOffset = segment.looped ? track.length : 0;
      segment.p1.world.x = x;
      segment.p2.world.x = x + dx;
      project({ world: { x: segment.p1.world.x, y: segment.p1.world.y, z: segment.p1.world.z + zOffset }, camera: segment.p1.camera, screen: segment.p1.screen },
        cameraX, cameraY, cameraZ);
      project({ world: { x: segment.p2.world.x, y: segment.p2.world.y, z: segment.p2.world.z + zOffset }, camera: segment.p2.camera, screen: segment.p2.screen },
        cameraX, cameraY, cameraZ);
      x += dx;
      dx += segment.curve;
      if (segment.p1.camera.z <= ROAD.cameraDepth
        || segment.p2.screen.y >= segment.p1.screen.y
        || segment.p2.screen.y >= maxY) {
        continue;
      }
      this.drawSegment(ctx, circuit, segment);
      drawn.push(segment);
      maxY = segment.p1.screen.y;
    }

    // Sprites, boxes, karts: far to near.
    for (let n = drawn.length - 1; n >= 0; n--) {
      const segment = drawn[n];
      this.drawSegmentContents(ctx, circuit, race, segment);
    }

    this.drawPlayer(ctx, race, dt);
    this.particles.step(ctx, dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);
  }

  drawSegment(ctx, circuit, segment) {
    const p1 = segment.p1.screen;
    const p2 = segment.p2.screen;
    const light = Math.floor(segment.index / ROAD.rumbleLength) % 2 === 0;
    const grass = light ? circuit.grassLight : circuit.grassDark;
    const rumble = light ? circuit.rumbleLight : circuit.rumbleDark;
    const road = light ? circuit.roadLight : circuit.roadDark;
    ctx.fillStyle = grass;
    ctx.fillRect(0, p2.y, W, p1.y - p2.y);
    const r1 = p1.w / 5.2;
    const r2 = p2.w / 5.2;
    const l1 = p1.w / 32;
    const l2 = p2.w / 32;
    polygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, rumble);
    polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, rumble);
    // The comet bridge: a glowing side-deck on the right shoulder.
    if (segment.bridge) {
      const deck = light ? '#7c5cd6' : '#6d4fc4';
      polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w * 1.98, p1.y,
        p2.x + p2.w * 1.98, p2.y, p2.x + p2.w + r2, p2.y, deck);
      polygon(ctx, p1.x + p1.w * 1.9, p1.y, p1.x + p1.w * 1.98, p1.y,
        p2.x + p2.w * 1.98, p2.y, p2.x + p2.w * 1.9, p2.y, '#5effbe');
    }
    polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, road);
    // Start/finish chequer band on segment 0.
    if (segment.index === 0) {
      const cols = 8;
      for (let c = 0; c < cols; c++) {
        const xa1 = p1.x - p1.w + (2 * p1.w * c) / cols;
        const xa2 = p1.x - p1.w + (2 * p1.w * (c + 1)) / cols;
        const xb1 = p2.x - p2.w + (2 * p2.w * c) / cols;
        const xb2 = p2.x - p2.w + (2 * p2.w * (c + 1)) / cols;
        polygon(ctx, xa1, p1.y, xa2, p1.y, xb2, p2.y, xb1, p2.y, c % 2 ? '#f5f6fa' : '#22223b');
      }
    }
    if (light) {
      const laneW1 = p1.w * 2 / ROAD.lanes;
      const laneW2 = p2.w * 2 / ROAD.lanes;
      let laneX1 = p1.x - p1.w + laneW1;
      let laneX2 = p2.x - p2.w + laneW2;
      for (let lane = 1; lane < ROAD.lanes; lane++) {
        polygon(ctx, laneX1 - l1 / 2, p1.y, laneX1 + l1 / 2, p1.y,
          laneX2 + l2 / 2, p2.y, laneX2 - l2 / 2, p2.y, circuit.lane);
        laneX1 += laneW1;
        laneX2 += laneW2;
      }
    }
    // Boost pads: chevrons of light on the tarmac.
    if (segment.boostPads) {
      for (const pad of segment.boostPads) {
        const cx1 = p1.x + pad * p1.w;
        const cx2 = p2.x + pad * p2.w;
        const pw1 = p1.w * 0.34;
        const pw2 = p2.w * 0.34;
        polygon(ctx, cx1 - pw1, p1.y, cx1 + pw1, p1.y, cx2 + pw2, p2.y, cx2 - pw2, p2.y, '#ffb03a');
        polygon(ctx, cx1 - pw1 * 0.55, p1.y, cx1 + pw1 * 0.55, p1.y,
          cx2 + pw2 * 0.55, p2.y, cx2 - pw2 * 0.55, p2.y, '#fff3b0');
      }
    }
    if (segment.fog < 0.98) {
      ctx.globalAlpha = (1 - segment.fog) * 0.62;
      ctx.fillStyle = circuit.fog;
      ctx.fillRect(0, p2.y, W, p1.y - p2.y);
      ctx.globalAlpha = 1;
    }
  }

  drawSegmentContents(ctx, circuit, race, segment) {
    const p1 = segment.p1.screen;
    const scale = segment.p1.screen.scale;
    const clipY = segment.clip;
    const place = (offset, worldWidth) => ({
      x: p1.x + scale * offset * ROAD.roadWidth * W / 2,
      y: p1.y,
      w: worldWidth * scale * W / 2,
    });

    for (const sprite of segment.sprites) {
      const { x, y, w } = place(sprite.offset, SPRITE_WIDTH[sprite.kind]);
      if (w < 3 || w > 1500) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, clipY);
      ctx.clip();
      drawSprite(ctx, sprite.kind, x, y, w, circuit, race.time);
      ctx.restore();
    }
    if (segment.itemBoxes) {
      segment.itemBoxes.forEach((box, i) => {
        if (box.taken) return;
        const { x, y, w } = place(box.offset, 780);
        if (w < 4 || w > 200) return;
        drawItemBox(ctx, x, y - w * 0.95, w, race.time, i);
      });
    }
    for (const peel of race.peels) {
      if (segmentAt(race.track, peel.total) !== segment) continue;
      const { x, y, w } = place(peel.offset, 620);
      if (w < 3) continue;
      ctx.fillStyle = '#f7e94a';
      ctx.beginPath(); ctx.ellipse(x, y - w * 0.16, w * 0.42, w * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#c9a227';
      ctx.lineWidth = Math.max(1.5, w * 0.06);
      for (const a of [-0.7, 0, 0.7]) {
        ctx.beginPath();
        ctx.moveTo(x, y - w * 0.2);
        ctx.quadraticCurveTo(x + Math.sin(a) * w * 0.5, y - w * 0.55, x + Math.sin(a) * w * 0.62, y - w * 0.3);
        ctx.stroke();
      }
    }
    for (const shell of race.projectiles) {
      if (segmentAt(race.track, shell.total) !== segment) continue;
      const { x, y, w } = place(shell.offset, 560);
      if (w < 3 || w > 190) continue;
      const glow = ctx.createRadialGradient(x, y - w * 0.5, 1, x, y - w * 0.5, w * 1.2);
      glow.addColorStop(0, 'rgba(255,120,80,0.85)');
      glow.addColorStop(1, 'rgba(255,120,80,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - w * 1.2, y - w * 1.7, w * 2.4, w * 2.4);
      ctx.fillStyle = '#ff5d47';
      ctx.beginPath(); ctx.arc(x, y - w * 0.5, w * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath(); ctx.arc(x - w * 0.13, y - w * 0.64, w * 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath(); ctx.arc(x, y - w * 0.5, w * 0.17, 0, Math.PI * 2); ctx.fill();
    }
    for (const racer of race.racers) {
      if (racer.isPlayer) continue;
      if (segmentAt(race.track, racer.total) !== segment) continue;
      const { x, y, w } = place(racer.offset, 1100);
      if (w < 4 || w > 460) continue;
      const spin = race.isSpinning(racer)
        ? ((race.time * 2.4) % 1) * Math.PI * 2 : 0;
      drawKart(ctx, x, y, w, racer, {
        tilt: racer.steerVisual * 0.06,
        flames: race.isBoosting(racer),
        flameColour: '#ff9f1c',
        shield: race.hasShield(racer),
        star: race.hasStar(racer),
        spin,
        time: race.time,
      });
      if (w > 54 && w < 320) {
        ctx.fillStyle = 'rgba(16,14,44,0.55)';
        const label = racer.def.name;
        ctx.font = `800 ${Math.max(11, Math.round(w * 0.11))}px system-ui, sans-serif`;
        const tw = ctx.measureText(label).width;
        roundRect(ctx, x - tw / 2 - 7, y - w * 1.02, tw + 14, w * 0.17, 7);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x, y - w * 0.935);
      }
    }
  }

  drawPlayer(ctx, race, dt) {
    const p = race.player;
    const speedFraction = p.speed / RACE_MAX;
    const bounce = Math.sin(race.time * 31) * speedFraction * 2.2
      + (Math.abs(p.offset) > 1 ? Math.sin(race.time * 47) * 3.4 : 0);
    const shakeX = this.shake > 0 ? Math.sin(race.time * 90) * this.shake : 0;
    const x = W / 2 + p.steerVisual * 26 + shakeX;
    const y = H - 26 + bounce;
    const w = 318;
    const driftAngle = p.drifting !== 0 ? p.drifting * 0.34 : p.steerVisual * 0.07;
    const spin = race.isSpinning(p) ? ((race.time * 2.4) % 1) * Math.PI * 2 : 0;

    // Drift sparks: blue, then orange — the mini-turbo charging up.
    if (p.drifting !== 0 && p.speed > 2000) {
      const colour = p.driftTier >= 2 ? '#ff9f1c' : p.driftTier >= 1 ? '#4dd0ff' : '#dfe6ff';
      for (const side of [-1, 1]) {
        this.particles.spawn(
          x + side * w * 0.42, y - 8,
          -p.drifting * (140 + (side + 1) * 60), -60 - Math.abs(Math.sin(race.time * 40 + side)) * 130,
          0.42, p.driftTier >= 1 ? 6 : 4, colour, 700);
      }
    }
    if (race.hasStar(p)) {
      this.particles.spawn(x + Math.sin(race.time * 22) * w * 0.4, y - 60,
        0, -40, 0.5, 6, '#ffe45e', 0);
    }
    drawKart(ctx, x, y, w, p, {
      tilt: driftAngle,
      flames: race.isBoosting(p),
      flameColour: p.driftTier >= 2 ? '#ff7b1c' : '#ffb03a',
      shield: race.hasShield(p),
      star: race.hasStar(p),
      spin,
      time: race.time,
    });
    void dt;
  }
}

const RACE_MAX = 9200;

export { overlap };
