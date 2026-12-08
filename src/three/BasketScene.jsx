import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clayify } from './clay.js';
import Fit from './Fit.jsx';

const URL = '/models/basket.glb';
const TARGET = [0, 0.5, 0.75];
const DIR = [0.35, 0.52, 1];
// where tossed socks land: a loose arc on the floor in front of the basket
const LAND = [
  [-1.5, 1.15, 0.9],
  [1.3, 0.75, -0.6],
  [-0.55, 1.55, 1.3],
  [0.7, 1.6, -1.0],
  [-1.35, 1.5, 2.4]
];

const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);

export default function BasketScene({ state, onToss }) {
  const { scene } = useGLTF(URL, false, true);
  const root = useRef();
  const parts = useMemo(() => {
    clayify(scene, { width: 0.014, thin: 0.009, thinTest: /Sock|thr/ });
    const socks = [];
    for (let i = 0; i < 5; i++) {
      const o = scene.getObjectByName(`Sock${i}`);
      if (o) socks.push({ o, home: { p: o.position.clone(), q: o.quaternion.clone() }, k: 0, out: false });
    }
    return { socks };
  }, [scene]);

  useFrame((_, raw) => {
    const s = state.current;
    const dt = Math.min(raw, 0.05);
    const t = performance.now() / 1000;
    // a request from the page: toss the next sock, or gather them all back
    if (s.pending) {
      s.pending = false;
      const next = parts.socks.find((x) => !x.out);
      if (next) {
        next.out = true;
        next.k = 0;
        next.spin = (Math.random() - 0.5) * 6;
        onToss?.(parts.socks.filter((x) => x.out).length, parts.socks.length);
      } else {
        parts.socks.forEach((x) => {
          x.out = false;
          x.k = 0;
        });
        onToss?.(0, parts.socks.length);
      }
      s.hop = 1;
    }
    s.hop = Math.max(0, (s.hop ?? 0) - dt * 3);
    parts.socks.forEach((x, i) => {
      x.k = Math.min(1, x.k + dt * 1.5);
      const e = x.k;
      const [lx, lz, ry] = LAND[i];
      const home = x.home.p;
      const to = new THREE.Vector3(lx, 0.09, lz);
      const from = x.out ? home : to;
      const dest = x.out ? to : home;
      if (!x.out && x.k >= 1) {
        x.o.position.copy(home);
        x.o.quaternion.copy(x.home.q);
        return;
      }
      const p = from.clone().lerp(dest, e);
      p.y += Math.sin(e * Math.PI) * 1.4;
      x.o.position.copy(p);
      // every landed sock lies flat on the floor (leg toward you), whatever angle it had in the heap
      const lie = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry).multiply(FLAT);
      const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (x.spin ?? 0) * Math.sin(e * Math.PI));
      const q = x.out ? x.home.q.clone().slerp(lie, e) : lie.clone().slerp(x.home.q, e);
      x.o.quaternion.copy(q.multiply(spin));
    });
    if (root.current) {
      root.current.scale.set(1 + s.hop * 0.06, 1 - s.hop * 0.08, 1 + s.hop * 0.06);
      root.current.rotation.y = Math.sin(t * 0.6) * 0.06;
    }
  });

  return (
    <>
      <Fit target={TARGET} dir={DIR} fitW={4.4} fitH={2.6} />
      <group
        ref={root}
        onClick={(e) => {
          e.stopPropagation();
          state.current.pending = true;
        }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <primitive object={scene} />
      </group>
    </>
  );
}

useGLTF.preload(URL, false, true);
