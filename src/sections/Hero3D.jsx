import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import Btn from '../components/Btn.jsx';
import { reducedMotion, scrollTo } from '../lib/scroll.js';
import { clunk, dialClick, setRumble, unlockSound } from '../atelier/sound';
import './hero3d.css';

// start fetching the 3D chunk the moment this module runs, not when React gets to it
const loadScene = () => import('./WasherScene.jsx');
const early = typeof window !== 'undefined' ? loadScene() : null;
const WasherScene = lazy(() => early || loadScene());
const TWO_PI = Math.PI * 2;
const SPINS = 2;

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
const webglOk = () => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
};

export default function Hero3D() {
  const state = useRef({ angle: 0, vel: 0, turned: 0, open: false, dragging: false });
  const stage = useRef(null);
  const drag = useRef(null);
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [open, setOpen] = useState(false);
  const [gl] = useState(webglOk);
  const reduce = reducedMotion();
  const markReady = useCallback(() => setReady(true), []);

  // the drum's centre on screen, so a drag can be read as turning a wheel
  const centre = useCallback(() => {
    const cam = state.current.camera;
    const el = stage.current;
    if (!cam || !el) return null;
    const r = el.getBoundingClientRect();
    const v = new THREE.Vector3(0, 1.05, 0.87).project(cam);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }, []);

  useEffect(() => {
    state.current.onOpen = () => {
      setOpen(true);
      clunk?.();
      setRumble?.(0);
    };
    let raf;
    const loop = () => {
      const s = state.current;
      setProgress(Math.min(1, s.turned / (SPINS * TWO_PI)));
      setRumble?.(Math.min(1, Math.abs(s.vel) / 14));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      setRumble?.(0);
    };
  }, []);

  const down = (e) => {
    if (state.current.open) return;
    const c = centre();
    if (!c) return;
    unlockSound?.();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { a: Math.atan2(e.clientY - c.y, e.clientX - c.x), t: performance.now(), c };
    state.current.dragging = true;
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const a = Math.atan2(e.clientY - d.c.y, e.clientX - d.c.x);
    let da = a - d.a;
    if (da > Math.PI) da -= TWO_PI;
    if (da < -Math.PI) da += TWO_PI;
    const now = performance.now();
    const dt = Math.max(0.008, (now - d.t) / 1000);
    state.current.vel = state.current.vel * 0.4 + (da / dt) * 0.6;
    state.current.angle += da;
    state.current.turned += Math.abs(da);
    if (Math.floor(state.current.turned / 0.6) !== Math.floor((state.current.turned - Math.abs(da)) / 0.6)) dialClick?.();
    d.a = a;
    d.t = now;
  };
  const up = () => {
    drag.current = null;
    state.current.dragging = false;
  };
  // keyboard + tap fallback: each press is a good shove
  const shove = () => {
    if (state.current.open) return;
    unlockSound?.();
    state.current.vel += 11;
  };
  const again = () => {
    const s = state.current;
    s.doorFrom = -1.95;
    s.open = false;
    s.openT = 0;
    s.turned = 0;
    s.vel = 0;
    setOpen(false);
  };

  return (
    <section className={`h3d ${open ? 'is-open' : ''}`} aria-labelledby="h3d-title">
      <h1 id="h3d-title" className="h3d__logo" aria-label="Holey">
        Holey
      </h1>

      <div className="h3d__line">
        <p>One sock. One hole. No refunds.</p>
        <p className="h3d__price">From $9 · Your wage $0.00</p>
      </div>

      <div
        ref={stage}
        className={`h3d__stage ${ready ? 'is-ready' : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        role="slider"
        tabIndex={0}
        aria-label="Washing machine. Drag in a circle to spin the drum."
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        aria-valuetext={open ? 'Spin complete. One sock returned.' : `${Math.round(progress * 100)} percent spun`}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            shove();
          }
        }}
      >
        {/* the flat render is only a fallback for no-WebGL / a failed load; otherwise the 3D machine pops in */}
        {!gl && <img className="h3d__poster" src="/models/washer-poster.png" alt="" aria-hidden="true" />}
        {gl && (
          <Boundary fallback={<img className="h3d__poster" src="/models/washer-poster.png" alt="" aria-hidden="true" />}>
            <Suspense fallback={null}>
              <WasherScene state={state} reduce={reduce} onReady={markReady} />
            </Suspense>
          </Boundary>
        )}
      </div>

      {!open && (
        <button type="button" className={`h3d__spin ${progress > 0 ? 'is-going' : ''}`} onClick={shove}>
          <span className="h3d__spin-ico" aria-hidden="true">↻</span>
          {progress > 0 ? `Spinning ${Math.round(progress * 100)}%` : 'Spin me'}
          <i style={{ width: `${progress * 100}%` }} aria-hidden="true" />
        </button>
      )}

      {open && (
        <div className="h3d__result" role="status">
          <p className="h3d__eyebrow">Spin complete</p>
          <p className="h3d__head">1 sock returned.</p>
          <div className="h3d__acts">
            <a href="#missing" className="h3d__where" onClick={(e) => (e.preventDefault(), scrollTo('#missing', { offset: -80 }))}>
              Where did the other one go? ↓
            </a>
            <button type="button" className="h3d__again" onClick={again}>
              Spin again ↻
            </button>
          </div>
        </div>
      )}

      <div className="h3d__ctas">
        <Btn to="/atelier" variant="thread" pullTo="/atelier">
          Enter the Atelier
        </Btn>
        <Btn to="/shop" variant="care" tilt={1.5}>
          Shop the socks
        </Btn>
      </div>
    </section>
  );
}
