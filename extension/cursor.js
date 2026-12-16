// The welcome screen answers the pointer in two quiet ways:
//  - the sunset tilts: where the blue meets the orange leans and rises with the pointer, as if tipping the sky;
//  - the letters of "Quotely" part for the pointer as it crosses the title, then close up behind it.
// Both run on critically damped springs (no bounce), so they follow smoothly, can be redirected at any
// moment, and drift back to rest when the pointer leaves. The loop sleeps whenever everything is at rest.

const RESPONSE = 0.38;                 // seconds, as Apple's spring "response"
const W = (2 * Math.PI) / RESPONSE;
const spring = () => ({ x: 0, v: 0, to: 0 });
function step(s, dt) {
  s.v += (W * W * (s.to - s.x) - 2 * W * s.v) * dt;
  s.x += s.v * dt;
}
const resting = s => Math.abs(s.to - s.x) < 0.001 && Math.abs(s.v) < 0.001;

// The sky can only tilt if it is the usual two-colour gradient; flat palettes keep a plain background.
function readSky() {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--canvas-image').trim();
  const m = /^linear-gradient\(180deg,\s*(#[0-9a-f]{3,8})\s+0px,\s*(#[0-9a-f]{3,8})\s+96px,\s*(#[0-9a-f]{3,8})\s+100%\)$/i.exec(v);
  return m && { top: m[1], band: m[2], bottom: m[3] };
}

export function startCursor({ letters, reduced = false }) {
  if (reduced) return () => {};
  const sky = readSky();
  const tilt = spring(), rise = spring();
  const parts = letters.map(el => ({ el, s: spring() }));
  const ptr = { x: 0, y: 0, in: false };
  let raf = 0, last = 0, leaving = false;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const [nx, ny] = ptr.in && !leaving
      ? [Math.max(-1, Math.min(1, ptr.x / innerWidth * 2 - 1)), Math.max(-1, Math.min(1, ptr.y / innerHeight * 2 - 1))]
      : [0, 0];

    // Read every letter's resting place first, then write, so the page lays out once a frame.
    const centres = parts.map(p => { const r = p.el.getBoundingClientRect(); return [r.left + r.width / 2 - p.s.x, r.top + r.height / 2]; });
    parts.forEach((p, i) => {
      const [cx, cy] = centres[i], dx = cx - ptr.x;
      const near = ptr.in && !leaving ? Math.exp(-(dx * dx) / 12800) * Math.exp(-((cy - ptr.y) ** 2) / 7200) : 0;
      p.s.to = Math.sign(dx) * 16 * near * Math.min(1, Math.abs(dx) / 30);
      step(p.s, dt);
      p.el.style.transform = Math.abs(p.s.x) < 0.01 ? '' : `translateX(${p.s.x.toFixed(2)}px)`;
    });

    if (sky) {
      tilt.to = nx; rise.to = ny;
      step(tilt, dt); step(rise, dt);
      document.body.style.backgroundImage = resting(tilt) && resting(rise) && !tilt.to && !rise.to ? ''
        : `linear-gradient(${(180 - tilt.x * 7).toFixed(2)}deg, ${sky.top} 0px, ${sky.band} ${(96 + rise.x * 70).toFixed(1)}px, ${sky.bottom} ${(100 + rise.x * 12).toFixed(2)}%)`;
    }

    const still = parts.every(p => resting(p.s)) && resting(tilt) && resting(rise);
    if (still) { raf = 0; if (leaving) cleanup(); return; }   // nothing moving: sleep until the pointer does
    raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  const onMove = e => { if (leaving) return; ptr.x = e.clientX; ptr.y = e.clientY; ptr.in = true; wake(); };
  const onLeave = () => { ptr.in = false; wake(); };
  addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  function cleanup() {
    removeEventListener('pointermove', onMove);
    document.documentElement.removeEventListener('pointerleave', onLeave);
    parts.forEach(p => { p.el.style.transform = ''; });
    document.body.style.backgroundImage = '';
  }

  // On Get started the sky and letters glide back to rest as the glass melts, then everything is let go.
  return function stop() { if (leaving) return; leaving = true; wake(); };
}
