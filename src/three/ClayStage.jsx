import { Component, Suspense, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import { LIGHTS, SHADE, webglOk } from './clay.js';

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
export default function ClayStage({ poster, alt = '', camera, className = '', children, shadow = { y: 0, opacity: 0.35, scale: 8 }, onVisible, margin = '200px' }) {
  const box = useRef(null);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const [gl] = useState(webglOk);
  useEffect(() => {
    const el = box.current;
    if (!el || !('IntersectionObserver' in window)) return setNear(true);
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: margin });
    io.observe(el);
    const vis = new IntersectionObserver(([e]) => e.isIntersecting && onVisible?.(), { threshold: 0.45 });
    vis.observe(el);
    return () => {
      io.disconnect();
      vis.disconnect();
    };
  }, [margin, onVisible]);
  useEffect(() => {
    if (!near) setReady(false);
  }, [near]);
  return (
    <div ref={box} className={`clay-stage ${ready ? 'is-ready' : ''} ${className}`}>
      {poster && <img className="clay-stage__poster" src={poster} alt={alt} aria-hidden={alt ? undefined : 'true'} />}
      {gl && near && (
        <Boundary fallback={null}>
          <Suspense fallback={null}>
            <Canvas shadows flat dpr={[1, 2]} camera={camera} gl={{ antialias: true, alpha: true }} onCreated={() => setReady(true)}>
              <hemisphereLight args={LIGHTS.hemi} />
              <ambientLight intensity={LIGHTS.ambient} />
              <directionalLight {...LIGHTS.key} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} />
              <directionalLight {...LIGHTS.fill} />
              <directionalLight {...LIGHTS.rim} />
              {children}
              {shadow && <ContactShadows position={[0, shadow.y + 0.001, 0]} opacity={shadow.opacity} scale={shadow.scale} blur={2.6} far={3} color={shadow.color || SHADE} />}
            </Canvas>
          </Suspense>
        </Boundary>
      )}
    </div>
  );
}
