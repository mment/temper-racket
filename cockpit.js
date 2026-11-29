'use strict';
// The instrument panel. Dials are generated here rather than written into the
// markup, because a face is two dozen ticks and a handful of figures that belong
// to the range being measured: change the range and the face should follow.
const cockpit = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const node = (tag, attrs = {}) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  // A 240 degree sweep, the usual span for a dial meant to be read at a glance:
  // the dead arc sits at the bottom, where the needle never travels.
  const SWEEP = 240,
    CX = 60,
    CY = 62,
    R = 47,
    LB_PER_KG = 2.20462262,
    KG_MIN = 16,
    KG_MAX = 32;
  const angleFor = kg => ((kg - KG_MIN) / (KG_MAX - KG_MIN)) * SWEEP - SWEEP / 2;
  /** A point on the face, measured from straight up, clockwise. */
  const polar = (deg, radius) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return [CX + Math.cos(a) * radius, CY + Math.sin(a) * radius];
  };
  const arc = (from, to, radius) => {
    const [x1, y1] = polar(from, radius),
      [x2, y2] = polar(to, radius);
    return `M${x1.toFixed(2)},${y1.toFixed(2)}A${radius},${radius} 0 ${
      to - from > 180 ? 1 : 0
    } 1 ${x2.toFixed(2)},${y2.toFixed(2)}`;
  };
  let needle = null,
    lampTimer = null;

  function buildDial(host) {
    const svg = node('svg', { viewBox: '0 0 120 120', class: 'dial' });
    svg.setAttribute('aria-hidden', 'true');
    // The range a stringer would actually choose, banded on the face.
    svg.append(node('path', { class: 'dial-band', d: arc(angleFor(22), angleFor(27), R - 5) }));
    // Kilogrammes outside and pounds inside, both read off the same angles, the
    // way a dual-scale gauge has always done it.
    for (let kg = KG_MIN; kg <= KG_MAX; kg++) {
      const major = kg % 4 === 0,
        deg = angleFor(kg);
      const [x1, y1] = polar(deg, R),
        [x2, y2] = polar(deg, R - (major ? 9 : 4.5));
      svg.append(
        node('line', {
          class: major ? 'tick major' : 'tick',
          x1: x1.toFixed(2),
          y1: y1.toFixed(2),
          x2: x2.toFixed(2),
          y2: y2.toFixed(2),
        }),
      );
      if (!major) continue;
      const [tx, ty] = polar(deg, R - 17);
      const t = node('text', { class: 'dial-figure', x: tx.toFixed(2), y: (ty + 3).toFixed(2) });
      t.textContent = kg;
      svg.append(t);
    }
    for (const lb of [40, 50, 60, 70]) {
      const deg = angleFor(lb / LB_PER_KG);
      const [x1, y1] = polar(deg, R - 24),
        [x2, y2] = polar(deg, R - 28.5);
      svg.append(
        node('line', {
          class: 'tick lb',
          x1: x1.toFixed(2),
          y1: y1.toFixed(2),
          x2: x2.toFixed(2),
          y2: y2.toFixed(2),
        }),
      );
      const [tx, ty] = polar(deg, R - 34);
      const t = node('text', { class: 'dial-figure lb', x: tx.toFixed(2), y: (ty + 2).toFixed(2) });
      t.textContent = lb;
      svg.append(t);
    }
    const unitLabel = node('text', { class: 'dial-unit', x: CX, y: CY + 26 });
    unitLabel.textContent = 'KG / LB';
    // Tail, shoulder, tip: a needle is counterweighted behind its pivot.
    needle = node('path', {
      class: 'needle',
      d: `M${CX - 1.7},${CY + 11} L${CX - 2.5},${CY + 2} L${CX},${CY - R + 9} L${CX + 2.5},${
        CY + 2
      } L${CX + 1.7},${CY + 11} Z`,
    });
    svg.append(unitLabel, needle, node('circle', { class: 'hub', cx: CX, cy: CY, r: 5.5 }));
    host.append(svg);
  }

  /** Drag anywhere in the well to set the value the needle is reading. */
  function wireDial(well) {
    const input = document.getElementById('tension');
    if (!input) return;
    const step = Number(input.step) || 0.5;
    const setFromPointer = e => {
      const box = well.getBoundingClientRect();
      const dx = e.clientX - (box.left + box.width / 2),
        dy = e.clientY - (box.top + box.height / 2);
      // Measured from straight up, clockwise, the way the face is laid out.
      // Past either end of the sweep it holds at whichever end is nearer, so
      // dragging across the dead arc at the bottom cannot wrap the value round.
      const deg = Math.max(-SWEEP / 2, Math.min(SWEEP / 2, (Math.atan2(dx, -dy) * 180) / Math.PI));
      const kg = KG_MIN + ((deg + SWEEP / 2) / SWEEP) * (KG_MAX - KG_MIN);
      const snapped = Math.round(kg / step) * step;
      if (Number(input.value) === snapped) return;
      input.value = snapped;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    well.addEventListener('pointerdown', e => {
      well.setPointerCapture(e.pointerId);
      // Focus follows the grab, so the arrow keys carry on from where it stops.
      input.focus({ preventScroll: true });
      setFromPointer(e);
    });
    well.addEventListener('pointermove', e => {
      if (well.hasPointerCapture(e.pointerId)) setFromPointer(e);
    });
    for (const end of ['pointerup', 'pointercancel'])
      well.addEventListener(end, e => well.releasePointerCapture(e.pointerId));
  }

  function build() {
    const host = document.getElementById('dial-tension');
    if (!host) return;
    buildDial(host);
    wireDial(host);
  }

  return {
    build,
    /** Point the needle. The counter under it is the slider's own output. */
    tension(kg) {
      if (needle) needle.style.transform = `rotate(${angleFor(kg).toFixed(2)}deg)`;
    },
    /** Flash the load lamp for as long as the hit was hard. */
    strike(strength) {
      const lamp = document.getElementById('lamp-load');
      if (!lamp) return;
      lamp.classList.add('on');
      clearTimeout(lampTimer);
      lampTimer = setTimeout(
        () => lamp.classList.remove('on'),
        150 + Math.min(1, Math.max(0, strength)) * 260,
      );
    },
    /** Fill the placard. Figures come from the geometry, not from a wish list. */
    placard(rows) {
      const dl = document.getElementById('spec-list');
      if (!dl) return;
      dl.replaceChildren();
      for (const [key, value] of rows) {
        const dt = document.createElement('dt');
        dt.textContent = key;
        const dd = document.createElement('dd');
        dd.textContent = value;
        dl.append(dt, dd);
      }
    },
  };
})();
