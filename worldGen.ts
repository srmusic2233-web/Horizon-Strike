import {createSeededRandom} from './utils';
import {getConfig} from './constants';
import type {LootCrateDef, ObstacleBox, TreeProp, WeaponId} from './types';

export interface IslandData {
  obstacles: ObstacleBox[];
  trees: TreeProp[];
  crates: LootCrateDef[];
  roads: Array<{x: number; z: number; w: number; d: number; rotY?: number}>;
}

export interface TrainingTargetDef {
  id: string;
  x: number;
  baseX: number;
  y: number;
  z: number;
  armored: boolean;
  moving: boolean;
  range: number;
  speed: number;
  phase: number;
}

/** Deterministic smooth value noise helper for island terrain. */
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

/** River centerline Z offset as a function of X. */
export function getRiverCenterZ(x: number): number {
  return -4 + Math.sin(x * 0.045) * 5.2;
}

/** Whether (x, z) is directly on the Stone Bridge deck spanning the river. */
export function isOnBridge(x: number, z: number): boolean {
  return Math.abs(x) <= 5.2 && Math.abs(z - -4) <= 10.5;
}

/** Pure height function for the sunlit island terrain (shared by visuals, AI, player, and props). */
export function getTerrainHeight(x: number, z: number): number {
  const mapR = getConfig('mapRadius');
  const dist = Math.hypot(x, z);

  // Rolling coastal hills
  const n1 = smoothNoise(x * 0.032 + 12.4, z * 0.032 + 7.1) - 0.5;
  const n2 = smoothNoise(x * 0.075 + 3.2, z * 0.075 - 4.7) - 0.5;
  let h = n1 * 4.4 + n2 * 1.4;

  // Watch Ridge elevation in NE
  const ridgeDist = Math.hypot(x - 36, z + 32);
  if (ridgeDist < 28) {
    const t = 1 - ridgeDist / 28;
    h += t * t * 6.5;
  }

  // Timber Mill gentle plateau in NW
  const millDist = Math.hypot(x + 32, z + 26);
  if (millDist < 17) {
    const blend = Math.max(0, Math.min(1, (17 - millDist) / 7));
    h = h * (1 - blend) + 1.2 * blend;
  }

  // Pine Village flat center in South
  const villageDist = Math.hypot(x, z - 28);
  if (villageDist < 18) {
    const blend = Math.max(0, Math.min(1, (18 - villageDist) / 8));
    h = h * (1 - blend) + 0.6 * blend;
  }

  // Harbor Outpost flat deck in SE
  const harborDist = Math.hypot(x - 32, z - 28);
  if (harborDist < 16) {
    const blend = Math.max(0, Math.min(1, (16 - harborDist) / 7));
    h = h * (1 - blend) + 0.35 * blend;
  }

  // Sunken Quarry basin in SW
  const quarryDist = Math.hypot(x + 30, z - 28);
  if (quarryDist < 16) {
    const t = 1 - quarryDist / 16;
    h -= t * t * 1.8;
  }

  // River channel cutting east-west across the island
  const riverZ = getRiverCenterZ(x);
  const riverDist = Math.abs(z - riverZ);
  if (riverDist < 8.5) {
    const t = 1 - riverDist / 8.5;
    h -= t * t * 2.4;
  }

  // Outer coastal ridge drop toward ocean horizon
  if (dist > mapR - 4) {
    const edgeT = Math.min(1.5, (dist - (mapR - 4)) / 18);
    h -= edgeT * edgeT * 6.5;
  }

  // Flatten center player spawn clearing near (0, 14)
  const spawnDist = Math.hypot(x, z - 14);
  if (spawnDist < 8) {
    const blend = Math.max(0, Math.min(1, (8 - spawnDist) / 4));
    h = h * (1 - blend) + 0.55 * blend;
  }

  return h;
}

/** Ground height including the flat Stone Bridge deck across the river. */
export function getWalkableHeight(x: number, z: number): number {
  const terrainH = getTerrainHeight(x, z);
  if (isOnBridge(x, z)) {
    return Math.max(terrainH, 0.95);
  }
  return terrainH;
}

/** Flat Training Ground floor height. */
export function getTrainingHeight(_x: number, _z: number): number {
  return 0;
}

/** Generates deterministic procedural island structures, trees, roads, and loot crates. */
export function generateIslandData(): IslandData {
  const rng = createSeededRandom(20261225);
  const obstacles: ObstacleBox[] = [];
  const trees: TreeProp[] = [];
  const crates: LootCrateDef[] = [];

  const addBox = (
    id: string,
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    kind: ObstacleBox['kind'],
    color?: string,
    baseYOffset = 0,
  ) => {
    const y = getWalkableHeight(x, z) + baseYOffset;
    obstacles.push({id, x, z, y, w, h, d, kind, color});
  };

  // --- Stone Bridge side parapets ---
  obstacles.push(
    {id: 'br_w', x: -4.9, z: -4, y: 0.95, w: 0.6, h: 1.1, d: 20, kind: 'wall', color: '#8A8479'},
    {id: 'br_e', x: 4.9, z: -4, y: 0.95, w: 0.6, h: 1.1, d: 20, kind: 'wall', color: '#8A8479'},
  );

  // --- Pine Village (South Center) ---
  addBox('pv_house1', -9, 28, 7.5, 4.2, 6.2, 'building', '#D9CFC1');
  addBox('pv_house2', 9.5, 29, 7.0, 4.5, 7.5, 'building', '#C7B8A5');
  addBox('pv_house3', 0, 38, 10.0, 4.0, 5.5, 'building', '#B8C4CC');
  addBox('pv_wall1', -2.5, 22, 4.2, 1.35, 0.7, 'sandbag', '#A39171');
  addBox('pv_wall2', 4.5, 23, 3.8, 1.35, 0.7, 'sandbag', '#A39171');
  addBox('pv_crate1', -3.5, 31, 1.7, 1.4, 1.7, 'crate', '#7C5A3B');
  addBox('pv_crate2', 3.5, 32, 1.7, 1.4, 1.7, 'crate', '#556B2F');

  // --- Timber Mill (North-West) ---
  addBox('tm_barn1', -34, -28, 11, 5.2, 6.5, 'building', '#8B5A3C');
  addBox('tm_barn2', -24, -21, 7.2, 4.2, 5.5, 'building', '#6B4E37');
  addBox('tm_logs1', -32, -19, 5.2, 1.5, 2.0, 'crate', '#5E4028');
  addBox('tm_logs2', -22, -31, 4.5, 1.6, 2.1, 'crate', '#5E4028');
  addBox('tm_wall1', -39, -19, 4.0, 1.5, 0.8, 'wall', '#786E62');

  // --- Watch Ridge (North-East elevated overlook) ---
  addBox('wr_tower', 36, -32, 5.0, 9.5, 5.0, 'tower', '#5E6870');
  addBox('wr_shed', 26, -26, 6.5, 3.8, 5.5, 'building', '#8F8A7E');
  addBox('wr_sand1', 30, -35, 4.6, 1.3, 0.8, 'sandbag', '#A89470');
  addBox('wr_sand2', 39, -22, 4.5, 1.3, 0.8, 'sandbag', '#A89470');
  addBox('wr_rock1', 44, -29, 3.8, 3.0, 3.4, 'rock', '#7D7971');

  // --- Harbor Outpost (South-East) ---
  addBox('ho_cont1', 28, 25, 7.2, 3.1, 2.8, 'container', '#1D4ED8');
  addBox('ho_cont2', 36, 24, 2.8, 3.1, 7.2, 'container', '#B45309');
  addBox('ho_cont3', 31, 33, 7.4, 3.1, 2.8, 'container', '#0F766E');
  addBox('ho_cont4', 39, 31, 2.8, 3.1, 6.5, 'container', '#991B1B');
  addBox('ho_shed', 23, 31, 5.5, 3.6, 5.0, 'building', '#64748B');
  addBox('ho_crate1', 32, 28, 1.6, 1.4, 1.6, 'crate', '#52525B');

  // --- Sunken Quarry (South-West) ---
  addBox('sq_rock1', -32, 24, 4.4, 3.2, 3.8, 'rock', '#8A8175');
  addBox('sq_rock2', -25, 31, 3.6, 2.6, 3.2, 'rock', '#7B7266');
  addBox('sq_rock3', -37, 32, 4.8, 3.6, 4.2, 'rock', '#8F8578');
  addBox('sq_shed', -28, 20, 5.2, 3.4, 4.6, 'building', '#736D63');
  addBox('sq_wall1', -21, 26, 4.2, 1.4, 0.8, 'sandbag', '#A89674');

  // --- Mid-field Tactical Cover near roads & crossing ---
  addBox('mid_rock1', -14, 10, 3.2, 2.2, 2.8, 'rock', '#807C74');
  addBox('mid_rock2', 14, 10, 2.8, 2.0, 2.4, 'rock', '#78746D');
  addBox('mid_wall1', -11, -16, 4.6, 1.4, 0.8, 'sandbag', '#A39171');
  addBox('mid_wall2', 13, -15, 4.2, 1.4, 0.8, 'sandbag', '#A39171');
  addBox('mid_crate1', 0, 8, 2.0, 1.2, 1.1, 'sandbag', '#A39171');
  addBox('mid_cont1', 16, -24, 6.4, 2.8, 2.6, 'container', '#475569');
  addBox('mid_rock3', -10, -34, 4.2, 2.9, 3.5, 'rock', '#7C7870');
  addBox('mid_rock4', 12, -38, 3.6, 2.5, 3.4, 'rock', '#827E76');

  // --- Roads ---
  const roads = [
    {x: 0, z: -6, w: 6.4, d: 78}, // North-South spine over bridge
    {x: 0, z: 22, w: 64, d: 5.4}, // South cross-road
    {x: 0, z: -26, w: 62, d: 5.2}, // North cross-road
  ];

  // --- High-density Trees (64 scattered pines & oaks avoiding roads, river, and POIs) ---
  const pinePalette = ['#234E34', '#2D5A3D', '#356644', '#1E422C'];
  const oakPalette = ['#427337', '#4F7A42', '#5C8A3E', '#3A6630'];

  let attempts = 0;
  while (trees.length < 68 && attempts < 900) {
    attempts++;
    const angle = rng() * Math.PI * 2;
    const rad = 10 + Math.sqrt(rng()) * 56;
    const tx = Math.cos(angle) * rad;
    const tz = Math.sin(angle) * rad;

    // Keep off river, roads, and player spawn
    const rDist = Math.abs(tz - getRiverCenterZ(tx));
    if (rDist < 7.5) continue;
    if (Math.abs(tx) < 5.5 && tz > -45 && tz < 35) continue;
    if (Math.abs(tz - 22) < 4.5 && Math.abs(tx) < 34) continue;
    if (Math.abs(tz + 26) < 4.5 && Math.abs(tx) < 34) continue;
    if (Math.hypot(tx, tz - 14) < 7.5) continue;

    // Keep clear of obstacles
    let blocked = false;
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      if (Math.abs(tx - ob.x) < ob.w * 0.5 + 2.8 && Math.abs(tz - ob.z) < ob.d * 0.5 + 2.8) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    // Spacing from other trees
    for (let i = 0; i < trees.length; i++) {
      if (Math.hypot(tx - trees[i].x, tz - trees[i].z) < 5.2) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    const isPine = tz < 0 || rng() < 0.65;
    const palette = isPine ? pinePalette : oakPalette;
    trees.push({
      id: `tree_${trees.length}`,
      x: tx,
      z: tz,
      y: getTerrainHeight(tx, tz),
      scale: 0.78 + rng() * 0.55,
      rotY: rng() * Math.PI * 2,
      kind: isPine ? 'pine' : 'oak',
      tint: palette[Math.floor(rng() * palette.length)],
    });
  }

  // --- Loot Crates placed across all 6 POIs and midfield ---
  const weaponChoices: WeaponId[] = ['vx7', 'kestrel', 'breacher', 'viper', 'sidearm'];
  const lootSpots: Array<[number, number, LootCrateDef['kind'], WeaponId?]> = [
    [-2.2, 16, 'medkit'],
    [2.5, 16, 'armor'],
    [-2.5, 25, 'weapon', 'breacher'],
    [4.5, 25, 'armor'],
    [0, 33, 'weapon', 'viper'],
    [-27, -25, 'weapon', 'vx7'],
    [-31, -22, 'armor'],
    [-25, -29, 'medkit'],
    [30, -28, 'weapon', 'kestrel'],
    [34, -23, 'armor'],
    [36, -27, 'medkit'],
    [29, 28, 'weapon', 'viper'],
    [34, 29, 'medkit'],
    [26, 22, 'armor'],
    [-29, 27, 'weapon', 'breacher'],
    [-34, 25, 'medkit'],
    [-26, 23, 'armor'],
    [0, -4, 'ammo'],
    [-12, -12, 'weapon', 'kestrel'],
    [12, -12, 'medkit'],
    [10, 6, 'weapon', 'vx7'],
    [-10, 6, 'ammo'],
  ];

  lootSpots.forEach(([lx, lz, kind, wId], idx) => {
    crates.push({
      id: `crate_${idx}`,
      x: lx,
      z: lz,
      y: getWalkableHeight(lx, lz),
      kind,
      weaponId: wId ?? weaponChoices[idx % weaponChoices.length],
      opened: false,
    });
  });

  return {obstacles, trees, crates, roads};
}

/** Generate Training Ground range obstacles & targets. */
export function generateTrainingTargets(): TrainingTargetDef[] {
  return [
    {id: 't1', x: -8, baseX: -8, y: 0, z: -16, armored: false, moving: false, range: 0, speed: 0, phase: 0},
    {id: 't2', x: 0, baseX: 0, y: 0, z: -16, armored: false, moving: false, range: 0, speed: 0, phase: 0},
    {id: 't3', x: 8, baseX: 8, y: 0, z: -16, armored: true, moving: false, range: 0, speed: 0, phase: 0},
    {id: 't4', x: -10, baseX: -10, y: 0, z: -26, armored: false, moving: true, range: 5, speed: 1.6, phase: 0.2},
    {id: 't5', x: 0, baseX: 0, y: 0, z: -26, armored: true, moving: true, range: 6, speed: 2.1, phase: 1.5},
    {id: 't6', x: 10, baseX: 10, y: 0, z: -26, armored: false, moving: true, range: 5, speed: 1.9, phase: 2.8},
    {id: 't7', x: -6, baseX: -6, y: 0, z: -38, armored: true, moving: false, range: 0, speed: 0, phase: 0},
    {id: 't8', x: 6, baseX: 6, y: 0, z: -38, armored: true, moving: true, range: 7, speed: 2.4, phase: 0.9},
  ];
}

/** Push a circular entity horizontally out of all solid obstacle AABBs and map bounds. */
export function resolveHorizontalCollision(
  pos: {x: number; y: number; z: number},
  radius: number,
  obstacles: ObstacleBox[],
  mapRadius: number,
): void {
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    // Allow stepping/jumping over obstacles lower than feet
    if (pos.y > ob.y + ob.h - 0.15) continue;
    if (pos.y + 1.8 < ob.y) continue;

    const halfW = ob.w * 0.5;
    const halfD = ob.d * 0.5;
    const closestX = Math.max(ob.x - halfW, Math.min(pos.x, ob.x + halfW));
    const closestZ = Math.max(ob.z - halfD, Math.min(pos.z, ob.z + halfD));
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        pos.x += (dx / dist) * overlap;
        pos.z += (dz / dist) * overlap;
      } else {
        // Inside box center — push out along shortest axis
        const penX = halfW + radius - Math.abs(pos.x - ob.x);
        const penZ = halfD + radius - Math.abs(pos.z - ob.z);
        if (penX < penZ) {
          pos.x += pos.x >= ob.x ? penX : -penX;
        } else {
          pos.z += pos.z >= ob.z ? penZ : -penZ;
        }
      }
    }
  }

  // Soft outer island rim boundary
  const dist = Math.hypot(pos.x, pos.z);
  const limit = mapRadius - 2.2;
  if (dist > limit) {
    const s = limit / dist;
    pos.x *= s;
    pos.z *= s;
  }
}

/** Slab ray-AABB intersection returning distance t >= 0 or -1 if no hit. */
export function rayHitObstacleDist(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  obstacles: ObstacleBox[],
): number {
  let closest = maxDist;
  let hit = false;

  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    const minX = ob.x - ob.w * 0.5;
    const maxX = ob.x + ob.w * 0.5;
    const minY = ob.y;
    const maxY = ob.y + ob.h;
    const minZ = ob.z - ob.d * 0.5;
    const maxZ = ob.z + ob.d * 0.5;

    let tmin = 0;
    let tmax = closest;

    if (Math.abs(dx) < 1e-6) {
      if (ox < minX || ox > maxX) continue;
    } else {
      const inv = 1 / dx;
      let t1 = (minX - ox) * inv;
      let t2 = (maxX - ox) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dy) < 1e-6) {
      if (oy < minY || oy > maxY) continue;
    } else {
      const inv = 1 / dy;
      let t1 = (minY - oy) * inv;
      let t2 = (maxY - oy) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dz) < 1e-6) {
      if (oz < minZ || oz > maxZ) continue;
    } else {
      const inv = 1 / dz;
      let t1 = (minZ - oz) * inv;
      let t2 = (maxZ - oz) * inv;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (tmin >= 0 && tmin < closest) {
      closest = tmin;
      hit = true;
    }
  }

  return hit ? closest : -1;
}

/** Ray-sphere hit test returning t >= 0 or -1. */
export function raySphereDist(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  r: number,
): number {
  const ocx = ox - cx;
  const ocy = oy - cy;
  const ocz = oz - cz;
  const b = ocx * dx + ocy * dy + ocz * dz;
  const c = ocx * ocx + ocy * ocy + ocz * ocz - r * r;
  const disc = b * b - c;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : -1;
}
