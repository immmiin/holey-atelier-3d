import { lazy, useCallback, useRef, useState } from 'react';
import ClayStage from '../three/ClayStage.jsx';
import { printerStep, unlockSound } from '../atelier/sound';

const PrinterScene = lazy(() => import('../three/PrinterScene.jsx'));
import BounceText from '../components/motion/BounceText.jsx';
import SnapDots from '../components/SnapDots.jsx';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import './receipts.css';

const receipts = [
  { no: '0417', who: 'Margot V., ceramicist', note: 'I bought one sock to see what the fuss was about. I left with one sock.', stars: 4, aside: 'fifth star lost in the wash', sock: 'Heel Yeah', hole: 12 },
  { no: '0522', who: 'Desmond A., tax attorney', note: 'Finally, a sock that doesn’t make me choose between left and right.', stars: 5, aside: 'would wear again, alone', sock: 'Purple Reign', hole: 0 },
  { no: '0611', who: 'Ines P., pilates instructor', note: 'My big toe hasn’t felt this seen since 2014.', stars: 5, aside: 'toe agrees', sock: 'Big Toe Energy', hole: 64 },
  { no: '0703', who: 'Theo M., record shop owner', note: 'Ordered two. They arrived separately. They haven’t spoken since.', stars: 4, aside: 'drama included', sock: 'Lost in Laundry', hole: 31 }
];

function Line({ l, r, red }) {
  return (
    <p className={`rv__line ${red ? 'is-red' : ''}`}>
      <span>{l}</span>
      <i aria-hidden="true" />
      <span>{r}</span>
    </p>
  );
}

// Reviews, printed like the Atelier receipt you get at checkout.
/* The receipt printer: prints yours when it scrolls into view, and again on demand. */
function Printer() {
  const state = useRef({ t: 0, printing: false });
  const [phase, setPhase] = useState('idle'); // idle | printing | done
  const start = useCallback(() => {
    const s = state.current;
    if (s.printing) return;
    s.t = 0;
    s.printing = true;
    s.onStep = () => printerStep?.();
    s.onDone = () => setPhase('done');
    setPhase('printing');
  }, []);
  const first = useCallback(() => {
    if (state.current.t === 0 && !state.current.printing) start();
  }, [start]);
  return (
    <div className="rv__printer">
      <ClayStage poster="/models/printer-poster.webp" camera={{ fov: 30, near: 0.1, far: 60 }} onVisible={first} shadow={{ y: 0, opacity: 0.4, scale: 6 }}>
        <PrinterScene
          state={state}
          onPress={() => {
            unlockSound?.();
            start();
          }}
        />
      </ClayStage>
      <button
        type="button"
        className="rv__print"
        onClick={() => {
          unlockSound?.();
          start();
        }}
        disabled={phase === 'printing'}
      >
        {phase === 'printing' ? 'Printing your receipt…' : phase === 'done' ? 'Print another ↻' : 'Print my receipt'}
      </button>
      <p className="rv__printer-note" aria-live="polite">
        {phase === 'done' ? 'Your labor: 17 min. Your wage: $0.00.' : 'Every sock comes with one.'}
      </p>
    </div>
  );
}

export default function Receipts({ title = 'Receipts.', kicker = 'Proof people did this on purpose', printer = false }) {
  const row = useRef(null);
  return (
    <section className={`rv ${printer ? 'rv--printer' : ''}`} aria-labelledby="rv-title">
      <div className="rv__head wrap">
        <div className="rv__head-text">
          <p className="kicker">{kicker}</p>
          <BounceText id="rv-title" text={title} className="h2" />
        </div>
        {printer && <Printer />}
      </div>
      <ul ref={row} className="rv__row wrap snaprow">
        {receipts.map((r, i) => (
          <li key={r.no} className="rv__item" style={{ '--tilt': `${[-2.5, 1.8, -1.2, 2.4][i]}deg` }}>
            <article className="rv__paper">
              <p className="rv__house">Atelier Holey</p>
              <p className="rv__meta">
                <span>Order HOL-{r.no}</span>
                <span>Artisan: {r.hole ? 'them' : '—'}</span>
              </p>
              <hr />
              <Line l={`1 × ${r.sock}`} r="$9.00" />
              {r.hole > 0 && <Line l={`Hand-distressing ${r.hole}%`} r="incl." />}
              <Line l="Pairs" r="0" />
              <Line l="Artisan wage" r="$0.00" red />
              <hr />
              <blockquote className="rv__note">“{r.note}”</blockquote>
              <p className="rv__stars" aria-label={`${r.stars} out of 5 stars`}>
                {'★'.repeat(r.stars)}
                <span className="rv__lost">{'☆'.repeat(5 - r.stars)}</span>
              </p>
              <p className="rv__aside">({r.aside})</p>
              <p className="rv__who">— {r.who}</p>
              <span className="rv__barcode" aria-hidden="true" />
              <p className="rv__foot">No refunds on feelings.</p>
            </article>
          </li>
        ))}
      </ul>
      <SnapDots scroller={row} count={receipts.length} label="Receipt" />
    </section>
  );
}
