import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/** frame a prop: look at `target` from direction `dir`, far enough that a box of fitW × fitH fits */
export default function Fit({ target = [0, 1, 0], dir = [0.3, 0.3, 1], fitW = 3, fitH = 3 }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / size.height;
    const f = (camera.fov * Math.PI) / 180;
    const d = Math.max(fitH / 2 / Math.tan(f / 2), fitW / 2 / (Math.tan(f / 2) * aspect));
    const v = new THREE.Vector3(...dir).normalize().multiplyScalar(d);
    camera.position.set(target[0] + v.x, target[1] + v.y, target[2] + v.z);
    camera.lookAt(...target);
    camera.updateProjectionMatrix();
  }, [camera, size, target, dir, fitW, fitH]);
  return null;
}
