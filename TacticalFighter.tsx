import {useFrame} from '@react-three/fiber';
import React, {forwardRef, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {WEAPON_SKINS} from '../constants';
import type {BundleDef, WeaponId, WeaponSkinId} from '../types';

/** Module-level cached procedural PBR micro-textures for zero runtime allocations. */
let _fabricBump: THREE.CanvasTexture | null = null;
let _kevlarBump: THREE.CanvasTexture | null = null;
let _leatherBump: THREE.CanvasTexture | null = null;
let _contactShadowTex: THREE.CanvasTexture | null = null;

function getFabricBumpTexture(): THREE.CanvasTexture {
  if (_fabricBump) return _fabricBump;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 2) {
      for (let x = 0; x < 128; x += 2) {
        const checker = ((x >> 1) + (y >> 1)) & 1;
        const n = checker ? 148 : 112;
        const jitter = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) * 14;
        const v = Math.max(0, Math.min(255, Math.round(n + jitter)));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    // Subtle ripstop reinforcement grid
    ctx.strokeStyle = 'rgba(220,220,220,0.45)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 128; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 128);
      ctx.moveTo(0, i);
      ctx.lineTo(128, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  _fabricBump = tex;
  return tex;
}

function getKevlarBumpTexture(): THREE.CanvasTexture {
  if (_kevlarBump) return _kevlarBump;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#707070';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#B8B8B8';
    for (let y = 0; y < 64; y += 8) {
      for (let x = 0; x < 64; x += 8) {
        const off = (y / 8) % 2 === 0 ? 0 : 4;
        ctx.fillRect((x + off) % 64, y, 4, 4);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  _kevlarBump = tex;
  return tex;
}

function getLeatherBumpTexture(): THREE.CanvasTexture {
  if (_leatherBump) return _leatherBump;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 420; i++) {
      const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * 64;
      const y = (Math.cos(i * 47.3) * 0.5 + 0.5) * 64;
      const v = i % 2 === 0 ? 158 : 102;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  _leatherBump = tex;
  return tex;
}

function getContactShadowTexture(): THREE.CanvasTexture {
  if (_contactShadowTex) return _contactShadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(0,0,0,0.52)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  _contactShadowTex = tex;
  return tex;
}

/** Realistic 3D weapon model authored pointing forward along -Z. */
export const WeaponModel = React.memo(function WeaponModel({
  weaponId,
  skinId = 'standard',
  scale = 1,
}: {
  weaponId: WeaponId;
  skinId?: WeaponSkinId;
  scale?: number;
}) {
  const skin = WEAPON_SKINS[skinId] ?? WEAPON_SKINS.standard;
  const emissive = skin.emissive ?? '#000000';
  const emissiveIntensity = skin.emissive ? 0.35 : 0;

  return (
    <group scale={scale}>
      {weaponId === 'vx7' && (
        <group>
          {/* Upper & lower receiver */}
          <mesh position={[0, 0.025, -0.18]} castShadow>
            <boxGeometry args={[0.056, 0.072, 0.42]} />
            <meshStandardMaterial color={skin.primary} metalness={skin.metalness} roughness={skin.roughness} />
          </mesh>
          <mesh position={[0, -0.012, -0.14]}>
            <boxGeometry args={[0.05, 0.032, 0.24]} />
            <meshStandardMaterial color={skin.secondary} metalness={0.65} roughness={0.4} />
          </mesh>
          {/* Top picatinny rail */}
          <mesh position={[0, 0.068, -0.22]}>
            <boxGeometry args={[0.028, 0.014, 0.38]} />
            <meshStandardMaterial color="#1E293B" metalness={0.8} roughness={0.28} />
          </mesh>
          {/* Fluted barrel + flash hider */}
          <mesh position={[0, 0.032, -0.52]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.015, 0.018, 0.34, 10]} />
            <meshStandardMaterial color="#1F2937" metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.032, -0.69]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.021, 0.019, 0.06, 8]} />
            <meshStandardMaterial color={skin.secondary} metalness={0.88} roughness={0.2} />
          </mesh>
          {/* Ventilated handguard */}
          <mesh position={[0, 0.028, -0.35]}>
            <cylinderGeometry args={[0.036, 0.038, 0.22, 8]} />
            <meshStandardMaterial
              color={skin.accent}
              metalness={0.58}
              roughness={0.34}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
          {/* Angled foregrip */}
          <mesh position={[0, -0.025, -0.36]} rotation={[0.35, 0, 0]}>
            <boxGeometry args={[0.028, 0.065, 0.038]} />
            <meshStandardMaterial color="#111827" roughness={0.75} />
          </mesh>
          {/* Pistol grip */}
          <mesh position={[0, -0.052, -0.04]} rotation={[0.26, 0, 0]}>
            <boxGeometry args={[0.034, 0.095, 0.046]} />
            <meshStandardMaterial color="#111827" roughness={0.78} />
          </mesh>
          {/* Curved STANAG magazine */}
          <mesh position={[0, -0.068, -0.21]} rotation={[0.16, 0, 0]}>
            <boxGeometry args={[0.032, 0.11, 0.066]} />
            <meshStandardMaterial color={skin.secondary} metalness={0.55} roughness={0.48} />
          </mesh>
          <mesh position={[0, -0.145, -0.23]} rotation={[0.3, 0, 0]}>
            <boxGeometry args={[0.031, 0.065, 0.064]} />
            <meshStandardMaterial color="#1E293B" metalness={0.5} roughness={0.5} />
          </mesh>
          {/* Buffer tube + tactical buttstock */}
          <mesh position={[0, 0.022, 0.08]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.017, 0.017, 0.14, 8]} />
            <meshStandardMaterial color="#1F2937" metalness={0.75} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.008, 0.18]}>
            <boxGeometry args={[0.044, 0.095, 0.14]} />
            <meshStandardMaterial color={skin.secondary} roughness={0.55} />
          </mesh>
          {/* Holographic red-dot optic with tinted glass */}
          <mesh position={[0, 0.095, -0.15]}>
            <boxGeometry args={[0.042, 0.044, 0.095]} />
            <meshStandardMaterial color="#1E293B" metalness={0.72} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.096, -0.101]}>
            <planeGeometry args={[0.028, 0.028]} />
            <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={0.4} metalness={0.9} roughness={0.08} />
          </mesh>
        </group>
      )}

      {weaponId === 'kestrel' && (
        <group>
          {/* Precision chassis */}
          <mesh position={[0, 0.02, -0.2]} castShadow>
            <boxGeometry args={[0.052, 0.072, 0.56]} />
            <meshStandardMaterial color={skin.primary} metalness={skin.metalness} roughness={skin.roughness} />
          </mesh>
          {/* Heavy floating barrel */}
          <mesh position={[0, 0.036, -0.68]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.015, 0.021, 0.56, 10]} />
            <meshStandardMaterial color="#1F2937" metalness={0.88} roughness={0.2} />
          </mesh>
          {/* Muzzle brake */}
          <mesh position={[0, 0.036, -0.96]}>
            <boxGeometry args={[0.044, 0.038, 0.085]} />
            <meshStandardMaterial
              color={skin.accent}
              metalness={0.82}
              roughness={0.22}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
          {/* Bolt handle */}
          <mesh position={[0.038, 0.038, -0.08]} rotation={[0, 0, -0.4]}>
            <cylinderGeometry args={[0.008, 0.008, 0.05, 6]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.9} roughness={0.2} />
          </mesh>
          {/* High-power telescopic scope */}
          <mesh position={[0, 0.1, -0.22]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.028, 0.022, 0.3, 12]} />
            <meshStandardMaterial color="#1E293B" metalness={0.82} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.1, -0.37]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.033, 0.028, 0.05, 12]} />
            <meshStandardMaterial color={skin.accent} metalness={0.8} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.1, -0.396]}>
            <circleGeometry args={[0.028, 12]} />
            <meshStandardMaterial color="#0EA5E9" emissive="#0284C7" emissiveIntensity={0.45} metalness={0.95} roughness={0.05} />
          </mesh>
          {/* Folded bipod under barrel */}
          <mesh position={[-0.022, -0.015, -0.44]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.007, 0.007, 0.18, 6]} />
            <meshStandardMaterial color="#111827" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0.022, -0.015, -0.44]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.007, 0.007, 0.18, 6]} />
            <meshStandardMaterial color="#111827" metalness={0.7} roughness={0.35} />
          </mesh>
          {/* Adjustable stock + cheek riser */}
          <mesh position={[0, 0.0, 0.16]}>
            <boxGeometry args={[0.048, 0.09, 0.26]} />
            <meshStandardMaterial color={skin.secondary} roughness={0.48} />
          </mesh>
          <mesh position={[0, 0.055, 0.16]}>
            <boxGeometry args={[0.036, 0.024, 0.16]} />
            <meshStandardMaterial color="#111827" roughness={0.7} />
          </mesh>
        </group>
      )}

      {weaponId === 'breacher' && (
        <group>
          <mesh position={[0, 0.02, -0.18]} castShadow>
            <boxGeometry args={[0.072, 0.082, 0.4]} />
            <meshStandardMaterial color={skin.primary} metalness={skin.metalness} roughness={skin.roughness} />
          </mesh>
          <mesh position={[0, 0.042, -0.46]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.021, 0.021, 0.36, 10]} />
            <meshStandardMaterial color="#1F2937" metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.004, -0.43]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.018, 0.018, 0.31, 10]} />
            <meshStandardMaterial color={skin.secondary} metalness={0.8} roughness={0.3} />
          </mesh>
          {/* Ribbed pump forend */}
          <mesh position={[0, -0.022, -0.35]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.034, 0.034, 0.18, 8]} />
            <meshStandardMaterial
              color={skin.accent}
              metalness={0.45}
              roughness={0.45}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
          {/* Grip & angled stock */}
          <mesh position={[0, -0.05, -0.02]} rotation={[0.3, 0, 0]}>
            <boxGeometry args={[0.04, 0.09, 0.05]} />
            <meshStandardMaterial color="#111827" roughness={0.78} />
          </mesh>
          <mesh position={[0, -0.02, 0.14]} rotation={[-0.14, 0, 0]}>
            <boxGeometry args={[0.052, 0.095, 0.24]} />
            <meshStandardMaterial color={skin.secondary} roughness={0.52} />
          </mesh>
        </group>
      )}

      {weaponId === 'viper' && (
        <group>
          <mesh position={[0, 0.022, -0.14]} castShadow>
            <boxGeometry args={[0.062, 0.08, 0.3]} />
            <meshStandardMaterial color={skin.primary} metalness={skin.metalness} roughness={skin.roughness} />
          </mesh>
          <mesh position={[0, 0.025, -0.36]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 0.2, 10]} />
            <meshStandardMaterial
              color={skin.accent}
              metalness={0.72}
              roughness={0.26}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
          <mesh position={[0, -0.09, -0.14]} rotation={[0.08, 0, 0]}>
            <boxGeometry args={[0.032, 0.16, 0.052]} />
            <meshStandardMaterial color={skin.secondary} metalness={0.62} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.075, -0.15]}>
            <boxGeometry args={[0.036, 0.032, 0.085]} />
            <meshStandardMaterial color={skin.accent} emissive={emissive} emissiveIntensity={emissiveIntensity * 1.2} />
          </mesh>
          {/* Compact wire folding stock */}
          <mesh position={[0, 0.02, 0.09]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.01, 0.01, 0.14, 6]} />
            <meshStandardMaterial color="#1F2937" metalness={0.85} roughness={0.28} />
          </mesh>
        </group>
      )}

      {weaponId === 'sidearm' && (
        <group>
          <mesh position={[0, 0.03, -0.12]} castShadow>
            <boxGeometry args={[0.042, 0.056, 0.24]} />
            <meshStandardMaterial color={skin.primary} metalness={skin.metalness} roughness={skin.roughness} />
          </mesh>
          <mesh position={[0, 0.002, -0.16]}>
            <boxGeometry args={[0.038, 0.022, 0.15]} />
            <meshStandardMaterial
              color={skin.accent}
              metalness={0.7}
              roughness={0.3}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
          <mesh position={[0, -0.048, -0.02]} rotation={[0.24, 0, 0]}>
            <boxGeometry args={[0.036, 0.11, 0.052]} />
            <meshStandardMaterial color="#111827" roughness={0.72} />
          </mesh>
        </group>
      )}

      {weaponId === 'blade' && (
        <group rotation={[0.15, 0, 0]}>
          <mesh position={[0, 0, -0.02]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.02, 0.022, 0.17, 8]} />
            <meshStandardMaterial color="#1F2937" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0, -0.12]}>
            <boxGeometry args={[0.072, 0.1, 0.022]} />
            <meshStandardMaterial color={skin.accent} metalness={0.85} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.008, -0.35]} castShadow>
            <boxGeometry args={[0.012, 0.064, 0.44]} />
            <meshStandardMaterial
              color={skin.primary}
              metalness={0.95}
              roughness={0.14}
              emissive={emissive}
              emissiveIntensity={emissiveIntensity * 1.1}
            />
          </mesh>
          {/* Tapered sharp blade tip */}
          <mesh position={[0, 0.008, -0.61]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.032, 0.11, 4]} />
            <meshStandardMaterial color="#E2E8F0" metalness={0.95} roughness={0.14} />
          </mesh>
        </group>
      )}
    </group>
  );
});

export interface TacticalFighterProps {
  bundle: BundleDef;
  weaponId?: WeaponId;
  weaponSkinId?: WeaponSkinId;
  animState?: 'idle' | 'walk' | 'run' | 'crouch';
  isReloading?: boolean;
  muzzleFlash?: boolean;
  meleeSwing?: boolean;
  showThreatRim?: boolean;
  castShadow?: boolean;
  allyBadge?: boolean;
}

/**
 * Realistic multi-jointed 3D tactical operator (authored facing -Z, boot soles resting at Y = 0).
 * Features anatomical proportions, sculpted head/face/helmet, layered Kevlar MOLLE plate carrier,
 * pouch loadout, knee/elbow pads, lace-up combat boots, articulated joints, and organic animations.
 */
export const TacticalFighter = forwardRef<THREE.Group, TacticalFighterProps>(
  function TacticalFighter(
    {
      bundle,
      weaponId = 'vx7',
      weaponSkinId = 'standard',
      animState = 'idle',
      isReloading = false,
      muzzleFlash = false,
      meleeSwing = false,
      showThreatRim = false,
      castShadow = true,
      allyBadge = false,
    },
    ref,
  ) {
    const bodyPivot = useRef<THREE.Group>(null);
    const upperTorso = useRef<THREE.Group>(null);
    const headPivot = useRef<THREE.Group>(null);
    const leftLeg = useRef<THREE.Group>(null);
    const leftKnee = useRef<THREE.Group>(null);
    const rightLeg = useRef<THREE.Group>(null);
    const rightKnee = useRef<THREE.Group>(null);
    const leftArm = useRef<THREE.Group>(null);
    const leftElbow = useRef<THREE.Group>(null);
    const rightArm = useRef<THREE.Group>(null);
    const rightElbow = useRef<THREE.Group>(null);
    const weaponPivot = useRef<THREE.Group>(null);

    const textures = useMemo(
      () => ({
        fabric: getFabricBumpTexture(),
        kevlar: getKevlarBumpTexture(),
        leather: getLeatherBumpTexture(),
        shadow: getContactShadowTexture(),
      }),
      [],
    );

    const darkerLeather = useMemo(() => {
      const c = new THREE.Color(bundle.bootsColor);
      c.multiplyScalar(0.72);
      return `#${c.getHexString()}`;
    }, [bundle.bootsColor]);

    useFrame(({clock}, delta) => {
      const t = clock.getElapsedTime();
      const dt = Math.min(delta, 0.1);
      const isMoving = animState === 'walk' || animState === 'run';
      const isRun = animState === 'run';
      const isCrouch = animState === 'crouch';
      const speed = isRun ? 12.8 : 7.8;
      const stride = isRun ? 0.68 : animState === 'walk' ? 0.38 : 0;

      // Grounded vertical hip motion + double-frequency stride bob + subtle breathing
      if (bodyPivot.current) {
        const targetY = isCrouch
          ? -0.34
          : isMoving
            ? Math.abs(Math.sin(t * speed)) * (isRun ? 0.055 : 0.028) - (isRun ? 0.02 : 0.008)
            : 0;
        bodyPivot.current.position.y = THREE.MathUtils.lerp(bodyPivot.current.position.y, targetY, 12 * dt);
        const targetPitch = isRun ? 0.15 : isCrouch ? 0.24 : isMoving ? 0.06 : 0;
        bodyPivot.current.rotation.x = THREE.MathUtils.lerp(bodyPivot.current.rotation.x, targetPitch, 10 * dt);
      }

      // Upper torso natural counter-twist & breathing expansion
      if (upperTorso.current) {
        const breathe = 1 + Math.sin(t * (isRun ? 5.2 : 1.9)) * (isRun ? 0.022 : 0.014);
        upperTorso.current.scale.set(breathe, 1, breathe);
        const twist = isMoving ? Math.sin(t * speed) * (isRun ? 0.12 : 0.06) : Math.sin(t * 0.9) * 0.03;
        upperTorso.current.rotation.y = THREE.MathUtils.lerp(upperTorso.current.rotation.y, twist, 10 * dt);
      }

      // Subtle human head stabilization & tactical scan
      if (headPivot.current) {
        const yawScan = isReloading ? -0.14 : isMoving ? Math.sin(t * speed) * -0.05 : Math.sin(t * 0.7) * 0.14;
        const pitchLook = isReloading ? -0.26 : isCrouch ? -0.16 : isRun ? -0.12 : Math.sin(t * 1.1) * 0.025;
        headPivot.current.rotation.y = THREE.MathUtils.lerp(headPivot.current.rotation.y, yawScan, 8 * dt);
        headPivot.current.rotation.x = THREE.MathUtils.lerp(headPivot.current.rotation.x, pitchLook, 8 * dt);
      }

      // Realistic articulated legs (hip swing + natural trailing knee flexion)
      if (leftLeg.current && rightLeg.current && leftKnee.current && rightKnee.current) {
        if (isCrouch) {
          leftLeg.current.rotation.x = THREE.MathUtils.lerp(leftLeg.current.rotation.x, -0.78, 12 * dt);
          leftKnee.current.rotation.x = THREE.MathUtils.lerp(leftKnee.current.rotation.x, 1.15, 12 * dt);
          rightLeg.current.rotation.x = THREE.MathUtils.lerp(rightLeg.current.rotation.x, -0.22, 12 * dt);
          rightKnee.current.rotation.x = THREE.MathUtils.lerp(rightKnee.current.rotation.x, 0.92, 12 * dt);
        } else if (isMoving) {
          const lPhase = Math.sin(t * speed);
          const rPhase = Math.sin(t * speed + Math.PI);
          leftLeg.current.rotation.x = lPhase * stride;
          rightLeg.current.rotation.x = rPhase * stride;
          // Knee bends positively (shin tucks back) during push-off / swing-through
          leftKnee.current.rotation.x = Math.max(0.06, -Math.cos(t * speed) * (isRun ? 0.9 : 0.48) + 0.18);
          rightKnee.current.rotation.x = Math.max(0.06, -Math.cos(t * speed + Math.PI) * (isRun ? 0.9 : 0.48) + 0.18);
        } else {
          // Relaxed athletic ready stance
          leftLeg.current.rotation.x = THREE.MathUtils.lerp(leftLeg.current.rotation.x, -0.06, 10 * dt);
          leftKnee.current.rotation.x = THREE.MathUtils.lerp(leftKnee.current.rotation.x, 0.08, 10 * dt);
          rightLeg.current.rotation.x = THREE.MathUtils.lerp(rightLeg.current.rotation.x, 0.05, 10 * dt);
          rightKnee.current.rotation.x = THREE.MathUtils.lerp(rightKnee.current.rotation.x, 0.05, 10 * dt);
        }
      }

      // Articulated arms holding weapon naturally (forearm bend at elbows!)
      if (leftArm.current && rightArm.current && leftElbow.current && rightElbow.current) {
        if (weaponId === 'blade') {
          const swing = isMoving ? Math.sin(t * speed) * 0.45 : Math.sin(t * 2.0) * 0.04;
          leftArm.current.rotation.x = THREE.MathUtils.lerp(leftArm.current.rotation.x, -swing, 12 * dt);
          leftArm.current.rotation.y = THREE.MathUtils.lerp(leftArm.current.rotation.y, 0.08, 12 * dt);
          leftElbow.current.rotation.x = THREE.MathUtils.lerp(leftElbow.current.rotation.x, -0.45, 12 * dt);
          const rTarget = meleeSwing ? -1.45 + Math.sin(t * 28) * 1.15 : -0.35 + swing * 0.4;
          rightArm.current.rotation.x = THREE.MathUtils.lerp(rightArm.current.rotation.x, rTarget, 16 * dt);
          rightElbow.current.rotation.x = THREE.MathUtils.lerp(rightElbow.current.rotation.x, meleeSwing ? -0.2 : -0.65, 14 * dt);
        } else {
          // Two-hand rifle grip with natural shoulder tuck & elbow flexion
          const sway = isMoving ? Math.sin(t * speed) * 0.045 : Math.sin(t * 1.9) * 0.014;
          const recoil = muzzleFlash ? -0.1 : 0;
          const reloadLift = isReloading ? 0.28 + Math.sin(t * 11) * 0.22 : 0;

          rightArm.current.rotation.x = THREE.MathUtils.lerp(
            rightArm.current.rotation.x,
            (isReloading ? -0.65 : -0.92) + recoil + sway,
            14 * dt,
          );
          rightArm.current.rotation.y = THREE.MathUtils.lerp(rightArm.current.rotation.y, 0.14, 10 * dt);
          rightElbow.current.rotation.x = THREE.MathUtils.lerp(
            rightElbow.current.rotation.x,
            isReloading ? -0.6 : -0.38,
            12 * dt,
          );

          leftArm.current.rotation.x = THREE.MathUtils.lerp(
            leftArm.current.rotation.x,
            (isReloading ? -1.08 + reloadLift : -0.78) + sway,
            14 * dt,
          );
          leftArm.current.rotation.y = THREE.MathUtils.lerp(
            leftArm.current.rotation.y,
            isReloading ? 0.62 : 0.46,
            12 * dt,
          );
          leftElbow.current.rotation.x = THREE.MathUtils.lerp(
            leftElbow.current.rotation.x,
            isReloading ? -0.92 : -0.58,
            12 * dt,
          );
        }
      }

      // Weapon recoil kick & reload tilt
      if (weaponPivot.current) {
        if (isReloading) {
          weaponPivot.current.rotation.z = THREE.MathUtils.lerp(
            weaponPivot.current.rotation.z,
            0.52 + Math.sin(t * 10) * 0.2,
            12 * dt,
          );
          weaponPivot.current.position.z = THREE.MathUtils.lerp(weaponPivot.current.position.z, -0.02, 12 * dt);
        } else {
          const kickZ = muzzleFlash ? 0.055 : 0;
          weaponPivot.current.rotation.z = THREE.MathUtils.lerp(weaponPivot.current.rotation.z, 0, 14 * dt);
          weaponPivot.current.position.z = THREE.MathUtils.lerp(weaponPivot.current.position.z, -0.06 + kickZ, 18 * dt);
        }
      }
    });

    return (
      <group ref={ref}>
        {/* Ground contact shadow disc (grounds boots cleanly on terrain/deck) */}
        <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.05, 0.92]} />
          <meshBasicMaterial map={textures.shadow} transparent opacity={0.85} depthWrite={false} />
        </mesh>

        {/* Ground ring indicators */}
        {allyBadge && (
          <mesh position={[0, 0.032, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.38, 0.49, 28]} />
            <meshBasicMaterial color="#22D3EE" transparent opacity={0.88} />
          </mesh>
        )}
        {showThreatRim && (
          <mesh position={[0, 0.032, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.4, 0.52, 28]} />
            <meshBasicMaterial color="#EF4444" transparent opacity={0.85} />
          </mesh>
        )}

        <group ref={bodyPivot}>
          {/* === PELVIS / HIPS & TACTICAL UTILITY BELT (y = 0.84) === */}
          <group position={[0, 0.85, 0]}>
            <mesh castShadow={castShadow} receiveShadow scale={[1.18, 0.82, 0.82]}>
              <cylinderGeometry args={[0.175, 0.165, 0.2, 12]} />
              <meshStandardMaterial
                color={bundle.pantsColor}
                bumpMap={textures.fabric}
                bumpScale={0.015}
                roughness={0.82}
              />
            </mesh>
            {/* Utility belt */}
            <mesh scale={[1.22, 1, 0.86]}>
              <cylinderGeometry args={[0.18, 0.18, 0.075, 14]} />
              <meshStandardMaterial
                color={darkerLeather}
                bumpMap={textures.leather}
                bumpScale={0.012}
                roughness={0.55}
                metalness={0.18}
              />
            </mesh>
            {/* Metallic belt buckle at front (-Z) */}
            <mesh position={[0, 0, -0.16]}>
              <boxGeometry args={[0.075, 0.068, 0.025]} />
              <meshStandardMaterial color="#475569" metalness={0.82} roughness={0.28} />
            </mesh>
            {/* Hip pouches */}
            <mesh position={[-0.22, -0.02, -0.02]} castShadow={castShadow}>
              <boxGeometry args={[0.08, 0.12, 0.14]} />
              <meshStandardMaterial color={bundle.backpackColor} bumpMap={textures.fabric} bumpScale={0.012} roughness={0.78} />
            </mesh>
            <mesh position={[0.21, -0.02, 0.06]} castShadow={castShadow}>
              <boxGeometry args={[0.075, 0.11, 0.12]} />
              <meshStandardMaterial color={bundle.backpackColor} bumpMap={textures.fabric} bumpScale={0.012} roughness={0.78} />
            </mesh>
          </group>

          {/* === UPPER TORSO (athletic V-taper with breathing/twist pivot) === */}
          <group ref={upperTorso} position={[0, 0.92, 0]}>
            {/* Abdomen / Combat shirt waist */}
            <mesh position={[0, 0.12, 0]} castShadow={castShadow} receiveShadow scale={[1.18, 1, 0.82]}>
              <cylinderGeometry args={[0.195, 0.165, 0.28, 14]} />
              <meshStandardMaterial
                color={bundle.jacketColor}
                bumpMap={textures.fabric}
                bumpScale={0.018}
                roughness={0.76}
              />
            </mesh>
            {/* Chest / Broad athletic ribcage */}
            <mesh position={[0, 0.34, 0]} castShadow={castShadow} receiveShadow scale={[1.28, 1, 0.84]}>
              <cylinderGeometry args={[0.215, 0.195, 0.3, 14]} />
              <meshStandardMaterial
                color={bundle.jacketColor}
                bumpMap={textures.fabric}
                bumpScale={0.018}
                roughness={0.76}
              />
            </mesh>
            {/* Sculpted trapezius / collar slope */}
            <mesh position={[0, 0.5, 0]} scale={[1.3, 0.52, 0.78]}>
              <sphereGeometry args={[0.195, 14, 10]} />
              <meshStandardMaterial
                color={bundle.jacketColor}
                bumpMap={textures.fabric}
                bumpScale={0.015}
                roughness={0.74}
              />
            </mesh>

            {/* Layered Kevlar MOLLE Plate Carrier Vest */}
            <group position={[0, 0.29, 0]}>
              {/* Main carrier core */}
              <mesh castShadow={castShadow} scale={[1.2, 1, 0.92]}>
                <cylinderGeometry args={[0.2, 0.185, 0.39, 12]} />
                <meshStandardMaterial
                  color={bundle.helmetColor}
                  bumpMap={textures.kevlar}
                  bumpScale={0.022}
                  roughness={0.58}
                  metalness={0.18}
                />
              </mesh>
              {/* Front angled ballistic armor plate (-Z) */}
              <mesh position={[0, 0.02, -0.175]} castShadow={castShadow}>
                <boxGeometry args={[0.27, 0.31, 0.055]} />
                <meshStandardMaterial
                  color={bundle.helmetColor}
                  bumpMap={textures.kevlar}
                  bumpScale={0.02}
                  roughness={0.48}
                  metalness={0.3}
                />
              </mesh>
              {/* Subtle chest ID patch / accent strip */}
              <mesh position={[0, 0.11, -0.205]}>
                <boxGeometry args={[0.16, 0.042, 0.014]} />
                <meshStandardMaterial
                  color={bundle.accentColor}
                  emissive={bundle.accentColor}
                  emissiveIntensity={0.45}
                  roughness={0.3}
                />
              </mesh>
              {/* Three front tactical magazine pouches */}
              {[-0.088, 0, 0.088].map((px) => (
                <mesh key={px} position={[px, -0.065, -0.21]} castShadow={castShadow}>
                  <boxGeometry args={[0.072, 0.13, 0.055]} />
                  <meshStandardMaterial
                    color={darkerLeather}
                    bumpMap={textures.fabric}
                    bumpScale={0.016}
                    roughness={0.78}
                  />
                </mesh>
              ))}
              {/* Shoulder harness straps connecting front to back */}
              <mesh position={[-0.145, 0.21, 0]} rotation={[0, 0, -0.18]}>
                <boxGeometry args={[0.075, 0.045, 0.32]} />
                <meshStandardMaterial color={darkerLeather} roughness={0.68} />
              </mesh>
              <mesh position={[0.145, 0.21, 0]} rotation={[0, 0, 0.18]}>
                <boxGeometry args={[0.075, 0.045, 0.32]} />
                <meshStandardMaterial color={darkerLeather} roughness={0.68} />
              </mesh>
              {/* Tactical shoulder radio handset + whip antenna */}
              <group position={[-0.14, 0.1, -0.195]}>
                <mesh>
                  <boxGeometry args={[0.046, 0.082, 0.032]} />
                  <meshStandardMaterial color="#1E293B" roughness={0.45} metalness={0.4} />
                </mesh>
                <mesh position={[0, 0.1, 0]}>
                  <cylinderGeometry args={[0.004, 0.005, 0.16, 5]} />
                  <meshStandardMaterial color="#0F172A" metalness={0.8} roughness={0.3} />
                </mesh>
              </group>
              {/* Rear ceramic ballistic plate (+Z) */}
              <mesh position={[0, 0.02, 0.165]}>
                <boxGeometry args={[0.26, 0.3, 0.045]} />
                <meshStandardMaterial color={bundle.helmetColor} bumpMap={textures.kevlar} bumpScale={0.02} roughness={0.5} />
              </mesh>
            </group>

            {/* Contoured Tactical Assault Backpack (+Z) */}
            <group position={[0, 0.28, 0.24]}>
              <mesh castShadow={castShadow} scale={[1.05, 1.25, 0.56]}>
                <sphereGeometry args={[0.18, 12, 10]} />
                <meshStandardMaterial
                  color={bundle.backpackColor}
                  bumpMap={textures.fabric}
                  bumpScale={0.02}
                  roughness={0.78}
                />
              </mesh>
              {/* Front zip pocket */}
              <mesh position={[0, -0.04, 0.1]}>
                <boxGeometry args={[0.22, 0.22, 0.055]} />
                <meshStandardMaterial color={darkerLeather} roughness={0.72} />
              </mesh>
              {/* Rolled sleeping mat / tarp strapped below */}
              <mesh position={[0, -0.22, 0.02]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.048, 0.048, 0.3, 10]} />
                <meshStandardMaterial color={bundle.jacketColor} bumpMap={textures.fabric} bumpScale={0.015} roughness={0.85} />
              </mesh>
              {/* Accent beacon tab */}
              <mesh position={[0, 0.11, 0.095]}>
                <boxGeometry args={[0.11, 0.032, 0.014]} />
                <meshStandardMaterial
                  color={bundle.accentColor}
                  emissive={bundle.accentColor}
                  emissiveIntensity={0.48}
                />
              </mesh>
              {/* Optional sculpted aero-fins for Legendary / Event bundles */}
              {bundle.hasWings && (
                <>
                  <mesh position={[-0.31, 0.14, 0.04]} rotation={[0.12, -0.28, 0.42]} castShadow={castShadow}>
                    <boxGeometry args={[0.42, 0.095, 0.026]} />
                    <meshStandardMaterial
                      color={bundle.accentColor}
                      emissive={bundle.accentColor}
                      emissiveIntensity={0.52}
                      metalness={0.82}
                      roughness={0.18}
                    />
                  </mesh>
                  <mesh position={[0.31, 0.14, 0.04]} rotation={[0.12, 0.28, -0.42]} castShadow={castShadow}>
                    <boxGeometry args={[0.42, 0.095, 0.026]} />
                    <meshStandardMaterial
                      color={bundle.accentColor}
                      emissive={bundle.accentColor}
                      emissiveIntensity={0.52}
                      metalness={0.82}
                      roughness={0.18}
                    />
                  </mesh>
                </>
              )}
            </group>

            {/* === NECK & SCULPTED HUMAN HEAD (facing -Z) === */}
            <mesh position={[0, 0.56, 0]}>
              <cylinderGeometry args={[0.068, 0.082, 0.14, 10]} />
              <meshStandardMaterial color={bundle.skinColor} roughness={0.62} />
            </mesh>
            {/* Neck gaiter / shirt collar */}
            <mesh position={[0, 0.53, 0]}>
              <cylinderGeometry args={[0.094, 0.108, 0.075, 12]} />
              <meshStandardMaterial color={bundle.maskColor} bumpMap={textures.fabric} bumpScale={0.015} roughness={0.8} />
            </mesh>

            <group ref={headPivot} position={[0, 0.72, 0]}>
              {/* Sculpted oval cranium */}
              <mesh castShadow={castShadow} scale={[0.92, 1.08, 0.98]}>
                <sphereGeometry args={[0.145, 16, 14]} />
                <meshStandardMaterial color={bundle.skinColor} roughness={0.58} metalness={0.04} />
              </mesh>
              {/* Tapered realistic jawline & chin */}
              <mesh position={[0, -0.075, -0.028]} scale={[0.88, 0.85, 0.88]}>
                <cylinderGeometry args={[0.115, 0.068, 0.12, 12]} />
                <meshStandardMaterial color={bundle.skinColor} roughness={0.6} />
              </mesh>
              {/* Sculpted nose bridge (-Z) */}
              <mesh position={[0, 0.0, -0.142]} rotation={[0.25, 0, 0]}>
                <boxGeometry args={[0.032, 0.056, 0.034]} />
                <meshStandardMaterial color={bundle.skinColor} roughness={0.56} />
              </mesh>
              {/* Ears */}
              <mesh position={[-0.132, 0.0, 0.01]} scale={[0.5, 0.95, 0.75]}>
                <sphereGeometry args={[0.038, 8, 8]} />
                <meshStandardMaterial color={bundle.skinColor} roughness={0.62} />
              </mesh>
              <mesh position={[0.132, 0.0, 0.01]} scale={[0.5, 0.95, 0.75]}>
                <sphereGeometry args={[0.038, 8, 8]} />
                <meshStandardMaterial color={bundle.skinColor} roughness={0.62} />
              </mesh>

              {/* Contoured lower-face tactical mask / respirator */}
              <mesh position={[0, -0.068, -0.032]} scale={[0.97, 0.95, 0.96]}>
                <cylinderGeometry args={[0.122, 0.088, 0.125, 12]} />
                <meshStandardMaterial
                  color={bundle.maskColor}
                  bumpMap={textures.fabric}
                  bumpScale={0.016}
                  roughness={0.62}
                  metalness={0.18}
                />
              </mesh>
              {/* Front breathing filter valve */}
              <mesh position={[0, -0.072, -0.145]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.026, 0.03, 0.024, 10]} />
                <meshStandardMaterial color="#1E293B" metalness={0.6} roughness={0.35} />
              </mesh>

              {/* Eyes & Eyebrows or Ballistic Wrap-Around Visor */}
              {bundle.hasVisor ? (
                <group>
                  <mesh position={[0, 0.026, -0.02]} scale={[1.02, 0.92, 1.02]}>
                    <sphereGeometry args={[0.146, 16, 10, Math.PI * 1.16, Math.PI * 0.68, Math.PI * 0.34, Math.PI * 0.24]} />
                    <meshStandardMaterial
                      color={bundle.accentColor}
                      emissive={bundle.accentColor}
                      emissiveIntensity={0.42}
                      metalness={0.92}
                      roughness={0.08}
                    />
                  </mesh>
                  {/* Visor goggle strap wrapping smoothly around helmet */}
                  <mesh position={[0, 0.036, 0.005]} rotation={[0.04, 0, 0]} scale={[1.03, 1, 1.08]}>
                    <cylinderGeometry args={[0.148, 0.148, 0.036, 18, 1, true]} />
                    <meshStandardMaterial color="#0F172A" roughness={0.62} side={THREE.DoubleSide} />
                  </mesh>
                </group>
              ) : (
                <group>
                  {/* Left & right realistic eyes (sclera + dark iris + catchlight) */}
                  {[-0.048, 0.048].map((ex) => (
                    <group key={ex} position={[ex, 0.026, -0.132]}>
                      <mesh scale={[1.1, 0.75, 0.6]}>
                        <sphereGeometry args={[0.022, 10, 8]} />
                        <meshStandardMaterial color="#F1F5F9" roughness={0.18} />
                      </mesh>
                      <mesh position={[0, 0, -0.011]}>
                        <sphereGeometry args={[0.012, 8, 8]} />
                        <meshStandardMaterial color="#1E293B" roughness={0.1} metalness={0.2} />
                      </mesh>
                      {/* Eyebrow ridge */}
                      <mesh position={[0, 0.028, -0.002]} rotation={[0, 0, ex < 0 ? 0.08 : -0.08]}>
                        <boxGeometry args={[0.048, 0.012, 0.014]} />
                        <meshStandardMaterial color="#1C1917" roughness={0.9} />
                      </mesh>
                    </group>
                  ))}
                </group>
              )}

              {/* === HEADGEAR VARIANTS === */}
              {bundle.hasHood ? (
                <group>
                  <mesh position={[0, 0.04, 0.012]} castShadow={castShadow} scale={[1.08, 1.15, 1.12]}>
                    <sphereGeometry args={[0.158, 16, 12]} />
                    <meshStandardMaterial
                      color={bundle.helmetColor}
                      bumpMap={textures.fabric}
                      bumpScale={0.022}
                      roughness={0.8}
                    />
                  </mesh>
                </group>
              ) : bundle.hasCap ? (
                <group>
                  {/* Rounded crown */}
                  <mesh position={[0, 0.055, 0.005]} castShadow={castShadow} scale={[1.01, 0.92, 1.04]}>
                    <sphereGeometry args={[0.15, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
                    <meshStandardMaterial
                      color={bundle.helmetColor}
                      bumpMap={textures.fabric}
                      bumpScale={0.018}
                      roughness={0.82}
                    />
                  </mesh>
                  {/* Curved tactical cap brim (-Z) */}
                  <mesh position={[0, 0.068, -0.17]} rotation={[0.12, 0, 0]} scale={[1.0, 0.16, 0.9]}>
                    <cylinderGeometry args={[0.12, 0.132, 0.07, 14]} />
                    <meshStandardMaterial color={bundle.helmetColor} roughness={0.8} />
                  </mesh>
                </group>
              ) : (
                <group>
                  {/* FAST-style sculpted ballistic helmet shell */}
                  <mesh position={[0, 0.042, 0.008]} castShadow={castShadow} scale={[1.04, 0.96, 1.08]}>
                    <sphereGeometry args={[0.158, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
                    <meshStandardMaterial
                      color={bundle.helmetColor}
                      bumpMap={textures.kevlar}
                      bumpScale={0.015}
                      roughness={0.42}
                      metalness={0.32}
                    />
                  </mesh>
                  {/* Front NVG shroud mount (-Z) */}
                  <mesh position={[0, 0.11, -0.155]}>
                    <boxGeometry args={[0.065, 0.068, 0.032]} />
                    <meshStandardMaterial color="#1E293B" metalness={0.75} roughness={0.3} />
                  </mesh>
                  {/* Side accessory rails */}
                  <mesh position={[-0.16, 0.075, -0.02]}>
                    <boxGeometry args={[0.02, 0.032, 0.16]} />
                    <meshStandardMaterial color="#0F172A" metalness={0.65} roughness={0.35} />
                  </mesh>
                  <mesh position={[0.16, 0.075, -0.02]}>
                    <boxGeometry args={[0.02, 0.032, 0.16]} />
                    <meshStandardMaterial color="#0F172A" metalness={0.65} roughness={0.35} />
                  </mesh>
                </group>
              )}

              {/* Tactical Comms Headset ear cups + boom mic */}
              <mesh position={[-0.152, 0.01, 0.01]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.052, 0.052, 0.042, 12]} />
                <meshStandardMaterial color="#1E293B" roughness={0.45} metalness={0.4} />
              </mesh>
              <mesh position={[0.152, 0.01, 0.01]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.052, 0.052, 0.042, 12]} />
                <meshStandardMaterial color="#1E293B" roughness={0.45} metalness={0.4} />
              </mesh>
              <mesh position={[-0.11, -0.04, -0.095]} rotation={[0.25, 0.85, 0]}>
                <cylinderGeometry args={[0.006, 0.006, 0.14, 6]} />
                <meshStandardMaterial color="#0F172A" metalness={0.7} roughness={0.35} />
              </mesh>
            </group>

            {/* === LEFT ARTICULATED ARM === */}
            <group ref={leftArm} position={[-0.29, 0.44, 0]}>
              {/* Deltoid shoulder cap */}
              <mesh castShadow={castShadow}>
                <sphereGeometry args={[0.088, 12, 10]} />
                <meshStandardMaterial color={bundle.jacketColor} bumpMap={textures.fabric} bumpScale={0.016} roughness={0.76} />
              </mesh>
              {/* Shoulder armor patch */}
              <mesh position={[-0.068, -0.02, 0]}>
                <boxGeometry args={[0.032, 0.11, 0.11]} />
                <meshStandardMaterial color={bundle.accentColor} roughness={0.42} metalness={0.35} />
              </mesh>
              {/* Tapered upper bicep */}
              <mesh position={[0, -0.14, 0]} castShadow={castShadow}>
                <cylinderGeometry args={[0.072, 0.058, 0.28, 10]} />
                <meshStandardMaterial color={bundle.jacketColor} bumpMap={textures.fabric} bumpScale={0.016} roughness={0.76} />
              </mesh>
              {/* Left Elbow Pivot */}
              <group ref={leftElbow} position={[0, -0.28, 0]}>
                <mesh>
                  <sphereGeometry args={[0.058, 10, 8]} />
                  <meshStandardMaterial color={darkerLeather} roughness={0.62} />
                </mesh>
                {/* Tapered forearm */}
                <mesh position={[0, -0.13, 0]} castShadow={castShadow}>
                  <cylinderGeometry args={[0.056, 0.044, 0.26, 10]} />
                  <meshStandardMaterial color={bundle.jacketColor} bumpMap={textures.fabric} bumpScale={0.014} roughness={0.74} />
                </mesh>
                {/* Tactical GPS wristwatch */}
                <mesh position={[0, -0.21, 0]}>
                  <cylinderGeometry args={[0.05, 0.05, 0.038, 10]} />
                  <meshStandardMaterial color="#0F172A" metalness={0.5} roughness={0.4} />
                </mesh>
                {/* Armored gloved hand */}
                <mesh position={[0, -0.275, -0.005]} scale={[0.92, 1.1, 0.68]}>
                  <sphereGeometry args={[0.05, 10, 8]} />
                  <meshStandardMaterial color={darkerLeather} bumpMap={textures.leather} bumpScale={0.012} roughness={0.58} />
                </mesh>
              </group>
            </group>

            {/* === RIGHT ARTICULATED ARM + WEAPON === */}
            <group ref={rightArm} position={[0.29, 0.44, 0]}>
              <mesh castShadow={castShadow}>
                <sphereGeometry args={[0.088, 12, 10]} />
                <meshStandardMaterial color={bundle.jacketColor} bumpMap={textures.fabric} bumpScale={0.016} roughness={0.76} />
              </mesh>
              <mesh position={[0.068, -0.02, 0]}>
                <boxGeometry args={[0.032, 0.11, 0.11]} />
                <meshStandardMaterial color={bundle.accentColor} roughness={0.42} metalness={0.35} />
              </mesh>
              <mesh position={[0, -0.14, 0]} castShadow={castShadow}>
                <cylinderGeometry args={[0.072, 0.058, 0.28, 10]} />
                <meshStandardMaterial color={bundle.jacketColor} bumpMap={textures.fabric} bumpScale={0.016} roughness={0.76} />
              </mesh>
              <group ref={rightElbow} position={[0, -0.28, 0]}>
                <mesh>
                  <sphereGeometry args={[0.058, 10, 8]} />
                  <meshStandardMaterial color={darkerLeather} roughness={0.62} />
                </mesh>
                <mesh position={[0, -0.13, 0]} castShadow={castShadow}>
                  <cylinderGeometry args={[0.056, 0.044, 0.26, 10]} />
                  <meshStandardMaterial color={bundle.jacketColor} bumpMap={textures.fabric} bumpScale={0.014} roughness={0.74} />
                </mesh>
                <mesh position={[0, -0.275, -0.005]} scale={[0.92, 1.1, 0.68]}>
                  <sphereGeometry args={[0.05, 10, 8]} />
                  <meshStandardMaterial color={darkerLeather} bumpMap={textures.leather} bumpScale={0.012} roughness={0.58} />
                </mesh>

                {/* Weapon mount angled cleanly forward along -Z */}
                <group ref={weaponPivot} position={[-0.06, -0.28, -0.06]} rotation={[1.3, 0, 0]}>
                  <WeaponModel weaponId={weaponId} skinId={weaponSkinId} />
                  {muzzleFlash && weaponId !== 'blade' && (
                    <group position={[0, 0.035, weaponId === 'kestrel' ? -1.04 : weaponId === 'vx7' ? -0.74 : -0.58]}>
                      <mesh>
                        <octahedronGeometry args={[weaponId === 'breacher' ? 0.22 : 0.14, 0]} />
                        <meshBasicMaterial color="#FDE047" />
                      </mesh>
                      <pointLight color="#FDBA74" intensity={6} distance={5} />
                    </group>
                  )}
                </group>
              </group>
            </group>
          </group>

          {/* === LEFT ARTICULATED LEG (hip at y=0.80, sole rests at y=0.00) === */}
          <group ref={leftLeg} position={[-0.125, 0.8, 0]}>
            {/* Hip ball */}
            <mesh>
              <sphereGeometry args={[0.095, 10, 8]} />
              <meshStandardMaterial color={bundle.pantsColor} bumpMap={textures.fabric} bumpScale={0.015} roughness={0.82} />
            </mesh>
            {/* Sculpted thigh */}
            <mesh position={[0, -0.19, 0]} castShadow={castShadow}>
              <cylinderGeometry args={[0.096, 0.076, 0.38, 12]} />
              <meshStandardMaterial color={bundle.pantsColor} bumpMap={textures.fabric} bumpScale={0.016} roughness={0.82} />
            </mesh>
            {/* Thigh cargo pocket */}
            <mesh position={[-0.092, -0.17, 0]}>
              <boxGeometry args={[0.036, 0.15, 0.12]} />
              <meshStandardMaterial color={bundle.pantsColor} bumpMap={textures.fabric} bumpScale={0.014} roughness={0.86} />
            </mesh>
            {/* Left Knee Pivot */}
            <group ref={leftKnee} position={[0, -0.38, 0]}>
              <mesh>
                <sphereGeometry args={[0.072, 10, 8]} />
                <meshStandardMaterial color={bundle.pantsColor} roughness={0.8} />
              </mesh>
              {/* Hard-shell curved tactical knee pad (-Z) */}
              <mesh position={[0, 0.01, -0.068]} scale={[0.92, 1.15, 0.55]}>
                <sphereGeometry args={[0.068, 10, 8]} />
                <meshStandardMaterial color={bundle.accentColor} roughness={0.42} metalness={0.35} />
              </mesh>
              {/* Tapered calf/shin */}
              <mesh position={[0, -0.17, 0]} castShadow={castShadow}>
                <cylinderGeometry args={[0.074, 0.056, 0.34, 12]} />
                <meshStandardMaterial color={bundle.pantsColor} bumpMap={textures.fabric} bumpScale={0.016} roughness={0.82} />
              </mesh>
              {/* Lace-up combat boot (bottom sole sits strictly at y = -0.42 -> world y = 0.00) */}
              <group position={[0, -0.42, 0]}>
                {/* Ankle cuff */}
                <mesh position={[0, 0.11, 0]}>
                  <cylinderGeometry args={[0.064, 0.06, 0.12, 10]} />
                  <meshStandardMaterial color={bundle.bootsColor} bumpMap={textures.leather} bumpScale={0.015} roughness={0.58} />
                </mesh>
                {/* Boot vamp & rounded toe cap (-Z) */}
                <mesh position={[0, 0.05, -0.045]} castShadow={castShadow}>
                  <boxGeometry args={[0.118, 0.072, 0.2]} />
                  <meshStandardMaterial color={bundle.bootsColor} bumpMap={textures.leather} bumpScale={0.014} roughness={0.55} />
                </mesh>
                <mesh position={[0, 0.048, -0.14]} scale={[1.05, 0.7, 0.85]}>
                  <sphereGeometry args={[0.054, 10, 8]} />
                  <meshStandardMaterial color={bundle.bootsColor} roughness={0.5} />
                </mesh>
                {/* Lugged rubber sole resting strictly at Y = 0 */}
                <mesh position={[0, 0.014, -0.055]}>
                  <boxGeometry args={[0.128, 0.028, 0.275]} />
                  <meshStandardMaterial color="#0F172A" roughness={0.92} />
                </mesh>
              </group>
            </group>
          </group>

          {/* === RIGHT ARTICULATED LEG + DROP-LEG HOLSTER === */}
          <group ref={rightLeg} position={[0.125, 0.8, 0]}>
            <mesh>
              <sphereGeometry args={[0.095, 10, 8]} />
              <meshStandardMaterial color={bundle.pantsColor} bumpMap={textures.fabric} bumpScale={0.015} roughness={0.82} />
            </mesh>
            <mesh position={[0, -0.19, 0]} castShadow={castShadow}>
              <cylinderGeometry args={[0.096, 0.076, 0.38, 12]} />
              <meshStandardMaterial color={bundle.pantsColor} bumpMap={textures.fabric} bumpScale={0.016} roughness={0.82} />
            </mesh>
            {/* Tactical drop-leg pistol holster + strap */}
            <mesh position={[0.098, -0.16, 0.01]}>
              <boxGeometry args={[0.055, 0.17, 0.09]} />
              <meshStandardMaterial color={darkerLeather} bumpMap={textures.leather} bumpScale={0.014} roughness={0.55} />
            </mesh>
            <mesh position={[0, -0.16, 0]}>
              <cylinderGeometry args={[0.096, 0.096, 0.028, 12]} />
              <meshStandardMaterial color="#0F172A" roughness={0.7} />
            </mesh>
            {/* Right Knee Pivot */}
            <group ref={rightKnee} position={[0, -0.38, 0]}>
              <mesh>
                <sphereGeometry args={[0.072, 10, 8]} />
                <meshStandardMaterial color={bundle.pantsColor} roughness={0.8} />
              </mesh>
              <mesh position={[0, 0.01, -0.068]} scale={[0.92, 1.15, 0.55]}>
                <sphereGeometry args={[0.068, 10, 8]} />
                <meshStandardMaterial color={bundle.accentColor} roughness={0.42} metalness={0.35} />
              </mesh>
              <mesh position={[0, -0.17, 0]} castShadow={castShadow}>
                <cylinderGeometry args={[0.074, 0.056, 0.34, 12]} />
                <meshStandardMaterial color={bundle.pantsColor} bumpMap={textures.fabric} bumpScale={0.016} roughness={0.82} />
              </mesh>
              <group position={[0, -0.42, 0]}>
                <mesh position={[0, 0.11, 0]}>
                  <cylinderGeometry args={[0.064, 0.06, 0.12, 10]} />
                  <meshStandardMaterial color={bundle.bootsColor} bumpMap={textures.leather} bumpScale={0.015} roughness={0.58} />
                </mesh>
                <mesh position={[0, 0.05, -0.045]} castShadow={castShadow}>
                  <boxGeometry args={[0.118, 0.072, 0.2]} />
                  <meshStandardMaterial color={bundle.bootsColor} bumpMap={textures.leather} bumpScale={0.014} roughness={0.55} />
                </mesh>
                <mesh position={[0, 0.048, -0.14]} scale={[1.05, 0.7, 0.85]}>
                  <sphereGeometry args={[0.054, 10, 8]} />
                  <meshStandardMaterial color={bundle.bootsColor} roughness={0.5} />
                </mesh>
                <mesh position={[0, 0.014, -0.055]}>
                  <boxGeometry args={[0.128, 0.028, 0.275]} />
                  <meshStandardMaterial color="#0F172A" roughness={0.92} />
                </mesh>
              </group>
            </group>
          </group>
        </group>
      </group>
    );
  },
);
