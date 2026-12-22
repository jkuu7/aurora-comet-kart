// Aurora Comet Kart — shared constants: road geometry, race rules, the racer
// roster and the two circuits' palettes. Everything visual or numeric that more
// than one module needs lives here so the sim, renderer and HUD agree.

export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;

export const ROAD = {
  segmentLength: 200, // world units per road segment
  rumbleLength: 3, // segments per red/white edge stripe pair
  lanes: 3,
  roadWidth: 2100, // half-width of the tarmac in world units
  cameraHeight: 1180,
  cameraDepth: 0.84, // 1 / tan(fov/2), tuned for a wide kart feel
  playerZ: 0, // filled below: cameraDepth * cameraHeight
  drawDistance: 150, // segments drawn ahead
  fogDensity: 2.6,
  centrifugal: 0.21, // how hard a curve throws the kart outward
};
ROAD.playerZ = ROAD.cameraDepth * ROAD.cameraHeight;

export const RACE = {
  laps: 3,
  racers: 8,
  countdownSeconds: 3.6,
  maxSpeed: 9200, // world units per second on a straight
  boostSpeed: 12400, // comet boost / mini-turbo ceiling
  offRoadLimit: 3600,
  accel: 5800,
  braking: -9800,
  decel: -2600,
  offRoadDecel: -7200,
  steerRate: 2.65, // road half-widths per second at full lock
  driftChargeBlue: 0.55, // seconds of drift for a blue mini-turbo
  driftChargeOrange: 1.25, // seconds for the orange one
  spinSeconds: 1.25, // a shell hit spins you exactly once, this long
  itemRouletteSeconds: 0.85,
  itemBoxRespawnSeconds: 3.5,
};

// The grid: you plus seven rivals, each a colour, a helmet stripe and a
// temperament. skill scales top speed, nerve scales how late they brake.
export const RACERS = [
  { name: 'YOU', body: '#ffcf3f', trim: '#ff5d47', helmet: '#fff3d6', skill: 1.0, nerve: 1.0, homeLane: 0 },
  { name: 'VEGA', body: '#ff5d8f', trim: '#7c2d5e', helmet: '#ffd7e6', skill: 0.985, nerve: 0.92, homeLane: -0.45 },
  { name: 'ORION', body: '#3fa7ff', trim: '#173f7c', helmet: '#d8ecff', skill: 0.978, nerve: 0.88, homeLane: 0.45 },
  { name: 'LYRA', body: '#7ee787', trim: '#1d5c33', helmet: '#e4ffe9', skill: 0.97, nerve: 0.84, homeLane: -0.7 },
  { name: 'COMET', body: '#b388ff', trim: '#4527a0', helmet: '#efe6ff', skill: 0.962, nerve: 0.8, homeLane: 0.7 },
  { name: 'NOVA', body: '#ff9f43', trim: '#8a3b12', helmet: '#ffe8d1', skill: 0.954, nerve: 0.76, homeLane: -0.2 },
  { name: 'ASTRA', body: '#4dd0e1', trim: '#14555f', helmet: '#dcfbff', skill: 0.946, nerve: 0.72, homeLane: 0.2 },
  { name: 'POLARIS', body: '#f5f6fa', trim: '#57606f', helmet: '#2f3542', skill: 0.938, nerve: 0.68, homeLane: 0 },
];

export const ITEMS = {
  boost: { label: 'COMET BOOST', glyph: '»', colour: '#ffb03a' },
  shell: { label: 'COMET SHELL', glyph: '◎', colour: '#ff5d47' },
  star: { label: 'AURORA STAR', glyph: '★', colour: '#ffe45e' },
  shield: { label: 'BUBBLE SHIELD', glyph: '◐', colour: '#6ee7ff' },
  peel: { label: 'MOON PEEL', glyph: '☾', colour: '#c3f584' },
};

// Two circuits, same engine: a twilight aurora pass and a dawn lagoon.
// Palettes drive sky, road, grass, fog and roadside dressing.
export const CIRCUITS = [
  {
    id: 'comet',
    name: 'COMET CIRCUIT',
    tagline: 'Aurora pass · comet-bridge shortcut',
    skyTop: '#141b4d', skyMid: '#3b2a7a', skyLow: '#c65d8f',
    aurora: ['rgba(94,255,190,', 'rgba(110,180,255,', 'rgba(255,140,220,'],
    mountainFar: '#2a2a63', mountainNear: '#1d1d47',
    fog: '#57458f',
    roadLight: '#4a4e69', roadDark: '#43465f',
    grassLight: '#2e7d5b', grassDark: '#276b4e',
    rumbleLight: '#f5f6fa', rumbleDark: '#e84118',
    lane: '#f7e9a0',
    dressing: 'lantern',
  },
  {
    id: 'lagoon',
    name: 'LANTERN LAGOON',
    tagline: 'Dawn causeway · tighter, wetter, faster',
    skyTop: '#0f3b57', skyMid: '#1b7f8e', skyLow: '#ffb36b',
    aurora: ['rgba(255,214,140,', 'rgba(140,255,225,', 'rgba(255,170,190,'],
    mountainFar: '#14506b', mountainNear: '#0d3d54',
    fog: '#3d7f8c',
    roadLight: '#546e7a', roadDark: '#4b636f',
    grassLight: '#1f9d8a', grassDark: '#198573',
    rumbleLight: '#fff7e6', rumbleDark: '#ff7f50',
    lane: '#d8fbff',
    dressing: 'buoy',
  },
];

export const DIFFICULTIES = [
  { id: 'cruise', name: 'CRUISE', rivalScale: 0.90, blurb: 'a gentle Sunday grid' },
  { id: 'grand', name: 'GRAND PRIX', rivalScale: 1.0, blurb: 'the proper fight' },
  { id: 'comet', name: 'COMET CLASS', rivalScale: 1.045, blurb: 'they came to win' },
];
