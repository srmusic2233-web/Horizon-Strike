import {Html} from '@react-three/drei';
import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {Bloom, EffectComposer} from '@react-three/postprocessing';
import type {MutableRefObject} from 'react';
import React, {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import {
  IslandWorld,
  LobbyOverlook,
  PulseRingWall,
  TrainingGroundWorld,
} from './components/IslandWorld';
import {TacticalFighter} from './components/TacticalFighter';
import {
  ALLY_CALLSIGNS,
  BOT_CALLSIGNS,
  BUNDLE_IDS_FOR_BOTS,
  BUNDLES,
  GAME_MODES,
  getConfig,
  getWeaponLevelMultiplier,
  THEME,
  WEAPONS,
} from './constants';
import {type InputSnapshot, useInput} from './input';
import {approach, shapeStick, type TouchState} from './TouchControls';
import type {
  BundleId,
  GameModeId,
  HudSnapshot,
  KillFeedEntry,
  MatchSummary,
  ObstacleBox,
  PlayerProgress,
  RadarDot,
  WeaponId,
} from './types';
import {gameAudio, usePageVisibility} from './utils';
import {type GameState} from './utils/helper';
import {
  generateIslandData,
  generateTrainingTargets,
  getTrainingHeight,
  getWalkableHeight,
  rayHitObstacleDist,
  raySphereDist,
  resolveHorizontalCollision,
  type TrainingTargetDef,
} from './worldGen';

declare interface PlaygroundWindow extends Window {
  __PLAYGROUND_RENDER_ON_CAPTURE__?: boolean;
  __PLAYGROUND_WRAP_WEBGL_RENDERER__?: unknown;
}

// Pre-allocated GC-safe temporaries
const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _fwdVec = new THREE.Vector3();
const _sunFocus = new THREE.Vector3();
const _sunForward = new THREE.Vector3();
const _dummyMatrix = new THREE.Matrix4();
const _dummyPos = new THREE.Vector3();
const _dummyScale = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _upAxis = new THREE.Vector3(0, 1, 0);

const MAX_TRACERS = 48;
const MAX_SPARKS = 64;

interface TracerItem {
  active: boolean;
  sx: number;
  sy: number;
  sz: number;
  ex: number;
  ey: number;
  ez: number;
  life: number;
  maxLife: number;
  color: string;
}

interface SparkItem {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  color: string;
}

interface BotState {
  id: string;
  name: string;
  teamId: number; // 0 = player team, 1+ = enemy teams
  isAlly: boolean;
  role: 'scout' | 'rifleman' | 'marksman';
  bundleId: BundleId;
  weaponId: WeaponId;
  x: number;
  y: number;
  z: number;
  vy: number;
  rotY: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  fireCooldown: number;
  strafeTimer: number;
  strafeDir: number;
  patrolX: number;
  patrolZ: number;
  muzzleTimer: number;
  animState: 'idle' | 'walk' | 'run' | 'crouch';
  hitFlash: number;
}

interface TargetState extends TrainingTargetDef {
  hp: number;
  maxHp: number;
  respawnTimer: number;
  hitFlash: number;
}

export interface GameProps {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  exitChat: (payload: Record<string, unknown>) => Promise<void>;
  gameStateRef: MutableRefObject<GameState>;
  externalInputRef?: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  progress: PlayerProgress;
  isPaused: boolean;
  assistOn: boolean;
  activeWeaponRef: MutableRefObject<WeaponId>;
  hudRef: MutableRefObject<HudSnapshot>;
  onHudUpdate: () => void;
  onMatchEnd: (summary: MatchSummary) => void;
  actionSignalRef: MutableRefObject<{
    switchWeapon?: WeaponId;
    reload?: number;
    useMedkit?: number;
    toggleAds?: number;
    toggleCrouch?: number;
  }>;
  countdownRef: MutableRefObject<number>;
}

/** Sun directional light following camera frustum for crisp shadow coverage. */
function SunLight({castShadow}: {castShadow: boolean}) {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const {camera} = useThree();

  useFrame(() => {
    const light = lightRef.current;
    if (!light) return;
    camera.getWorldDirection(_sunForward);
    _sunFocus.copy(camera.position).addScaledVector(_sunForward, 18);
    _sunFocus.y = 0;
    light.position.set(_sunFocus.x + 28, _sunFocus.y + 42, _sunFocus.z + 24);
    light.target.position.copy(_sunFocus);
    light.target.updateMatrixWorld();
  });

  return (
    <directionalLight
      ref={lightRef}
      intensity={getConfig('sunIntensity')}
      color={getConfig('sunColor')}
      castShadow={castShadow}
      shadow-mapSize={[1024, 1024]}
      shadow-camera-near={1}
      shadow-camera-far={120}
      shadow-camera-left={-36}
      shadow-camera-right={36}
      shadow-camera-top={36}
      shadow-camera-bottom={-36}
      shadow-bias={-0.0005}
      shadow-normalBias={0.03}
    />
  );
}

/** Live 3D Lobby Showcase Scene with drag-to-orbit character inspection. */
function LobbyScene({
  progress,
}: {
  progress: PlayerProgress;
}) {
  const {camera, gl, size} = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const rotRef = useRef(0.35);
  const dragRef = useRef({dragging: false, lastX: 0});

  useEffect(() => {
    const el = gl.domElement;
    const onDown = (e: PointerEvent) => {
      dragRef.current.dragging = true;
      dragRef.current.lastX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current.dragging) return;
      const dx = e.clientX - dragRef.current.lastX;
      dragRef.current.lastX = e.clientX;
      rotRef.current += dx * 0.012;
    };
    const onUp = () => {
      dragRef.current.dragging = false;
    };
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [gl]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    if (!dragRef.current.dragging) {
      rotRef.current += dt * 0.24;
    }
    if (groupRef.current) {
      // TacticalFighter natively faces -Z; rotate slightly toward camera (+Z)
      groupRef.current.rotation.y = Math.PI + rotRef.current;
    }

    const aspect = size.width / Math.max(1, size.height);
    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = aspect < 1 ? Math.min(64, 46 / Math.pow(Math.max(aspect, 0.45), 0.32)) : 42;
      if (Math.abs(camera.fov - targetFov) > 0.2) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
    }
    const dist = aspect < 1 ? 5.2 : 3.95;
    const xShift = aspect < 1 ? 0 : -0.32;
    camera.position.lerp(_camPos.set(xShift, 1.56, dist), Math.min(1, dt * 6));
    camera.lookAt(_camLook.set(xShift * 0.45, 1.02, 0));
  });

  const bundle = BUNDLES[progress.selectedBundle] ?? BUNDLES.ranger;
  const skinId = progress.equippedSkins[progress.equippedWeapon] ?? 'standard';

  return (
    <group>
      <LobbyOverlook />
      <group ref={groupRef} position={[0, 0, 0]}>
        <TacticalFighter
          bundle={bundle}
          weaponId={progress.equippedWeapon}
          weaponSkinId={skinId}
          animState="idle"
        />
      </group>
      {/* Three-point showcase lights emphasizing skin, Kevlar weave, helmet, and rim silhouette */}
      <pointLight position={[-2.4, 2.9, -2.4]} intensity={20} distance={10} color="#38BDF8" />
      <pointLight position={[2.6, 2.2, 2.4]} intensity={18} distance={10} color="#FFF0CC" />
      <pointLight position={[-2.0, 1.5, 2.8]} intensity={10} distance={8} color="#CBD5E1" />
    </group>
  );
}

/** Instanced tracer beam pool for crisp high-FPS bullet lines. */
function TracerPool({tracersRef}: {tracersRef: MutableRefObject<TracerItem[]>}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(delta, 0.1);
    const items = tracersRef.current;
    let count = 0;

    for (let i = 0; i < items.length; i++) {
      const tr = items[i];
      if (!tr.active) continue;
      tr.life -= dt;
      if (tr.life <= 0) {
        tr.active = false;
        continue;
      }
      const dx = tr.ex - tr.sx;
      const dy = tr.ey - tr.sy;
      const dz = tr.ez - tr.sz;
      const len = Math.hypot(dx, dy, dz);
      if (len < 0.05) continue;

      _dummyPos.set((tr.sx + tr.ex) * 0.5, (tr.sy + tr.ey) * 0.5, (tr.sz + tr.ez) * 0.5);
      _rayDir.set(dx / len, dy / len, dz / len);
      _dummyQuat.setFromUnitVectors(_upAxis, _rayDir);
      const thick = 0.045 * (tr.life / tr.maxLife);
      _dummyScale.set(thick, len, thick);
      _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
      mesh.setMatrixAt(count, _dummyMatrix);
      count++;
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, MAX_TRACERS]} frustumCulled={false}>
      <cylinderGeometry args={[1, 1, 1, 5]} />
      <meshBasicMaterial color="#FEF08A" transparent opacity={0.92} />
    </instancedMesh>
  );
}

/** Instanced spark burst pool for bullet impacts & eliminations. */
function SparkPool({sparksRef}: {sparksRef: MutableRefObject<SparkItem[]>}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(delta, 0.1);
    const items = sparksRef.current;
    let count = 0;

    for (let i = 0; i < items.length; i++) {
      const sp = items[i];
      if (!sp.active) continue;
      sp.life -= dt;
      if (sp.life <= 0) {
        sp.active = false;
        continue;
      }
      sp.vy -= 18 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.z += sp.vz * dt;

      const s = Math.max(0.02, sp.life * 0.36);
      _dummyPos.set(sp.x, sp.y, sp.z);
      _dummyQuat.identity();
      _dummyScale.set(s, s, s);
      _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
      mesh.setMatrixAt(count, _dummyMatrix);
      count++;
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, MAX_SPARKS]} frustumCulled={false}>
      <octahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color="#F59E0B" />
    </instancedMesh>
  );
}

/** Active Battle Royale or Training Ground gameplay scene. */
function BattleScene({
  gameState,
  setGameState,
  inputRef,
  touchRef,
  progress,
  isPaused,
  assistOn,
  activeWeaponRef,
  hudRef,
  onHudUpdate,
  onMatchEnd,
  actionSignalRef,
  countdownRef,
}: {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  inputRef: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  progress: PlayerProgress;
  isPaused: boolean;
  assistOn: boolean;
  activeWeaponRef: MutableRefObject<WeaponId>;
  hudRef: MutableRefObject<HudSnapshot>;
  onHudUpdate: () => void;
  onMatchEnd: (summary: MatchSummary) => void;
  actionSignalRef: MutableRefObject<{
    switchWeapon?: WeaponId;
    reload?: number;
    useMedkit?: number;
    toggleAds?: number;
    toggleCrouch?: number;
  }>;
  countdownRef: MutableRefObject<number>;
}) {
  const {camera, gl, size} = useThree();
  const mode: GameModeId = progress.selectedMode;
  const isTraining = mode === 'training';
  const modeDef = GAME_MODES.find((m) => m.id === mode) ?? GAME_MODES[0];

  const islandData = useMemo(() => generateIslandData(), []);
  const obstacles: ObstacleBox[] = useMemo(
    () =>
      isTraining
        ? [
            {id: 'tr_sb1', x: -6, z: -4, y: 0, w: 5.5, h: 0.9, d: 0.9, kind: 'sandbag'},
            {id: 'tr_sb2', x: 6, z: -4, y: 0, w: 5.5, h: 0.9, d: 0.9, kind: 'sandbag'},
          ]
        : islandData.obstacles,
    [isTraining, islandData],
  );

  const [crateVersion, setCrateVersion] = useState(0);
  const [playerAnim, setPlayerAnim] = useState<'idle' | 'walk' | 'run' | 'crouch'>('idle');
  const [playerMuzzle, setPlayerMuzzle] = useState(false);
  const [playerReloading, setPlayerReloading] = useState(false);
  const [playerMelee, setPlayerMelee] = useState(false);
  const [playerWeaponVis, setPlayerWeaponVis] = useState<WeaponId>(progress.equippedWeapon);

  const playerGroupRef = useRef<THREE.Group>(null);
  const botGroupRefs = useRef<Record<string, THREE.Group | null>>({});
  const targetGroupRefs = useRef<Record<string, THREE.Group | null>>({});

  // Key tracking for shooter-specific keys (F, R, C, Shift, E, H, 1-4)
  // Note: Primary movement (WASD / Arrows / Space) strictly reads useInput() snapshot.
  const extraKeysRef = useRef({
    sprint: false,
    crouch: false,
    fireMouse: false,
    ads: false,
    reloadTap: 0,
    lootTap: 0,
    medkitTap: 0,
    jumpTap: 0,
    weaponTap: '' as '' | '1' | '2' | '3' | '4',
  });
  const mouseLookDeltaRef = useRef({dx: 0, dy: 0});
  const seenReloadSignal = useRef(0);
  const seenMedkitSignal = useRef(0);
  const seenAdsSignal = useRef(0);
  const seenCrouchSignal = useRef(0);

  // Match entities initialized once per mount (remounted via gameKey on restart)
  const botsRef = useRef<BotState[]>([]);
  const targetsRef = useRef<TargetState[]>([]);
  const [botList, setBotList] = useState<BotState[]>([]);
  const [targetList, setTargetList] = useState<TargetState[]>([]);

  const tracersRef = useRef<TracerItem[]>(
    Array.from({length: MAX_TRACERS}, () => ({
      active: false,
      sx: 0,
      sy: 0,
      sz: 0,
      ex: 0,
      ey: 0,
      ez: 0,
      life: 0,
      maxLife: 0.12,
      color: '#FEF08A',
    })),
  );
  const sparksRef = useRef<SparkItem[]>(
    Array.from({length: MAX_SPARKS}, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      color: '#F59E0B',
    })),
  );

  const ringRef = useRef({
    x: 0,
    z: 0,
    targetX: 0,
    targetZ: 0,
    radius: getConfig('ringInitialRadius'),
    phase: 1,
    timer: getConfig('ringPhaseDuration'),
    shrinking: false,
  });

  const matchRef = useRef({
    ended: false,
    startTime: 0,
    elapsed: 0,
    kills: 0,
    headshots: 0,
    damageDealt: 0,
    trainingHits: 0,
    trainingHeadshots: 0,
    hp: getConfig('maxHealth'),
    maxHp: getConfig('maxHealth'),
    armor: 50,
    maxArmor: getConfig('maxArmor'),
    medkits: 2,
    weaponId: progress.equippedWeapon,
    ammoByWeapon: {} as Record<WeaponId, number>,
    reloading: false,
    reloadTimer: 0,
    fireCooldown: 0,
    muzzleTimer: 0,
    meleeTimer: 0,
    hitMarker: 'none' as HudSnapshot['hitMarker'],
    hitFlash: 0,
    damageFlash: 0,
    damageDirAngle: 0,
    killFeed: [] as KillFeedEntry[],
    nextFeedId: 1,
    lastHudSync: 0,
    lastCountdownShown: 3,
    ringDmgTimer: 0,
    lastJumpTap: 0,
    lastReloadTap: 0,
    lastCrouchTap: 0,
    lastMedkitTap: 0,
  });

  const playerRef = useRef({
    x: 0,
    y: isTraining ? 0 : getWalkableHeight(0, 14),
    z: isTraining ? 4 : 14,
    vy: 0,
    grounded: true,
    coyoteTimer: 0,
    jumpBuffer: 0,
    yaw: 0, // 0 faces -Z
    pitch: -0.06,
    recoilPitch: 0,
    crouching: false,
    sprinting: false,
    smoothX: 0,
    smoothZ: 0,
    bodyRotY: 0,
    wasConfirmHeld: false,
  });

  const spawnTracer = useCallback(
    (sx: number, sy: number, sz: number, ex: number, ey: number, ez: number, color = '#FEF08A') => {
      const list = tracersRef.current;
      for (let i = 0; i < list.length; i++) {
        if (!list[i].active) {
          const t = list[i];
          t.active = true;
          t.sx = sx;
          t.sy = sy;
          t.sz = sz;
          t.ex = ex;
          t.ey = ey;
          t.ez = ez;
          t.life = 0.085;
          t.maxLife = 0.085;
          t.color = color;
          return;
        }
      }
    },
    [],
  );

  const spawnSparks = useCallback((x: number, y: number, z: number, count = 6, color = '#F59E0B') => {
    const list = sparksRef.current;
    let spawned = 0;
    for (let i = 0; i < list.length && spawned < count; i++) {
      if (!list[i].active) {
        const sp = list[i];
        sp.active = true;
        sp.x = x;
        sp.y = y;
        sp.z = z;
        const a = Math.random() * Math.PI * 2;
        const spd = 2.5 + Math.random() * 5.5;
        sp.vx = Math.cos(a) * spd;
        sp.vy = 2.2 + Math.random() * 4.5;
        sp.vz = Math.sin(a) * spd;
        sp.life = 0.25 + Math.random() * 0.2;
        sp.color = color;
        spawned++;
      }
    }
  }, []);

  const pushFeed = useCallback(
    (killer: string, victim: string, weapon: string, headshot: boolean, isPlayer: boolean) => {
      const m = matchRef.current;
      m.killFeed = [
        {id: m.nextFeedId++, killer, victim, weapon, headshot, isPlayer, at: m.elapsed},
        ...m.killFeed,
      ].slice(0, 4);
    },
    [],
  );

  // Initialize ammo, bots, and training targets once
  useEffect(() => {
    const m = matchRef.current;
    (Object.keys(WEAPONS) as WeaponId[]).forEach((id) => {
      m.ammoByWeapon[id] = WEAPONS[id].magSize;
    });
    m.weaponId = progress.equippedWeapon;
    activeWeaponRef.current = progress.equippedWeapon;
    setPlayerWeaponVis(progress.equippedWeapon);

    // Random safe-zone center shift for each match
    ringRef.current = {
      x: 0,
      z: 0,
      targetX: (Math.random() - 0.5) * 18,
      targetZ: (Math.random() - 0.5) * 18,
      radius: getConfig('ringInitialRadius'),
      phase: 1,
      timer: getConfig('ringPhaseDuration'),
      shrinking: false,
    };

    if (isTraining) {
      const tList: TargetState[] = generateTrainingTargets().map((t) => ({
        ...t,
        hp: t.armored ? 140 : 100,
        maxHp: t.armored ? 140 : 100,
        respawnTimer: 0,
        hitFlash: 0,
      }));
      targetsRef.current = tList;
      setTargetList(tList);
      botsRef.current = [];
      setBotList([]);
      return;
    }

    const spawned: BotState[] = [];
    // Spawn AI allies (Duo: 1, Squad: 3)
    for (let i = 0; i < modeDef.allies; i++) {
      const ax = (i % 2 === 0 ? -3.2 : 3.2) + (i >= 2 ? 2 : 0);
      const az = 16.5 + (i >= 2 ? 2.2 : 0);
      spawned.push({
        id: `ally_${i}`,
        name: ALLY_CALLSIGNS[i] ?? `Ally-${i + 1}`,
        teamId: 0,
        isAlly: true,
        role: i === 0 ? 'rifleman' : i === 1 ? 'scout' : 'marksman',
        bundleId: BUNDLE_IDS_FOR_BOTS[(i + 2) % BUNDLE_IDS_FOR_BOTS.length],
        weaponId: i === 2 ? 'kestrel' : i === 1 ? 'viper' : 'vx7',
        x: ax,
        y: getWalkableHeight(ax, az),
        z: az,
        vy: 0,
        rotY: 0,
        hp: 100,
        maxHp: 100,
        alive: true,
        fireCooldown: 0.5,
        strafeTimer: 1.5,
        strafeDir: i % 2 === 0 ? 1 : -1,
        patrolX: ax,
        patrolZ: az - 10,
        muzzleTimer: 0,
        animState: 'idle',
        hitFlash: 0,
      });
    }

    // Spawn Rival AI bots grouped by teams around the island POIs
    const roles: BotState['role'][] = ['scout', 'rifleman', 'marksman'];
    const weaponByRole: Record<BotState['role'], WeaponId> = {
      scout: 'viper',
      rifleman: 'vx7',
      marksman: 'kestrel',
    };
    const teamSize = mode === 'squad' ? 4 : mode === 'duo' ? 2 : 1;
    for (let i = 0; i < modeDef.enemies; i++) {
      const teamIdx = 1 + Math.floor(i / teamSize);
      const memberIdx = i % teamSize;
      const baseAngle = ((teamIdx - 1) / Math.max(1, modeDef.teams - 1)) * Math.PI * 2 + 0.4;
      const baseDist = 30 + (teamIdx % 3) * 11;
      const bx = Math.cos(baseAngle) * baseDist + (memberIdx - 1) * 3.5;
      const bz = Math.sin(baseAngle) * baseDist + (memberIdx % 2) * 3.0;
      const role = roles[i % roles.length];
      spawned.push({
        id: `bot_${i}`,
        name: BOT_CALLSIGNS[i % BOT_CALLSIGNS.length],
        teamId: teamIdx,
        isAlly: false,
        role,
        bundleId: BUNDLE_IDS_FOR_BOTS[(i + 1) % BUNDLE_IDS_FOR_BOTS.length],
        weaponId: weaponByRole[role],
        x: bx,
        y: getWalkableHeight(bx, bz),
        z: bz,
        vy: 0,
        rotY: Math.atan2(-(-bx), -(-bz)),
        hp: role === 'marksman' ? 85 : role === 'scout' ? 95 : 110,
        maxHp: role === 'marksman' ? 85 : role === 'scout' ? 95 : 110,
        alive: true,
        fireCooldown: 0.8 + Math.random() * 1.2,
        strafeTimer: 1 + Math.random() * 2,
        strafeDir: Math.random() < 0.5 ? -1 : 1,
        patrolX: (Math.random() - 0.5) * 40,
        patrolZ: (Math.random() - 0.5) * 40,
        muzzleTimer: 0,
        animState: 'walk',
        hitFlash: 0,
      });
    }
    botsRef.current = spawned;
    setBotList(spawned);
    countdownRef.current = 1.8;
  }, [isTraining, mode, modeDef, progress.equippedWeapon, activeWeaponRef, countdownRef]);

  // Attach mouse aiming & secondary shooter action bindings
  useEffect(() => {
    const el = gl.domElement;
    const keys = extraKeysRef.current;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.sprint = true;
      if (e.code === 'KeyC' || e.code === 'ControlLeft') {
        if (!e.repeat) keys.crouch = !keys.crouch;
      }
      if (e.code === 'KeyR' && !e.repeat) keys.reloadTap++;
      if (e.code === 'KeyE' && !e.repeat) keys.lootTap++;
      if (e.code === 'KeyH' && !e.repeat) keys.medkitTap++;
      if (e.code === 'Space' && !e.repeat) keys.jumpTap++;
      if (e.code === 'KeyF') keys.fireMouse = true;
      if (e.code === 'Digit1') keys.weaponTap = '1';
      if (e.code === 'Digit2') keys.weaponTap = '2';
      if (e.code === 'Digit3') keys.weaponTap = '3';
      if (e.code === 'Digit4') keys.weaponTap = '4';
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.sprint = false;
      if (e.code === 'KeyF') keys.fireMouse = false;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 2) {
        keys.ads = true;
        return;
      }
      if (e.button === 0) {
        keys.fireMouse = true;
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 2) keys.ads = false;
      if (e.button === 0) keys.fireMouse = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      // Seamless free-look whenever pointer is locked OR dragging mouse on canvas
      if (document.pointerLockElement === el || e.buttons !== 0) {
        mouseLookDeltaRef.current.dx += e.movementX;
        mouseLookDeltaRef.current.dy += e.movementY;
      } else {
        // Gentle hover-turn fallback when mouse moves freely over canvas
        mouseLookDeltaRef.current.dx += e.movementX * 0.45;
        mouseLookDeltaRef.current.dy += e.movementY * 0.35;
      }
    };
    const onContext = (e: MouseEvent) => e.preventDefault();
    const onWheel = (e: WheelEvent) => {
      const idx = progress.loadout.indexOf(matchRef.current.weaponId);
      const next = (idx + (e.deltaY > 0 ? 1 : -1) + progress.loadout.length) % progress.loadout.length;
      actionSignalRef.current.switchWeapon = progress.loadout[next];
    };
    const onBlur = () => {
      keys.sprint = false;
      keys.fireMouse = false;
      keys.ads = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    el.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    el.addEventListener('mousemove', onMouseMove);
    el.addEventListener('contextmenu', onContext);
    el.addEventListener('wheel', onWheel, {passive: true});
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      el.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('mousemove', onMouseMove);
      el.removeEventListener('contextmenu', onContext);
      el.removeEventListener('wheel', onWheel);
    };
  }, [gl, progress.loadout, actionSignalRef]);

  /** Helper: finish match & hand summary to App. */
  const finishMatch = useCallback(
    (won: boolean, placement: number) => {
      const m = matchRef.current;
      if (m.ended) return;
      m.ended = true;
      const creditsEarned =
        (won ? 350 : Math.max(40, (modeDef.teams - placement) * 30)) +
        m.kills * 45 +
        m.headshots * 25;
      const xpEarned = (won ? 280 : 80) + m.kills * 60 + m.headshots * 30;
      const finalScore = m.kills * 150 + m.headshots * 100 + (won ? 500 : 0) + Math.round(m.damageDealt * 0.5);
      setGameState((prev) => ({
        ...prev,
        score: Math.max(prev.score, finalScore),
        status: won ? 'VICTORY' : 'GAME_OVER',
      }));
      onMatchEnd({
        won,
        mode,
        placement,
        totalTeams: modeDef.teams,
        kills: m.kills,
        headshots: m.headshots,
        damageDealt: Math.round(m.damageDealt),
        creditsEarned,
        xpEarned,
        survivalTime: m.elapsed,
      });
    },
    [mode, modeDef.teams, onMatchEnd, setGameState],
  );

  // Main 60Hz gameplay simulation loop (zero setState calls inside continuous motion!)
  useFrame((_, delta) => {
    if (isPaused || gameState.status !== 'PLAYING') return;
    const dt = Math.min(delta, 0.08);
    const m = matchRef.current;
    const p = playerRef.current;
    const t = touchRef.current;
    const k = extraKeysRef.current;
    const actions = inputRef.current.actions;
    const sens = 0.0042 * progress.sensitivity;

    if (m.ended) return;

    // Brief 3-2-1-DROP launch gap freezes threats & damage while keeping camera responsive
    if (countdownRef.current > 0) {
      countdownRef.current = Math.max(0, countdownRef.current - dt);
      if (countdownRef.current <= 1.2 && t.stickActive) {
        countdownRef.current = 0;
      }
    }
    const launched = countdownRef.current <= 0;
    if (launched) m.elapsed += dt;

    // Process UI button signals
    const sig = actionSignalRef.current;
    if (sig.switchWeapon && sig.switchWeapon !== m.weaponId) {
      m.weaponId = sig.switchWeapon;
      activeWeaponRef.current = sig.switchWeapon;
      m.reloading = false;
      m.reloadTimer = 0;
      setPlayerReloading(false);
      setPlayerWeaponVis(sig.switchWeapon);
      gameAudio.playCrispClick();
    }
    sig.switchWeapon = undefined;

    if (k.weaponTap) {
      const idx = parseInt(k.weaponTap, 10) - 1;
      const wid = progress.loadout[idx];
      if (wid && wid !== m.weaponId) {
        m.weaponId = wid;
        activeWeaponRef.current = wid;
        m.reloading = false;
        m.reloadTimer = 0;
        setPlayerReloading(false);
        setPlayerWeaponVis(wid);
        gameAudio.playCrispClick();
      }
      k.weaponTap = '';
    }

    if ((sig.reload ?? 0) !== seenReloadSignal.current) {
      seenReloadSignal.current = sig.reload ?? 0;
      k.reloadTap++;
    }
    if ((sig.useMedkit ?? 0) !== seenMedkitSignal.current) {
      seenMedkitSignal.current = sig.useMedkit ?? 0;
      k.medkitTap++;
    }
    if ((sig.toggleAds ?? 0) !== seenAdsSignal.current) {
      seenAdsSignal.current = sig.toggleAds ?? 0;
      k.ads = !k.ads;
    }
    if ((sig.toggleCrouch ?? 0) !== seenCrouchSignal.current) {
      seenCrouchSignal.current = sig.toggleCrouch ?? 0;
      k.crouch = !k.crouch;
    }

    // Touch crouch tap toggle
    const touchCrouchTap = t.taps.crouch ?? 0;
    if (touchCrouchTap !== m.lastCrouchTap) {
      m.lastCrouchTap = touchCrouchTap;
      k.crouch = !k.crouch;
      gameAudio.playCrispClick();
    }
    p.crouching = k.crouch;

    // Touch medkit tap
    const touchMedTap = t.taps.medkit ?? 0;
    if (touchMedTap !== m.lastMedkitTap) {
      m.lastMedkitTap = touchMedTap;
      k.medkitTap++;
    }
    if (k.medkitTap > 0) {
      k.medkitTap = 0;
      if (m.medkits > 0 && m.hp < m.maxHp) {
        m.medkits--;
        m.hp = Math.min(m.maxHp, m.hp + 45);
        gameAudio.playPowerupChime();
      }
    }

    // Camera yaw & pitch from mouse + right-thumb aim drag
    const lookX = mouseLookDeltaRef.current.dx + t.lookDeltaX * 1.45;
    const lookY = mouseLookDeltaRef.current.dy + t.lookDeltaY * 1.3;
    mouseLookDeltaRef.current.dx = 0;
    mouseLookDeltaRef.current.dy = 0;
    t.lookDeltaX = 0;
    t.lookDeltaY = 0;

    p.yaw -= lookX * sens;
    p.pitch = THREE.MathUtils.clamp(p.pitch - lookY * sens, -0.58, 0.58);
    p.recoilPitch = approach(p.recoilPitch, 0, 12, dt);

    // Build camera-relative movement vector (-Z forward when yaw = 0)
    let rawX = (actions.right ? 1 : 0) - (actions.left ? 1 : 0);
    let rawZ = (actions.down ? 1 : 0) - (actions.up ? 1 : 0);
    let stickSprint = false;
    if (t.stickActive) {
      const shaped = shapeStick(
        t.stickX,
        t.stickY,
        getConfig('touchDeadZone'),
        getConfig('touchSteerExpo'),
      );
      rawX += shaped.x;
      rawZ += shaped.y;
      if (Math.hypot(t.stickX, t.stickY) > 0.82) stickSprint = true;
    }
    const inputMag = Math.hypot(rawX, rawZ);
    if (inputMag > 1) {
      rawX /= inputMag;
      rawZ /= inputMag;
    }

    const rate = inputMag > 0.05 ? getConfig('steerRate') : getConfig('steerReturnRate');
    p.smoothX = approach(p.smoothX, rawX, rate, dt);
    p.smoothZ = approach(p.smoothZ, rawZ, rate, dt);

    const moving = Math.hypot(p.smoothX, p.smoothZ) > 0.08;
    p.sprinting = moving && !p.crouching && !k.ads && (k.sprint || stickSprint);

    const baseSpeed = getConfig('playerSpeed');
    const speedMult = p.crouching
      ? getConfig('crouchMultiplier')
      : p.sprinting
        ? getConfig('sprintMultiplier')
        : k.ads
          ? 0.72
          : 1.0;

    // Camera-relative world displacement (yaw=0 -> forward is -Z)
    const sinY = Math.sin(p.yaw);
    const cosY = Math.cos(p.yaw);
    const worldDx = (cosY * p.smoothX + sinY * p.smoothZ) * baseSpeed * speedMult;
    const worldDz = (-sinY * p.smoothX + cosY * p.smoothZ) * baseSpeed * speedMult;

    if (launched) {
      p.x += worldDx * dt;
      p.z += worldDz * dt;
    }

    // Jump with coyote time & jump buffer
    if (p.grounded) p.coyoteTimer = t.usingTouch ? 0.16 : 0.1;
    else p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);

    const touchJumpTap = t.taps.jump ?? 0;
    if (touchJumpTap !== m.lastJumpTap) {
      m.lastJumpTap = touchJumpTap;
      p.jumpBuffer = 0.14;
    }
    if (k.jumpTap > 0) {
      k.jumpTap = 0;
      p.jumpBuffer = 0.14;
    }
    if (p.jumpBuffer > 0) p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);

    if (p.jumpBuffer > 0 && p.coyoteTimer > 0 && launched) {
      p.vy = getConfig('jumpForce');
      p.grounded = false;
      p.coyoteTimer = 0;
      p.jumpBuffer = 0;
      p.crouching = false;
      k.crouch = false;
      gameAudio.playRetroJump();
    }

    // Vertical gravity & terrain grounding
    const wasGrounded = p.grounded;
    p.vy += getConfig('gravity') * dt;
    p.y += p.vy * dt;

    const mapR = isTraining ? 23 : getConfig('mapRadius');
    resolveHorizontalCollision(p, 0.48, obstacles, mapR);
    if (isTraining) {
      p.z = Math.max(-44, Math.min(14, p.z));
      p.x = Math.max(-21, Math.min(21, p.x));
    }

    const groundY = isTraining ? getTrainingHeight(p.x, p.z) : getWalkableHeight(p.x, p.z);
    if (p.y <= groundY) {
      p.y = groundY;
      if (!wasGrounded && p.vy < -5) gameAudio.playJumpLandingThud();
      p.vy = 0;
      p.grounded = true;
    } else {
      p.grounded = false;
    }

    // Update character mesh transform & animation state
    const desiredRot = p.yaw; // character faces -Z matching camera forward
    p.bodyRotY = desiredRot;
    if (playerGroupRef.current) {
      playerGroupRef.current.position.set(p.x, p.y, p.z);
      playerGroupRef.current.rotation.y = p.bodyRotY;
    }

    const nextAnim: typeof playerAnim = p.crouching
      ? 'crouch'
      : p.sprinting
        ? 'run'
        : moving
          ? 'walk'
          : 'idle';
    if (nextAnim !== playerAnim) setPlayerAnim(nextAnim);

    // Position third-person over-the-shoulder camera
    const aspect = size.width / Math.max(1, size.height);
    const baseFov = k.ads ? WEAPONS[m.weaponId].zoomFov : getConfig('fov') + (p.sprinting ? 6 : 0);
    const targetFov = aspect < 1 ? Math.min(82, baseFov / Math.pow(Math.max(aspect, 0.45), 0.4)) : baseFov;
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 10));
      camera.updateProjectionMatrix();
    }

    const shoulderDist = k.ads ? 2.1 : aspect < 1 ? 5.2 : getConfig('cameraZ');
    const shoulderX = k.ads ? 0.58 : getConfig('cameraX');
    const eyeY = p.y + (p.crouching ? 1.48 : 1.92);
    const effPitch = p.pitch + p.recoilPitch;

    const camBackX = Math.sin(p.yaw) * Math.cos(effPitch) * shoulderDist;
    const camBackY = -Math.sin(effPitch) * shoulderDist;
    const camBackZ = Math.cos(p.yaw) * Math.cos(effPitch) * shoulderDist;
    const camSideX = Math.cos(p.yaw) * shoulderX;
    const camSideZ = -Math.sin(p.yaw) * shoulderX;

    _camPos.set(p.x + camSideX + camBackX, Math.max(groundY + 0.7, eyeY + 0.42 + camBackY), p.z + camSideZ + camBackZ);
    camera.position.lerp(_camPos, Math.min(1, dt * 16));

    _fwdVec.set(-Math.sin(p.yaw) * Math.cos(effPitch), Math.sin(effPitch), -Math.cos(p.yaw) * Math.cos(effPitch));
    _camLook.set(p.x + camSideX + _fwdVec.x * 24, eyeY + _fwdVec.y * 24, p.z + camSideZ + _fwdVec.z * 24);
    camera.lookAt(_camLook);

    // Weapon Reload Logic
    const wep = WEAPONS[m.weaponId];
    const touchReloadTap = t.taps.reload ?? 0;
    if (touchReloadTap !== m.lastReloadTap) {
      m.lastReloadTap = touchReloadTap;
      k.reloadTap++;
    }
    if (k.reloadTap > 0) {
      k.reloadTap = 0;
      if (!wep.isMelee && !m.reloading && m.ammoByWeapon[m.weaponId] < wep.magSize) {
        m.reloading = true;
        m.reloadTimer = wep.reloadTime;
        setPlayerReloading(true);
        gameAudio.playGeneralClick();
      }
    }
    if (m.reloading) {
      m.reloadTimer -= dt;
      if (m.reloadTimer <= 0) {
        m.reloading = false;
        m.ammoByWeapon[m.weaponId] = wep.magSize;
        setPlayerReloading(false);
        gameAudio.playConfirmSelect();
      }
    }

    // Timers for flashes
    if (m.fireCooldown > 0) m.fireCooldown -= dt;
    if (m.muzzleTimer > 0) {
      m.muzzleTimer -= dt;
      if (m.muzzleTimer <= 0) setPlayerMuzzle(false);
    }
    if (m.meleeTimer > 0) {
      m.meleeTimer -= dt;
      if (m.meleeTimer <= 0) setPlayerMelee(false);
    }
    if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt * 4.5);
    if (m.damageFlash > 0) m.damageFlash = Math.max(0, m.damageFlash - dt * 2.5);

    // Firing Input (Left Click / F key / Touch Fire Hold)
    const confirmHeld = k.fireMouse || Boolean(t.held.fire);
    const wantFire = wep.isAuto ? confirmHeld : confirmHeld && (!p.wasConfirmHeld || Boolean(t.held.fire));
    p.wasConfirmHeld = confirmHeld;

    if (launched && wantFire && m.fireCooldown <= 0 && !m.reloading) {
      const curAmmo = m.ammoByWeapon[m.weaponId] ?? wep.magSize;
      if (!wep.isMelee && curAmmo <= 0 && !isTraining) {
        m.reloading = true;
        m.reloadTimer = wep.reloadTime;
        setPlayerReloading(true);
        gameAudio.playErrorBuzz();
      } else {
        m.fireCooldown = 1 / wep.fireRate;
        if (!wep.isMelee && !isTraining) {
          m.ammoByWeapon[m.weaponId] = Math.max(0, curAmmo - 1);
        }

        // Play distinct SFX per weapon class
        if (wep.isMelee) {
          gameAudio.playSwordClash();
          m.meleeTimer = 0.25;
          setPlayerMelee(true);
        } else if (wep.category === 'smg') {
          gameAudio.playArcadeLaser();
          m.muzzleTimer = 0.06;
          setPlayerMuzzle(true);
        } else {
          gameAudio.playGunshotBlast();
          m.muzzleTimer = 0.07;
          setPlayerMuzzle(true);
        }

        p.recoilPitch = Math.min(0.14, p.recoilPitch + wep.recoil);

        // Aim-assist cone (ergonomic helper ON for touch, OFF for keyboard/mouse)
        const assistRad =
          t.usingTouch || assistOn
            ? THREE.MathUtils.degToRad(getConfig('aimAssistDegrees') + (assistOn ? 4 : 0))
            : 0;

        const dmgMult = getWeaponLevelMultiplier(progress.weaponLevels[m.weaponId] ?? 1);
        const origX = camera.position.x;
        const origY = camera.position.y;
        const origZ = camera.position.z;

        const pellets = wep.pellets;
        for (let pel = 0; pel < pellets; pel++) {
          let dirX = _fwdVec.x;
          let dirY = _fwdVec.y;
          let dirZ = _fwdVec.z;

          // Subtle spread
          const spreadFactor = p.crouching ? 0.65 : k.ads ? 0.45 : 1.0;
          if (wep.spread > 0) {
            dirX += (Math.random() - 0.5) * wep.spread * spreadFactor;
            dirY += (Math.random() - 0.5) * wep.spread * spreadFactor;
            dirZ += (Math.random() - 0.5) * wep.spread * spreadFactor;
            const l = Math.hypot(dirX, dirY, dirZ);
            dirX /= l;
            dirY /= l;
            dirZ /= l;
          }

          // Check obstacle distance first
          const obsHit = rayHitObstacleDist(origX, origY, origZ, dirX, dirY, dirZ, wep.range, obstacles);
          let bestDist = obsHit >= 0 ? obsHit : wep.range;
          let hitKind: 'none' | 'bot' | 'target' = 'none';
          let hitBot: BotState | null = null;
          let hitTarget: TargetState | null = null;
          let isHeadshot = false;

          if (isTraining) {
            const tList = targetsRef.current;
            for (let ti = 0; ti < tList.length; ti++) {
              const tg = tList[ti];
              if (tg.respawnTimer > 0) continue;
              const hd = raySphereDist(origX, origY, origZ, dirX, dirY, dirZ, tg.x, tg.y + 1.65, tg.z, 0.36 + (assistRad > 0 ? 0.14 : 0));
              if (hd >= 0 && hd < bestDist) {
                bestDist = hd;
                hitKind = 'target';
                hitTarget = tg;
                isHeadshot = getConfig('enableHeadshots');
              } else {
                const bd = raySphereDist(origX, origY, origZ, dirX, dirY, dirZ, tg.x, tg.y + 1.05, tg.z, 0.55 + (assistRad > 0 ? 0.18 : 0));
                if (bd >= 0 && bd < bestDist) {
                  bestDist = bd;
                  hitKind = 'target';
                  hitTarget = tg;
                  isHeadshot = false;
                }
              }
            }
          } else {
            const bList = botsRef.current;
            for (let bi = 0; bi < bList.length; bi++) {
              const bot = bList[bi];
              if (!bot.alive || bot.isAlly) continue;
              const pad = assistRad > 0 ? 0.24 : 0.08;
              const hd = raySphereDist(origX, origY, origZ, dirX, dirY, dirZ, bot.x, bot.y + 1.65, bot.z, 0.34 + pad);
              if (hd >= 0 && hd < bestDist) {
                bestDist = hd;
                hitKind = 'bot';
                hitBot = bot;
                isHeadshot = getConfig('enableHeadshots');
              } else {
                const bd = raySphereDist(origX, origY, origZ, dirX, dirY, dirZ, bot.x, bot.y + 1.0, bot.z, 0.55 + pad);
                if (bd >= 0 && bd < bestDist) {
                  bestDist = bd;
                  hitKind = 'bot';
                  hitBot = bot;
                  isHeadshot = false;
                }
              }
            }
          }

          const endX = origX + dirX * bestDist;
          const endY = origY + dirY * bestDist;
          const endZ = origZ + dirZ * bestDist;
          if (!wep.isMelee) {
            spawnTracer(p.x, p.y + 1.35, p.z, endX, endY, endZ);
          }

          if (hitKind === 'target' && hitTarget) {
            const dmg = wep.damage * dmgMult * (isHeadshot ? wep.headshotMult : 1);
            hitTarget.hp -= dmg;
            hitTarget.hitFlash = 0.2;
            m.trainingHits++;
            if (isHeadshot) {
              m.trainingHeadshots++;
              gameAudio.playShieldBlock();
            } else {
              gameAudio.playMeleePunch();
            }
            m.hitMarker = isHeadshot ? 'headshot' : 'body';
            m.hitFlash = 1;
            spawnSparks(endX, endY, endZ, isHeadshot ? 10 : 5, isHeadshot ? '#FACC15' : '#F59E0B');
            if (hitTarget.hp <= 0) {
              hitTarget.respawnTimer = 2.4;
              m.hitMarker = 'kill';
              gameAudio.playCoinPickup();
              setGameState((prev) => ({...prev, score: prev.score + (isHeadshot ? 75 : 40)}));
            }
          } else if (hitKind === 'bot' && hitBot) {
            const dmg = wep.damage * dmgMult * (isHeadshot ? wep.headshotMult : 1);
            hitBot.hp -= dmg;
            hitBot.hitFlash = 0.2;
            m.damageDealt += dmg;
            if (isHeadshot) {
              gameAudio.playShieldBlock();
            } else {
              gameAudio.playMeleePunch();
            }
            m.hitMarker = isHeadshot ? 'headshot' : 'body';
            m.hitFlash = 1;
            spawnSparks(endX, endY, endZ, isHeadshot ? 12 : 6, isHeadshot ? '#FACC15' : '#EF4444');
            if (hitBot.hp <= 0 && hitBot.alive) {
              hitBot.alive = false;
              m.kills++;
              if (isHeadshot) m.headshots++;
              m.hitMarker = 'kill';
              pushFeed('YOU', hitBot.name, wep.name, isHeadshot, true);
              gameAudio.playChiptuneExplosion();
              spawnSparks(hitBot.x, hitBot.y + 1.0, hitBot.z, 16, '#FACC15');
              setGameState((prev) => ({
                ...prev,
                score: prev.score + (isHeadshot ? 250 : 150),
              }));
            }
          } else if (obsHit >= 0) {
            spawnSparks(endX, endY, endZ, 3, '#CBD5E1');
          }
        }
      }
    }

    // Update Training Ground Targets
    if (isTraining) {
      const tList = targetsRef.current;
      for (let i = 0; i < tList.length; i++) {
        const tg = tList[i];
        if (tg.hitFlash > 0) tg.hitFlash -= dt;
        if (tg.respawnTimer > 0) {
          tg.respawnTimer -= dt;
          if (tg.respawnTimer <= 0) tg.hp = tg.maxHp;
        }
        if (tg.moving) {
          tg.x = tg.baseX + Math.sin(m.elapsed * tg.speed + tg.phase) * tg.range;
        }
        const g = targetGroupRefs.current[tg.id];
        if (g) {
          g.position.set(tg.x, tg.y, tg.z);
          g.visible = tg.respawnTimer <= 0;
        }
      }
    } else {
      // Loot Crate auto-pickup when walking close
      let nearLabel = '';
      let openedCount = 0;
      for (let i = 0; i < islandData.crates.length; i++) {
        const c = islandData.crates[i];
        if (c.opened) continue;
        const d = Math.hypot(p.x - c.x, p.z - c.z);
        if (d < 2.2) {
          c.opened = true;
          openedCount++;
          gameAudio.playCoinPickup();
          if (c.kind === 'medkit') {
            m.medkits++;
            m.hp = Math.min(m.maxHp, m.hp + 20);
          } else if (c.kind === 'armor') {
            m.armor = Math.min(m.maxArmor, m.armor + 45);
          } else if (c.kind === 'ammo') {
            (Object.keys(WEAPONS) as WeaponId[]).forEach((wid) => {
              m.ammoByWeapon[wid] = WEAPONS[wid].magSize;
            });
          } else if (c.weaponId) {
            m.ammoByWeapon[c.weaponId] = WEAPONS[c.weaponId].magSize;
            m.armor = Math.min(m.maxArmor, m.armor + 20);
          }
          setGameState((prev) => ({...prev, score: prev.score + 25}));
        } else if (d < 5.5) {
          nearLabel = c.kind.toUpperCase();
        }
      }
      if (openedCount > 0) {
        setCrateVersion((v) => v + openedCount);
      }
      hudRef.current.nearLootLabel = nearLabel;

      // Shrinking Pulse Ring Logic
      const ring = ringRef.current;
      if (launched) {
        ring.timer -= dt;
        if (ring.timer <= 0) {
          ring.phase++;
          ring.shrinking = !ring.shrinking;
          ring.timer = ring.shrinking ? 18 : Math.max(12, getConfig('ringPhaseDuration') - ring.phase * 3);
        }
        if (ring.shrinking) {
          ring.radius = Math.max(10, ring.radius - dt * 1.45);
          ring.x = THREE.MathUtils.lerp(ring.x, ring.targetX, dt * 0.12);
          ring.z = THREE.MathUtils.lerp(ring.z, ring.targetZ, dt * 0.12);
        }
      }

      // Pulse Ring Damage outside boundary
      const distFromRing = Math.hypot(p.x - ring.x, p.z - ring.z);
      const inZone = distFromRing <= ring.radius;
      if (!inZone && launched) {
        m.ringDmgTimer += dt;
        if (m.ringDmgTimer >= 1.0) {
          m.ringDmgTimer = 0;
          const dmg = 3 + Math.min(10, ring.phase * 1.5);
          m.hp = Math.max(0, m.hp - dmg);
          m.damageFlash = 0.7;
          gameAudio.playGeneralDamage();
          if (m.hp <= 0) {
            const aliveTeams = new Set<number>();
            botsRef.current.forEach((b) => {
              if (b.alive && !b.isAlly) aliveTeams.add(b.teamId);
            });
            finishMatch(false, aliveTeams.size + 1);
            return;
          }
        }
      }

      // AI Bot Simulation (allies + rival teams)
      const bList = botsRef.current;
      const botAccScale = getConfig('botDifficultyScale') * (assistOn ? 0.72 : 1.0);
      let enemyAlive = 0;
      let alliesAlive = 0;
      const aliveEnemyTeams = new Set<number>();

      for (let i = 0; i < bList.length; i++) {
        const b = bList[i];
        const grp = botGroupRefs.current[b.id];
        if (!b.alive) {
          if (grp) grp.visible = false;
          continue;
        }
        if (grp) grp.visible = true;
        if (b.isAlly) alliesAlive++;
        else {
          enemyAlive++;
          aliveEnemyTeams.add(b.teamId);
        }

        if (b.muzzleTimer > 0) b.muzzleTimer -= dt;
        if (b.hitFlash > 0) b.hitFlash -= dt;
        if (b.fireCooldown > 0) b.fireCooldown -= dt;

        // Ring damage to bots
        if (Math.hypot(b.x - ring.x, b.z - ring.z) > ring.radius + 1 && launched) {
          b.hp -= (2.5 + ring.phase * 1.0) * dt;
          if (b.hp <= 0) {
            b.alive = false;
            pushFeed('PULSE RING', b.name, 'Storm', false, false);
            continue;
          }
        }

        // Find nearest opposing fighter (bot or player)
        let targetX = p.x;
        let targetY = p.y;
        let targetZ = p.z;
        let targetDist = b.isAlly ? 999 : Math.hypot(p.x - b.x, p.z - b.z);
        let targetBot: BotState | null = null;
        let targetIsPlayer = !b.isAlly;

        for (let j = 0; j < bList.length; j++) {
          const other = bList[j];
          if (!other.alive || other.teamId === b.teamId) continue;
          const d = Math.hypot(other.x - b.x, other.z - b.z);
          if (d < targetDist) {
            targetDist = d;
            targetX = other.x;
            targetY = other.y;
            targetZ = other.z;
            targetBot = other;
            targetIsPlayer = false;
          }
        }

        // Movement priority: stay inside ring > follow player (ally) > engage enemy > patrol
        const distToRingCenter = Math.hypot(b.x - ring.x, b.z - ring.z);
        let moveX = 0;
        let moveZ = 0;

        if (distToRingCenter > ring.radius * 0.85) {
          const ang = Math.atan2(ring.z - b.z, ring.x - b.x);
          moveX = Math.cos(ang);
          moveZ = Math.sin(ang);
          b.animState = 'run';
        } else if (targetDist < 42 && (targetBot || targetIsPlayer)) {
          b.strafeTimer -= dt;
          if (b.strafeTimer <= 0) {
            b.strafeTimer = 1.2 + Math.random() * 1.8;
            b.strafeDir = -b.strafeDir;
          }
          const toX = (targetX - b.x) / Math.max(0.1, targetDist);
          const toZ = (targetZ - b.z) / Math.max(0.1, targetDist);
          const perpX = -toZ * b.strafeDir;
          const perpZ = toX * b.strafeDir;
          if (targetDist > 20) {
            moveX = toX * 0.65 + perpX * 0.45;
            moveZ = toZ * 0.65 + perpZ * 0.45;
          } else if (targetDist < 9) {
            moveX = -toX * 0.55 + perpX * 0.65;
            moveZ = -toZ * 0.55 + perpZ * 0.65;
          } else {
            moveX = perpX * 0.85;
            moveZ = perpZ * 0.85;
          }
          b.rotY = Math.atan2(-toX, -toZ);
          b.animState = 'walk';
        } else if (b.isAlly) {
          const dP = Math.hypot(p.x - b.x, p.z - b.z);
          if (dP > 7) {
            moveX = (p.x - b.x) / dP;
            moveZ = (p.z - b.z) / dP;
            b.rotY = Math.atan2(-moveX, -moveZ);
            b.animState = 'run';
          } else {
            b.animState = 'idle';
          }
        } else {
          const pd = Math.hypot(b.patrolX - b.x, b.patrolZ - b.z);
          if (pd < 4) {
            b.patrolX = ring.x + (Math.random() - 0.5) * ring.radius * 1.2;
            b.patrolZ = ring.z + (Math.random() - 0.5) * ring.radius * 1.2;
          } else {
            moveX = (b.patrolX - b.x) / pd;
            moveZ = (b.patrolZ - b.z) / pd;
            b.rotY = Math.atan2(-moveX, -moveZ);
            b.animState = 'walk';
          }
        }

        if (launched) {
          const spd = b.role === 'scout' ? 5.2 : b.role === 'marksman' ? 3.8 : 4.4;
          b.x += moveX * spd * dt;
          b.z += moveZ * spd * dt;
          resolveHorizontalCollision(b, 0.48, obstacles, mapR);
          b.y = getWalkableHeight(b.x, b.z);
        }

        if (grp) {
          grp.position.set(b.x, b.y, b.z);
          grp.rotation.y = b.rotY;
        }

        // Bot Firing
        const fireRange = b.role === 'marksman' ? 48 : b.role === 'rifleman' ? 32 : 22;
        if (launched && b.fireCooldown <= 0 && targetDist < fireRange && (targetBot || targetIsPlayer)) {
          b.fireCooldown =
            b.role === 'scout'
              ? 0.42 + Math.random() * 0.25
              : b.role === 'marksman'
                ? 1.85 + Math.random() * 0.7
                : 0.78 + Math.random() * 0.4;
          b.muzzleTimer = 0.08;

          const tx = targetX + (Math.random() - 0.5) * 1.2;
          const tz = targetZ + (Math.random() - 0.5) * 1.2;
          spawnTracer(b.x, b.y + 1.35, b.z, tx, targetY + 1.2, tz);

          const losDist = rayHitObstacleDist(
            b.x,
            b.y + 1.35,
            b.z,
            (targetX - b.x) / Math.max(0.1, targetDist),
            (targetY - b.y) / Math.max(0.1, targetDist),
            (targetZ - b.z) / Math.max(0.1, targetDist),
            targetDist - 0.6,
            obstacles,
          );
          if (losDist < 0) {
            const hitChance =
              (b.role === 'marksman' ? 0.36 : b.role === 'scout' ? 0.26 : 0.3) *
              botAccScale *
              (targetIsPlayer && p.crouching ? 0.72 : 1.0);
            if (Math.random() < hitChance) {
              const dmg =
                b.role === 'marksman' ? 14 : b.role === 'scout' ? 6 : 8;
              if (targetIsPlayer) {
                if (m.armor > 0) {
                  const absorbed = Math.min(m.armor, dmg * 0.6);
                  m.armor -= absorbed;
                  m.hp = Math.max(0, m.hp - (dmg - absorbed));
                } else {
                  m.hp = Math.max(0, m.hp - dmg);
                }
                m.damageFlash = 0.9;
                m.damageDirAngle = Math.atan2(b.x - p.x, b.z - p.z) + p.yaw;
                gameAudio.playGeneralDamage();
                if (m.hp <= 0) {
                  finishMatch(false, aliveEnemyTeams.size + 1);
                  return;
                }
              } else if (targetBot) {
                targetBot.hp -= dmg;
                if (targetBot.hp <= 0 && targetBot.alive) {
                  targetBot.alive = false;
                  pushFeed(b.name, targetBot.name, WEAPONS[b.weaponId].name, false, false);
                  spawnSparks(targetBot.x, targetBot.y + 1, targetBot.z, 8, '#EF4444');
                }
              }
            }
          }
        }
      }

      // Check Victory Condition
      if (enemyAlive === 0 && !m.ended) {
        finishMatch(true, 1);
        return;
      }

      // Populate Radar Dots (~12 Hz sync below)
      if (m.elapsed - m.lastHudSync >= 0.085 || countdownRef.current > 0) {
        m.lastHudSync = m.elapsed;
        const dots: RadarDot[] = [];
        for (let i = 0; i < bList.length; i++) {
          const b = bList[i];
          if (!b.alive) continue;
          if (b.isAlly || b.muzzleTimer > 0 || Math.hypot(b.x - p.x, b.z - p.z) < 28) {
            dots.push({x: b.x, z: b.z, kind: b.isAlly ? 'ally' : 'enemy'});
          }
        }
        for (let i = 0; i < islandData.crates.length; i++) {
          const c = islandData.crates[i];
          if (!c.opened && Math.hypot(c.x - p.x, c.z - p.z) < 22) {
            dots.push({x: c.x, z: c.z, kind: 'loot'});
          }
        }
        const hud = hudRef.current;
        hud.hp = Math.round(m.hp);
        hud.maxHp = m.maxHp;
        hud.armor = Math.round(m.armor);
        hud.maxArmor = m.maxArmor;
        hud.aliveCount = enemyAlive + alliesAlive + 1;
        hud.totalCount = modeDef.enemies + modeDef.allies + 1;
        hud.alliesAlive = alliesAlive;
        hud.kills = m.kills;
        hud.headshots = m.headshots;
        hud.damageDealt = Math.round(m.damageDealt);
        hud.weaponId = m.weaponId;
        hud.ammo = m.ammoByWeapon[m.weaponId] ?? wep.magSize;
        hud.magSize = wep.magSize;
        hud.reloading = m.reloading;
        hud.reloadProgress = m.reloading ? 1 - Math.max(0, m.reloadTimer / wep.reloadTime) : 0;
        hud.crouching = p.crouching;
        hud.sprinting = p.sprinting;
        hud.ads = k.ads;
        hud.ringPhase = ring.phase;
        hud.ringTimer = Math.max(0, Math.ceil(ring.timer));
        hud.ringRadius = ring.radius;
        hud.ringCenterX = ring.x;
        hud.ringCenterZ = ring.z;
        hud.inZone = inZone;
        hud.playerX = p.x;
        hud.playerZ = p.z;
        hud.playerYaw = p.yaw;
        hud.hitMarker = m.hitMarker;
        hud.hitFlash = m.hitFlash;
        hud.damageDirAngle = m.damageDirAngle;
        hud.damageFlash = m.damageFlash;
        hud.medkits = m.medkits;
        hud.radarDots = dots;
        hud.killFeed = m.killFeed.filter((f) => m.elapsed - f.at < 4.5);
        hud.trainingHits = m.trainingHits;
        hud.trainingHeadshots = m.trainingHeadshots;
        onHudUpdate();
      }
      return;
    }

    // Training HUD sync
    if (m.elapsed - m.lastHudSync >= 0.085 || countdownRef.current > 0) {
      m.lastHudSync = m.elapsed;
      const hud = hudRef.current;
      hud.hp = m.maxHp;
      hud.maxHp = m.maxHp;
      hud.armor = m.maxArmor;
      hud.maxArmor = m.maxArmor;
      hud.weaponId = m.weaponId;
      hud.ammo = wep.magSize;
      hud.magSize = wep.magSize;
      hud.reloading = m.reloading;
      hud.reloadProgress = m.reloading ? 1 - Math.max(0, m.reloadTimer / wep.reloadTime) : 0;
      hud.crouching = p.crouching;
      hud.sprinting = p.sprinting;
      hud.ads = k.ads;
      hud.hitMarker = m.hitMarker;
      hud.hitFlash = m.hitFlash;
      hud.trainingHits = m.trainingHits;
      hud.trainingHeadshots = m.trainingHeadshots;
      hud.playerX = p.x;
      hud.playerZ = p.z;
      hud.playerYaw = p.yaw;
      hud.radarDots = targetsRef.current
        .filter((tg) => tg.respawnTimer <= 0)
        .map((tg) => ({x: tg.x, z: tg.z, kind: 'target' as const}));
      onHudUpdate();
    }
  });

  const playerBundle = BUNDLES[progress.selectedBundle] ?? BUNDLES.ranger;
  const playerSkin = progress.equippedSkins[playerWeaponVis] ?? 'standard';
  const showWorldLabels = gameState.status === 'PLAYING' && !isPaused;

  return (
    <group>
      {isTraining ? (
        <TrainingGroundWorld />
      ) : (
        <>
          <IslandWorld data={islandData} crateVersion={crateVersion} />
          <PulseRingWall ringRef={ringRef} />
        </>
      )}

      {/* Player Avatar */}
      <group ref={playerGroupRef} position={[playerRef.current.x, playerRef.current.y, playerRef.current.z]}>
        <TacticalFighter
          bundle={playerBundle}
          weaponId={playerWeaponVis}
          weaponSkinId={playerSkin}
          animState={playerAnim}
          isReloading={playerReloading}
          muzzleFlash={playerMuzzle}
          meleeSwing={playerMelee}
        />
      </group>

      {/* AI Bots & Teammates */}
      {botList.map((b) => (
        <group
          key={b.id}
          ref={(el) => {
            botGroupRefs.current[b.id] = el;
          }}
          position={[b.x, b.y, b.z]}>
          <TacticalFighter
            bundle={BUNDLES[b.bundleId] ?? BUNDLES.ranger}
            weaponId={b.weaponId}
            animState={b.animState}
            muzzleFlash={b.muzzleTimer > 0}
            showThreatRim={!b.isAlly && b.hitFlash > 0}
            allyBadge={b.isAlly}
            castShadow={progress.graphics === 'high'}
          />
          {showWorldLabels && b.alive && (b.isAlly || b.hitFlash > 0) && (
            <Html position={[0, 2.25, 0]} center zIndexRange={[10, 0]} distanceFactor={16}>
              <div className="pointer-events-none select-none flex flex-col items-center gap-0.5">
                <span
                  className={`px-1 py-0.2 rounded text-[9px] font-bold whitespace-nowrap ${
                    b.isAlly ? 'bg-cyan-900/80 text-cyan-200' : 'bg-red-900/80 text-red-200'
                  }`}>
                  {b.name}
                </span>
                <div className="w-10 h-1 bg-slate-900/80 rounded overflow-hidden">
                  <div
                    className={b.isAlly ? 'h-full bg-cyan-400' : 'h-full bg-red-500'}
                    style={{width: `${Math.max(0, (b.hp / b.maxHp) * 100)}%`}}
                  />
                </div>
              </div>
            </Html>
          )}
        </group>
      ))}

      {/* Training Range Targets */}
      {isTraining &&
        targetList.map((tg) => (
          <group
            key={tg.id}
            ref={(el) => {
              targetGroupRefs.current[tg.id] = el;
            }}
            position={[tg.x, tg.y, tg.z]}>
            {/* Stand */}
            <mesh position={[0, 0.35, 0]} castShadow>
              <cylinderGeometry args={[0.08, 0.14, 0.7, 6]} />
              <meshStandardMaterial color="#334155" />
            </mesh>
            {/* Torso plate */}
            <mesh position={[0, 1.05, 0]} castShadow>
              <boxGeometry args={[0.75, 0.9, 0.18]} />
              <meshStandardMaterial
                color={tg.armored ? '#38BDF8' : '#F97316'}
                roughness={0.4}
                metalness={tg.armored ? 0.6 : 0.15}
              />
            </mesh>
            {/* Bullseye */}
            <mesh position={[0, 1.05, 0.1]}>
              <circleGeometry args={[0.24, 16]} />
              <meshBasicMaterial color="#FFFFFF" />
            </mesh>
            {/* Head plate (2x headshot target) */}
            <mesh position={[0, 1.68, 0]} castShadow>
              <sphereGeometry args={[0.24, 12, 12]} />
              <meshStandardMaterial
                color="#FACC15"
                emissive="#F59E0B"
                emissiveIntensity={0.35}
                roughness={0.35}
              />
            </mesh>
          </group>
        ))}

      <TracerPool tracersRef={tracersRef} />
      <SparkPool sparksRef={sparksRef} />
    </group>
  );
}

/** WebGL Error Boundary */
function WebGlUnavailableFallback() {
  return (
    <div
      role="alert"
      className="w-full h-full flex items-center justify-center bg-slate-950 text-slate-300 p-6 text-center text-sm">
      3D graphics unavailable on this device or browser tab.
    </div>
  );
}

function canCreateWebGLContext(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    c.width = 0;
    c.height = 0;
    return true;
  } catch {
    return false;
  }
}

const WEBGL_ERR_RE = /webgl2? context/i;

class CanvasErrorBoundary extends Component<
  {children: React.ReactNode},
  {error: Error | null}
> {
  state = {error: null as Error | null};
  static getDerivedStateFromError(error: Error) {
    return {error};
  }
  render() {
    if (this.state.error) {
      if (!WEBGL_ERR_RE.test(this.state.error.message ?? '')) throw this.state.error;
      return <WebGlUnavailableFallback />;
    }
    return this.props.children;
  }
}

function CanvasSleepInvalidator({
  status,
  visible,
}: {
  status: string;
  visible: boolean;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const frameloop = useThree((s) => s.frameloop);
  useEffect(() => {
    if (visible && frameloop === 'demand' && status === 'PAUSED') invalidate();
  }, [status, visible, frameloop, invalidate]);
  return null;
}

/** Main exported Game component wrapping R3F Canvas. */
export function Game({
  gameState,
  setGameState,
  gameStateRef,
  externalInputRef,
  touchRef,
  progress,
  isPaused,
  assistOn,
  activeWeaponRef,
  hudRef,
  onHudUpdate,
  onMatchEnd,
  actionSignalRef,
  countdownRef,
}: GameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useInput(containerRef, {enabled: true, externalInputRef});
  const [webGlAvailable, setWebGlAvailable] = useState(canCreateWebGLContext);
  const isPageVisible = usePageVisibility();
  const pgWindow =
    typeof window !== 'undefined' ? (window as PlaygroundWindow) : undefined;
  const isHeadless =
    pgWindow?.__PLAYGROUND_RENDER_ON_CAPTURE__ === true ||
    typeof pgWindow?.__PLAYGROUND_WRAP_WEBGL_RENDERER__ === 'function';

  // Suppress unused variable notice for gameStateRef kept for template parity
  void gameStateRef;

  const createGlRenderer = useCallback((defaultProps: Record<string, unknown>) => {
    try {
      const context =
        !defaultProps.context && defaultProps.canvas instanceof HTMLCanvasElement
          ? (defaultProps.canvas.getContext('webgl2', {
              alpha: false,
              antialias: false,
              powerPreference: 'high-performance',
              preserveDrawingBuffer: false,
            }) ?? undefined)
          : undefined;
      const renderer = new THREE.WebGLRenderer({
        ...defaultProps,
        ...(context ? {context} : {}),
        alpha: false,
        antialias: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      return renderer;
    } catch (err) {
      console.error(err);
      setWebGlAvailable(false);
      return new Promise<never>(() => {});
    }
  }, []);

  const isHigh = progress.graphics === 'high';
  const showLobby = gameState.status === 'START';

  return (
    <div ref={containerRef} className="w-full h-full canvas-wrapper relative">
      {webGlAvailable ? (
        <CanvasErrorBoundary>
          <Canvas
            frameloop={
              !isPageVisible
                ? 'never'
                : isPaused && !isHeadless
                  ? 'demand'
                  : 'always'
            }
            shadows={isHigh}
            dpr={isHigh ? [1, 1.25] : [1, 1.0]}
            gl={createGlRenderer}
            style={{width: '100%', height: '100%'}}>
            <color attach="background" args={[THEME.haze]} />
            <fog attach="fog" args={[THEME.haze, 52, 138]} />
            <CanvasSleepInvalidator status={isPaused ? 'PAUSED' : gameState.status} visible={isPageVisible} />
            <Suspense fallback={null}>
              <ambientLight
                color={getConfig('ambientColor')}
                intensity={getConfig('ambientIntensity')}
              />
              <hemisphereLight
                color={getConfig('hemiSkyColor')}
                groundColor={getConfig('hemiGroundColor')}
                intensity={getConfig('hemiIntensity')}
              />
              <SunLight castShadow={isHigh} />

              {showLobby ? (
                <LobbyScene progress={progress} />
              ) : (
                <BattleScene
                  gameState={gameState}
                  setGameState={setGameState}
                  inputRef={inputRef}
                  touchRef={touchRef}
                  progress={progress}
                  isPaused={isPaused}
                  assistOn={assistOn}
                  activeWeaponRef={activeWeaponRef}
                  hudRef={hudRef}
                  onHudUpdate={onHudUpdate}
                  onMatchEnd={onMatchEnd}
                  actionSignalRef={actionSignalRef}
                  countdownRef={countdownRef}
                />
              )}

              {isHigh && (
                <EffectComposer multisampling={2}>
                  <Bloom
                    luminanceThreshold={1.0}
                    luminanceSmoothing={0.85}
                    intensity={0.35}
                    mipmapBlur
                  />
                </EffectComposer>
              )}
            </Suspense>
          </Canvas>
        </CanvasErrorBoundary>
      ) : (
        <WebGlUnavailableFallback />
      )}
    </div>
  );
}
