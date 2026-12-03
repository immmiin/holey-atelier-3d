import { lazy, useRef, useState } from 'react';
import ClayStage from '../three/ClayStage.jsx';
import { tap, unlockSound } from '../atelier/sound';

const BasketScene = lazy(() => import('../three/BasketScene.jsx'));

/* Footer: the lost-and-found basket. Each tap throws one unclaimed sock out; then it gathers them back. */
export default function LostBasket() {
  const state = useRef({});
  const [out, setOut] = useState(0);
  const toss = () => {
    unlockSound?.();
    tap?.();
    state.current.pending = true;
  };
  return (
    <div className="lostbin">
      <ClayStage poster="/models/basket-poster.webp" camera={{ fov: 30, near: 0.1, far: 60 }} shadow={{ y: 0, opacity: 0.45, scale: 9 }} className="lostbin__stage">
        <BasketScene state={state} onToss={(n) => setOut(n)} />
      </ClayStage>
      <button type="button" className="lostbin__btn" onClick={toss}>
        {out >= 5 ? 'Put them back ↻' : 'Lost & found: tip it out'}
      </button>
      <p className="lostbin__count small" aria-live="polite">
        {out === 0 ? 'Unclaimed socks: 5. Pairs: 0.' : out >= 5 ? 'All 5 out. Still no pairs.' : `${out} out. None of them match.`}
      </p>
    </div>
  );
}
