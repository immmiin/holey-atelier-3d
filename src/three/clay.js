import * as THREE from 'three';

export const INK = '#1a0f1f';
export const SHADE = '#5a3d48';

// ink outline: an inverted hull pushed out along the normals (same trick as the hero washer)
const cache = new Map();
export function outlineMaterial(width) {
  const key = width.toFixed(4);
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normalize(normal) * ${key};`);
  };
  cache.set(key, m);
  return m;
}

/** matte clay + ink hulls on every mesh except `skip` (regexp on mesh name) */
export function clayify(scene, { width = 0.016, thin = 0.009, thinTest = /^$/, skip = /^$/ } = {}) {
  const meshes = [];
  scene.traverse((o) => o.isMesh && meshes.push(o));
  for (const o of meshes) {
    o.castShadow = true;
    o.receiveShadow = true;
    const m = o.material;
    if (m && 'roughness' in m) {
      m.roughness = Math.max(m.roughness ?? 0.6, 0.55);
      m.metalness = 0;
    }
    if (!skip.test(o.name) && !skip.test(o.parent?.name || '')) {
      const hull = new THREE.Mesh(o.geometry, outlineMaterial(thinTest.test(o.name) || thinTest.test(o.parent?.name || '') ? thin : width));
      hull.raycast = () => null;
      hull.castShadow = false;
      o.add(hull);
    }
  }
  return scene;
}

/** the washer's light rig, so every prop sits in the same room */
export const LIGHTS = {
  hemi: ['#fffaf3', '#ead8c8', 2.3],
  ambient: 0.35,
  key: { position: [-3.5, 6, 5], intensity: 1.25 },
  fill: { position: [4, 2.5, 3], intensity: 0.5 },
  rim: { position: [0, 4, -4], intensity: 0.6 }
};

export const webglOk = () => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
};
