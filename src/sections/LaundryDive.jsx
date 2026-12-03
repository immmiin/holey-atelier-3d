import { lazy, useEffect, useRef, useState } from 'react';
import ClayStage from '../three/ClayStage.jsx';
import { webglOk } from '../three/clay.js';
import { reducedMotion } from '../lib/scroll.js';
import LaundryDay from './LaundryDay.jsx';

const LaundryScene = lazy(() => import('../three/LaundryScene.jsx'));
const SRC = '/video/holey-laundry-day-1920x1080';

/* Laundry Day, inside the machine: scrolling walks you up to the washer, the door opens,
   and the film plays in the drum. No WebGL → the framed film as before. */
export default function LaundryDive() {
  const sec = useRef(null);
  const progress = useRef(0);
  const [gl] = useState(webglOk);
  const [reduce] = useState(reducedMotion);
  const [video, setVideo] = useState(null);
  const [paused, setPaused] = useState(false);
  const [p, setP] = useState(0);

  // the film element (off-screen; it only feeds the texture)
  useEffect(() => {
    if (!gl) return undefined;
    const v = document.createElement('video');
    v.muted = true;
    v.defaultMuted = true;
    v.loop = true;
    v.playsInline = true;
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.preload = 'auto';
    v.crossOrigin = 'anonymous';
    const a = document.createElement('source');
    a.src = `${SRC}.mp4`;
    a.type = 'video/mp4';
    const b = document.createElement('source');
    b.src = `${SRC}.webm`;
    b.type = 'video/webm';
    v.append(a, b);
    setVideo(v);
    return () => {
      v.pause();
      v.removeAttribute('src');
      v.load();
    };
  }, [gl]);

  // scroll → progress (0 when the section's top hits the viewport top, 1 when its sticky run ends)
  useEffect(() => {
    if (!gl) return undefined;
    let raf;
    const loop = () => {
      const el = sec.current;
      if (el) {
        const r = el.getBoundingClientRect();
        const run = el.offsetHeight - window.innerHeight;
        const v = Math.min(1, Math.max(0, -r.top / Math.max(1, run)));
        progress.current = v;
        setP((old) => (Math.abs(old - v) > 0.02 || (v === 1 && old !== 1) || (v === 0 && old !== 0) ? v : old));
        const onScreen = r.bottom > 0 && r.top < window.innerHeight;
        if (video) {
          const want = onScreen && v > 0.3 && !paused;
          if (want && video.paused) video.play().catch(() => {});
          if (!want && !video.paused) video.pause();
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [gl, video, paused]);

  if (!gl) return <LaundryDay />;
  return (
    <section ref={sec} className={`dive ${reduce ? 'is-still' : ''}`} aria-labelledby="dive-cap">
      <div className="dive__sticky">
        <p id="dive-cap" className="dive__cap">
          Laundry Day.
        </p>
        <p className="dive__hint" aria-hidden="true" style={{ opacity: Math.max(0, 1 - p * 4) }}>
          Keep scrolling. We’re going in. ↓
        </p>
        <div className="dive__stage">
          {video && (
            <ClayStage poster="/models/washer-poster.png" camera={{ fov: 26, near: 0.1, far: 60 }} shadow={{ y: 0, opacity: 0.35, scale: 8 }} margin="400px">
              <LaundryScene progress={progress} video={video} reduce={reduce} />
            </ClayStage>
          )}
        </div>
        <button
          type="button"
          className="dive__pause"
          style={{ opacity: p > 0.5 ? 1 : 0, pointerEvents: p > 0.5 ? 'auto' : 'none' }}
          onClick={() => setPaused((x) => !x)}
          aria-label={paused ? 'Play the Laundry Day film' : 'Pause the Laundry Day film'}
        >
          {paused ? '▶' : '❚❚'}
        </button>
        <p className="dive__note" style={{ opacity: p > 0.7 ? 1 : 0 }}>
          Every sock goes in as a pair.
        </p>
      </div>
    </section>
  );
}
