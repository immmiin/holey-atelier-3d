import { useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clayify } from './clay.js';
import Fit from './Fit.jsx';

const URL = '/models/printer.glb';
const PAPER = '/models/receipt.webp';
const W = 0.95;
const H = (W * 800) / 512;
const SLOT_Y = 1.2;
const SLOT_Z = 0.36;
const TARGET = [0, 1.45, 0];
const DIR = [0.3, 0.32, 1];
// checkout: seen from above, like a printer on the counter; the real receipt feeds out of its front
const DESK_TARGET = [0, 0.62, 0.05];
const DESK_DIR = [0, 1.0, 1];

function paperGeometry() {
  // origin at the bottom edge; the top third curls toward the viewer, like thermal paper does
  const g = new THREE.PlaneGeometry(W, H, 1, 30);
  g.translate(0, H / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / H;
    const back = -0.05 * y; // leans back a touch
    const curl = y > 0.72 ? Math.pow((y - 0.72) / 0.28, 2) * 0.16 : 0;
    p.setZ(i, back + curl);
  }
  g.computeVertexNormals();
  return g;
}

export default function PrinterScene({ state, onPress, desk = false }) {
  const { scene } = useGLTF(URL, false, true);
  const tex = useLoader(THREE.TextureLoader, PAPER);
  const root = useRef();
  const paper = useRef();
  const model = useMemo(() => clayify(scene, { width: 0.014, skip: /^(PLabel|PSlot|PLed)/ }), [scene]);
  const mat = useMemo(() => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const t = tex.clone();
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, side: THREE.DoubleSide });
  }, [tex]);
  const geo = useMemo(paperGeometry, []);

  useFrame((_, raw) => {
    const s = state.current;
    const dt = Math.min(raw, 0.5);
    // the paper comes out in little steps, like a real thermal head
    if (s.printing) {
      s.clock = (s.clock ?? 0) + dt;
      while (s.printing && s.clock > 0.085) {
        s.clock -= 0.085;
        s.t = Math.min(1, (s.t ?? 0) + 0.055);
        s.onStep?.();
        if (s.t >= 1) {
          s.printing = false;
          s.onDone?.();
        }
      }
    }
    const t = Math.max(0.0001, s.t ?? 0);
    if (paper.current) {
      paper.current.scale.y = t;
      paper.current.visible = t > 0.001;
      mat.map.repeat.set(1, t);
      mat.map.offset.set(0, 1 - t);
    }
    if (root.current) {
      const time = performance.now() / 1000;
      const buzz = s.printing || s.feeding ? 1 : 0;
      root.current.position.x = (Math.random() - 0.5) * 0.012 * buzz;
      root.current.rotation.z = Math.sin(time * 40) * 0.004 * buzz;
      root.current.position.y = Math.sin(time * 1.8) * 0.012;
    }
  });

  return (
    <>
      {desk ? <Fit target={DESK_TARGET} dir={DESK_DIR} fitW={2.45} fitH={1.75} /> : <Fit target={TARGET} dir={DIR} fitW={2.9} fitH={3.3} />}
      <group
        ref={root}
        onClick={(e) => {
          e.stopPropagation();
          onPress?.();
        }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <primitive object={model} />
        {!desk && <mesh ref={paper} geometry={geo} material={mat} position={[0, SLOT_Y - 0.02, SLOT_Z]} castShadow />}
      </group>
    </>
  );
}

useGLTF.preload(URL, false, true);
