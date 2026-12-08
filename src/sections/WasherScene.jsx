import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, useGLTF } from '@react-three/drei';
import * as THREE from 'three';

const URL = '/models/washer.glb';
const INK = '#1a0f1f';
const NO_OUTLINE = /^(Sphere|ScreenText|BadgeH|Shine|DialMark|Groove|Drum$)/;
const TWO_PI = Math.PI * 2;
export const SPINS_TO_OPEN = 2;

// ink outline: an inverted hull pushed out along the normals (same trick as cel-shaded games)
function outlineMaterial(width) {
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normalize(normal) * ${width.toFixed(4)};`);
  };
  return m;
}

function Washer({ state, reduce, onReady }) {
  const { scene } = useGLTF(URL, false, true);
  const root = useRef();
  const parts = useMemo(() => {
    const s = scene;
    const ol = outlineMaterial(0.016);
    const thin = outlineMaterial(0.009);
    const meshes = [];
    s.traverse((o) => {
      if (o.isMesh) meshes.push(o);
    });
    for (const o of meshes) {
      o.castShadow = true;
      o.receiveShadow = true;
      const m = o.material;
      if (m && m.name !== 'Glass') {
        // clay: matte, soft
        m.roughness = Math.max(m.roughness ?? 0.6, 0.55);
        m.metalness = 0;
      }
      if (m && m.name === 'Glass') {
        o.material = new THREE.MeshPhysicalMaterial({ color: '#ffe3ea', transmission: 0.92, roughness: 0.05, thickness: 0.4, ior: 1.3, clearcoat: 1, transparent: true, opacity: 0.55 });
        o.castShadow = false;
      }
      if (!NO_OUTLINE.test(o.name)) {
        const hull = new THREE.Mesh(o.geometry, /Sock|Btn|Handle|Badge/.test(o.name) ? thin : ol);
        hull.raycast = () => null;
        hull.castShadow = false;
        o.add(hull);
      }
    }
    const get = (n) => s.getObjectByName(n);
    const sockB = get('SockB');
    return {
      hinge: get('DoorHinge'),
      spin: get('DrumSpin'),
      sockB,
      sockBHome: sockB ? { p: sockB.position.clone(), r: sockB.rotation.clone(), parent: sockB.parent } : null,
      dial: get('Dial')
    };
  }, [scene]);

  // tell the page only once the machine itself is built (not just the empty canvas)
  useEffect(() => {
    const id = requestAnimationFrame(() => onReady?.());
    return () => cancelAnimationFrame(id);
  }, [onReady]);

  // bubbles
  const bubbles = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => ({
        x: (Math.random() - 0.3) * 1.2,
        y: 0.9 + Math.random() * 0.5,
        z: 1.2 + Math.random() * 0.4,
        r: 0.04 + Math.random() * 0.09,
        sp: 0.25 + Math.random() * 0.35,
        ph: Math.random() * TWO_PI,
        d: i * 0.12
      })),
    []
  );
  const bubRefs = useRef([]);
  const bubMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.35, iridescenceThicknessRange: [200, 600], transparent: true, opacity: 0.42, depthWrite: false }), []);
  const { pointer } = useThree();

  useFrame((_, dt) => {
    const s = state.current;
    dt = Math.min(dt, 0.05);
    // drum: momentum + friction
    if (!s.dragging) s.vel *= Math.pow(0.35, dt);
    s.angle += s.vel * dt;
    if (!s.open) s.turned += Math.abs(s.vel * dt);
    if (parts.spin) parts.spin.rotation.z = -s.angle;
    if (parts.dial) parts.dial.rotation.y = -s.angle * 0.35;
    // open when it's had its spins and has calmed down
    if (!s.open && s.turned >= SPINS_TO_OPEN * TWO_PI && Math.abs(s.vel) < 3) {
      s.open = true;
      s.openT = 0;
      s.onOpen?.();
    }
    const speed = Math.min(1, Math.abs(s.vel) / 14);
    const t = performance.now() / 1000;
    if (root.current) {
      const bob = reduce ? 0 : Math.sin(t * 2.2) * 0.02;
      const shake = reduce ? 0 : speed;
      root.current.position.y = bob + (Math.random() - 0.5) * 0.03 * shake;
      root.current.position.x = (Math.random() - 0.5) * 0.04 * shake;
      root.current.rotation.z = (Math.random() - 0.5) * 0.02 * shake;
      const targetY = reduce ? 0 : pointer.x * 0.22;
      root.current.rotation.y += (targetY - root.current.rotation.y) * Math.min(1, dt * 3);
    }
    // door: swing open with an overshoot, or close
    if (parts.hinge) {
      s.openT = Math.min(1, (s.openT ?? 1) + dt * (s.open ? 1.6 : 2.5));
      const k = s.openT;
      const ease = s.open ? 1 - Math.pow(1 - k, 3) * Math.cos(k * 4.5) : 1 - k * k * (3 - 2 * k);
      const from = s.open ? 0 : s.doorFrom ?? 0;
      const to = s.open ? -1.95 : 0;
      parts.hinge.rotation.y = from + (to - from) * (s.open ? ease : 1 - Math.pow(1 - k, 3));
    }
    // sock B hops out of the drum and lands on the floor in front
    if (parts.sockB && parts.sockBHome) {
      const b = parts.sockB;
      if (s.open) {
        if (b.parent !== root.current && root.current) {
          root.current.attach(b);
          s.sockFrom = b.position.clone();
          s.sockT = 0;
        }
        s.sockT = Math.min(1, (s.sockT ?? 0) + dt * 0.9);
        const k = Math.max(0, (s.sockT - 0.25) / 0.75);
        const to = new THREE.Vector3(0.72, 0.13, 1.2);
        const p = s.sockFrom.clone().lerp(to, k);
        p.y += Math.sin(k * Math.PI) * 0.7;
        b.position.copy(p);
        b.rotation.set(0, 0, -k * 2.2);
      } else if (b.parent !== parts.sockBHome.parent) {
        parts.sockBHome.parent.add(b);
        b.position.copy(parts.sockBHome.p);
        b.rotation.copy(parts.sockBHome.r);
      }
    }
    // bubbles
    bubbles.forEach((bb, i) => {
      const m = bubRefs.current[i];
      if (!m) return;
      if (!s.open || reduce) {
        m.visible = false;
        return;
      }
      const life = (s.sockT ?? 0) * 3 - bb.d;
      m.visible = life > 0;
      const yy = bb.y + life * bb.sp + Math.sin(t * 2 + bb.ph) * 0.03;
      m.position.set(bb.x + Math.sin(t + bb.ph) * 0.08, yy, bb.z);
      const sc = Math.min(1, life * 2) * (yy > 3.2 ? 0 : 1);
      m.scale.setScalar(Math.max(0.0001, sc));
    });
  });

  return (
    <group ref={root}>
      <primitive object={scene} />
      {bubbles.map((b, i) => (
        <mesh key={i} ref={(el) => (bubRefs.current[i] = el)} material={bubMat} visible={false}>
          <sphereGeometry args={[b.r, 24, 16]} />
        </mesh>
      ))}
    </group>
  );
}

function Rig({ state }) {
  const { camera, size } = useThree();
  useEffect(() => {
    // fit the machine (about 3.1 units tall incl. badge) into ~80% of the canvas height
    const aspect = size.width / size.height;
    const fitH = 4.1;
    const fitW = 3.4;
    const fov = (camera.fov * Math.PI) / 180;
    const dH = fitH / 2 / Math.tan(fov / 2);
    const dW = fitW / 2 / (Math.tan(fov / 2) * aspect);
    camera.position.set(0, 1.5, Math.max(dH, dW));
    camera.lookAt(0, 1.38, 0);
    camera.updateProjectionMatrix();
    state.current.camera = camera;
  }, [camera, size, state]);
  return null;
}

export default function WasherScene({ state, reduce, onReady }) {
  return (
    <Canvas
      shadows
      flat
      dpr={[1, 2]}
      camera={{ fov: 26, near: 0.1, far: 60 }}
      gl={{ antialias: true, alpha: true }}
      style={{ touchAction: 'none' }}
    >
      <Rig state={state} />
      <hemisphereLight args={['#fffaf3', '#ead8c8', 2.3]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[-3.5, 6, 5]} intensity={1.25} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} />
      <directionalLight position={[4, 2.5, 3]} intensity={0.5} />
      <directionalLight position={[0, 4, -4]} intensity={0.6} />
      <Washer state={state} reduce={reduce} onReady={onReady} />
      <ContactShadows position={[0, 0.001, 0]} opacity={0.35} scale={8} blur={2.6} far={3} color="#5a3d48" />
    </Canvas>
  );
}

useGLTF.preload(URL, false, true);
