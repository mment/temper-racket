'use strict';
// Numeric labels transcribed from the supplied test sheets. Intermediate tensile and
// hysteresis curve points are visual approximations, not manufacturer raw samples.
const labGraphs = (() => {
  const ns = 'http://www.w3.org/2000/svg',
    panels = [
      {
        id: 'stretch',
        name: 'Stretch',
        xmax: 140,
        ymax: 800,
        xlabel: 'Extension (mm)',
        ylabel: 'Force (N)',
        reference: 'Break: 732.2 N',
        note: 'Approx. curve · simulated hit',
        data: [
          [0, 20],
          [3.92, 100],
          [11.7, 200],
          [22.48, 300],
          [34.61, 400],
          [50.92, 500],
          [70, 590],
          [90, 675],
          [110, 719],
          [130.59, 732.2],
        ],
      },
      {
        id: 'hysteresis',
        name: 'Hysteresis',
        xmax: 34,
        ymax: 400,
        xlabel: 'Extension (mm)',
        ylabel: 'Force (N)',
        reference: 'Offset at 20 N: 10.43 mm',
        note: 'Approx. load / unload paths',
        data: [
          [0, 20],
          [4, 100],
          [10, 200],
          [18, 300],
          [29.08, 350.8],
        ],
        returnData: [
          [10.43, 20],
          [17, 70],
          [22, 150],
          [26, 250],
          [29.08, 346],
        ],
      },
      {
        id: 'relax',
        name: 'Relaxation',
        xmax: 900,
        ymax: 280,
        xlabel: 'Time (s)',
        ylabel: 'Force (N)',
        reference: '264.3 → 213.9 N / 900 s',
        note: 'Lab samples · session time',
        data: [
          [0, 264.3],
          [1, 252.8],
          [2, 250.2],
          [3, 248.2],
          [5, 245.2],
          [10, 240.8],
          [20, 236],
          [30, 233.4],
          [60, 228.9],
          [120, 224.7],
          [300, 219.5],
          [600, 215.9],
          [900, 213.9],
        ],
      },
    ];
  let start = null,
    lastHit = -1e9,
    force = 0,
    lastDraw = 0;
  const interpolate = (data, x) => {
    if (x <= data[0][0]) return data[0][1];
    for (let i = 1; i < data.length; i++)
      if (x <= data[i][0]) {
        let a = data[i - 1],
          b = data[i];
        return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
      }
    return data.at(-1)[1];
  };
  const xAtForce = (data, y) => {
    for (let i = 1; i < data.length; i++)
      if (y <= data[i][1]) {
        let a = data[i - 1],
          b = data[i];
        return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
      }
    return data.at(-1)[0];
  };
  function svgNode(tag, attrs) {
    const n = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  }
  for (const p of panels) {
    const host = document.getElementById('graph-' + p.id);
    host.innerHTML =
      '<div class="graph-head"><span>' +
      p.name +
      '</span><output></output></div><div class="graph-reference">' +
      p.reference +
      '</div>';
    const svg = svgNode('svg', {
      viewBox: '0 0 280 200',
      role: 'img',
      'aria-label': p.name + ' test. ' + p.xlabel + ' versus ' + p.ylabel,
    });
    p.sx = x => 24 + (x / p.xmax) * 250;
    p.sy = y => 178 - (y / p.ymax) * 170;
    for (const y of [0, 0.5, 1])
      svg.append(
        svgNode('path', {
          d: `M24 ${178 - y * 170}H274`,
          stroke: 'currentColor',
          'stroke-opacity': 0.12,
          fill: 'none',
        }),
      );
    const path = data =>
      data.map((v, i) => (i ? 'L' : 'M') + p.sx(v[0]) + ',' + p.sy(v[1])).join(' ');
    if (p.returnData)
      svg.append(
        svgNode('path', {
          d: path(p.data) + ' ' + path([...p.returnData].reverse()).replace(/^M/, 'L') + ' Z',
          fill: 'currentColor',
          'fill-opacity': 0.08,
          stroke: 'none',
        }),
      );
    svg.append(
      svgNode('path', {
        d: path(p.data),
        stroke: 'currentColor',
        'stroke-width': 1.7,
        fill: 'none',
      }),
    );
    if (p.returnData)
      svg.append(
        svgNode('path', {
          d: path(p.returnData),
          stroke: 'currentColor',
          'stroke-opacity': 0.55,
          'stroke-width': 1.4,
          fill: 'none',
          'stroke-dasharray': '3 3',
        }),
      );
    for (const [x, y, text, anchor] of [
      [24, 193, '0', 'start'],
      [273, 193, p.xmax + (p.id === 'relax' ? ' s' : ' mm'), 'end'],
      [20, 11, p.ymax + ' N', 'end'],
    ]) {
      const t = svgNode('text', {
        x,
        y,
        fill: 'currentColor',
        'fill-opacity': 0.62,
        'font-size': 8,
        'text-anchor': anchor,
      });
      t.textContent = text;
      svg.append(t);
    }
    // Every mark is drawn in the card's own ink, so the card decides the colour.
    p.guide = svgNode('path', {
      stroke: 'currentColor',
      'stroke-opacity': 0.4,
      'stroke-width': 1,
      fill: 'none',
    });
    p.dot = svgNode('circle', { r: 3.5, fill: 'currentColor' });
    svg.append(p.guide, p.dot);
    host.append(svg);
    const note = document.createElement('span');
    note.className = 'graph-note';
    note.textContent = p.note;
    host.append(note);
    p.host = host;
    p.output = host.querySelector('output');
    p.inspect = null;
    p.svg = svg;
    function inspect(e) {
      const r = svg.getBoundingClientRect();
      p.inspect = Math.max(
        0,
        Math.min(p.xmax, ((((e.clientX - r.left) / r.width) * 280 - 24) / 250) * p.xmax),
      );
      draw(p, p.inspect, interpolate(p.data, p.inspect), true);
    }
    host.addEventListener('pointermove', inspect);
    host.addEventListener('pointerdown', inspect);
    host.addEventListener('pointerleave', () => (p.inspect = null));
    host.addEventListener('blur', () => (p.inspect = null));
    host.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        p.inspect = null;
        return;
      }
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      p.inspect = Math.max(
        0,
        Math.min(p.xmax, (p.inspect ?? 0) + ((e.key === 'ArrowRight' ? 1 : -1) * p.xmax) / 50),
      );
      draw(p, p.inspect, interpolate(p.data, p.inspect), true);
    });
  }
  // ---------------------------------------------------------------------------
  // Spin, on a Smith chart. A network analyser plots a complex quantity on one:
  // the part along the axis and the part across it. Here the part along the axis
  // is the ball's forward spin (topspin, or backspin for a slice) and the part
  // across it is its sidespin, both as a share of SPIN_REF. The chart folds the
  // whole range into a disc: no spin is the left end of the axis, SPIN_REF of
  // pure forward spin is the centre, and endless spin is the right end. Circles
  // are lines of equal forward spin, the arcs leaving the right end lines of
  // equal sidespin. The figures are simulated from the hit, like the other cards.
  const SPIN_REF = 2000,
    DISC = { cx: 105, cy: 127, r: 97 },
    STEP = 10;
  /** Where a spin lands on the disc, as [x, y] in the drawing. */
  const onDisc = (top, side) => {
    const r = top / SPIN_REF,
      x = side / SPIN_REF,
      d = (r + 1) ** 2 + x * x;
    return [DISC.cx + (DISC.r * (r * r + x * x - 1)) / d, DISC.cy - (DISC.r * 2 * x) / d];
  };
  const rpm = n => Math.round(n).toLocaleString('en-US');
  const spinCard = (() => {
    const host = document.getElementById('graph-spin');
    if (!host) return null;
    host.innerHTML = '<div class="graph-head"><span>Spin</span><output></output></div>';
    const svg = svgNode('svg', { viewBox: '0 0 210 254', role: 'img' }),
      defs = svgNode('defs', {}),
      clip = svgNode('clipPath', { id: 'spin-disc' });
    clip.append(svgNode('circle', { cx: DISC.cx, cy: DISC.cy, r: DISC.r }));
    defs.append(clip);
    // The lines of equal forward spin and of equal sidespin, as circles. One of
    // each is redrawn bright through the point being read off.
    const equalTop = r => ({
        cx: DISC.cx + (DISC.r * r) / (1 + r),
        cy: DISC.cy,
        r: DISC.r / (1 + r),
      }),
      equalSide = x => ({
        cx: DISC.cx + DISC.r,
        cy: DISC.cy - DISC.r / x,
        r: DISC.r / Math.abs(x),
      });
    const grid = svgNode('g', {
      'clip-path': 'url(#spin-disc)',
      stroke: 'currentColor',
      'stroke-opacity': 0.34,
      'stroke-width': 0.6,
      'stroke-dasharray': '2.4 2',
      fill: 'none',
    });
    for (const r of [0.25, 0.5, 1, 2, 4]) grid.append(svgNode('circle', equalTop(r)));
    for (const x of [0.5, 1, 2, -0.5, -1, -2]) grid.append(svgNode('circle', equalSide(x)));
    const frame = svgNode('g', { stroke: 'currentColor', 'stroke-opacity': 0.7, fill: 'none' });
    frame.append(
      svgNode('circle', { cx: DISC.cx, cy: DISC.cy, r: DISC.r, 'stroke-width': 0.9 }),
      svgNode('path', {
        d: `M${DISC.cx - DISC.r} ${DISC.cy}H${DISC.cx + DISC.r}`,
        'stroke-width': 0.6,
      }),
    );
    const lit = svgNode('g', {
        'clip-path': 'url(#spin-disc)',
        stroke: 'currentColor',
        'stroke-opacity': 0.95,
        'stroke-width': 0.8,
        fill: 'none',
        visibility: 'hidden',
      }),
      litTop = svgNode('circle', {}),
      litSide = svgNode('circle', {});
    lit.append(litTop, litSide);
    svg.append(defs, grid, frame, lit);
    const text = (x, y, anchor, opacity, content = '') => {
      const t = svgNode('text', {
        x,
        y,
        fill: 'currentColor',
        'fill-opacity': opacity,
        'font-size': 7.5,
        'text-anchor': anchor,
      });
      t.textContent = content;
      svg.append(t);
      return t;
    };
    // Forward spin is figured along the axis, sidespin round the rim.
    for (const [r, label] of [
      [0.25, '500'],
      [1, '2K'],
      [4, '8K'],
    ])
      text(equalTop(r).cx - equalTop(r).r + 1.5, DISC.cy - 1.8, 'start', 0.62, label).setAttribute(
        'font-size',
        6,
      );
    for (const [x, label] of [
      [1, '+2K'],
      [-1, '-2K'],
    ])
      text(DISC.cx, DISC.cy - Math.sign(x) * (DISC.r - 7) + 2, 'middle', 0.62, label).setAttribute(
        'font-size',
        6,
      );
    const trace = svgNode('path', {
        stroke: 'currentColor',
        'stroke-width': 1.3,
        'stroke-linejoin': 'round',
        fill: 'none',
      }),
      marker = svgNode('g', {}),
      // Where the spin has been set by hand: a ring, at the meeting of the two
      // lit lines.
      setMark = svgNode('circle', {
        r: 3.4,
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 1.1,
        visibility: 'hidden',
      });
    marker.append(
      svgNode('path', { d: 'M0 -2.6 L-3.2 -8.4 H3.2 Z', fill: 'none', stroke: 'currentColor' }),
      svgNode('circle', { r: 2.2, fill: 'currentColor' }),
    );
    svg.append(trace, setMark, marker);
    // The read-outs stand in the corners, the way an analyser prints them.
    const left = 2,
      right = 208,
      out = {
        when: [text(left, 7, 'start', 0.62, 'MKR 1'), text(left, 16, 'start', 1)],
        top: [text(right, 7, 'end', 0.62), text(right, 16, 'end', 1)],
        arrive: [text(left, 243, 'start', 0.62, 'IN'), text(left, 252, 'start', 1)],
        side: [text(right, 243, 'end', 0.62, 'SIDE'), text(right, 252, 'end', 1)],
      };
    // Said on the card itself, as the other cards say it of their curves; and
    // what the chart will do if it is dragged, or clicked once a spin is set.
    const mode = text(DISC.cx, 252, 'middle', 0.62);
    mode.setAttribute('font-size', 6);
    mode.style.cursor = out.top[0].style.cursor = 'pointer';
    host.append(svg);
    const output = host.querySelector('output');
    let run = null,
      pick = null,
      reached = 0,
      // The spin set by hand, if any: every hit then leaves with it. Whether it
      // is topspin or a slice is a second choice, made on the read-out.
      set = null,
      setSlice = false,
      dragging = false;
    /** The spin through one hit, sampled every STEP ms from launch to the end of
     *  the flight: steady on the way in, a loop while the strings hold the ball
     *  and let it go, then falling away slowly in the air. */
    function samples(hit) {
      const list = [],
        dTop = hit.top - hit.inTop,
        dSide = hit.side - hit.inSide,
        swing = 0.6 * Math.hypot(dTop, dSide),
        phase = Math.atan2(dSide, dTop) + 1.9;
      for (let t = -hit.impact; t <= 560; t += STEP) {
        let top = hit.inTop,
          side = hit.inSide;
        if (t > 0) {
          const s = Math.min(1, t / 110),
            e = s * s * (3 - 2 * s),
            hold = Math.sin(Math.PI * s),
            air = Math.max(0, t - 110);
          top = hit.inTop + dTop * e + swing * hold * Math.cos(phase + 2 * Math.PI * s);
          side = hit.inSide + dSide * e + swing * hold * Math.sin(phase + 2 * Math.PI * s);
          top *= Math.exp(-air / 2600);
          side *= Math.exp(-air / 1700);
        }
        list.push({ t, top: Math.max(0, top), side });
      }
      return list;
    }
    function draw(i, reading) {
      // While the spin is being dragged the read-outs follow the hand; the
      // marker stays on the trace of the last ball.
      const live = run ? run.list[i] : { t: null, top: 0, side: 0 },
        at = dragging && set ? { t: null, top: set.top, side: set.side } : live,
        [x, y] = onDisc(live.top, live.side),
        total = Math.hypot(at.top, at.side),
        slice = dragging || !run ? setSlice : run.slice,
        kind = slice ? 'SLICE' : 'TOP';
      marker.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
      setMark.setAttribute('visibility', set ? 'visible' : 'hidden');
      if (set) {
        const [sx, sy] = onDisc(set.top, set.side);
        setMark.setAttribute('cx', sx.toFixed(2));
        setMark.setAttribute('cy', sy.toFixed(2));
      }
      mode.textContent = set ? 'SET · CLICK HERE TO RELEASE' : 'SIMULATED · DRAG TO SET';
      if (run)
        trace.setAttribute(
          'd',
          run.list
            .slice(0, (reading ? run.list.length - 1 : reached) + 1)
            .map(
              (q, k) =>
                (k ? 'L' : 'M') +
                onDisc(q.top, q.side)
                  .map(n => n.toFixed(2))
                  .join(','),
            )
            .join(' '),
        );
      // The two lit lines go through the point being read off the trace, and
      // otherwise through the spin that has been set.
      const focus = reading ? live : set;
      lit.setAttribute('visibility', focus ? 'visible' : 'hidden');
      if (focus) {
        const a = equalTop(focus.top / SPIN_REF),
          sideShare = focus.side / SPIN_REF;
        for (const k of ['cx', 'cy', 'r']) litTop.setAttribute(k, a[k].toFixed(2));
        // With no sidespin at all the line of equal sidespin is the axis itself.
        const b = equalSide(Math.abs(sideShare) < 1e-3 ? 1e-3 : sideShare);
        for (const k of ['cx', 'cy', 'r']) litSide.setAttribute(k, b[k].toFixed(2));
      }
      output.textContent = rpm(total) + ' rpm';
      out.when[0].textContent = dragging ? 'SET' : 'MKR 1';
      out.when[1].textContent = dragging
        ? 'BY HAND'
        : at.t === null
          ? 'NO HIT'
          : (at.t < 0 ? '' : '+') + Math.round(at.t) + ' MS';
      out.top[0].textContent = kind;
      out.top[1].textContent = rpm(at.top);
      out.arrive[1].textContent = run ? rpm(Math.hypot(run.inTop, run.inSide)) : '0';
      out.side[1].textContent = (at.side > 0.5 ? '+' : '') + rpm(at.side);
      svg.setAttribute(
        'aria-label',
        run
          ? `Spin: ${rpm(total)} rpm, ${kind === 'TOP' ? 'topspin' : 'backspin'} ${rpm(at.top)}, sidespin ${rpm(at.side)}, ${Math.round(at.t)} milliseconds from the hit. Simulated.`
          : 'Spin of the ball. No hit yet.',
      );
    }
    // The drawing is fitted into its box, so the page is asked where the pointer
    // falls in the drawing's own measure.
    function where(e) {
      const m = svg.getScreenCTM();
      return m ? new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()) : null;
    }
    const onChart = q => Math.hypot(q.x - DISC.cx, q.y - DISC.cy) <= DISC.r + 3;
    /** Set the spin from a point on the disc: the chart read backwards. */
    function dial(q) {
      let u = (q.x - DISC.cx) / DISC.r,
        v = (DISC.cy - q.y) / DISC.r;
      // Held just inside the rim, where the spin would run away to no end.
      const far = Math.hypot(u, v);
      if (far > 0.94) {
        u *= 0.94 / far;
        v *= 0.94 / far;
      }
      const d = (1 - u) ** 2 + v * v;
      set = {
        top: Math.max(0, (SPIN_REF * (1 - u * u - v * v)) / d),
        side: (SPIN_REF * 2 * v) / d,
      };
    }
    function read(e) {
      if (!run) return;
      const q = where(e);
      if (!q) return;
      let best = 0,
        near = Infinity;
      run.list.forEach((s, i) => {
        const [x, y] = onDisc(s.top, s.side),
          d = (x - q.x) ** 2 + (y - q.y) ** 2;
        if (d < near) {
          near = d;
          best = i;
        }
      });
      pick = best;
      draw(pick, true);
    }
    const release = () => {
      pick = null;
    };
    // Pressing on the disc and dragging sets the spin; the lit lines go with the
    // pointer. Moving over it without pressing reads the trace, as before.
    host.addEventListener('pointerdown', e => {
      const q = where(e);
      if (!q || !onChart(q)) return;
      e.preventDefault();
      host.setPointerCapture(e.pointerId);
      dragging = true;
      pick = null;
      dial(q);
      draw(reached, false);
    });
    host.addEventListener('pointermove', e => {
      if (!dragging) return read(e);
      const q = where(e);
      if (!q) return;
      dial(q);
      draw(reached, false);
    });
    for (const end of ['pointerup', 'pointercancel'])
      host.addEventListener(end, () => {
        dragging = false;
        draw(reached, false);
      });
    mode.addEventListener('click', () => {
      set = null;
      draw(reached, false);
    });
    out.top[0].addEventListener('click', () => {
      setSlice = !setSlice;
      draw(reached, false);
    });
    host.addEventListener('pointerleave', release);
    host.addEventListener('blur', release);
    host.addEventListener('keydown', e => {
      if (e.key === 'Escape') return release();
      if (!run || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      pick = Math.max(
        0,
        Math.min(run.list.length - 1, (pick ?? reached) + (e.key === 'ArrowRight' ? 1 : -1)),
      );
      draw(pick, true);
    });
    draw(0, false);
    return {
      hit(h) {
        run = { ...h, list: samples(h) };
        reached = 0;
        pick = null;
      },
      /** The spin set by hand, for the next ball to leave with, or null. */
      dialled: () => (set ? { ...set, slice: setSlice } : null),
      tick(now) {
        if (pick !== null || dragging) return;
        if (run) {
          const i = Math.round((now - run.start) / STEP);
          reached = Math.max(reached, Math.max(0, Math.min(run.list.length - 1, i)));
        }
        draw(reached, false);
      },
    };
  })();
  // ---------------------------------------------------------------------------
  // Wear: the bed as a rectangle of pixels, one to each place a main crosses a
  // cross. At rest a pixel is small and faint; it grows and fills in as that
  // crossing is used, and dims where a torn string has let the tension go. A
  // torn string is a bar through its pixels, upright for a main and level for a
  // cross. The corners of the rectangle, outside the hoop, have no crossing and
  // show as specks. The app keeps the figures; this only draws them.
  const wearCard = (() => {
    const host = document.getElementById('graph-wear');
    if (!host) return null;
    // The page puts the tension control in this card, since this is where the
    // racket is strung; the heading goes in above it and the map below.
    host.insertAdjacentHTML(
      'afterbegin',
      '<div class="graph-head"><span>Wear</span><output class="wear-figure"></output></div>',
    );
    const output = host.querySelector('.wear-figure'),
      foot = document.createElement('div'),
      tornOut = document.createElement('span'),
      mend = document.createElement('button');
    foot.className = 'wear-foot';
    mend.type = 'button';
    mend.textContent = 'Restring';
    mend.title = 'Fit new strings';
    foot.append(tornOut, mend);
    let svg = null,
      size = null,
      cells = [],
      summary = ['', ''],
      pick = null;
    function say() {
      if (!pick) {
        [output.textContent, tornOut.textContent] = summary;
        return;
      }
      const c = cells[pick[0]][pick[1]],
        left = c.there && c.gone < 3;
      // Mains are counted from the left, crosses from the top, as on the map.
      output.textContent =
        `M${pick[0] + 1} C${size.crosses - pick[1]} ` +
        (!c.there ? 'none' : left ? Math.round(Math.min(1, c.level) * 100) + '%' : 'torn');
      // And the tension at that crossing, which wear and torn strings lower.
      tornOut.textContent = left ? 'Here ' + size.figure(c.kg) + ' ' + size.unit() : 'No string';
    }
    function read(e) {
      const r = svg.getBoundingClientRect(),
        within = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v * n)));
      pick = [
        within((e.clientX - r.left) / r.width, size.mains),
        size.crosses - 1 - within((e.clientY - r.top) / r.height, size.crosses),
      ];
      say();
    }
    return {
      /** Lay the map out: how many mains and crosses, which crossings exist, and
       *  how a tension is to be written. */
      init(layout) {
        size = layout;
        // One unit to a crossing, stretched to fill whatever box the card gives.
        svg = svgNode('svg', {
          viewBox: `0 0 ${layout.mains} ${layout.crosses}`,
          preserveAspectRatio: 'none',
          'shape-rendering': 'crispEdges',
          role: 'img',
        });
        cells = layout.exists.map((column, i) =>
          column.map((there, j) => {
            const row = layout.crosses - 1 - j,
              pix = svgNode('rect', { fill: 'currentColor' }),
              bar = at => {
                const b = svgNode('rect', { ...at, fill: 'currentColor', visibility: 'hidden' });
                svg.append(b);
                return b;
              };
            svg.append(pix);
            const cell = {
              there,
              pix,
              row,
              level: 0,
              gone: 0,
              kg: 0,
              upright: bar({ x: i + 0.43, y: row, width: 0.14, height: 1 }),
              level_: bar({ x: i, y: row + 0.43, width: 1, height: 0.14 }),
            };
            if (!there) {
              for (const [k, v] of Object.entries({
                x: i + 0.43,
                y: row + 0.43,
                width: 0.14,
                height: 0.14,
              }))
                pix.setAttribute(k, v);
              pix.setAttribute('fill-opacity', 0.16);
            }
            return cell;
          }),
        );
        host.append(svg, foot);
        host.addEventListener('pointermove', read);
        host.addEventListener('pointerdown', read);
        host.addEventListener('pointerleave', () => {
          pick = null;
          say();
        });
      },
      /** One crossing: how worn it is, which of its strings are gone (1 the
       *  main, 2 the cross, 3 both), the tension there, and that tension as a
       *  share of what the bed is strung to. */
      cell(i, j, level, gone, kg, share) {
        const c = cells[i]?.[j];
        if (!c || !c.there) return;
        Object.assign(c, { level, gone, kg });
        const side = gone === 3 ? 0 : 0.2 + 0.72 * Math.min(1, level) ** 0.7;
        c.pix.setAttribute('x', (i + (1 - side) / 2).toFixed(3));
        c.pix.setAttribute('y', (c.row + (1 - side) / 2).toFixed(3));
        c.pix.setAttribute('width', side.toFixed(3));
        c.pix.setAttribute('height', side.toFixed(3));
        // Faint at rest and solid by the time it is worn through, and dimmer
        // again wherever the bed has lost tension.
        c.pix.setAttribute(
          'fill-opacity',
          ((0.24 + 0.76 * Math.min(1, level) ** 0.6) * (0.45 + 0.55 * Math.min(1, share))).toFixed(
            2,
          ),
        );
        c.upright.setAttribute('visibility', gone & 1 ? 'visible' : 'hidden');
        c.level_.setAttribute('visibility', gone & 2 ? 'visible' : 'hidden');
      },
      /** The whole bed: the most worn crossing, how many strings have torn, and
       *  the slackest and tightest it now is. */
      totals(max, torn, low, high) {
        const u = size.unit();
        summary = ['Max ' + Math.round(Math.min(1, max) * 100) + '%', 'Torn ' + torn];
        svg.setAttribute(
          'aria-label',
          `String wear. The most worn crossing is at ${Math.round(Math.min(1, max) * 100)} percent. ${torn} strings torn. Tension from ${size.figure(low)} to ${size.figure(high)} ${u}.`,
        );
        say();
      },
      onRestring(fn) {
        mend.onclick = fn;
      },
    };
  })();
  // ---------------------------------------------------------------------------
  // Vibration: the string bed ringing after a hit, as a scope shows it, on a
  // card like the other charts. The ring lasts a few hundredths of a second, far
  // too short to watch, so it is played back slowed down: a sweep draws the
  // burst across the plot and the wave dies away as it goes. Simulated from the
  // tension.
  const vibeCard = (() => {
    const host = document.getElementById('graph-vibe');
    if (!host) return null;
    host.innerHTML =
      '<div class="graph-head"><span>Vibration</span><output></output></div>' +
      '<div class="graph-reference"></div>';
    // The same plot as the other cards: from 24 to 274 across, 8 to 178 down.
    const LEFT = 24,
      RIGHT = 274,
      TOP = 8,
      FOOT = 178,
      MID = (TOP + FOOT) / 2,
      // How much of the ring the plot shows, in ms, and how much it is slowed.
      WINDOW = 40,
      SLOWED = 25,
      POINTS = 250,
      svg = svgNode('svg', {
        viewBox: '0 0 280 200',
        role: 'img',
        'aria-label': 'Vibration of the string bed after a hit, slowed down. Simulated.',
      });
    for (const y of [TOP, MID, FOOT])
      svg.append(
        svgNode('path', {
          d: `M${LEFT} ${y}H${RIGHT}`,
          stroke: 'currentColor',
          'stroke-opacity': 0.12,
          fill: 'none',
        }),
      );
    for (const [x, y, text, anchor] of [
      [LEFT, 193, '0', 'start'],
      [RIGHT - 1, 193, WINDOW + ' ms', 'end'],
    ]) {
      const t = svgNode('text', {
        x,
        y,
        fill: 'currentColor',
        'fill-opacity': 0.62,
        'font-size': 8,
        'text-anchor': anchor,
      });
      t.textContent = text;
      svg.append(t);
    }
    const trace = svgNode('path', {
        stroke: 'currentColor',
        'stroke-width': 1.4,
        'stroke-linejoin': 'round',
        fill: 'none',
      }),
      sweep = svgNode('path', { stroke: 'currentColor', 'stroke-opacity': 0.4, fill: 'none' });
    svg.append(trace, sweep);
    host.append(svg);
    const note = document.createElement('span');
    note.className = 'graph-note';
    note.textContent = 'Simulated · slowed ' + SLOWED + '×';
    host.append(note);
    const output = host.querySelector('output'),
      decay = host.querySelector('.graph-reference');
    let ring = null;
    return {
      /** A hit: how hard, and how the bed is strung and set to ring. */
      hit(strength, bed) {
        const tight = Math.max(0, Math.min(1, (bed.tension - 16) / 16));
        ring = {
          at: performance.now(),
          amp: Math.min(1, 0.35 + 0.65 * strength),
          hz: 550 * Math.sqrt(bed.tension / 24),
          tau: (24 - 11 * tight) * bed.sustain,
        };
        output.textContent = Math.round(ring.hz) + ' Hz';
        decay.textContent = 'Decay: ' + Math.round(ring.tau) + ' ms';
      },
      tick(now) {
        // How far into the ring the playback has got, in ms of the ring itself.
        const shown = ring ? (now - ring.at) / SLOWED : Infinity,
          // Once the burst has been drawn it stays a moment and then fades out.
          hold = ring ? Math.exp(-Math.max(0, shown - WINDOW * 1.6) / 30) : 0;
        let d = '';
        for (let k = 0; k <= POINTS; k++) {
          const t = (k / POINTS) * WINDOW;
          let y = 0;
          if (ring && t <= shown)
            y =
              ring.amp *
              hold *
              Math.exp(-t / ring.tau) *
              Math.sin((2 * Math.PI * ring.hz * t) / 1000);
          // A trace at rest is never quite still.
          y += 0.012 * Math.sin(k * 1.31 + now * 0.011) + 0.008 * Math.sin(k * 0.37 - now * 0.007);
          d +=
            (k ? 'L' : 'M') +
            (LEFT + (k / POINTS) * (RIGHT - LEFT)).toFixed(1) +
            ',' +
            (MID - y * (MID - TOP - 4)).toFixed(1);
        }
        trace.setAttribute('d', d);
        const x = (LEFT + Math.min(1, shown / WINDOW) * (RIGHT - LEFT)).toFixed(1);
        sweep.setAttribute('d', ring && shown < WINDOW ? `M${x} ${TOP}V${FOOT}` : '');
        if (!ring) {
          output.textContent = 'Idle';
          decay.textContent = 'Waiting for a hit';
        }
      },
    };
  })();
  function draw(p, x, y, inspect = false) {
    p.dot.setAttribute('cx', p.sx(x));
    p.dot.setAttribute('cy', p.sy(y));
    // A line down to the scale always; while the chart is being read off by
    // hand, one across to the force scale as well, so the point is a crosshair.
    p.guide.setAttribute('d', `M${p.sx(x)} 8V178` + (inspect ? `M24 ${p.sy(y)}H274` : ''));
    p.output.textContent = (inspect ? '' : p.id === 'relax' ? '' : '~ ') + y.toFixed(1) + ' N';
    p.svg.setAttribute(
      'aria-label',
      `${p.name}: ${x.toFixed(1)} ${p.id === 'relax' ? 'seconds' : 'millimeters'}, ${y.toFixed(1)} newtons. ${p.note}`,
    );
  }
  function tick(now) {
    vibeCard?.tick(now);
    if (now - lastDraw < 32) return;
    lastDraw = now;
    const t = Math.max(0, (now - lastHit) / 1000);
    for (const p of panels) {
      if (p.inspect !== null) continue;
      if (p.id === 'relax') {
        const x = start === null ? 0 : Math.min(900, (now - start) / 1000);
        draw(p, x, interpolate(p.data, x));
      } else {
        const level = t < 0.18 ? t / 0.18 : Math.max(0, 1 - (t - 0.18) / 0.9),
          max = p.id === 'hysteresis' ? Math.min(350.8, force) : force,
          y = 20 + Math.max(0, max - 20) * level,
          data = p.returnData && t > 0.18 ? p.returnData : p.data;
        draw(p, xAtForce(data, y), y);
      }
    }
    spinCard?.tick(now);
  }
  tick(performance.now());
  return {
    hit(strength, bed) {
      if (bed) vibeCard?.hit(strength, bed);
      const now = performance.now();
      start ??= now;
      lastHit = now;
      force = Math.min(500, Math.max(40, 80 + strength * 420));
    },
    /** The wear map, which the app fills in. */
    wear: wearCard,
    /** The spin set by hand on the spin chart, or null if it is left alone. */
    spinSet: () => spinCard?.dialled() ?? null,
    /** A ball has been sent in: how it is spinning and how it will leave. */
    spin(hit) {
      spinCard?.hit(hit);
    },
    tick,
  };
})();
