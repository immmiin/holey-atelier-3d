import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { LIGHTS, outlineMaterial } from './clay.js';

/* The clothesline's rope and posts as real clay: a twisted cord tube that follows the DOM
   verlet sim point by point (1 world unit = 1 css px), with the washer's lights and ink line. */

function cordTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 16;
  const g = c.getContext('2d');
  g.fillStyle = '#efe2cf';
  g.fillRect(0, 0, 64, 16);
  g.strokeStyle = '#c9b298';
  g.lineWidth = 5;
  for (let x = -16; x < 80; x += 16) {
    g.beginPath();
    g.moveTo(x, 16);
    g.lineTo(x + 16, 0);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Rope({ data, radius }) {
  const mesh = useRef();
  const hull = useRef();
  const tex = useMemo(cordTexture, []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }), [tex]);
  const ol = useMemo(() => outlineMaterial(1.6), []);
  const pts = useMemo(() => Array.from({ length: 64 }, () => new THREE.Vector3()), []);
  useFrame(() => {
    const d = data.current;
    if (!d || !mesh.current) return;
    if (pts.length !== d.n) pts.length = 0;
    for (let k = 0; k < d.n; k++) {
      if (!pts[k]) pts[k] = new THREE.Vector3();
      pts[k].set(d.px[k], -d.py[k], 0);
    }
    const curve = new THREE.CatmullRomCurve3(pts.slice(0, d.n));
    const g = new THREE.TubeGeometry(curve, d.n * 2, radius, 10, false);
    mesh.current.geometry.dispose();
    mesh.current.geometry = g;
    hull.current.geometry = g;
    tex.repeat.set(curve.getLength() / 14, 1);
  });
  return (
    <mesh ref={mesh} material={mat}>
      <bufferGeometry />
      <mesh ref={hull} material={ol} raycast={() => null}>
        <bufferGeometry />
      </mesh>
    </mesh>
  );
}

function Post({ x, y, h }) {
  const ol = useMemo(() => outlineMaterial(1.6), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f5f56a', roughness: 0.6 }), []);
  return (
    <group position={[x, -y, -6]}>
      <mesh material={mat} position={[0, -h / 2, 0]}>
        <cylinderGeometry args={[4.5, 5.5, h, 20]} />
        <mesh material={ol} raycast={() => null}>
          <cylinderGeometry args={[4.5, 5.5, h, 20]} />
        </mesh>
      </mesh>
      <mesh material={mat}>
        <sphereGeometry args={[10, 28, 18]} />
        <mesh material={ol} raycast={() => null}>
          <sphereGeometry args={[10, 28, 18]} />
        </mesh>
      </mesh>
    </group>
  );
}

function Cam({ w, h }) {
  const { camera } = useThree();
  useEffect(() => {
    camera.left = 0;
    camera.right = w;
    camera.top = 0;
    camera.bottom = -h;
    camera.position.set(0, 0, 400);
    camera.updateProjectionMatrix();
  }, [camera, w, h]);
  return null;
}

export default function RopeLayer({ data, width, height, ropeY, pad, postH, onReady }) {
  return (
    <Canvas
      className="cl__rope3d"
      orthographic
      flat
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      camera={{ near: 1, far: 1000 }}
      style={{ position: 'absolute', inset: 0, width, height, pointerEvents: 'none' }}
      onCreated={() => onReady?.()}
    >
      <Cam w={width} h={height} />
      <hemisphereLight args={LIGHTS.hemi} />
      <ambientLight intensity={LIGHTS.ambient} />
      <directionalLight position={[-350, 600, 500]} intensity={1.25} />
      <directionalLight position={[400, 250, 300]} intensity={0.5} />
      <Rope data={data} radius={3.4} />
      <Post x={pad} y={ropeY} h={postH} />
      <Post x={width - pad} y={ropeY} h={postH} />
    </Canvas>
  );
}
