import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clayify } from './clay.js';

// a second, independent copy of the hero washer (the query keeps it out of the hero's cache entry)
const URL = '/models/washer.glb?laundry';
const CENTRE = new THREE.Vector3(0, 1.05, 0.87); // the porthole, in world space
const DRUM_R = 0.585;
const NO_OUTLINE = /^(Sphere|ScreenText|BadgeH|Shine|DialMark|Groove|Drum$)/;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* Scroll drives one number, p (0 → 1): the camera walks up to the machine, the door swings open,
   the socks clear out of the drum, and the film is playing inside it. */
export default function LaundryScene({ progress, video, reduce }) {
  const { scene } = useGLTF(URL, false, true);
  const { camera, size, pointer } = useThree();
  const root = useRef();
  const film = useRef();
  const parts = useMemo(() => {
    clayify(scene, { width: 0.016, thin: 0.009, thinTest: /Sock|Btn|Handle|Badge/, skip: NO_OUTLINE });
    scene.traverse((o) => {
      if (o.isMesh && o.material?.name === 'Glass') {
        o.material = new THREE.MeshPhysicalMaterial({ color: '#ffe3ea', transmission: 0.92, roughness: 0.05, thickness: 0.4, ior: 1.3, clearcoat: 1, transparent: true, opacity: 0.55 });
        o.castShadow = false;
      }
    });
    const spin = scene.getObjectByName('DrumSpin');
    // only the socks leave; keep each one's own scale (meshopt stores quantisation in node scale)
    const contents = spin ? [...spin.children].filter((c) => /^Sock/.test(c.name)).map((o) => ({ o, s: o.scale.clone() })) : [];
    const rest = spin ? [...spin.children].filter((c) => !/^Sock|^Drum$|^DrumLip/.test(c.name)) : [];
    return { hinge: scene.getObjectByName('DoorHinge'), spin, contents, rest };
  }, [scene]);

  const poster = useLoader(THREE.TextureLoader, '/video/holey-laundry-day-poster-960.webp');
  const playing = useRef(false);
  useEffect(() => {
    const on = () => (playing.current = true);
    video.addEventListener('playing', on);
    return () => video.removeEventListener('playing', on);
  }, [video]);
  const tex = useMemo(() => {
    const t = new THREE.VideoTexture(video);
    t.colorSpace = THREE.SRGBColorSpace;
    // centre-crop the 16:9 film into the round drum
    t.repeat.set(9 / 16, 1);
    t.offset.set((1 - 9 / 16) / 2, 0);
    return t;
  }, [video]);
  useEffect(() => () => tex.dispose(), [tex]);
  useMemo(() => {
    poster.colorSpace = THREE.SRGBColorSpace;
    poster.repeat.set(9 / 16, 1);
    poster.offset.set((1 - 9 / 16) / 2, 0);
  }, [poster]);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const p = reduce ? 1 : progress.current;
    const aspect = size.width / size.height;
    const f = (camera.fov * Math.PI) / 180;
    // far: the whole machine; near: the door ring fills the frame
    const fit = (w, h) => Math.max(h / 2 / Math.tan(f / 2), w / 2 / (Math.tan(f / 2) * aspect));
    const far = fit(3.0, 3.5);
    const near = fit(1.75, 1.75);
    const k = smooth(0.05, 0.75, p);
    const d = far + (near - far) * k;
    const look = new THREE.Vector3(0, 1.38 + (CENTRE.y - 1.38) * k, 0).lerp(CENTRE, k * 0.6);
    const sway = reduce ? 0 : 1 - k;
    camera.position.set(pointer.x * 0.25 * sway, look.y + 0.12 * (1 - k), CENTRE.z + d);
    camera.lookAt(look);

    // door: opens in the first half
    const door = smooth(0.12, 0.45, p);
    if (parts.hinge) parts.hinge.rotation.y = -1.95 * (1 - Math.pow(1 - door, 3));
    // drum contents tumble once more and drop out of sight, the film fades up
    const clear = smooth(0.3, 0.6, p);
    if (parts.spin) parts.spin.rotation.z -= dt * (1.5 + 6 * (1 - clear)) * (reduce ? 0 : 1);
    parts.contents.forEach(({ o, s }) => {
      o.visible = clear < 0.98;
      o.scale.copy(s).multiplyScalar(Math.max(0.001, 1 - clear));
    });
    // perforations and stray threads give way to the film
    parts.rest.forEach((o) => (o.visible = p < 0.45));
    if (film.current) {
      const want = playing.current && video.readyState >= 2 ? tex : poster;
      if (film.current.material.map !== want) {
        film.current.material.map = want;
        film.current.material.needsUpdate = true;
      }
      film.current.material.opacity = smooth(0.35, 0.65, p);
      film.current.visible = film.current.material.opacity > 0.01;
    }
    if (root.current) root.current.position.y = reduce ? 0 : Math.sin(performance.now() / 450) * 0.01 * (1 - k);
  });

  return (
    <group ref={root}>
      <primitive object={scene} />
      <mesh ref={film} position={[CENTRE.x, CENTRE.y, CENTRE.z + 0.006]}>
        <circleGeometry args={[DRUM_R, 96]} />
        <meshBasicMaterial map={tex} transparent opacity={0} toneMapped={false} />
      </mesh>
    </group>
  );
}

useGLTF.preload(URL, false, true);
