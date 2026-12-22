// Heads-up display and screens: lap counter, position tower, item slot,
// minimap, countdown and banners during the race; the title grid and the
// results podium either side of it. Big, high-contrast, readable at a
// glance — and in a thumbnail.

import { CIRCUITS, DIFFICULTIES, ITEMS, RACERS, VIEW } from './config.js';
import { drawKart } from './render.js';

const W = VIEW.width;
const H = VIEW.height;
const FONT = 'system-ui, "Segoe UI", sans-serif';

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, alpha = 0.52) {
  ctx.fillStyle = `rgba(14,12,42,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, value, x, y, size, colour = '#ffffff', align = 'left', weight = 800) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

// --- race HUD ---------------------------------------------------------------
export function drawHud(ctx, race) {
  const p = race.player;

  // Lap counter + race clock, top left.
  panel(ctx, 22, 20, 252, 104);
  text(ctx, 'LAP', 42, 50, 21, '#9fd8ff');
  text(ctx, `${Math.min(p.lap, race.lapsTotal)} / ${race.lapsTotal}`, 104, 52, 44, '#ffffff');
  text(ctx, `TIME ${formatTime(Math.max(0, race.time - 3.6))}`, 42, 96, 20, '#ffe3a3');
  if (p.bestLap) text(ctx, `BEST ${formatTime(p.bestLap)}`, 168, 96, 17, '#b8c4ff');

  // Position tower, top right.
  panel(ctx, W - 238, 20, 216, 268);
  text(ctx, ORDINAL[p.position - 1], W - 130, 62, 58, '#ffe45e', 'center', 900);
  text(ctx, `of ${race.racers.length}`, W - 130, 102, 18, '#9fd8ff', 'center');
  race.standings.forEach((racer, i) => {
    const y = 132 + i * 19;
    ctx.fillStyle = racer.def.body;
    ctx.beginPath(); ctx.arc(W - 212, y, 6, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1} ${racer.def.name}`, W - 198, y + 1, 16,
      racer.isPlayer ? '#ffe45e' : 'rgba(255,255,255,0.82)');
  });

  // Item slot, bottom right, above the speed readout.
  const slotX = W - 176;
  const slotY = H - 218;
  panel(ctx, slotX, slotY, 142, 142, 0.62);
  if (p.pendingItem) {
    const kinds = Object.keys(ITEMS);
    const shown = kinds[Math.floor(race.time * 14) % kinds.length];
    text(ctx, ITEMS[shown].glyph, slotX + 71, slotY + 58, 62, ITEMS[shown].colour, 'center', 900);
    text(ctx, 'ROLLING…', slotX + 71, slotY + 112, 17, '#9fd8ff', 'center');
  } else if (p.item) {
    const item = ITEMS[p.item];
    const pulse = 1 + Math.sin(race.time * 6) * 0.05;
    text(ctx, item.glyph, slotX + 71, slotY + 56, Math.round(66 * pulse), item.colour, 'center', 900);
    text(ctx, item.label, slotX + 71, slotY + 110, 16, '#ffffff', 'center');
    text(ctx, 'SPACE', slotX + 71, slotY + 130, 13, '#9fd8ff', 'center');
  } else {
    text(ctx, '?', slotX + 71, slotY + 62, 56, 'rgba(255,255,255,0.3)', 'center', 900);
    text(ctx, 'ITEM', slotX + 71, slotY + 114, 16, 'rgba(255,255,255,0.45)', 'center');
  }
  const kmh = Math.round(p.speed / 9200 * 148);
  text(ctx, `${kmh}`, W - 108, H - 44, 46, '#ffffff', 'right', 900);
  text(ctx, 'km/h', W - 34, H - 36, 18, '#9fd8ff', 'right');

  drawMinimap(ctx, race);

  // Active-effect chips under the lap panel.
  let chipY = 140;
  const chip = (label, colour) => {
    panel(ctx, 22, chipY, 196, 34, 0.55);
    text(ctx, label, 38, chipY + 18, 17, colour);
    chipY += 42;
  };
  if (race.hasStar(p)) chip('★ AURORA STAR', '#ffe45e');
  if (race.hasShield(p)) chip('◐ BUBBLE SHIELD', '#6ee7ff');
  if (race.isBoosting(p)) chip('» BOOST!', '#ffb03a');
  if (p.drifting !== 0 && p.driftTier > 0) {
    chip(p.driftTier >= 2 ? '◆ ORANGE TURBO READY' : '◆ BLUE TURBO READY',
      p.driftTier >= 2 ? '#ff9f1c' : '#4dd0ff');
  }

  // Centre banner and countdown.
  if (race.phase === 'countdown') {
    const n = Math.ceil(race.countdown);
    const frac = race.countdown - Math.floor(race.countdown);
    const scale = 1 + (1 - frac) * 0.35;
    ctx.save();
    ctx.translate(W / 2, H * 0.34);
    ctx.scale(scale, scale);
    text(ctx, n > 0 ? String(n) : 'GO!', 0, 0, 150, n > 0 ? '#ff5d47' : '#5effbe', 'center', 900);
    ctx.restore();
    text(ctx, 'ON THE GRID — hold ↑ to launch', W / 2, H * 0.34 + 118, 26, '#ffffff', 'center');
  } else if (race.banner && race.time < race.bannerUntil) {
    const left = race.bannerUntil - race.time;
    ctx.globalAlpha = Math.min(1, left / 0.4);
    text(ctx, race.banner, W / 2, H * 0.27, 72, '#ffe45e', 'center', 900);
    ctx.globalAlpha = 1;
  }
}

function drawMinimap(ctx, race) {
  const boxX = 22;
  const boxY = H - 218;
  const boxW = 196;
  const boxH = 196;
  panel(ctx, boxX, boxY, boxW, boxH, 0.5);
  const outline = race.track.outline;
  const pad = 22;
  const px = (point) => boxX + pad + point.x * (boxW - pad * 2);
  const py = (point) => boxY + pad + point.y * (boxH - pad * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  outline.forEach((point, i) => {
    if (i === 0) ctx.moveTo(px(point), py(point));
    else ctx.lineTo(px(point), py(point));
  });
  ctx.closePath();
  ctx.stroke();
  // Start line tick.
  ctx.fillStyle = '#ffe45e';
  ctx.fillRect(px(outline[0]) - 3, py(outline[0]) - 3, 6, 6);
  for (const racer of race.racers) {
    const fraction = (((racer.total % race.trackLength) + race.trackLength)
      % race.trackLength) / race.trackLength;
    const point = outline[Math.floor(fraction * outline.length) % outline.length];
    ctx.fillStyle = racer.def.body;
    ctx.strokeStyle = racer.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.4)';
    ctx.lineWidth = racer.isPlayer ? 2.5 : 1;
    ctx.beginPath();
    ctx.arc(px(point), py(point), racer.isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  text(ctx, CIRCUITS[race.circuitIndex].name, boxX + boxW / 2, boxY + boxH - 14, 13, '#9fd8ff', 'center');
}

// --- title screen -------------------------------------------------------------
export const TITLE_BUTTONS = [
  { id: 'circuit0', x: 0.155, y: 0.545, w: 0.325, h: 0.105 },
  { id: 'circuit1', x: 0.52, y: 0.545, w: 0.325, h: 0.105 },
  { id: 'diff0', x: 0.155, y: 0.675, w: 0.21, h: 0.075 },
  { id: 'diff1', x: 0.395, y: 0.675, w: 0.21, h: 0.075 },
  { id: 'diff2', x: 0.635, y: 0.675, w: 0.21, h: 0.075 },
  { id: 'start', x: 0.35, y: 0.785, w: 0.3, h: 0.095 },
];

export function drawTitle(ctx, race, selection, time) {
  // The grid idles behind the title: karts on their slots, arch overhead.
  ctx.fillStyle = 'rgba(10,8,36,0.34)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'AURORA', W / 2, 86, 92, '#5effbe', 'center', 900);
  text(ctx, 'COMET KART', W / 2, 168, 92, '#ffe45e', 'center', 900);
  text(ctx, '8 karts · 3 laps · drift turbos · comeback items · one comet bridge',
    W / 2, 228, 25, '#ffffff', 'center', 700);

  // The roster line-up.
  RACERS.forEach((def, i) => {
    const x = W / 2 + (i - 3.5) * 118;
    const bob = Math.sin(time * 3 + i * 1.4) * 3;
    drawKart(ctx, x, 352 + bob, 104, { def, slot: i }, { time });
    text(ctx, def.name, x, 376, 15, i === 0 ? '#ffe45e' : 'rgba(255,255,255,0.85)', 'center');
  });

  for (const button of TITLE_BUTTONS) {
    const x = button.x * W;
    const y = button.y * H;
    const w = button.w * W;
    const h = button.h * H;
    const selected = (button.id === `circuit${selection.circuit}`)
      || (button.id === `diff${selection.difficulty}`);
    if (button.id === 'start') {
      const pulse = 0.5 + Math.sin(time * 4) * 0.5;
      ctx.fillStyle = `rgb(${255},${Math.round(150 + pulse * 40)},60)`;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill();
      text(ctx, '🏁  START RACE', x + w / 2, y + h / 2 + 2, 36, '#2a1503', 'center', 900);
    } else {
      panel(ctx, x, y, w, h, selected ? 0.85 : 0.5);
      if (selected) {
        ctx.strokeStyle = '#ffe45e';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.stroke();
      }
      if (button.id.startsWith('circuit')) {
        const circuit = CIRCUITS[Number(button.id.slice(-1))];
        text(ctx, circuit.name, x + w / 2, y + h * 0.36, 27, '#ffffff', 'center', 900);
        text(ctx, circuit.tagline, x + w / 2, y + h * 0.72, 17, '#9fd8ff', 'center');
      } else {
        const difficulty = DIFFICULTIES[Number(button.id.slice(-1))];
        text(ctx, difficulty.name, x + w / 2, y + h * 0.38, 23, '#ffffff', 'center', 900);
        text(ctx, difficulty.blurb, x + w / 2, y + h * 0.74, 15, '#9fd8ff', 'center');
      }
    }
  }
  text(ctx, '↑ accelerate · ← → steer · SHIFT drift (release for mini-turbo) · SPACE item · P pause · M mute',
    W / 2, H - 34, 19, 'rgba(255,255,255,0.85)', 'center', 600);
  void race;
}

// --- results ------------------------------------------------------------------
export function drawResults(ctx, race, time) {
  const results = race.results();
  const playerIndex = results.findIndex((r) => r.isPlayer);
  ctx.fillStyle = 'rgba(10,8,36,0.45)';
  ctx.fillRect(0, 0, W, H);
  const headline = playerIndex === 0 ? '🏆 YOU WIN!' : `FINISHED ${ORDINAL[playerIndex]}`;
  text(ctx, headline, W / 2, 92, 76, playerIndex === 0 ? '#ffe45e' : '#ffffff', 'center', 900);
  text(ctx, `${CIRCUITS[race.circuitIndex].name} · ${race.lapsTotal} laps · best lap ${formatTime(race.player.bestLap)}`,
    W / 2, 148, 23, '#9fd8ff', 'center', 700);

  // Podium karts for the top three.
  const podiumY = [330, 372, 396];
  const podiumX = [W / 2, W / 2 - 240, W / 2 + 240];
  [0, 1, 2].forEach((place) => {
    const result = results[place];
    if (!result) return;
    const def = RACERS.find((r) => r.name === result.name) || RACERS[0];
    const bob = Math.sin(time * 4 + place * 2) * 4;
    drawKart(ctx, podiumX[place], podiumY[place] + bob, place === 0 ? 190 : 150,
      { def, slot: RACERS.indexOf(def) }, { time, flames: place === 0 });
    text(ctx, ORDINAL[place], podiumX[place], podiumY[place] + 34, 30,
      ['#ffe45e', '#e8ecf5', '#ffb36b'][place], 'center', 900);
  });

  // Full classification.
  const tableX = W / 2 - 300;
  const tableY = 452;
  panel(ctx, tableX, tableY - 18, 600, 8 * 27 + 30, 0.66);
  results.forEach((result, i) => {
    const y = tableY + 16 + i * 27;
    ctx.fillStyle = result.colour;
    ctx.beginPath(); ctx.arc(tableX + 34, y, 8, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}.`, tableX + 58, y, 20, '#9fd8ff');
    text(ctx, result.name, tableX + 96, y, 21,
      result.isPlayer ? '#ffe45e' : '#ffffff', 'left', result.isPlayer ? 900 : 700);
    text(ctx, `${result.projected ? '~' : ''}${formatTime(Math.max(0, result.time - 3.6))}`,
      tableX + 566, y, 20, 'rgba(255,255,255,0.88)', 'right');
  });
  text(ctx, 'ENTER / click — race again · T — title', W / 2, H - 30, 20, '#ffffff', 'center', 700);
}
