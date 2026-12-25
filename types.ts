// tslint:disable
/* eslint-disable */

/** 3D Vector. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 3D Position as a tuple. */
export type Position3D = [number, number, number];

/** Represents an object in the 3D scene. */
export interface Entity3D {
  id: string | number;
  type?: string;
  position: Vec3 | Position3D;
  rotation?: Vec3 | Position3D;
  scale?: Vec3 | Position3D;
  velocity?: Vec3;
  active?: boolean;
  [key: string]: any;
}

/** Represents a particle in a particle system. */
export interface Particle {
  id: string | number;
  position: Vec3 | Position3D;
  velocity?: Vec3 | Position3D;
  life: number;
  maxLife: number;
  color?: string;
  size?: number;
  [key: string]: any;
}

export type GameModeId = 'solo' | 'duo' | 'squad' | 'training';

export type WeaponClassId = 'ar' | 'sniper' | 'shotgun' | 'smg' | 'pistol' | 'melee';

export type WeaponId =
  | 'vx7'
  | 'kestrel'
  | 'breacher'
  | 'viper'
  | 'sidearm'
  | 'blade';

export type WeaponSkinId = 'standard' | 'arctic' | 'ember' | 'sovereign';

export type RarityTier = 'rare' | 'epic' | 'legendary' | 'event';

export type BundleId =
  | 'ranger'
  | 'glacier'
  | 'viper_coat'
  | 'ember_knight'
  | 'solaris'
  | 'cobalt_ghost'
  | 'horizon_ace'
  | 'festival_striker';

export type LobbyTab = 'play' | 'guns' | 'bundles' | 'store' | 'profile' | 'settings';

export type GraphicsQuality = 'balanced' | 'high';

export interface WeaponSkinDef {
  id: WeaponSkinId;
  name: string;
  cost: number;
  primary: string;
  secondary: string;
  accent: string;
  metalness: number;
  roughness: number;
  emissive?: string;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: WeaponClassId;
  categoryLabel: string;
  damage: number;
  headshotMult: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number; // seconds
  range: number;
  spread: number;
  recoil: number;
  pellets: number;
  isAuto: boolean;
  isMelee: boolean;
  zoomFov: number;
  description: string;
}

export interface BundleDef {
  id: BundleId;
  name: string;
  rarity: RarityTier;
  cost: number;
  skinColor: string;
  jacketColor: string;
  pantsColor: string;
  bootsColor: string;
  helmetColor: string;
  maskColor: string;
  accentColor: string;
  backpackColor: string;
  hasVisor: boolean;
  hasHood: boolean;
  hasCap: boolean;
  hasWings: boolean;
  description: string;
}

export interface ModeDef {
  id: GameModeId;
  name: string;
  shortLabel: string;
  allies: number;
  enemies: number;
  teams: number;
  description: string;
}

export interface PoiDef {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  headshot: boolean;
  isPlayer: boolean;
  at: number;
}

export interface DamageNumberEntry {
  id: number;
  value: number;
  headshot: boolean;
  screenX: number;
  screenY: number;
  at: number;
}

export interface RadarDot {
  x: number;
  z: number;
  kind: 'ally' | 'enemy' | 'loot' | 'target';
  active?: boolean;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  aliveCount: number;
  totalCount: number;
  alliesAlive: number;
  kills: number;
  headshots: number;
  damageDealt: number;
  weaponId: WeaponId;
  ammo: number;
  magSize: number;
  reloading: boolean;
  reloadProgress: number;
  crouching: boolean;
  sprinting: boolean;
  ads: boolean;
  ringPhase: number;
  ringTimer: number;
  ringRadius: number;
  ringCenterX: number;
  ringCenterZ: number;
  inZone: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  hitMarker: 'none' | 'body' | 'headshot' | 'kill';
  hitFlash: number;
  damageDirAngle: number;
  damageFlash: number;
  nearLootLabel: string;
  medkits: number;
  radarDots: RadarDot[];
  killFeed: KillFeedEntry[];
  trainingHits: number;
  trainingHeadshots: number;
}

export interface MatchSummary {
  won: boolean;
  mode: GameModeId;
  placement: number;
  totalTeams: number;
  kills: number;
  headshots: number;
  damageDealt: number;
  creditsEarned: number;
  xpEarned: number;
  survivalTime: number;
}

export interface PlayerProgress {
  credits: number;
  xp: number;
  matches: number;
  wins: number;
  kills: number;
  headshots: number;
  bestScore: number;
  dailyClaimed: boolean;
  selectedMode: GameModeId;
  selectedBundle: BundleId;
  ownedBundles: BundleId[];
  equippedWeapon: WeaponId;
  loadout: WeaponId[];
  ownedSkins: Record<WeaponId, WeaponSkinId[]>;
  equippedSkins: Record<WeaponId, WeaponSkinId>;
  weaponLevels: Record<WeaponId, number>;
  sensitivity: number;
  graphics: GraphicsQuality;
}

export interface ObstacleBox {
  id: string;
  x: number;
  z: number;
  y: number; // base Y
  w: number;
  h: number;
  d: number;
  rotY?: number;
  kind: 'building' | 'wall' | 'container' | 'crate' | 'rock' | 'tower' | 'pillar' | 'sandbag';
  color?: string;
}

export interface TreeProp {
  id: string;
  x: number;
  z: number;
  y: number;
  scale: number;
  rotY: number;
  kind: 'pine' | 'oak';
  tint: string;
}

export interface LootCrateDef {
  id: string;
  x: number;
  y: number;
  z: number;
  kind: 'weapon' | 'medkit' | 'armor' | 'ammo';
  weaponId?: WeaponId;
  opened: boolean;
}
