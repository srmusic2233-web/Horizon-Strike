import {MusicTrack} from './utils/helper';
import type {
  BundleDef,
  BundleId,
  ModeDef,
  PlayerProgress,
  PoiDef,
  WeaponDef,
  WeaponId,
  WeaponSkinDef,
  WeaponSkinId,
} from './types';

/** Centralized visual theme palette for Horizon Drop. */
export const THEME = {
  sky: '#7CC6E8',
  haze: '#C8E6F5',
  sun: '#FFF4DC',
  grass: '#4F7A42',
  grassDark: '#3A5F31',
  sand: '#C9B38C',
  slate: '#2A343D',
  slateLight: '#475569',
  pine: '#2D5A3D',
  road: '#333A42',
  water: '#2E86AB',
  ring: '#14B8A6',
  amber: '#F59E0B',
  danger: '#EF4444',
  uiBg: 'rgba(15, 23, 42, 0.88)',
  uiBorder: 'rgba(148, 163, 184, 0.35)',
  fontFamily: "'Chakra Petch', 'Barlow Condensed', sans-serif",
};

/** Game configuration schema. */
export const CONFIG = {
  // --- Game ---
  title: {
    value: 'Horizon Drop',
    type: 'string',
    label: 'Game Title',
    group: 'Game',
  },
  baseCanvasWidth: {
    value: 1280,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'Game',
  },
  baseCanvasHeight: {
    value: 720,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'Game',
  },

  // --- Camera ---
  fov: {
    value: 62,
    type: 'number',
    label: 'Field of View',
    group: 'Camera',
    min: 45,
    max: 90,
    step: 5,
  },
  cameraX: {
    value: 0.7,
    type: 'number',
    label: 'Camera Offset X',
    group: 'Camera',
  },
  cameraY: {
    value: 2.35,
    type: 'number',
    label: 'Camera Height',
    group: 'Camera',
  },
  cameraZ: {
    value: 4.8,
    type: 'number',
    label: 'Camera Distance',
    group: 'Camera',
  },

  // --- Visuals ---
  backgroundColor: {
    value: '#9DD4EC',
    type: 'color',
    label: 'Sky Color',
    group: 'Visuals',
  },
  primaryColor: {
    value: '#14B8A6',
    type: 'color',
    label: 'Primary Accent Color',
    group: 'Visuals',
  },
  fontFamily: {
    value: "'Chakra Petch', sans-serif",
    type: 'string',
    label: 'Font Family',
    group: 'Visuals',
  },
  ambientColor: {
    value: '#D9EEF8',
    type: 'color',
    label: 'Ambient Light Color',
    group: 'Visuals',
  },
  ambientIntensity: {
    value: 1.5,
    type: 'number',
    label: 'Ambient Intensity',
    group: 'Visuals',
    min: 0.5,
    max: 4,
    step: 0.1,
  },
  sunColor: {
    value: '#FFF4DC',
    type: 'color',
    label: 'Sun Color',
    group: 'Visuals',
  },
  sunIntensity: {
    value: 3.4,
    type: 'number',
    label: 'Sun Intensity',
    group: 'Visuals',
    min: 1,
    max: 8,
    step: 0.1,
  },
  hemiSkyColor: {
    value: '#8FD0F0',
    type: 'color',
    label: 'Hemisphere Sky Color',
    group: 'Visuals',
  },
  hemiGroundColor: {
    value: '#6E664C',
    type: 'color',
    label: 'Hemisphere Ground Color',
    group: 'Visuals',
  },
  hemiIntensity: {
    value: 1.2,
    type: 'number',
    label: 'Hemisphere Intensity',
    group: 'Visuals',
    min: 0.2,
    max: 3,
    step: 0.1,
  },

  // --- Physics & Movement ---
  gravity: {
    value: -22,
    type: 'number',
    label: 'Gravity',
    group: 'Physics',
    min: -35,
    max: -8,
    step: 1,
  },
  playerSpeed: {
    value: 7.2,
    type: 'number',
    label: 'Player Move Speed',
    group: 'Physics',
    min: 4,
    max: 12,
    step: 0.2,
  },
  sprintMultiplier: {
    value: 1.48,
    type: 'number',
    label: 'Sprint Multiplier',
    group: 'Physics',
    min: 1.1,
    max: 2.0,
    step: 0.05,
  },
  crouchMultiplier: {
    value: 0.55,
    type: 'number',
    label: 'Crouch Multiplier',
    group: 'Physics',
    min: 0.3,
    max: 0.9,
    step: 0.05,
  },
  jumpForce: {
    value: 9.2,
    type: 'number',
    label: 'Jump Force',
    group: 'Physics',
    min: 5,
    max: 14,
    step: 0.2,
  },

  // --- Rules ---
  maxHealth: {
    value: 100,
    type: 'number',
    label: 'Player Max Health',
    group: 'Rules',
    min: 50,
    max: 250,
    step: 10,
  },
  maxArmor: {
    value: 100,
    type: 'number',
    label: 'Player Max Armor',
    group: 'Rules',
    min: 0,
    max: 150,
    step: 10,
  },
  mapRadius: {
    value: 74,
    type: 'number',
    label: 'Island Radius',
    group: 'Rules',
    min: 50,
    max: 120,
    step: 2,
  },
  ringInitialRadius: {
    value: 68,
    type: 'number',
    label: 'Initial Ring Radius',
    group: 'Rules',
    min: 40,
    max: 110,
    step: 2,
  },
  ringPhaseDuration: {
    value: 28,
    type: 'number',
    label: 'Ring Phase Duration (s)',
    group: 'Rules',
    min: 15,
    max: 60,
    step: 1,
  },
  enableHeadshots: {
    value: true,
    type: 'boolean',
    label: 'Enable Headshots',
    group: 'Rules',
  },
  botDifficultyScale: {
    value: 1.0,
    type: 'number',
    label: 'Bot Accuracy Scale',
    group: 'Rules',
    min: 0.4,
    max: 1.8,
    step: 0.1,
  },

  // --- Controls ---
  touchDeadZone: {
    value: 0.14,
    type: 'number',
    label: 'Touch Dead Zone',
    group: 'CONTROLS',
    min: 0.05,
    max: 0.3,
    step: 0.01,
  },
  touchSteerExpo: {
    value: 1.5,
    type: 'number',
    label: 'Touch Response Curve',
    group: 'CONTROLS',
    min: 1.0,
    max: 2.2,
    step: 0.1,
  },
  steerRate: {
    value: 12,
    type: 'number',
    label: 'Input Smooth Rate',
    group: 'CONTROLS',
  },
  steerReturnRate: {
    value: 18,
    type: 'number',
    label: 'Input Return Rate',
    group: 'CONTROLS',
  },
  stickRadiusPx: {
    value: 56,
    type: 'number',
    label: 'Stick Radius PX',
    group: 'CONTROLS',
  },
  autoAccelerateOnTouch: {
    value: false,
    type: 'boolean',
    label: 'Auto Move on Touch',
    group: 'CONTROLS',
  },
  aimAssistDegrees: {
    value: 10,
    type: 'number',
    label: 'Touch Aim Assist Cone',
    group: 'CONTROLS',
    min: 0,
    max: 20,
    step: 1,
  },

  // --- System ---
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'System',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'System',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'System',
  },

  // --- Audio ---
  defaultMusicVolume: {
    value: 0.16,
    type: 'number',
    label: 'Default Music Volume',
    group: 'Audio',
    min: 0,
    max: 1,
    step: 0.05,
  },
  defaultSfxVolume: {
    value: 0.65,
    type: 'number',
    label: 'Default SFX Volume',
    group: 'Audio',
    min: 0,
    max: 1,
    step: 0.05,
  },
  backgroundMusicUrl: {
    value:
      'https://storage.googleapis.com/assets-gen-playground/musiclibrary/stadium_rush.mp3',
    type: 'string',
    label: 'Background Music URL',
    group: 'Audio',
  },
};

// Merge customized config values if present (injected by Playground)
const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

/** Type helper for reading values in game code. */
export type ConfigKey = keyof typeof CONFIG;

/**
 * Gets a configuration value by key.
 */
export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

export const PRESETS = {};

/** Available game modes. */
export const GAME_MODES: readonly ModeDef[] = [
  {
    id: 'solo',
    name: 'Battle Royale Solo',
    shortLabel: 'SOLO',
    allies: 0,
    enemies: 11,
    teams: 12,
    description: 'You vs 11 rival fighters across the island.',
  },
  {
    id: 'duo',
    name: 'Duo Mode',
    shortLabel: 'DUO',
    allies: 1,
    enemies: 10,
    teams: 6,
    description: 'Team up with 1 AI partner against 5 rival duos.',
  },
  {
    id: 'squad',
    name: 'Squad Mode',
    shortLabel: 'SQUAD',
    allies: 3,
    enemies: 12,
    teams: 4,
    description: 'Lead 3 AI squadmates against 3 rival squads.',
  },
  {
    id: 'training',
    name: 'Training Ground',
    shortLabel: 'TRAINING',
    allies: 0,
    enemies: 0,
    teams: 1,
    description: 'Open range with moving targets & unlimited ammo.',
  },
];

/** Complete 6-class weapon catalog (original clean-room designs). */
export const WEAPONS: Record<WeaponId, WeaponDef> = {
  vx7: {
    id: 'vx7',
    name: 'VX-7 Carbine',
    category: 'ar',
    categoryLabel: 'Assault Rifle',
    damage: 24,
    headshotMult: 2.0,
    fireRate: 7.5,
    magSize: 30,
    reloadTime: 1.5,
    range: 72,
    spread: 0.018,
    recoil: 0.012,
    pellets: 1,
    isAuto: true,
    isMelee: false,
    zoomFov: 44,
    description: 'Balanced mid-range rifle with crisp control and rapid bursts.',
  },
  kestrel: {
    id: 'kestrel',
    name: 'Kestrel Bolt',
    category: 'sniper',
    categoryLabel: 'Sniper Rifle',
    damage: 88,
    headshotMult: 2.3,
    fireRate: 0.9,
    magSize: 5,
    reloadTime: 2.1,
    range: 135,
    spread: 0.002,
    recoil: 0.04,
    pellets: 1,
    isAuto: false,
    isMelee: false,
    zoomFov: 26,
    description: 'High-velocity bolt rifle built for ridge sightlines and headshots.',
  },
  breacher: {
    id: 'breacher',
    name: 'Breacher-12',
    category: 'shotgun',
    categoryLabel: 'Shotgun',
    damage: 16,
    headshotMult: 1.65,
    fireRate: 1.45,
    magSize: 6,
    reloadTime: 1.8,
    range: 24,
    spread: 0.095,
    recoil: 0.036,
    pellets: 6,
    isAuto: false,
    isMelee: false,
    zoomFov: 52,
    description: 'Close-quarters spread cannon that clears rooms in one blast.',
  },
  viper: {
    id: 'viper',
    name: 'Viper-9 Pulse',
    category: 'smg',
    categoryLabel: 'SMG',
    damage: 16,
    headshotMult: 1.8,
    fireRate: 12.2,
    magSize: 36,
    reloadTime: 1.35,
    range: 46,
    spread: 0.032,
    recoil: 0.009,
    pellets: 1,
    isAuto: true,
    isMelee: false,
    zoomFov: 48,
    description: 'Blistering close-range SMG ideal for agile flanking rushes.',
  },
  sidearm: {
    id: 'sidearm',
    name: 'Sidearm-45',
    category: 'pistol',
    categoryLabel: 'Pistol',
    damage: 22,
    headshotMult: 2.0,
    fireRate: 4.5,
    magSize: 12,
    reloadTime: 1.0,
    range: 38,
    spread: 0.022,
    recoil: 0.015,
    pellets: 1,
    isAuto: false,
    isMelee: false,
    zoomFov: 50,
    description: 'Reliable lightweight pistol with snappy reload speed.',
  },
  blade: {
    id: 'blade',
    name: 'Tactical Blade',
    category: 'melee',
    categoryLabel: 'Melee',
    damage: 65,
    headshotMult: 1.4,
    fireRate: 2.2,
    magSize: 1,
    reloadTime: 0.1,
    range: 3.8,
    spread: 0,
    recoil: 0,
    pellets: 1,
    isAuto: false,
    isMelee: true,
    zoomFov: 58,
    description: 'Silent forged carbon blade for fast close takedowns.',
  },
};

export const WEAPON_LIST: readonly WeaponDef[] = [
  WEAPONS.vx7,
  WEAPONS.kestrel,
  WEAPONS.breacher,
  WEAPONS.viper,
  WEAPONS.sidearm,
  WEAPONS.blade,
];

/** Cosmetic weapon finishes unlocked with earned Field Credits. */
export const WEAPON_SKINS: Record<WeaponSkinId, WeaponSkinDef> = {
  standard: {
    id: 'standard',
    name: 'Standard Slate',
    cost: 0,
    primary: '#2A343D',
    secondary: '#4B5563',
    accent: '#94A3B8',
    metalness: 0.55,
    roughness: 0.45,
  },
  arctic: {
    id: 'arctic',
    name: 'Arctic Frost',
    cost: 250,
    primary: '#E2E8F0',
    secondary: '#64748B',
    accent: '#38BDF8',
    metalness: 0.4,
    roughness: 0.35,
    emissive: '#0EA5E9',
  },
  ember: {
    id: 'ember',
    name: 'Ember Pulse',
    cost: 450,
    primary: '#1E293B',
    secondary: '#991B1B',
    accent: '#F97316',
    metalness: 0.65,
    roughness: 0.3,
    emissive: '#EA580C',
  },
  sovereign: {
    id: 'sovereign',
    name: 'Sovereign Gold',
    cost: 750,
    primary: '#171717',
    secondary: '#B45309',
    accent: '#FACC15',
    metalness: 0.85,
    roughness: 0.22,
    emissive: '#EAB308',
  },
};

export const WEAPON_SKIN_LIST: readonly WeaponSkinDef[] = [
  WEAPON_SKINS.standard,
  WEAPON_SKINS.arctic,
  WEAPON_SKINS.ember,
  WEAPON_SKINS.sovereign,
];

/** 8 Complete character outfit bundles across 4 rarity tiers. */
export const BUNDLES: Record<BundleId, BundleDef> = {
  ranger: {
    id: 'ranger',
    name: 'Trail Ranger',
    rarity: 'rare',
    cost: 0,
    skinColor: '#F1C6A3',
    jacketColor: '#3B6E4C',
    pantsColor: '#2B3540',
    bootsColor: '#1E293B',
    helmetColor: '#4A5D4E',
    maskColor: '#1F2937',
    accentColor: '#14B8A6',
    backpackColor: '#4B5563',
    hasVisor: false,
    hasHood: false,
    hasCap: true,
    hasWings: false,
    description: 'Standard island recon rig tuned for forest and ridge mobility.',
  },
  glacier: {
    id: 'glacier',
    name: 'Glacier Scout',
    rarity: 'rare',
    cost: 300,
    skinColor: '#F3D2BA',
    jacketColor: '#CBD5E1',
    pantsColor: '#334155',
    bootsColor: '#0F172A',
    helmetColor: '#E2E8F0',
    maskColor: '#0EA5E9',
    accentColor: '#38BDF8',
    backpackColor: '#64748B',
    hasVisor: true,
    hasHood: false,
    hasCap: false,
    hasWings: false,
    description: 'Alpine thermal jacket with polarized cyan visor.',
  },
  viper_coat: {
    id: 'viper_coat',
    name: 'Teal Operative',
    rarity: 'epic',
    cost: 550,
    skinColor: '#C68B59',
    jacketColor: '#0F766E',
    pantsColor: '#1E293B',
    bootsColor: '#111827',
    helmetColor: '#134E4A',
    maskColor: '#2DD4BF',
    accentColor: '#5EEAD4',
    backpackColor: '#0F172A',
    hasVisor: true,
    hasHood: true,
    hasCap: false,
    hasWings: false,
    description: 'Hooded stealth jacket lined with reflective teal trim.',
  },
  ember_knight: {
    id: 'ember_knight',
    name: 'Ember Striker',
    rarity: 'epic',
    cost: 650,
    skinColor: '#E0AC82',
    jacketColor: '#7C2D12',
    pantsColor: '#1C1917',
    bootsColor: '#0C0A09',
    helmetColor: '#431407',
    maskColor: '#F97316',
    accentColor: '#FB923C',
    backpackColor: '#292524',
    hasVisor: true,
    hasHood: false,
    hasCap: false,
    hasWings: false,
    description: 'Reinforced scorch plates built for close-quarters breaches.',
  },
  solaris: {
    id: 'solaris',
    name: 'Solaris Sovereign',
    rarity: 'legendary',
    cost: 1100,
    skinColor: '#D6A47E',
    jacketColor: '#1E1B4B',
    pantsColor: '#0F172A',
    bootsColor: '#78350F',
    helmetColor: '#FACC15',
    maskColor: '#FEF08A',
    accentColor: '#F59E0B',
    backpackColor: '#92400E',
    hasVisor: true,
    hasHood: false,
    hasCap: false,
    hasWings: true,
    description: 'Gilded tactical exosuit featuring luminous fin pack.',
  },
  cobalt_ghost: {
    id: 'cobalt_ghost',
    name: 'Cobalt Phantom',
    rarity: 'legendary',
    cost: 1200,
    skinColor: '#F4D6C1',
    jacketColor: '#1D4ED8',
    pantsColor: '#0F172A',
    bootsColor: '#1E3A8A',
    helmetColor: '#020617',
    maskColor: '#38BDF8',
    accentColor: '#60A5FA',
    backpackColor: '#1E293B',
    hasVisor: true,
    hasHood: true,
    hasCap: false,
    hasWings: true,
    description: 'Aero-shrouded legend crafted for rapid ridge drops.',
  },
  horizon_ace: {
    id: 'horizon_ace',
    name: 'Horizon Pilot',
    rarity: 'event',
    cost: 900,
    skinColor: '#A96E47',
    jacketColor: '#B45309',
    pantsColor: '#292524',
    bootsColor: '#1C1917',
    helmetColor: '#F8FAFC',
    maskColor: '#0EA5E9',
    accentColor: '#FBBF24',
    backpackColor: '#44403C',
    hasVisor: true,
    hasHood: false,
    hasCap: false,
    hasWings: false,
    description: 'Special Event drop-wing flight suit with amber plating.',
  },
  festival_striker: {
    id: 'festival_striker',
    name: 'Dawnbreaker',
    rarity: 'event',
    cost: 950,
    skinColor: '#E5B893',
    jacketColor: '#BE123C',
    pantsColor: '#1E1B4B',
    bootsColor: '#0F172A',
    helmetColor: '#FDE047',
    maskColor: '#FB7185',
    accentColor: '#F43F5E',
    backpackColor: '#312E81',
    hasVisor: false,
    hasHood: true,
    hasCap: false,
    hasWings: true,
    description: 'Special Event ceremonial coat glowing with sunrise accents.',
  },
};

export const BUNDLE_LIST: readonly BundleDef[] = [
  BUNDLES.ranger,
  BUNDLES.glacier,
  BUNDLES.viper_coat,
  BUNDLES.ember_knight,
  BUNDLES.solaris,
  BUNDLES.cobalt_ghost,
  BUNDLES.horizon_ace,
  BUNDLES.festival_striker,
];

export const RARITY_COLORS: Record<
  string,
  {bg: string; border: string; text: string; label: string}
> = {
  rare: {
    bg: 'bg-sky-900/60',
    border: 'border-sky-400/60',
    text: 'text-sky-300',
    label: 'RARE',
  },
  epic: {
    bg: 'bg-violet-900/60',
    border: 'border-violet-400/60',
    text: 'text-violet-300',
    label: 'EPIC',
  },
  legendary: {
    bg: 'bg-amber-900/60',
    border: 'border-amber-400/70',
    text: 'text-amber-300',
    label: 'LEGENDARY',
  },
  event: {
    bg: 'bg-rose-900/60',
    border: 'border-rose-400/70',
    text: 'text-rose-300',
    label: 'EVENT',
  },
};

/** 6 Named Points of Interest across the coastal island. */
export const MAP_POIS: readonly PoiDef[] = [
  {id: 'timber_mill', name: 'Timber Mill', x: -32, z: -26, radius: 14},
  {id: 'stone_bridge', name: 'Stone Bridge', x: 0, z: -4, radius: 11},
  {id: 'watch_ridge', name: 'Watch Ridge', x: 34, z: -30, radius: 14},
  {id: 'harbor_outpost', name: 'Harbor Outpost', x: 32, z: 28, radius: 14},
  {id: 'sunken_quarry', name: 'Sunken Quarry', x: -30, z: 28, radius: 14},
  {id: 'pine_village', name: 'Pine Village', x: 0, z: 28, radius: 15},
];

/** Default initial player progression (earned free-to-play Field Credits only). */
export function createInitialProgress(): PlayerProgress {
  const defaultSkins: Record<WeaponId, WeaponSkinId[]> = {
    vx7: ['standard'],
    kestrel: ['standard'],
    breacher: ['standard'],
    viper: ['standard'],
    sidearm: ['standard'],
    blade: ['standard'],
  };
  const equippedSkins: Record<WeaponId, WeaponSkinId> = {
    vx7: 'standard',
    kestrel: 'standard',
    breacher: 'standard',
    viper: 'standard',
    sidearm: 'standard',
    blade: 'standard',
  };
  const weaponLevels: Record<WeaponId, number> = {
    vx7: 1,
    kestrel: 1,
    breacher: 1,
    viper: 1,
    sidearm: 1,
    blade: 1,
  };
  return {
    credits: 600,
    xp: 0,
    matches: 0,
    wins: 0,
    kills: 0,
    headshots: 0,
    bestScore: 0,
    dailyClaimed: false,
    selectedMode: 'solo',
    selectedBundle: 'ranger',
    ownedBundles: ['ranger'],
    equippedWeapon: 'vx7',
    loadout: ['vx7', 'breacher', 'kestrel', 'blade'],
    ownedSkins: defaultSkins,
    equippedSkins,
    weaponLevels,
    sensitivity: 1.0,
    graphics: 'high',
  };
}

/** Upgrade cost for a given weapon level (1 -> 2, 2 -> 3). */
export function getWeaponUpgradeCost(level: number): number {
  return level === 1 ? 250 : level === 2 ? 500 : 0;
}

/** Damage bonus multiplier for weapon upgrade level. */
export function getWeaponLevelMultiplier(level: number): number {
  return level >= 3 ? 1.24 : level === 2 ? 1.12 : 1.0;
}

/** Background music tracks available for the game to use. */
export const AVAILABLE_MUSIC_TRACKS: readonly MusicTrack[] = [
  {
    name: 'stadium_rush',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/stadium_rush.mp3',
    description: 'High-energy anthem for tactical battles.',
  },
  {
    name: 'titan_clash',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/titan_clash.mp3',
    description: 'Epic battle music with drums and brass.',
  },
  {
    name: 'grid_runner',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/grid_runner.mp3',
    description: 'Fast-paced action track.',
  },
  {
    name: 'heroes_journey',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/heroes_journey.mp3',
    description: 'Uplifting adventure music.',
  },
];

export const BOT_CALLSIGNS: readonly string[] = [
  'Falcon-7',
  'RidgeRunner',
  'KestrelOps',
  'PineWolf',
  'HarborJax',
  'StoneViper',
  'NorthWind',
  'QuarryHex',
  'TimberAce',
  'CanyonRex',
  'DawnScout',
  'AeroKite',
  'FrostLine',
  'IronVale',
  'DriftNova',
  'EchoWard',
];

export const ALLY_CALLSIGNS: readonly string[] = [
  'Atlas-2',
  'Sierra-3',
  'Bravo-4',
];

export const BUNDLE_IDS_FOR_BOTS: readonly BundleId[] = [
  'ranger',
  'glacier',
  'viper_coat',
  'ember_knight',
  'solaris',
  'cobalt_ghost',
  'horizon_ace',
  'festival_striker',
];
