import {useFrame} from '@react-three/fiber';
import React, {useMemo, useRef} from 'react';
import * as THREE from 'three';
import {THEME} from '../constants';
import type {LootCrateDef, ObstacleBox, TreeProp} from '../types';
import {getTerrainHeight, type IslandData} from '../worldGen';
import {WeaponModel} from './TacticalFighter';

/** Creates a repeating procedural CanvasTexture (no external images). */
function createProceduralTexture(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  size = 256,
  repeat = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Atmospheric gradient cylinder blending terrain edge cleanly into sky haze. */
export const HazeWall = React.memo(function HazeWall({
  radius = 132,
  height = 48,
  color = THEME.haze,
}: {
  radius?: number;
  height?: number;
  color?: string;
}) {
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const col = new THREE.Color(color);
      const r = Math.round(col.r * 255);
      const g = Math.round(col.g * 255);
      const b = Math.round(col.b * 255);
      const grad = ctx.createLinearGradient(0, 128, 0, 0);
      grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
      grad.addColorStop(0.5, `rgba(${r},${g},${b},0.65)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 16, 128);
    }
    return new THREE.CanvasTexture(c);
  }, [color]);

  return (
    <mesh position={[0, height * 0.34, 0]}>
      <cylinderGeometry args={[radius, radius, height, 40, 1, true]} />
      <meshBasicMaterial
        map={texture}
        transparent
        side={THREE.DoubleSide}
        fog={false}
        depthWrite={false}
      />
    </mesh>
  );
});

/** Drifting golden daylight dust motes adding air volume. */
const DustMotes = React.memo(function DustMotes({count = 110}: {count?: number}) {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 90;
      arr[i * 3 + 1] = 1.2 + Math.random() * 14;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    return arr;
  }, [count]);

  useFrame(({clock}) => {
    if (!ref.current) return;
    ref.current.rotation.y = clock.getElapsedTime() * 0.018;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color="#FFF8DC"
        size={0.28}
        transparent
        opacity={0.55}
        depthWrite={false}
      />
    </points>
  );
});

/** Single tree prop rendered from seeded data. */
const TreeMesh = React.memo(function TreeMesh({tree}: {tree: TreeProp}) {
  return (
    <group position={[tree.x, tree.y, tree.z]} rotation={[0, tree.rotY, 0]} scale={tree.scale}>
      {/* Trunk */}
      <mesh position={[0, 1.9, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.16, 0.28, 3.8, 6]} />
        <meshStandardMaterial color="#4A3525" roughness={0.92} />
      </mesh>
      {tree.kind === 'pine' ? (
        <group position={[0, 2.7, 0]}>
          <mesh position={[0, 0, 0]} castShadow>
            <coneGeometry args={[1.65, 2.6, 6]} />
            <meshStandardMaterial color={tree.tint} roughness={0.85} flatShading />
          </mesh>
          <mesh position={[0, 1.45, 0]} castShadow>
            <coneGeometry args={[1.28, 2.2, 6]} />
            <meshStandardMaterial color={tree.tint} roughness={0.85} flatShading />
          </mesh>
          <mesh position={[0, 2.65, 0]} castShadow>
            <coneGeometry args={[0.85, 1.8, 6]} />
            <meshStandardMaterial color="#487D56" roughness={0.82} flatShading />
          </mesh>
        </group>
      ) : (
        <group position={[0, 4.1, 0]}>
          <mesh castShadow>
            <dodecahedronGeometry args={[1.6, 0]} />
            <meshStandardMaterial color={tree.tint} roughness={0.86} flatShading />
          </mesh>
          <mesh position={[-1.05, -0.35, 0.4]} scale={0.7}>
            <dodecahedronGeometry args={[1.4, 0]} />
            <meshStandardMaterial color="#345E2B" roughness={0.88} flatShading />
          </mesh>
          <mesh position={[1.0, -0.25, -0.35]} scale={0.74}>
            <dodecahedronGeometry args={[1.4, 0]} />
            <meshStandardMaterial color="#588B44" roughness={0.85} flatShading />
          </mesh>
        </group>
      )}
    </group>
  );
});

/** Architectural/cover obstacle mesh matched exactly to its collision box. */
const ObstacleMesh = React.memo(function ObstacleMesh({ob}: {ob: ObstacleBox}) {
  const cy = ob.y + ob.h * 0.5;
  if (ob.kind === 'building') {
    return (
      <group position={[ob.x, ob.y, ob.z]}>
        {/* Main wall block */}
        <mesh position={[0, ob.h * 0.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[ob.w, ob.h, ob.d]} />
          <meshStandardMaterial color={ob.color ?? '#C7B8A5'} roughness={0.82} />
        </mesh>
        {/* Dark trim base */}
        <mesh position={[0, 0.35, 0]}>
          <boxGeometry args={[ob.w + 0.16, 0.7, ob.d + 0.16]} />
          <meshStandardMaterial color="#3E4852" roughness={0.9} />
        </mesh>
        {/* Sloped/overhang roof */}
        <mesh position={[0, ob.h + 0.25, 0]} castShadow receiveShadow>
          <boxGeometry args={[ob.w + 0.7, 0.5, ob.d + 0.7]} />
          <meshStandardMaterial color="#2C3E4C" roughness={0.68} />
        </mesh>
        {/* Roof ridge */}
        <mesh position={[0, ob.h + 0.85, 0]} castShadow>
          <boxGeometry args={[ob.w * 0.72, 0.7, ob.d * 0.65]} />
          <meshStandardMaterial color="#475569" roughness={0.75} />
        </mesh>
        {/* Door frame cue */}
        <mesh position={[0, 1.15, -ob.d * 0.5 - 0.04]}>
          <boxGeometry args={[1.4, 2.3, 0.08]} />
          <meshStandardMaterial color="#1F2937" roughness={0.7} />
        </mesh>
        {/* Window panels */}
        <mesh position={[-ob.w * 0.28, ob.h * 0.6, -ob.d * 0.5 - 0.04]}>
          <boxGeometry args={[1.1, 0.9, 0.08]} />
          <meshStandardMaterial color="#0EA5E9" roughness={0.2} metalness={0.6} />
        </mesh>
        <mesh position={[ob.w * 0.28, ob.h * 0.6, -ob.d * 0.5 - 0.04]}>
          <boxGeometry args={[1.1, 0.9, 0.08]} />
          <meshStandardMaterial color="#0EA5E9" roughness={0.2} metalness={0.6} />
        </mesh>
      </group>
    );
  }

  if (ob.kind === 'tower') {
    return (
      <group position={[ob.x, ob.y, ob.z]}>
        <mesh position={[0, ob.h * 0.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[ob.w, ob.h, ob.d]} />
          <meshStandardMaterial color="#475569" roughness={0.78} />
        </mesh>
        <mesh position={[0, ob.h + 0.35, 0]} castShadow>
          <boxGeometry args={[ob.w + 1.2, 0.7, ob.d + 1.2]} />
          <meshStandardMaterial color="#1E293B" roughness={0.65} />
        </mesh>
        {/* Observation beacon */}
        <mesh position={[0, ob.h + 2.1, 0]}>
          <cylinderGeometry args={[0.1, 0.14, 2.8, 6]} />
          <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0, ob.h + 3.6, 0]}>
          <sphereGeometry args={[0.28, 10, 10]} />
          <meshBasicMaterial color="#F59E0B" />
        </mesh>
      </group>
    );
  }

  if (ob.kind === 'container') {
    return (
      <group position={[ob.x, cy, ob.z]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[ob.w, ob.h, ob.d]} />
          <meshStandardMaterial color={ob.color ?? '#1D4ED8'} roughness={0.55} metalness={0.35} />
        </mesh>
        <mesh position={[0, ob.h * 0.5 + 0.04, 0]}>
          <boxGeometry args={[ob.w + 0.12, 0.12, ob.d + 0.12]} />
          <meshStandardMaterial color="#1E293B" roughness={0.6} metalness={0.4} />
        </mesh>
      </group>
    );
  }

  if (ob.kind === 'rock') {
    return (
      <mesh position={[ob.x, cy, ob.z]} castShadow receiveShadow>
        <dodecahedronGeometry args={[Math.max(ob.w, ob.d) * 0.48, 0]} />
        <meshStandardMaterial color={ob.color ?? '#7C7870'} roughness={0.92} flatShading />
      </mesh>
    );
  }

  return (
    <mesh position={[ob.x, cy, ob.z]} castShadow receiveShadow>
      <boxGeometry args={[ob.w, ob.h, ob.d]} />
      <meshStandardMaterial
        color={ob.color ?? '#8B6B4A'}
        roughness={ob.kind === 'sandbag' ? 0.95 : 0.78}
      />
    </mesh>
  );
});

/** Rotating loot crate with soft vertical light beacon for readability. */
const LootCrateMesh = React.memo(function LootCrateMesh({crate}: {crate: LootCrateDef}) {
  const spinRef = useRef<THREE.Group>(null);
  useFrame(({clock}) => {
    if (!spinRef.current || crate.opened) return;
    spinRef.current.rotation.y = clock.getElapsedTime() * 1.4;
    spinRef.current.position.y = 0.95 + Math.sin(clock.getElapsedTime() * 3) * 0.1;
  });

  if (crate.opened) return null;

  const beaconColor =
    crate.kind === 'medkit'
      ? '#22C55E'
      : crate.kind === 'armor'
        ? '#38BDF8'
        : crate.kind === 'ammo'
          ? '#FACC15'
          : '#F59E0B';

  return (
    <group position={[crate.x, crate.y, crate.z]}>
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.05, 0.56, 0.82]} />
        <meshStandardMaterial color="#1E293B" roughness={0.55} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.57, 0]}>
        <boxGeometry args={[1.08, 0.08, 0.85]} />
        <meshStandardMaterial
          color={beaconColor}
          emissive={beaconColor}
          emissiveIntensity={0.6}
        />
      </mesh>
      {/* Subtle vertical light beacon */}
      <mesh position={[0, 3.2, 0]}>
        <cylinderGeometry args={[0.09, 0.26, 6.2, 8, 1, true]} />
        <meshBasicMaterial
          color={beaconColor}
          transparent
          opacity={0.18}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <group ref={spinRef} position={[0, 0.95, 0]}>
        {crate.kind === 'weapon' && crate.weaponId ? (
          <WeaponModel weaponId={crate.weaponId} scale={1.35} />
        ) : crate.kind === 'medkit' ? (
          <mesh>
            <boxGeometry args={[0.48, 0.34, 0.24]} />
            <meshStandardMaterial color="#22C55E" emissive="#16A34A" emissiveIntensity={0.45} />
          </mesh>
        ) : (
          <mesh>
            <octahedronGeometry args={[0.26, 0]} />
            <meshStandardMaterial
              color={beaconColor}
              emissive={beaconColor}
              emissiveIntensity={0.6}
              metalness={0.6}
              roughness={0.2}
            />
          </mesh>
        )}
      </group>
    </group>
  );
});

/** Shrinking translucent Pulse Ring wall. */
export function PulseRingWall({
  ringRef,
}: {
  ringRef: React.MutableRefObject<{x: number; z: number; radius: number}>;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const rimRef = useRef<THREE.Mesh>(null);

  useFrame(({clock}) => {
    const r = ringRef.current;
    if (meshRef.current) {
      meshRef.current.position.set(r.x, 12, r.z);
      meshRef.current.scale.set(r.radius, 1, r.radius);
      const mat = meshRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.22 + Math.sin(clock.getElapsedTime() * 3.2) * 0.04;
    }
    if (rimRef.current) {
      rimRef.current.position.set(r.x, 1.4, r.z);
      rimRef.current.scale.set(r.radius, r.radius, 1);
    }
  });

  return (
    <group>
      <mesh ref={meshRef}>
        <cylinderGeometry args={[1, 1, 34, 48, 1, true]} />
        <meshBasicMaterial
          color={THEME.ring}
          transparent
          opacity={0.24}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={rimRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.985, 1.008, 64]} />
        <meshBasicMaterial color="#2DD4BF" transparent opacity={0.9} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Sunlit procedural battle royale island terrain + POIs + foliage + crates. */
export const IslandWorld = React.memo(function IslandWorld({
  data,
  crateVersion,
}: {
  data: IslandData;
  crateVersion: number;
}) {
  const grassTex = useMemo(
    () =>
      createProceduralTexture(
        (ctx, w, h) => {
          ctx.fillStyle = '#4B7740';
          ctx.fillRect(0, 0, w, h);
          for (let i = 0; i < 4200; i++) {
            const x = Math.random() * w;
            const y = Math.random() * h;
            const s = 1 + Math.random() * 2.5;
            const r = Math.random();
            ctx.fillStyle =
              r < 0.35 ? '#5D8C49' : r < 0.7 ? '#3B6131' : r < 0.9 ? '#6F9B51' : '#8A845C';
            ctx.fillRect(x, y, s, s);
          }
        },
        256,
        18,
      ),
    [],
  );

  const terrainGeo = useMemo(() => {
    const size = 190;
    const segs = 78;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = -pos.getY(i);
      const vy = getTerrainHeight(vx, vz);
      pos.setZ(i, vy);

      // Blend coastal sand, valley grass, and ridge stone by height
      if (vy < -0.5) {
        c.set('#C9B38C');
      } else if (vy < 2.2) {
        c.set('#80A365');
      } else if (vy < 4.5) {
        c.set('#688A52');
      } else {
        c.set('#9E9A8E');
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, []);

  // Re-key crate rendering cleanly when a crate is opened
  void crateVersion;

  return (
    <group>
      {/* Terrain Mesh */}
      <mesh geometry={terrainGeo} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <meshStandardMaterial
          map={grassTex}
          vertexColors
          roughness={0.92}
          metalness={0.02}
        />
      </mesh>

      {/* Surrounding Ocean & River Water Plane */}
      <mesh position={[0, -1.05, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[420, 420]} />
        <meshStandardMaterial color="#2C82A6" roughness={0.22} metalness={0.28} />
      </mesh>

      {/* Roads */}
      {data.roads.map((road, idx) => (
        <mesh
          key={`road_${idx}`}
          position={[road.x, 0.72, road.z]}
          receiveShadow>
          <boxGeometry args={[road.w, 0.14, road.d]} />
          <meshStandardMaterial color="#3B424A" roughness={0.9} />
        </mesh>
      ))}

      {/* Stone Bridge Deck over river */}
      <group position={[0, 0.95, -4]}>
        <mesh position={[0, -0.35, 0]} castShadow receiveShadow>
          <boxGeometry args={[10.4, 0.7, 21]} />
          <meshStandardMaterial color="#8E887E" roughness={0.86} />
        </mesh>
        {/* Center road stripe */}
        <mesh position={[0, 0.02, 0]}>
          <boxGeometry args={[0.28, 0.04, 18.5]} />
          <meshStandardMaterial color="#F59E0B" roughness={0.6} />
        </mesh>
        {/* Bridge pillars */}
        {[-7, 0, 7].map((pz) => (
          <React.Fragment key={pz}>
            <mesh position={[-4.2, -1.8, pz]}>
              <cylinderGeometry args={[0.6, 0.7, 3.2, 8]} />
              <meshStandardMaterial color="#6D6860" roughness={0.9} />
            </mesh>
            <mesh position={[4.2, -1.8, pz]}>
              <cylinderGeometry args={[0.6, 0.7, 3.2, 8]} />
              <meshStandardMaterial color="#6D6860" roughness={0.9} />
            </mesh>
          </React.Fragment>
        ))}
      </group>

      {/* Distant Mountain Silhouette Ring */}
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => {
        const a = (i / 12) * Math.PI * 2;
        const r = 108 + (i % 3) * 8;
        const h = 18 + (i % 4) * 7;
        return (
          <mesh
            key={`mtn_${i}`}
            position={[Math.cos(a) * r, h * 0.35 - 2, Math.sin(a) * r]}
            rotation={[0, a, 0]}>
            <coneGeometry args={[20 + (i % 2) * 8, h, 5]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#6E8594' : '#7E9187'} roughness={0.95} flatShading />
          </mesh>
        );
      })}

      {/* Buildings, Containers, Towers, Rocks & Cover */}
      {data.obstacles.map((ob) => (
        <ObstacleMesh key={ob.id} ob={ob} />
      ))}

      {/* High-density Forest */}
      {data.trees.map((tree) => (
        <TreeMesh key={tree.id} tree={tree} />
      ))}

      {/* Loot Crates */}
      {data.crates.map((crate) => (
        <LootCrateMesh key={`${crate.id}_${crate.opened ? '1' : '0'}`} crate={crate} />
      ))}

      <HazeWall />
      <DustMotes />
    </group>
  );
});

/** Dedicated scenic Training Ground shooting range. */
export const TrainingGroundWorld = React.memo(function TrainingGroundWorld() {
  return (
    <group>
      {/* Concrete range floor */}
      <mesh position={[0, -0.5, -18]} receiveShadow>
        <boxGeometry args={[56, 1, 72]} />
        <meshStandardMaterial color="#475569" roughness={0.88} />
      </mesh>
      {/* Distance markings */}
      {[-16, -26, -38].map((mz, idx) => (
        <mesh key={mz} position={[0, 0.02, mz]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[42, 0.5]} />
          <meshBasicMaterial color={idx === 2 ? '#F59E0B' : '#38BDF8'} />
        </mesh>
      ))}
      {/* Firing line sandbag barrier */}
      <mesh position={[-6, 0.45, -4]} castShadow receiveShadow>
        <boxGeometry args={[5.5, 0.9, 0.9]} />
        <meshStandardMaterial color="#A39171" roughness={0.95} />
      </mesh>
      <mesh position={[6, 0.45, -4]} castShadow receiveShadow>
        <boxGeometry args={[5.5, 0.9, 0.9]} />
        <meshStandardMaterial color="#A39171" roughness={0.95} />
      </mesh>
      {/* Side safety walls */}
      <mesh position={[-24, 2.2, -18]} receiveShadow>
        <boxGeometry args={[2, 4.4, 72]} />
        <meshStandardMaterial color="#2A343D" roughness={0.82} />
      </mesh>
      <mesh position={[24, 2.2, -18]} receiveShadow>
        <boxGeometry args={[2, 4.4, 72]} />
        <meshStandardMaterial color="#2A343D" roughness={0.82} />
      </mesh>
      {/* Backstop berm */}
      <mesh position={[0, 3.5, -50]} receiveShadow>
        <boxGeometry args={[52, 7, 4]} />
        <meshStandardMaterial color="#334155" roughness={0.9} />
      </mesh>
      {/* Orange accent chevron stripes */}
      <mesh position={[0, 5.2, -47.9]}>
        <boxGeometry args={[38, 0.45, 0.2]} />
        <meshBasicMaterial color="#F59E0B" />
      </mesh>
      <HazeWall radius={95} height={36} color={THEME.haze} />
      <DustMotes count={65} />
    </group>
  );
});

/** Scenic 3D Lobby Overlook Helipad Platform. */
export const LobbyOverlook = React.memo(function LobbyOverlook() {
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame(({clock}) => {
    if (ringRef.current) {
      ringRef.current.rotation.z = clock.getElapsedTime() * 0.22;
    }
  });

  return (
    <group>
      {/* Elevated circular steel deck */}
      <mesh position={[0, -0.35, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[3.4, 3.9, 0.7, 32]} />
        <meshStandardMaterial color="#1E293B" metalness={0.55} roughness={0.42} />
      </mesh>
      {/* Outer beveled rim */}
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.55, 2.82, 48]} />
        <meshStandardMaterial
          color="#14B8A6"
          emissive="#14B8A6"
          emissiveIntensity={0.8}
          roughness={0.2}
        />
      </mesh>
      {/* Rotating holo reticle ring */}
      <mesh ref={ringRef} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.65, 1.78, 8]} />
        <meshBasicMaterial color="#F59E0B" transparent opacity={0.8} />
      </mesh>
      {/* Rooftop guard pillars & overlook crates */}
      <mesh position={[-5.2, 0.6, -5.5]} castShadow>
        <boxGeometry args={[2.2, 1.4, 1.6]} />
        <meshStandardMaterial color="#334155" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[5.6, 0.7, -5.0]} castShadow>
        <boxGeometry args={[2.8, 1.6, 1.5]} />
        <meshStandardMaterial color="#0F766E" roughness={0.55} metalness={0.35} />
      </mesh>
      {/* Distant lower island ridge backdrop */}
      <mesh position={[0, -8.5, -24]} receiveShadow>
        <boxGeometry args={[140, 12, 40]} />
        <meshStandardMaterial color="#4A6B46" roughness={0.95} />
      </mesh>
      {[
        [-32, -26, 20, 26],
        [-14, -32, 18, 22],
        [10, -30, 24, 28],
        [30, -24, 22, 24],
      ].map(([x, z, r, h], idx) => (
        <mesh key={idx} position={[x, h * 0.3 - 6, z]}>
          <coneGeometry args={[r, h, 5]} />
          <meshStandardMaterial color={idx % 2 === 0 ? '#5D7B8E' : '#6F897B'} roughness={0.94} flatShading />
        </mesh>
      ))}
      <HazeWall radius={80} height={36} color={THEME.haze} />
      <DustMotes count={55} />
    </group>
  );
});
