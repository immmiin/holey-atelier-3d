import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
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
// checkout: the same printer, nearly front-on; the paper comes up out of the top slot, rolls over the
// front and hangs straight down out of the frame, where the real (DOM) receipt carries on
const DESK_TARGET = [0, 0.7, 0.25];
const DESK_DIR = [0, 0.62, 1];
const DESK_PATH = [
  [1.15, 0.36],
  [1.27, 0.37],
  [1.31, 0.43],
  [1.3, 0.52],
  [1.25, 0.61],
  [1.16, 0.68],
  [1.04, 0.735],
  [0.9, 0.76],
  [-2.5, 0.765]
];

function deskPaperGeometry(back = 0) {
  // a unit-wide ribbon along the path (x in [-0.5, 0.5]); scaled to the DOM receipt's width each frame
  const pos = [];
  const col = [];
  const idx = [];
  DESK_PATH.forEach(([y, z], i) => {
    // the part curling over the top catches a little shade; the hanging part is paper-white like the DOM
    const shade = i < 6 ? 0.84 + (i / 6) * 0.16 : 1;
    // normal of the path (pointing out of the paper, toward the viewer/up); the backing sits behind it
    const [y0, z0] = DESK_PATH[Math.max(0, i - 1)];
    const [y1, z1] = DESK_PATH[Math.min(DESK_PATH.length - 1, i + 1)];
    const ty = y1 - y0;
    const tz = z1 - z0;
    const len = Math.hypot(ty, tz) || 1;
    const ny = tz / len;
    const nz = -ty / len;
    const oy = y - ny * back;
    const oz = z - nz * back;
    pos.push(-0.5, oy, oz, 0.5, oy, oz);
    col.push(shade, shade, shade, shade, shade, shade);
    if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
const END = new THREE.Vector3();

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
  const deskGeo = useMemo(() => deskPaperGeometry(0), []);
  const inkGeo = useMemo(() => deskPaperGeometry(0.008), []);
  const inkMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#1a0f1f', side: THREE.DoubleSide }), []);
  const ink = useRef();
  const deskMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#FFFCF6', vertexColors: true, side: THREE.DoubleSide, toneMapped: false }), []);
  const strip = useRef();
  const { camera, size } = useThree();
  // checkout: an orthographic camera (no perspective taper), so the paper hanging out of the frame
  // is exactly as wide as the real receipt below it, and the printer ~35% wider than its paper
  useEffect(() => {
    if (!desk || !camera.isOrthographicCamera) return undefined;
    const up = new THREE.Vector3();
    const P = new THREE.Vector3();
    const frame = () => {
      const paperPx = state.current.paperPx || 320;
      const zoom = Math.min((1.55 * paperPx) / 1.9, (size.width * 0.94) / 2.05);
      const T = new THREE.Vector3(...DESK_TARGET);
      const D = new THREE.Vector3(...DESK_DIR).normalize().multiplyScalar(12);
      camera.zoom = zoom;
      camera.position.copy(T).add(D);
      camera.lookAt(T);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      // slide the view so the printer's back top edge sits just under the top of the frame
      P.set(0, 1.32, -0.62).project(camera);
      const want = 1 - 28 / (size.height / 2);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      const shift = ((P.y - want) * (size.height / 2)) / zoom;
      camera.position.addScaledVector(up, shift);
      camera.updateMatrixWorld();
      state.current.zoom = zoom;
    };
    frame();
    const id = setInterval(frame, 300);
    return () => clearInterval(id);
  }, [desk, camera, size.width, size.height, state]);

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
    // checkout: match the ribbon's on-screen width to the real receipt where it leaves the frame
    if (desk && strip.current) {
      strip.current.visible = !!s.fed;
      const px = s.zoom || 0; // px per world unit (orthographic: the same everywhere)
      if (px > 0 && s.paperPx) {
        strip.current.scale.x = s.paperPx / px;
        // the ink edge: 1.5px wider each side, like the receipt's own outline below
        if (ink.current) {
          ink.current.scale.x = (s.paperPx + 3) / px;
          ink.current.visible = strip.current.visible;
        }
      }
    }
    if (root.current) {
      const time = performance.now() / 1000;
      const buzz = s.printing || s.feeding ? 1 : 0;
      root.current.position.x = (Math.random() - 0.5) * 0.012 * buzz;
      root.current.rotation.z = Math.sin(time * 40) * 0.004 * buzz;
      root.current.position.y = desk ? 0 : Math.sin(time * 1.8) * 0.012;
    }
  });

  return (
    <>
      {!desk && <Fit target={TARGET} dir={DIR} fitW={2.9} fitH={3.3} />}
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
        {desk && <mesh ref={ink} geometry={inkGeo} material={inkMat} visible={false} />}
        {desk && <mesh ref={strip} geometry={deskGeo} material={deskMat} visible={false} />}
        {!desk && <mesh ref={paper} geometry={geo} material={mat} position={[0, SLOT_Y - 0.02, SLOT_Z]} castShadow />}
      </group>
    </>
  );
}

useGLTF.preload(URL, false, true);
