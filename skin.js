/* What the racket page and the design page both need: the outline of the
   frame, and the white finish's artwork. It is loaded before app.js. */
// Head geometry, in world units. The outline is not an ellipse. Measured off a
// modelled frame, a hoop is a superellipse, |x/a|^n + |y/b|^n = 1, with n near
// 2.2 and a little over three quarters as wide as it is long: fuller through the
// shoulders than an ellipse and straighter down the sides, which is what makes it
// stand upright in the view instead of reading as a circle. `band` is the beam's
// half-thickness in the plane of the head, which is how wide the frame reads
// face-on; `depth` is its half-thickness out of that plane. `edge` squares the
// cross-section off: a composite beam is a box with chamfered corners, not a
// round tube.
// `edge` is how square that box is: the higher, the tighter its corners. At 8
// they were eased enough to read as rounded; 22 leaves them crisp.
const HEAD = { a: 2.0, b: 2.58, n: 2.2, band: 0.085, depth: 0.125, edge: 22 };
// Below the head, measured off the same modelled frame and scaled to this hoop.
// A leg leaves the hoop where the outline starts turning in toward the bridge,
// at height `from`, then runs down and in to meet the other one at the shaft.
// `line` is the right-hand leg's centreline as [x, y] pairs, mirrored for the
// left, and the beam widens from the first `band` to the second on the way down,
// so that where the two legs meet they are together as wide as a shaft.
const THROAT = {
  from: -1.9,
  line: [
    [1.16, -2.33],
    [0.905, -2.72],
    [0.715, -3.1],
    [0.545, -3.48],
    [0.372, -3.86],
    [0.243, -4.25],
    [0.162, -4.63],
    [0.112, -5.0],
    [0.108, -5.4],
  ],
  band: [0.085, 0.115],
};
// How far round from the foot of the hoop a leg leaves it, as an angle.
// How the frame shader is told where it is on a leg: distance along it, from
// LEG_BASE at the hoop, in steps of LEG_RUN world units.
const LEG_BASE = 4,
  LEG_RUN = 2.3;
const THROAT_ROOT = Math.atan2(
  HEAD.a * (1 - (Math.abs(THROAT.from) / HEAD.b) ** HEAD.n) ** (1 / HEAD.n),
  -THROAT.from,
);
// Where a leg joins the hoop, for artwork that runs from one into the other
// without a break: how far round the hoop from its foot the join is, as a share
// of the whole way round, and how much of that share a leg covers for each unit
// of its own measure, so the artwork keeps its scale across the join.
const JOIN = (() => {
  const at = -Math.PI / 2 + THROAT_ROOT,
    hoop = t => {
      const c = Math.cos(t),
        s = Math.sin(t),
        r = (Math.abs(c / HEAD.a) ** HEAD.n + Math.abs(s / HEAD.b) ** HEAD.n) ** (-1 / HEAD.n);
      return [r * c, r * s];
    },
    p = hoop(at - 0.01),
    q = hoop(at + 0.01),
    perRadian = Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.02;
  return { share: THROAT_ROOT / (2 * Math.PI), rate: LEG_RUN / (2 * Math.PI * perRadian) };
})();
/** The right-hand leg's centreline, as app.js builds the leg: out of the hoop
 *  the way the hoop is heading there, then a Hermite curve through the measured
 *  points. Each step says where it is, which way the leg is heading, how far
 *  down the leg it is and how wide the beam is there. The left leg is the same
 *  with x the other way. */
const LEG_LINE = (() => {
  const t0 = Math.abs(THROAT.from) / HEAD.b,
    x0 = HEAD.a * (1 - t0 ** HEAD.n) ** (1 / HEAD.n),
    gx = (x0 / HEAD.a) ** (HEAD.n - 1) / HEAD.a,
    gy = -(t0 ** (HEAD.n - 1)) / HEAD.b,
    gl = Math.hypot(gx, gy),
    pts = [[x0, THROAT.from], ...THROAT.line],
    last = pts.length - 1,
    reach = Math.hypot(pts[1][0] - x0, pts[1][1] - THROAT.from),
    tan = pts.map((q, i) =>
      i === 0
        ? [(gy / gl) * reach, (-gx / gl) * reach]
        : i === last
          ? [q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]]
          : [(pts[i + 1][0] - pts[i - 1][0]) / 2, (pts[i + 1][1] - pts[i - 1][1]) / 2],
    ),
    steps = 8,
    line = [];
  let travelled = 0,
    before = pts[0];
  for (let i = 0; i < last; i++)
    for (let k = i ? 1 : 0; k <= steps; k++) {
      const s = k / steps,
        h = [
          2 * s ** 3 - 3 * s * s + 1,
          s ** 3 - 2 * s * s + s,
          -2 * s ** 3 + 3 * s * s,
          s ** 3 - s * s,
        ],
        d = [6 * s * s - 6 * s, 3 * s * s - 4 * s + 1, -6 * s * s + 6 * s, 3 * s * s - 2 * s],
        mix = (w, a) =>
          w[0] * pts[i][a] + w[1] * tan[i][a] + w[2] * pts[i + 1][a] + w[3] * tan[i + 1][a],
        c = [mix(h, 0), mix(h, 1)],
        dir = [mix(d, 0), mix(d, 1)],
        dl = Math.hypot(dir[0], dir[1]);
      travelled += Math.hypot(c[0] - before[0], c[1] - before[1]);
      before = c;
      const low = Math.min(1, Math.max(0, (c[1] + 2.3) / -2.5)),
        band = THROAT.band[0] + (THROAT.band[1] - THROAT.band[0]) * low * low * (3 - 2 * low);
      line.push({ x: c[0], y: c[1], dx: dir[0] / dl, dy: dir[1] / dl, d: travelled, band });
    }
  return line;
})();
/** The white finish's artwork, as one long strip that wraps the frame: its
 *  length runs round the hoop from the foot, and its height runs across the
 *  beam from the wall facing the strings (top), over the face, to the outside
 *  wall (bottom). It is drawn in a space where a unit is the same size both
 *  ways on the racket, whatever width the card can take. The two legs of the
 *  throat have a strip of their own, half as long, at the same scale: the left
 *  leg runs down it from its start, the right leg up it to its end.
 *
 *  What goes on it is a design: a list of numbered places, each of which is
 *  left empty or carries lettering, a sticker with words on it, or a pattern.
 *  The design page changes the list and keeps it in this browser; the racket
 *  reads it from there. */
const SKIN = (() => {
  const LONG = 8784,
    TALL = 256,
    // Across the beam: the inner wall, the face and the outer wall.
    FACE = [70, 186],
    // The hoop is bare for this far round from its foot, on either side: the
    // legs lie against it there, and the bridge between them is left to the
    // wordmark. Its artwork keeps a little way clear of that.
    BARE = (JOIN.share - 0.028) * LONG,
    CLEAR = Math.ceil(BARE) + 36,
    PAINT = '#f4f3ee',
    RED = '#d8232a',
    YELLOW = '#f7d117',
    BLACK = '#15161a',
    GREEN = '#1d7a46',
    BLUE = '#2f7fd6',
    VIOLET = '#7b3fd0',
    WHITE = '#ffffff',
    STORE = 'temper.skin.1';
  // The legs' strip. `per` is how much of it a leg covers for each unit of its
  // own length, `length` how much one leg covers in all. The top of a leg lies
  // against the hoop and is left bare (`clear`), and its foot is in the grip.
  const PER = (JOIN.rate / LEG_RUN) * LONG,
    LEG = {
      long: LONG / 2,
      per: PER,
      length: LEG_LINE[LEG_LINE.length - 1].d * PER,
      bare: 0.028 * LONG,
      clear: 0.028 * LONG + 60,
      foot: 190,
    };
  // The runs a place can be on: which strip each is on and where across it.
  // On the face of the hoop and of each leg one thing follows another between
  // the two ends of `flow`; on a wall every place has a stretch of its own.
  const LANES = {
    face: { name: 'Face', strip: 'hoop', flow: [CLEAR, LONG - CLEAR], y0: FACE[0], y1: FACE[1] },
    outer: { name: 'Outside wall', strip: 'hoop', y0: 196, y1: TALL },
    inner: { name: 'Inside wall', strip: 'hoop', y0: 6, y1: 60 },
    left: {
      name: 'Left leg',
      strip: 'legs',
      flow: [LEG.clear, LEG.length - LEG.foot],
      y0: FACE[0],
      y1: FACE[1],
    },
    right: {
      name: 'Right leg',
      strip: 'legs',
      flow: [LEG.long - LEG.length + LEG.foot, LEG.long - LEG.clear],
      y0: FACE[0],
      y1: FACE[1],
    },
  };
  const KINDS = { none: 'None', text: 'Text', sticker: 'Sticker', pattern: 'Pattern' };
  // A pattern either runs for a length or is one sign of a size. Those in two
  // colours say what the second one is; `colour` is always the first.
  const PATTERNS = {
    waves: { name: 'Wavy tape', run: true, inks: ['Stripes', 'Tape'] },
    stripes: { name: 'Striped tape', run: true, inks: ['Stripes', 'Tape'] },
    zigzag: { name: 'Zigzag', run: true },
    wave: { name: 'Wave', run: true },
    teeth: { name: 'Teeth', run: true },
    dot: { name: 'Dot' },
    smiley: { name: 'Smiley', inks: ['Face', 'Disc'] },
    sight: { name: 'Sight' },
  };
  const RUN = [120, 2400],
    SIGN = [40, 116];
  // Every place holds every setting, so that changing what it is and back
  // again loses nothing.
  const BLANK = {
      kind: 'none',
      text: '',
      colour: BLACK,
      ground: YELLOW,
      pattern: 'waves',
      size: 480,
    },
    lettering = (text, colour) => ({ kind: 'text', text, colour }),
    sticker = (text, ground, colour = WHITE) => ({ kind: 'sticker', text, colour, ground }),
    pattern = (name, size, colour = BLACK, ground = YELLOW) => ({
      kind: 'pattern',
      pattern: name,
      size,
      colour,
      ground,
    });
  // The design the racket comes with. On the face one thing follows another
  // round the hoop from the foot, anticlockwise as it is looked at, and the
  // room left over is shared out between them. On the walls each place has a
  // stretch of its own. Each leg has places of its own as well, so nothing on
  // the hoop is said again on a leg: down the left one from the hoop, and up
  // the right one from the grip.
  const STOCK = [
    ['face', lettering('TEMPER STRING WORKS · EVERY HIT IS THE NEXT NOTE', RED)],
    ['face', sticker('CAUTION', BLACK)],
    ['face', pattern('sight', 112, RED)],
    ['face', pattern('waves', 420)],
    ['face', pattern('smiley', 96)],
    ['face', sticker('TENSION', RED)],
    ['face', pattern('zigzag', 480, BLUE)],
    ['face', sticker('NO WRONG NOTES', BLACK)],
    ['face', pattern('dot', 68, YELLOW)],
    ['face', sticker('TOPSPIN', BLUE)],
    ['face', pattern('waves', 400)],
    ['face', lettering('HANDLE WITH SPIN', RED)],
    ['outer', pattern('waves', 480), [CLEAR, 1700]],
    ['outer', pattern('waves', 480), [2600, 3800]],
    ['outer', pattern('wave', 480, VIOLET), [4300, 5600]],
    ['outer', pattern('waves', 480), [6900, LONG - CLEAR]],
    ['inner', {}, [CLEAR, 1700]],
    ['inner', sticker('KEEP THE BALL IN PLAY · KEEP THE BALL IN PLAY', BLACK), [2000, 3500]],
    ['inner', pattern('teeth', 480, GREEN), [4150, 5000]],
    ['inner', pattern('teeth', 480, RED), [6300, 7100]],
    ['inner', {}, [7400, LONG - CLEAR]],
    ['left', lettering('VOCAL CORDS', RED)],
    ['left', {}],
    ['right', pattern('waves', 360)],
    ['right', sticker('1.25 MM', BLACK)],
  ].map(([lane, set, span], i) => ({ id: i + 1, lane, span, ...BLANK, ...set }));
  const FIELDS = Object.keys(BLANK),
    fresh = () => STOCK.map(place => ({ ...place }));
  /** A value from the store, made safe to use, or the one to fall back on. */
  const fit = (key, value, fallback) => {
    if (key === 'kind') return value in KINDS ? value : fallback;
    if (key === 'pattern') return value in PATTERNS ? value : fallback;
    if (key === 'text') return typeof value === 'string' ? value.slice(0, 80) : fallback;
    if (key === 'size')
      return Number.isFinite(value) ? Math.min(RUN[1], Math.max(SIGN[0], value)) : fallback;
    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  };
  /** The design in use: the one the racket comes with, with whatever has been
   *  changed on the design page laid over it. */
  function read() {
    const design = fresh();
    try {
      const kept = JSON.parse(localStorage.getItem(STORE) || '{}');
      for (const place of design)
        for (const key of FIELDS)
          if (kept?.[place.id] && key in kept[place.id])
            place[key] = fit(key, kept[place.id][key], place[key]);
    } catch {
      // Nothing kept, or nothing that can be read: the racket's own design.
    }
    return design;
  }
  /** Keep a design. Only what differs from the racket's own is kept, so a
   *  place that was never touched follows that design if it changes. */
  function write(design) {
    const kept = {};
    for (const place of design) {
      const stock = STOCK[place.id - 1],
        moved = FIELDS.filter(key => place[key] !== stock[key]);
      if (moved.length) kept[place.id] = Object.fromEntries(moved.map(key => [key, place[key]]));
    }
    try {
      if (Object.keys(kept).length) localStorage.setItem(STORE, JSON.stringify(kept));
      else localStorage.removeItem(STORE);
    } catch {
      // The page works the same without it.
    }
  }
  const type = size => `900 ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`,
    ruler = document.createElement('canvas').getContext('2d'),
    widthOf = (text, size) => {
      ruler.font = type(size);
      return ruler.measureText(text).width;
    },
    sizeOf = place => {
      const [least, most] = PATTERNS[place.pattern].run ? RUN : SIGN;
      return Math.min(most, Math.max(least, place.size));
    },
    // Words that are not there leave a place as empty as none does.
    shown = place =>
      place.kind === 'pattern' || (place.kind !== 'none' && place.text.trim() !== ''),
    lengthOf = (place, wall) =>
      place.kind === 'text'
        ? widthOf(place.text, wall ? 38 : 78)
        : place.kind === 'sticker'
          ? widthOf(place.text, wall ? 38 : 54) + (wall ? 80 : 70)
          : sizeOf(place);
  /** Where each place of a design falls on its strip, in the order of the
   *  design, and by how much each face is over-full, as a share of its room.
   *  On a face what room is left over is shared out as the gaps, so nothing
   *  runs into its neighbour whatever the fonts on this machine measure. An
   *  empty place has no length; it is put in the gap it leaves, so that it can
   *  still be pointed at. */
  function layout(design) {
    const over = {},
      boxes = design.map(place => {
        const { y0, y1 } = LANES[place.lane];
        return { place, show: shown(place), x0: 0, x1: 0, y0, y1 };
      });
    for (const [name, lane] of Object.entries(LANES)) {
      const mine = boxes.filter(box => box.place.lane === name);
      if (!lane.flow) {
        for (const box of mine) {
          const [x0, end] = box.place.span;
          box.x0 = x0;
          box.x1 = box.show && box.place.kind !== 'pattern' ? x0 + lengthOf(box.place, true) : end;
        }
        continue;
      }
      const [from, to] = lane.flow,
        on = mine.filter(box => box.show),
        used = on.reduce((sum, box) => sum + lengthOf(box.place), 0),
        gap = on.length > 1 ? Math.max(40, (to - from - used) / (on.length - 1)) : 0;
      over[name] = Math.max(0, used + 40 * Math.max(0, on.length - 1) - (to - from)) / (to - from);
      let x = from;
      for (const box of on) {
        box.x0 = x;
        box.x1 = x + lengthOf(box.place);
        x = box.x1 + gap;
      }
      for (let i = 0; i < mine.length; i++) {
        if (mine[i].show) continue;
        let j = i;
        while (j < mine.length && !mine[j].show) j++;
        const start = i ? mine[i - 1].x1 : from,
          end = j < mine.length ? mine[j].x0 : Math.max(start, to);
        for (let k = i; k < j; k++)
          mine[k].x0 = mine[k].x1 = start + ((end - start) * (k - i + 1)) / (j - i + 1);
        i = j;
      }
    }
    return { boxes, over };
  }
  /** Draw one strip of a design, `width` across, for the frame shader to wrap:
   *  the hoop's, or the one the two legs share. */
  function draw(width, design, strip = 'hoop') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = TALL;
    const c = canvas.getContext('2d');
    c.fillStyle = PAINT;
    c.fillRect(0, 0, width, TALL);
    c.scale(width / (strip === 'hoop' ? LONG : LEG.long), 1);
    // Hazard tape: stripes of one colour leaning across another.
    const stripes = (x0, x1, y0, y1, colour, ground) => {
      c.save();
      c.beginPath();
      c.rect(x0, y0, x1 - x0, y1 - y0);
      c.clip();
      c.fillStyle = ground;
      c.fillRect(x0, y0, x1 - x0, y1 - y0);
      c.fillStyle = colour;
      const pitch = 96,
        lean = y1 - y0;
      for (let x = x0 - lean; x < x1 + lean; x += pitch) {
        c.beginPath();
        c.moveTo(x, y1);
        c.lineTo(x + pitch / 2, y1);
        c.lineTo(x + pitch / 2 + lean, y0);
        c.lineTo(x + lean, y0);
        c.fill();
      }
      c.restore();
    };
    // The same tape with its stripes set flowing: they lean across it as on
    // the real thing, but each one snakes as it goes. Every stripe is the one
    // curve moved over a step, so they never touch. It is drawn turned, along
    // the stripes, from the middle of the tape, and the tape's edges cut it to
    // shape.
    const waves = (x0, x1, y0, y1, colour, ground) => {
      c.save();
      c.beginPath();
      c.rect(x0, y0, x1 - x0, y1 - y0);
      c.clip();
      c.fillStyle = ground;
      c.fillRect(x0, y0, x1 - x0, y1 - y0);
      c.fillStyle = colour;
      c.translate((x0 + x1) / 2, (y0 + y1) / 2);
      c.rotate((-35 * Math.PI) / 180);
      const reach = Math.hypot(x1 - x0, y1 - y0) / 2 + 8,
        pitch = 18 + (y1 - y0) * 0.2,
        band = pitch * 0.56,
        swing = pitch * 0.42,
        length = pitch * 4,
        at = u => Math.sin((u / length) * Math.PI * 2) * swing;
      for (let v = -Math.ceil(reach / pitch) * pitch; v < reach; v += pitch) {
        c.beginPath();
        for (let u = -reach; u <= reach; u += 4) c.lineTo(u, v + at(u));
        for (let u = reach; u >= -reach; u -= 4) c.lineTo(u, v + band + at(u));
        c.fill();
      }
      c.restore();
    };
    const words = (x, text, colour, size, y) => {
      c.font = type(size);
      c.fillStyle = colour;
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      c.fillText(text, x, y + size * 0.06);
    };
    const teeth = (x0, x1, y0, y1, colour) => {
      const base = (y1 - y0) * 1.875,
        pitch = (base * 13) / 9;
      c.fillStyle = colour;
      for (let x = x0; x + base <= x1; x += pitch) {
        c.beginPath();
        c.moveTo(x, y1);
        c.lineTo(x + base, y1);
        c.lineTo(x + base / 2, y0);
        c.fill();
      }
    };
    const line = (x0, x1, y, swing, step, colour, thick, smooth) => {
      c.strokeStyle = colour;
      c.lineWidth = thick;
      c.lineJoin = smooth ? 'round' : 'miter';
      c.lineCap = 'round';
      c.beginPath();
      for (let x = x0, k = 0; x <= x1; x += smooth ? 8 : step, k++) {
        const dy = smooth ? Math.sin(((x - x0) / step) * Math.PI) * swing : k % 2 ? swing : -swing;
        k ? c.lineTo(x, y + dy) : c.moveTo(x, y + dy);
      }
      c.stroke();
    };
    // The signs are drawn for a size of their own and scaled to the one asked.
    const dot = (x, y, r, colour) => {
      c.fillStyle = colour;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    };
    // Two eyes and a smile.
    const smiley = (x, y, r, colour, ground) => {
      const k = r / 48;
      dot(x, y, r, ground);
      c.fillStyle = c.strokeStyle = colour;
      c.beginPath();
      c.arc(x - 17 * k, y - 13 * k, 6 * k, 0, Math.PI * 2);
      c.arc(x + 17 * k, y - 13 * k, 6 * k, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 6 * k;
      c.lineCap = 'butt';
      c.beginPath();
      c.arc(x, y + 2 * k, 26 * k, 0.2 * Math.PI, 0.8 * Math.PI);
      c.stroke();
    };
    // A sight: a ring, and a cross with a gap at the middle.
    const sight = (x, y, r, colour) => {
      const k = r / 56;
      c.strokeStyle = colour;
      c.lineWidth = 13 * k;
      c.lineCap = 'butt';
      c.beginPath();
      c.arc(x, y, 38 * k, 0, Math.PI * 2);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        c.moveTo(x + dx * 14 * k, y + dy * 14 * k);
        c.lineTo(x + dx * 56 * k, y + dy * 56 * k);
      }
      c.stroke();
    };
    const signs = { dot, smiley, sight };
    for (const { place, show, x0, x1, y0, y1 } of layout(design).boxes) {
      if (!show || LANES[place.lane].strip !== strip) continue;
      const wall = !LANES[place.lane].flow,
        mid = (y0 + y1) / 2,
        { kind, text, colour, ground } = place;
      if (kind === 'text') words(x0, text, colour, wall ? 38 : 78, mid);
      else if (kind === 'sticker') {
        c.fillStyle = ground;
        if (wall) c.fillRect(x0, y0, x1 - x0, y1 - y0);
        else {
          c.beginPath();
          c.roundRect(x0, y0 + 8, x1 - x0, y1 - y0 - 16, 14);
          c.fill();
        }
        words(x0 + (wall ? 40 : 35), text, colour, wall ? 38 : 54, mid);
      } else if (place.pattern === 'waves' || place.pattern === 'stripes')
        (place.pattern === 'waves' ? waves : stripes)(
          x0,
          x1,
          wall ? y0 : y0 + 14,
          wall ? y1 : y1 - 14,
          colour,
          ground,
        );
      else if (place.pattern === 'zigzag')
        wall
          ? line(x0, x1, mid, 16, 40, colour, 10, false)
          : line(x0, x1, mid, 30, 64, colour, 16, false);
      else if (place.pattern === 'wave')
        wall
          ? line(x0, x1, mid, 20, 110, colour, 14, true)
          : line(x0, x1, mid, 30, 160, colour, 16, true);
      else if (place.pattern === 'teeth')
        teeth(x0, x1, wall ? y0 + 4 : y0 + 18, wall ? y1 - 2 : y1 - 18, colour);
      else if (wall) {
        // On a wall a sign is too small to stand alone: it is repeated.
        const r = (y1 - y0 - 10) / 2;
        for (let x = x0 + r; x + r <= x1; x += r * 4.8)
          signs[place.pattern](x, mid, r, colour, ground);
      } else signs[place.pattern]((x0 + x1) / 2, mid, (x1 - x0) / 2, colour, ground);
    }
    return canvas;
  }
  return {
    LONG,
    TALL,
    FACE,
    PAINT,
    STORE,
    BARE,
    LEG,
    LANES,
    KINDS,
    PATTERNS,
    RUN,
    SIGN,
    INKS: [RED, YELLOW, BLACK, GREEN, BLUE, VIOLET, WHITE, PAINT],
    fresh,
    read,
    write,
    layout,
    draw,
  };
})();
