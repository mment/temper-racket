/* The design page. On the left the racket from the front, with a number at
   every place its white finish can carry something, or the racket itself, to
   be looked at from any side; on the right those places as a list, each to be
   left empty or given lettering, a sticker or a pattern. The design is kept in
   this browser by skin.js, where the racket's own page reads it, so a racket
   open in another tab, or shown here, repaints as the design changes. */
(() => {
  const $ = selector => document.querySelector(selector),
    el = (tag, props = {}, ...kids) => {
      const node = Object.assign(document.createElement(tag), props);
      node.append(...kids);
      return node;
    },
    TAU = Math.PI * 2,
    { LONG, TALL, LANES, KINDS, PATTERNS, STICKERS, RUN, SIGN, LEG } = SKIN;
  let design = SKIN.read(),
    plan = SKIN.layout(design),
    // The two strips at full size, for the small looks in the list, and the
    // map without its marking, so that pointing at a place need not redraw it.
    full = null,
    base = document.createElement('canvas'),
    // Which place is pointed at, by its number; 0 for none.
    active = 0,
    view = null;
  const rows = new Map(),
    tags = new Map();

  /* The frame, flat. Round the hoop the strip is laid by angle from the foot,
     as the frame shader lays it; `at` is where a spot of the strip falls, in
     the racket's own units, with the strip's height spread across the beam so
     that its three sides lie side by side: the inside wall toward the strings,
     then the face, then the outside wall. */
  const hoop = t => {
      const c = Math.cos(t),
        s = Math.sin(t),
        r = (Math.abs(c / HEAD.a) ** HEAD.n + Math.abs(s / HEAD.b) ** HEAD.n) ** (-1 / HEAD.n);
      return [r * c, r * s];
    },
    // One unit of the strip across the beam, in the racket's units: the face of
    // the strip is as wide as the face of the beam.
    ACROSS = (2 * HEAD.band) / (LANES.face.y1 - LANES.face.y0),
    at = (u, y) => {
      const t = u * TAU - Math.PI / 2,
        p = hoop(t),
        q = hoop(t + 0.002),
        dx = q[0] - p[0],
        dy = q[1] - p[1],
        l = Math.hypot(dx, dy),
        out = (y - TALL / 2) * ACROSS;
      return [p[0] + (dy / l) * out, p[1] - (dx / l) * out];
    },
    // Where on the right-hand leg's centreline a distance down it falls.
    legAt = d => {
      let i = 0;
      while (i < LEG_LINE.length - 2 && LEG_LINE[i + 1].d < d) i++;
      const a = LEG_LINE[i],
        b = LEG_LINE[i + 1],
        k = Math.min(1, Math.max(0, (d - a.d) / (b.d - a.d || 1))),
        l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return {
        x: a.x + (b.x - a.x) * k,
        y: a.y + (b.y - a.y) * k,
        dx: (b.x - a.x) / l,
        dy: (b.y - a.y) / l,
        band: a.band + (b.band - a.band) * k,
      };
    },
    // How much of a strip's length each run can show: the hoop is bare near its
    // foot, and a leg where it lies against the hoop.
    SEEN = {
      hoop: [SKIN.BARE, LONG - SKIN.BARE],
      left: [LEG.bare, LEG.length],
      right: [LEG.long - LEG.length, LEG.long - LEG.bare],
    },
    seen = lane => SEEN[LANES[lane].strip === 'hoop' ? 'hoop' : lane],
    /** Where a spot of a run falls, in the racket's own units: `x` along its
     *  strip and `y` across it. The left leg runs down its strip from the
     *  start, the right leg up it to the end, each from where it leaves the
     *  hoop. */
    locate = (lane, x, y) => {
      if (LANES[lane].strip === 'hoop') return at(x / LONG, y);
      const right = lane === 'right',
        p = legAt((right ? LEG.long - x : x) / LEG.per),
        out = ((y - TALL / 2) * ACROSS * p.band) / HEAD.band,
        px = p.x - p.dy * out,
        py = p.y + p.dx * out;
      return [right ? px : -px, py];
    };
  // What of the racket the map shows: the head and the throat, with room round
  // them for the numbers, and the top of the grip.
  const BOX = { left: -2.72, right: 2.72, top: 3.28, bottom: -5.95 };

  /** Draw the map without its marking: the strings, the grip, the two legs and
   *  the hoop, each cut from its strip in thin slices and set down in turn. */
  function drawBase() {
    const { width, height, unit, dpr, px } = view,
      c = base.getContext('2d');
    base.width = Math.round(width * dpr);
    base.height = Math.round(height * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Copies of the strips no finer than the screen shows them, so that slices
    // are cut at their own size and small lettering does not break up.
    const round = (() => {
        let sum = 0;
        for (let i = 0; i < 360; i++) {
          const p = hoop((i / 360) * TAU),
            q = hoop(((i + 1) / 360) * TAU);
          sum += Math.hypot(q[0] - p[0], q[1] - p[1]);
        }
        return sum;
      })(),
      wide = Math.min(8192, Math.ceil(round * unit * dpr * 1.2)),
      tall = Math.max(8, Math.ceil(TALL * ACROSS * unit * dpr * 1.2)),
      shrink = (from, width) => {
        const copy = el('canvas', { width, height: tall }),
          cc = copy.getContext('2d');
        cc.imageSmoothingQuality = 'high';
        cc.drawImage(from, 0, 0, width, tall);
        return copy;
      },
      small = shrink(full.hoop, wide),
      legs = shrink(full.legs, Math.ceil((wide * LEG.long) / LONG)),
      // Strip units to pixels of the legs' copy.
      kl = legs.width / LEG.long;
    // The strings, faintly, to say which way up it is.
    c.save();
    c.beginPath();
    for (let i = 0; i <= 180; i++) {
      const [x, y] = px(at(i / 180, 0));
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.clip();
    c.strokeStyle = '#ffffff17';
    c.lineWidth = 1;
    c.beginPath();
    for (let x = -1.8; x <= 1.81; x += 0.2) {
      c.moveTo(...px([x, HEAD.b]));
      c.lineTo(...px([x, -HEAD.b]));
    }
    for (let y = -2.4; y <= 2.41; y += 0.2) {
      c.moveTo(...px([-HEAD.a, y]));
      c.lineTo(...px([HEAD.a, y]));
    }
    c.stroke();
    c.restore();
    // The top of the grip, where the legs end.
    const [gx, gy] = px([-0.3, -5.17]);
    c.fillStyle = '#1b1f25';
    c.fillRect(gx, gy, 0.6 * unit, (BOX.bottom + 5.17) * -unit + 2);
    /* One slice: `sw` pixels of a strip's copy from `sx`, set down from `from`
       toward `to`, `spread` screen pixels to each unit of the strip's height.
       Rows `y0` to `y1` of the strip are shown. Bare paint goes down first,
       and the artwork over it unless the frame is bare there. */
    const slice = (strip, from, to, sx, sw, spread, y0, y1, bare) => {
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1,
        tx = (to[0] - from[0]) / length,
        ty = (to[1] - from[1]) / length,
        more = sw * 0.6,
        k = tall / TALL;
      c.setTransform(
        (dpr * tx * length) / sw,
        (dpr * ty * length) / sw,
        (-dpr * ty * spread) / k,
        (dpr * tx * spread) / k,
        dpr * (from[0] + ty * spread * (TALL / 2)),
        dpr * (from[1] - tx * spread * (TALL / 2)),
      );
      c.fillStyle = SKIN.PAINT;
      c.fillRect(0, y0 * k, sw + more, (y1 - y0) * k);
      if (!bare && sx >= 0 && sx + sw + more <= strip.width)
        c.drawImage(
          strip,
          sx,
          y0 * k,
          sw + more,
          (y1 - y0) * k,
          0,
          y0 * k,
          sw + more,
          (y1 - y0) * k,
        );
    };
    // The legs show the face only: laid flat they would lie across each other
    // where they meet. The left one is cut from the start of the legs' strip
    // going down, the right one from its end, as on the racket. They go down
    // before the hoop, which they grow out of, and what they carry goes down
    // again after it: laid flat the hoop is wider than it is, and would cover
    // the top of what is on a leg.
    const { y0, y1 } = LANES.left;
    const drawLegs = again => {
      for (let i = 0; i < LEG_LINE.length - 1; i++) {
        const a = LEG_LINE[i],
          b = LEG_LINE[i + 1],
          xa = a.d * LEG.per,
          xb = b.d * LEG.per,
          spread = (ACROSS * unit * (a.band + b.band)) / 2 / HEAD.band,
          bare = xa < LEG.bare;
        if (again && bare) continue;
        slice(
          legs,
          px([b.x, b.y]),
          px([a.x, a.y]),
          (LEG.long - xb) * kl,
          (xb - xa) * kl,
          spread,
          y0,
          y1,
          bare,
        );
        slice(
          legs,
          px([-a.x, a.y]),
          px([-b.x, b.y]),
          xa * kl,
          (xb - xa) * kl,
          spread,
          y0,
          y1,
          bare,
        );
      }
    };
    drawLegs(false);
    const SLICES = 1800;
    for (let i = 0; i < SLICES; i++) {
      const u0 = i / SLICES,
        u1 = (i + 1) / SLICES;
      slice(
        small,
        px(at(u0, TALL / 2)),
        px(at(u1, TALL / 2)),
        u0 * wide,
        wide / SLICES,
        ACROSS * unit,
        0,
        TALL,
        u0 * LONG < SKIN.BARE || u1 * LONG > LONG - SKIN.BARE,
      );
    }
    drawLegs(true);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // A hairline from each number to its place.
    c.strokeStyle = '#ffffff40';
    c.lineWidth = 1;
    c.beginPath();
    for (const tag of view.tags) {
      c.moveTo(...tag.root);
      c.lineTo(...tag.at);
    }
    c.stroke();
  }

  /** Where each number goes: beside its place, outside the frame for a face
   *  and the outside wall, inside it for the inside wall, and moved along just
   *  far enough that no two sit on top of each other. */
  function placeTags() {
    const { unit, px } = view,
      // A screen pixel, in units of a strip, along it and across it.
      pixel = 1 / (ACROSS * unit);
    view.tags = [];
    for (const lane of Object.keys(LANES)) {
      const [low, high] = seen(lane),
        ring = plan.boxes
          .filter(box => box.place.lane === lane)
          .map(box => ({
            box,
            x: Math.min(high - 30, Math.max(low + 30, (box.x0 + box.x1) / 2)),
          }))
          .sort((a, b) => a.x - b.x),
        apart = 23 * pixel,
        spot = ring.map(item => item.x);
      for (let i = 1; i < spot.length; i++) spot[i] = Math.max(spot[i], spot[i - 1] + apart);
      for (let i = spot.length - 1; i >= 0; i--)
        spot[i] = Math.min(spot[i], i === spot.length - 1 ? high - 30 : spot[i + 1] - apart);
      // How far from the middle of the beam the number stands.
      const y =
        lane === 'inner'
          ? -15 * pixel
          : lane === 'outer'
            ? TALL + 40 * pixel
            : (LANES[lane].strip === 'hoop' ? TALL : LANES[lane].y1) + 15 * pixel;
      ring.forEach(({ box, x }, i) => {
        const tag = {
          id: box.place.id,
          at: px(locate(lane, spot[i], y)),
          root: px(locate(lane, x, (box.y0 + box.y1) / 2)),
        };
        view.tags.push(tag);
        const node = tags.get(tag.id);
        node.style.left = tag.at[0] + 'px';
        node.style.top = tag.at[1] + 'px';
        node.classList.toggle('empty', !box.show);
      });
    }
  }

  /** Put the map on the screen, with the place pointed at marked on it. */
  function paint() {
    const canvas = $('#racket'),
      { dpr, px } = view,
      c = canvas.getContext('2d');
    if (canvas.width !== base.width || canvas.height !== base.height) {
      canvas.width = base.width;
      canvas.height = base.height;
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.drawImage(base, 0, 0);
    for (const [id, node] of tags) node.classList.toggle('on', id === active);
    for (const [id, row] of rows) row.classList.toggle('on', id === active);
    const box = plan.boxes.find(item => item.place.id === active);
    if (!box) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.strokeStyle = c.fillStyle = '#f7d117';
    c.lineWidth = 2;
    const lane = box.place.lane,
      [low, high] = seen(lane),
      from = Math.max(low, box.x0),
      to = Math.min(high, box.x1);
    if (!box.show || to <= from) {
      c.beginPath();
      c.arc(
        ...px(locate(lane, Math.min(high, Math.max(low, box.x0)), (box.y0 + box.y1) / 2)),
        5,
        0,
        TAU,
      );
      c.fill();
      return;
    }
    // An outline round what the place holds.
    const steps = Math.max(2, Math.ceil((to - from) / 14));
    c.beginPath();
    for (let i = 0; i <= steps; i++)
      c.lineTo(...px(locate(lane, from + ((to - from) * i) / steps, box.y0 - 5)));
    for (let i = steps; i >= 0; i--)
      c.lineTo(...px(locate(lane, from + ((to - from) * i) / steps, box.y1 + 5)));
    c.closePath();
    c.stroke();
  }

  /** A small look at what a place holds, cut from its strip. */
  function drawThumb(row, box) {
    const canvas = row.querySelector('.thumb'),
      dpr = Math.min(2, devicePixelRatio || 1),
      w = canvas.clientWidth || 150,
      h = canvas.clientHeight || 34,
      c = canvas.getContext('2d');
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    c.fillStyle = SKIN.PAINT;
    c.fillRect(0, 0, canvas.width, canvas.height);
    row.dataset.shown = box.show ? 'yes' : 'no';
    if (!box.show) return;
    const strip = full[LANES[box.place.lane].strip],
      long = LANES[box.place.lane].strip === 'hoop' ? LONG : LEG.long,
      k = strip.width / long,
      sy = Math.max(0, box.y0 - 6),
      sh = Math.min(TALL, box.y1 + 6) - sy,
      scale = canvas.height / sh,
      sx = Math.max(0, box.x0 - 16),
      // As much of its length as the look has room for, from its start.
      reach = Math.min(canvas.width / scale, box.x1 - box.x0 + 32, long - sx);
    c.imageSmoothingQuality = 'high';
    c.drawImage(strip, sx * k, sy, reach * k, sh, 0, 0, reach * scale, canvas.height);
  }

  /** Draw everything again from the design. */
  function render() {
    plan = SKIN.layout(design);
    full = { hoop: SKIN.draw(8192, design), legs: SKIN.draw(4096, design, 'legs') };
    for (const box of plan.boxes) drawThumb(rows.get(box.place.id), box);
    const fit = $('#fit'),
      over = Object.entries(plan.over).filter(([, share]) => share > 0);
    fit.hidden = !over.length;
    if (over.length)
      fit.textContent = `Too much for ${over
        .map(
          ([lane, share]) =>
            `the ${LANES[lane].name.toLowerCase()} (${Math.ceil(share * 100)}% over)`,
        )
        .join(
          ' and ',
        )}: what comes last runs off the end. Shorten something, or set a place to None.`;
    const frame = $('#map'),
      width = frame.clientWidth,
      height = frame.clientHeight;
    // The map is not drawn while the racket itself is being shown.
    if (!width || !height) return;
    const unit = Math.min(width / (BOX.right - BOX.left), height / (BOX.top - BOX.bottom)),
      left = (width - (BOX.right - BOX.left) * unit) / 2,
      top = (height - (BOX.top - BOX.bottom) * unit) / 2;
    view = {
      width,
      height,
      unit,
      dpr: Math.min(2, devicePixelRatio || 1),
      px: ([x, y]) => [left + (x - BOX.left) * unit, top + (BOX.top - y) * unit],
      tags: [],
    };
    placeTags();
    drawBase();
    paint();
  }
  let waiting = 0;
  const later = () => {
      if (!waiting)
        waiting = requestAnimationFrame(() => {
          waiting = 0;
          render();
        });
    },
    point = id => {
      if (active === id) return;
      active = id;
      if (view) paint();
    },
    say = text => {
      $('#said').textContent = text;
      clearTimeout(say.timer);
      say.timer = setTimeout(() => ($('#said').textContent = ''), 2400);
    };

  /* The list. Every place has all its controls; `sync` shows the ones that
     what it is now can use, and names the colours for it. */
  const field = (name, caption, control) =>
      el('label', { className: 'field ' + name }, el('span', { textContent: caption }), control),
    options = entries => entries.map(([value, text]) => el('option', { value, textContent: text }));
  function sync(place) {
    const row = rows.get(place.id),
      get = name => row.querySelector('.' + name),
      { kind } = place,
      // What it is made of: the pattern, or the sticker, it is set to.
      made = kind === 'pattern' ? PATTERNS[place.pattern] : STICKERS[place.sticker],
      label = kind === 'sticker' && made.words,
      sized = (kind === 'pattern' || (kind === 'sticker' && !label)) && !!LANES[place.lane].flow,
      [least, most] = kind === 'pattern' ? RUN : SIGN,
      range = get('size').querySelector('input');
    get('words').hidden = kind !== 'text' && !label;
    get('pattern').hidden = kind !== 'pattern';
    get('sticker').hidden = kind !== 'sticker';
    get('colour').hidden = kind === 'none';
    get('ground').hidden = kind === 'none' || kind === 'text' || !(label || made.inks);
    get('size').hidden = !sized;
    get('colour').firstChild.textContent = label
      ? 'Text'
      : kind !== 'text' && made.inks
        ? made.inks[0]
        : 'Colour';
    get('ground').firstChild.textContent = label ? 'Label' : (made.inks?.[1] ?? 'Second');
    get('size').firstChild.textContent = kind === 'pattern' ? 'Length' : 'Size';
    Object.assign(range, { min: least, max: most, step: kind === 'pattern' ? 20 : 2 });
    range.value = Math.min(most, Math.max(least, place.size));
    get('sticker').querySelector('select').value = place.sticker;
    get('kind').querySelector('select').value = kind;
    get('pattern').querySelector('select').value = place.pattern;
    get('words').querySelector('input').value = place.text;
    get('colour').querySelector('input').value = place.colour;
    get('ground').querySelector('input').value = place.ground;
  }
  function buildRow(place) {
    const change = (key, read) => event => {
        place[key] = read(event.target);
        // A picture cannot be as long as a pattern, nor a pattern as short as
        // a picture.
        const sized =
          place.kind === 'pattern' || (place.kind === 'sticker' && !STICKERS[place.sticker].words);
        if ((key === 'kind' || key === 'sticker') && sized) {
          const [least, most] = place.kind === 'pattern' ? RUN : SIGN;
          if (place.size < least || place.size > most)
            place.size = place.kind === 'pattern' ? 480 : 96;
        }
        if (key === 'kind' || key === 'pattern' || key === 'sticker') sync(place);
        SKIN.write(design);
        later();
      },
      input = (props, key, read = target => target.value) => {
        const node = el('input', props);
        node.addEventListener('input', change(key, read));
        return node;
      },
      select = (entries, key) => {
        const node = el('select', {}, ...options(entries));
        node.addEventListener(
          'change',
          change(key, target => target.value),
        );
        return node;
      },
      number = el('button', {
        type: 'button',
        className: 'num',
        textContent: place.id,
        title: 'Show place ' + place.id + ' on the racket',
      }),
      row = el(
        'div',
        { className: 'place' + (LANES[place.lane].flow ? '' : ' wall') },
        number,
        el('canvas', { className: 'thumb' }),
        el(
          'div',
          { className: 'fields' },
          field('kind', 'Place ' + place.id, select(Object.entries(KINDS), 'kind')),
          field(
            'pattern',
            'Pattern',
            select(
              Object.entries(PATTERNS).map(([key, { name }]) => [key, name]),
              'pattern',
            ),
          ),
          field(
            'sticker',
            'Sticker',
            select(
              Object.entries(STICKERS).map(([key, { name }]) => [key, name]),
              'sticker',
            ),
          ),
          field(
            'words',
            'Words',
            input({ type: 'text', maxLength: 80, spellcheck: false, autocomplete: 'off' }, 'text'),
          ),
          field('colour', 'Colour', input({ type: 'color' }, 'colour')),
          field('ground', 'Second', input({ type: 'color' }, 'ground')),
          field(
            'size',
            'Length',
            input({ type: 'range' }, 'size', target => Number(target.value)),
          ),
        ),
      );
    for (const picker of row.querySelectorAll('input[type=color]'))
      picker.setAttribute('list', 'inks');
    row.addEventListener('pointerenter', () => point(place.id));
    row.addEventListener('pointerleave', () =>
      point(row.contains(document.activeElement) ? place.id : 0),
    );
    row.addEventListener('focusin', () => point(place.id));
    row.addEventListener('focusout', event => {
      if (!row.contains(event.relatedTarget)) point(0);
    });
    number.addEventListener('click', () => {
      point(place.id);
      tags.get(place.id).scrollIntoView({ block: 'nearest' });
    });
    rows.set(place.id, row);
    return row;
  }
  function buildTag(place) {
    const tag = el('button', {
      type: 'button',
      className: 'tag' + (LANES[place.lane].flow ? '' : ' wall'),
      textContent: place.id,
      title: `Place ${place.id}, ${LANES[place.lane].name.toLowerCase()}`,
    });
    tag.addEventListener('pointerenter', () => point(place.id));
    tag.addEventListener('pointerleave', () => point(0));
    tag.addEventListener('click', () => {
      const row = rows.get(place.id);
      row.scrollIntoView({ block: 'center', behavior: 'smooth' });
      row.querySelector('select').focus({ preventScroll: true });
    });
    tags.set(place.id, tag);
    return tag;
  }
  const NOTES = {
    face: 'round the hoop from the foot, anticlockwise, with the room shared out between them',
    outer: 'each with a stretch of its own',
    inner: 'the wall that faces the strings',
    left: 'down the leg from the hoop, on the left as the racket is looked at',
    right: 'up the leg from the grip, on the right as the racket is looked at',
  };
  // What is said under the racket, for each way of showing it.
  const NOTE = {
    map: $('#map-note').textContent,
    live: 'Drag across the racket to turn it by hand.',
  };
  for (const [lane, { name }] of Object.entries(LANES)) {
    const places = design.filter(place => place.lane === lane);
    $('#list').append(
      el(
        'section',
        { className: 'group' },
        el(
          'h2',
          { textContent: name },
          el('small', { textContent: `${places[0].id} to ${places.at(-1).id}, ${NOTES[lane]}` }),
        ),
        ...places.map(buildRow),
      ),
    );
    $('#tags').append(...places.map(buildTag));
  }
  $('#inks').append(...SKIN.INKS.map(value => el('option', { value })));
  design.forEach(sync);

  $('#copy').addEventListener('click', async () => {
    const text = JSON.stringify(
      design.map(({ id, lane, kind, text, colour, ground, pattern, sticker, size }) => ({
        id,
        lane,
        kind,
        text,
        colour,
        ground,
        pattern,
        sticker,
        size,
      })),
      null,
      1,
    );
    try {
      await navigator.clipboard.writeText(text);
      say('Copied as text');
    } catch {
      say('Could not copy');
    }
  });
  $('#reset').addEventListener('click', () => {
    if (!confirm('Put back the design the racket comes with? What you changed here is lost.'))
      return;
    // The places are changed where they are: the rows hold on to them.
    SKIN.fresh().forEach((stock, i) => Object.assign(design[i], stock));
    SKIN.write(design);
    design.forEach(sync);
    render();
    say('Reset');
  });

  /* The racket itself, as its own page draws it, in place of the map. It is
     that page, shown here with nothing but the racket in it; this page tells
     it from where to look. The ways of looking are angles in degrees, turned
     about the racket's length and tipped about its width: the sides are a
     quarter turn either way, tilted is part of the way to a side, and the top
     is the tip tipped straight at you. */
  const ANGLES = {
      front: [0, 0],
      left: [90, 0],
      right: [-90, 0],
      top: [0, 90],
      'tilted-left': [38, 16],
      'tilted-right': [-38, 16],
    },
    look = { turn: 0, pitch: 0, part: 'whole' },
    live = $('#live-racket'),
    tell = () => live.contentWindow?.postMessage({ temperView: look }, location.origin),
    press = (group, chosen) => {
      for (const button of group.querySelectorAll('button'))
        button.setAttribute('aria-pressed', String(button === chosen));
    };
  live.addEventListener('load', tell);
  $('#mode').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const racket = button.dataset.mode === 'live';
    press($('#mode'), button);
    $('#map').hidden = racket;
    $('#live').hidden = !racket;
    $('#angles').hidden = $('#parts').hidden = !racket;
    $('#map-note').textContent = racket ? NOTE.live : NOTE.map;
    // It is only fetched once it is asked for.
    if (racket && !live.getAttribute('src')) live.src = './index.html?show';
    if (!racket) later();
  });
  $('#angles').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const [turn, pitch] = ANGLES[button.dataset.angle];
    look.turn = (turn * Math.PI) / 180;
    look.pitch = (pitch * Math.PI) / 180;
    press($('#angles'), button);
    tell();
  });
  $('#parts').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    look.part = button.dataset.part;
    press($('#parts'), button);
    tell();
  });
  // Dragging across it turns it by hand, from whichever way it was set.
  const turner = $('#turn');
  let held = null;
  turner.addEventListener('pointerdown', event => {
    held = [event.clientX, event.clientY];
    turner.setPointerCapture(event.pointerId);
  });
  turner.addEventListener('pointermove', event => {
    if (!held) return;
    look.turn += (event.clientX - held[0]) * 0.008;
    look.pitch = Math.max(
      -Math.PI / 2,
      Math.min(Math.PI / 2, look.pitch + (event.clientY - held[1]) * 0.008),
    );
    held = [event.clientX, event.clientY];
    press($('#angles'), null);
    tell();
  });
  for (const type of ['pointerup', 'pointercancel'])
    turner.addEventListener(type, () => (held = null));
  new ResizeObserver(later).observe($('#map'));
  render();
})();
