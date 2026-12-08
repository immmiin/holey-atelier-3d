import { Component, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import { LIGHTS, SHADE, webglOk } from './clay.js';

// fires once everything beside it inside the same Suspense has loaded (model, textures)
function Mark({ onMark }) {
  useEffect(() => {
    const id = requestAnimationFrame(() => onMark());
    return () => cancelAnimationFrame(id);
  }, [onMark]);
  return null;
}

class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {}
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/* A small 3D stage that only exists while it is near the screen (one WebGL context at a time per
   prop, released when scrolled away). Until the canvas is ready the pre-rendered poster shows. */
export default function ClayStage({ poster, alt = '', camera, className = '', children, shadow = { y: 0, opacity: 0.35, scale: 8 }, onVisible, margin = '1600px', eager = false, ortho = false }) {
  const box = useRef(null);
  // mounted once it gets anywhere near the screen, and then kept: unmounting on scroll made the prop
  // vanish and reload (blank) every time you came back to it
  const [near, setNear] = useState(eager);
  const [ready, setReady] = useState(false);
  const [gl] = useState(webglOk);
  const markReady = useCallback(() => setReady(true), []);
  useEffect(() => {
    const el = box.current;
    if (!el || !('IntersectionObserver' in window)) return setNear(true);
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: margin });
    io.observe(el);
    const vis = new IntersectionObserver(([e]) => e.isIntersecting && onVisible?.(), { threshold: 0.45 });
    vis.observe(el);
    return () => {
      io.disconnect();
      vis.disconnect();
    };
  }, [margin, onVisible]);
  return (
    <div ref={box} className={`clay-stage ${ready ? 'is-ready' : ''} ${className}`}>
      {poster && <img className="clay-stage__poster" src={poster} alt={alt} aria-hidden={alt ? undefined : 'true'} />}
      {gl && near && (
        <Boundary fallback={null}>
          <Suspense fallback={null}>
            <Canvas shadows flat orthographic={ortho} dpr={[1, 2]} camera={camera} gl={{ antialias: true, alpha: true }}>
              <hemisphereLight args={LIGHTS.hemi} />
              <ambientLight intensity={LIGHTS.ambient} />
              <directionalLight {...LIGHTS.key} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} />
              <directionalLight {...LIGHTS.fill} />
              <directionalLight {...LIGHTS.rim} />
              <Suspense fallback={null}>
                {children}
                <Mark onMark={markReady} />
              </Suspense>
              {shadow && <ContactShadows position={[0, shadow.y + 0.001, 0]} opacity={shadow.opacity} scale={shadow.scale} blur={2.6} far={3} color={shadow.color || SHADE} />}
            </Canvas>
          </Suspense>
        </Boundary>
      )}
    </div>
  );
}
