// config.js — world data for Sinar Post: islands, airfields, route rings,
// mission legs and flight constants. One place to tune the whole game.

export const WORLD = {
  seed: 11,
  parSeconds: 420,          // beat the dawn par for a score bonus
  fuelCapacity: 100,
  stallSpeed: 21,           // m/s, below this the wing stops flying
  maxSpeed: 68,
  gearHeight: 2.3,
  windFromDeg: 80,          // dawn breeze off the sea, from the east
  windSpeed: 4.2,
};

// Islands are smooth seeded humps: centre, radius, peak height, character.
export const ISLANDS = [
  { name: 'Sinar Island', x: 0,     y: -150,  r: 1500, peak: 195, rough: 0.6 },
  { name: 'Kala Island',  x: 5400,  y: 3900,  r: 1650, peak: 255, rough: 0.72 },
  { name: 'Bara Volcano', x: -4900, y: 5400,  r: 1350, peak: 330, rough: 0.9 },
  { name: 'Tala Island',  x: 900,   y: 10100, r: 1850, peak: 150, rough: 0.6 },
  { name: 'Reef Cay',     x: 2600,  y: 1500,  r: 620,  peak: 34,  rough: 0.35 },
  { name: 'Pandan Cay',   x: -2300, y: 2100,  r: 540,  peak: 42,  rough: 0.4 },
  { name: 'South Cay',    x: 1500,  y: -3100, r: 700,  peak: 48,  rough: 0.4 },
  { name: 'West Cay',     x: -3400, y: -900,  r: 580,  peak: 55,  rough: 0.45 },
  { name: 'East Reef',    x: 7200,  y: 900,   r: 760,  peak: 60,  rough: 0.45 },
  { name: 'North Cay',    x: -1600, y: 8600,  r: 820,  peak: 95,  rough: 0.6 },
  { name: 'Far Cay',      x: 6100,  y: 7600,  r: 900,  peak: 110, rough: 0.6 },
  { name: 'Home Reef',    x: -1250, y: -2400, r: 460,  peak: 20,  rough: 0.3 },
];

// Airfields: centre, runway heading (deg, 0 = north), length, field elevation.
export const AIRFIELDS = [
  { id: 'sinar', name: 'Sinar Bay', x: 0,    y: 0,    headingDeg: 0,   length: 900, width: 54, elevation: 16 },
  { id: 'kala',  name: 'Kala Bay',  x: 5050, y: 3550, headingDeg: 35,  length: 820, width: 52, elevation: 22 },
  { id: 'tala',  name: 'Tala Strip', x: 900, y: 9900, headingDeg: 350, length: 720, width: 42, elevation: 20 },
];

// Route rings the mail plane must thread, in flying order. `facingDeg` is the
// direction of travel through the ring.
export const RINGS = [
  { id: 'dawn',  name: 'Dawn Ring',    x: 350,  y: 2750, z: 300, radius: 62, facingDeg: 18 },
  { id: 'coral', name: 'Coral Ring',   x: 2950, y: 4350, z: 390, radius: 58, facingDeg: 62 },
  { id: 'return', name: 'Return Ring', x: 2350, y: 1750, z: 330, radius: 60, facingDeg: 222 },
  { id: 'home',  name: 'Home Ring',    x: 0,    y: -1850, z: 228, radius: 64, facingDeg: 0 },
];

// Towns clustered by the strips and along the home coast.
export const TOWNS = [
  { name: 'Sinar Town', x: 430,  y: -520, radius: 340, houses: 46 },
  { name: 'Kala Town',  x: 5480, y: 3250, radius: 320, houses: 40 },
  { name: 'Tala Town',  x: 1350, y: 9550, radius: 300, houses: 30 },
  { name: 'Fishing Village', x: -760, y: 620, radius: 230, houses: 22 },
];

export const LIGHTHOUSE = { x: 880, y: -1250 };
export const BOATS = [
  { x: 1150, y: -1900, headingDeg: 320 }, { x: -950, y: -1750, headingDeg: 40 },
  { x: 2100, y: 600, headingDeg: 285 },   { x: 4300, y: 2600, headingDeg: 130 },
  { x: -1700, y: 3300, headingDeg: 75 },  { x: 800, y: 6600, headingDeg: 190 },
];

// Mission legs, flown in order. kind: takeoff | ring | land.
export const MISSIONS = [
  { kind: 'takeoff', title: 'Take off from Sinar Bay', detail: 'Full throttle (W), rotate at 55 kt with ↑', field: 'sinar', points: 200 },
  { kind: 'ring', title: 'Thread the Dawn Ring', detail: 'Climb north over the bay, mind the stall', ring: 'dawn', points: 500 },
  { kind: 'ring', title: 'Thread the Coral Ring', detail: 'Turn east across the reef shallows', ring: 'coral', points: 500 },
  { kind: 'land', title: 'Deliver the mail at Kala Bay', detail: 'Land gently, roll to a stop to unload and refuel', field: 'kala', points: 800 },
  { kind: 'ring', title: 'Thread the Return Ring', detail: 'Take off again and head home south-west', ring: 'return', points: 500 },
  { kind: 'ring', title: 'Thread the Home Ring', detail: 'Line up over the bay for Sinar Bay', ring: 'home', points: 500 },
  { kind: 'land', title: 'Land home at Sinar Bay', detail: 'Flaps (F), gentle sink, stop on the strip', field: 'sinar', points: 800, final: true },
];

export const PALETTE = {
  ink: '#17222e',
  cream: '#f6ead2',
  mailRed: '#c8452c',
  mailTeal: '#177e7a',
  gold: '#ffb84d',
};
