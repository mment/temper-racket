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
/** Where on the hoop's centreline an angle falls, in the racket's own units. */
const hoopPoint = t => {
  const c = Math.cos(t),
    s = Math.sin(t),
    r = (Math.abs(c / HEAD.a) ** HEAD.n + Math.abs(s / HEAD.b) ** HEAD.n) ** (-1 / HEAD.n);
  return [r * c, r * s];
};
/** Round the hoop by distance. The frame shader knows where it is on the hoop
 *  by angle, as a share of a full turn from the foot, and the hoop is not a
 *  circle: equal angles are longer steps at the tip and the foot than at the
 *  sides. Artwork laid by angle would be stretched there. `to` turns a share
 *  by angle into the share of the way round by distance, and `from` turns it
 *  back. The difference between the two repeats every half turn and is the
 *  same either way from the foot, so it is a short series of sines, `terms`,
 *  which the shader works out the same way. `round` is the whole way round. */
const ARC = (() => {
  const steps = 4096,
    way = [0];
  let before = hoopPoint(-Math.PI / 2);
  for (let i = 1; i <= steps; i++) {
    const p = hoopPoint((i / steps) * 2 * Math.PI - Math.PI / 2);
    way.push(way[i - 1] + Math.hypot(p[0] - before[0], p[1] - before[1]));
    before = p;
  }
  const round = way[steps],
    terms = [1, 2, 3, 4, 5].map(k => {
      let sum = 0;
      for (let i = 0; i < steps; i++)
        sum += (way[i] / round - i / steps) * Math.sin((4 * Math.PI * k * i) / steps);
      return (2 * sum) / steps;
    }),
    to = u => terms.reduce((sum, a, k) => sum + a * Math.sin(4 * Math.PI * (k + 1) * u), u),
    slope = u =>
      terms.reduce(
        (sum, a, k) => sum + a * 4 * Math.PI * (k + 1) * Math.cos(4 * Math.PI * (k + 1) * u),
        1,
      ),
    from = v => {
      let u = v;
      for (let i = 0; i < 8; i++) u -= (to(u) - v) / slope(u);
      return u;
    };
  return { round, terms, to, from };
})();
// Where a leg joins the hoop: how far round the hoop from its foot the join is,
// as a share of a full turn, and how much of the whole way round the hoop a leg
// is as long as for each unit of its own measure, so that artwork is the same
// size on a leg as on the hoop.
const JOIN = { share: THROAT_ROOT / (2 * Math.PI), rate: LEG_RUN / ARC.round };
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
 *  wall (bottom). A unit of it is the same size on the racket along the frame
 *  as across its face, everywhere on it, so that a circle drawn on it is a
 *  circle on the racket: it is laid round the hoop by distance, and it is as
 *  long as the hoop is, measured in face-widths. The walls are deeper than the
 *  face is wide and have fewer rows, so what is on a wall is drawn squeezed
 *  to come out right. The two legs of the throat have a strip of their own,
 *  at the same scale: the left leg runs down it from its start, the right leg
 *  up it to its end.
 *
 *  What goes on it is a design: a list of numbered places, each of which is
 *  left empty or carries lettering, a sticker with words on it, or a pattern.
 *  The design page changes the list and keeps it in this browser; the racket
 *  reads it from there. */
const SKIN = (() => {
  const TALL = 256,
    // The face of the beam takes the middle half of the rows, and each wall a
    // quarter. The strip is as long as makes a row as tall as a unit is long.
    LONG = Math.round((ARC.round * TALL) / 2 / (2 * HEAD.band)),
    // A wall has half the rows of the face for more than half its width: its
    // rows are this much of a unit tall.
    WALL = HEAD.band / HEAD.depth,
    // Across the beam: the inner wall, the face and the outer wall.
    FACE = [70, 186],
    // What is on a wall keeps this far clear of the foot of the hoop, either
    // side of it, where the legs join.
    CLEAR = Math.round(LONG * 0.034),
    // A spot on the hoop, by how far round it is from the foot.
    round = share => Math.round(LONG * share),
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
    LENGTH = LEG_LINE[LEG_LINE.length - 1].d * PER,
    LEG = {
      // Long enough for the two of them, end to end.
      long: Math.ceil(2 * LENGTH + 240),
      per: PER,
      length: LENGTH,
      bare: 0.028 * LONG,
      clear: 0.028 * LONG + 76,
      foot: 240,
    };
  // The runs a place can be on: which strip each is on and where across it.
  // On the face of the hoop and of each leg one thing follows another between
  // the two ends of `flow`; on a wall every place has a stretch of its own.
  const LANES = {
    // The face of the hoop goes all the way round and meets itself at the foot.
    face: {
      name: 'Face',
      strip: 'hoop',
      flow: [0, LONG],
      loop: true,
      y0: FACE[0],
      y1: FACE[1],
    },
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
  // A pattern runs for a length. A sticker is one thing: words on a label, or a
  // picture of a size. Those in two colours say what each colour is for;
  // `colour` is always the first of them and `ground` the second.
  const PATTERNS = {
    waves: { name: 'Wavy tape', inks: ['Stripes', 'Tape'] },
    stripes: { name: 'Striped tape', inks: ['Stripes', 'Tape'] },
    checkers: { name: 'Checkers', inks: ['Squares', 'Ground'] },
    zigzag: { name: 'Zigzag' },
    wave: { name: 'Wave' },
    teeth: { name: 'Teeth' },
    chevrons: { name: 'Chevrons' },
    diamonds: { name: 'Diamonds' },
    dots: { name: 'Dots' },
    dashes: { name: 'Dashes' },
    crosses: { name: 'Crosses' },
    bars: { name: 'Bars' },
    strings: { name: 'Strings' },
  };
  const STICKERS = {
    label: { name: 'Label', words: true },
    pill: { name: 'Pill', words: true },
    smiley: { name: 'Smiley', inks: ['Face', 'Disc'] },
    ball: { name: 'Ball', inks: ['Seam', 'Ball'] },
    star: { name: 'Star' },
    heart: { name: 'Heart' },
    bolt: { name: 'Bolt' },
    arrow: { name: 'Arrow' },
    sight: { name: 'Sight' },
    dot: { name: 'Dot' },
    warning: { name: 'Warning', inks: ['Mark', 'Sign'] },
    eye: { name: 'Eye', inks: ['Line', 'White'] },
    flower: { name: 'Flower', inks: ['Centre', 'Petals'] },
  };
  // How long a pattern can be, and how big a picture.
  const RUN = [120, 2400],
    SIGN = [40, 116],
    // How much smaller or bigger than it comes a pattern can be made.
    SCALE = [0.4, 1.3];
  // Every place holds every setting, so that changing what it is and back
  // again loses nothing.
  const BLANK = {
      kind: 'none',
      text: '',
      colour: BLACK,
      ground: YELLOW,
      pattern: 'waves',
      sticker: 'label',
      size: 480,
      // A sticker can be turned, a quarter turn at a time.
      turn: 0,
      // A pattern can be made smaller or bigger than it comes.
      scale: 1,
    },
    lettering = (text, colour) => ({ kind: 'text', text, colour }),
    sticker = (text, ground, colour = WHITE) => ({ kind: 'sticker', text, colour, ground }),
    picture = (name, size, colour = BLACK, ground = YELLOW) => ({
      kind: 'sticker',
      sticker: name,
      size,
      colour,
      ground,
    }),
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
    ['face', picture('sight', 112, RED)],
    ['face', pattern('waves', 420)],
    ['face', picture('smiley', 96)],
    ['face', sticker('TENSION', RED)],
    ['face', pattern('zigzag', 480, BLUE)],
    ['face', sticker('NO WRONG NOTES', BLACK)],
    ['face', picture('dot', 68, YELLOW)],
    ['face', sticker('TOPSPIN', BLUE)],
    ['face', pattern('waves', 400)],
    ['face', lettering('HANDLE WITH SPIN', RED)],
    ['outer', pattern('waves', 480), [CLEAR, round(0.194)]],
    ['outer', pattern('waves', 480), [round(0.296), round(0.433)]],
    ['outer', pattern('wave', 480, VIOLET), [round(0.502), round(0.638)]],
    ['outer', pattern('waves', 480), [round(0.786), LONG - CLEAR]],
    ['inner', {}, [CLEAR, round(0.194)]],
    [
      'inner',
      sticker('KEEP THE BALL IN PLAY · KEEP THE BALL IN PLAY', BLACK),
      [round(0.228), round(0.4)],
    ],
    ['inner', pattern('teeth', 480, GREEN), [round(0.472), round(0.569)]],
    ['inner', pattern('teeth', 480, RED), [round(0.73), round(0.808)]],
    ['inner', {}, [round(0.842), LONG - CLEAR]],
    ['left', lettering('VOCAL CORDS', RED)],
    ['left', {}],
    ['right', pattern('waves', 360)],
    ['right', sticker('1.25 MM', BLACK)],
    // On a wall a pattern is as long as its stretch unless it is made shorter:
    // it comes at the most a pattern can be, which is longer than any of them.
  ].map(([lane, set, span], i) => ({
    id: i + 1,
    lane,
    span,
    ...BLANK,
    ...set,
    ...(span ? { size: RUN[1] } : {}),
  }));
  const FIELDS = Object.keys(BLANK),
    fresh = () => STOCK.map(place => ({ ...place }));
  /** A value from the store, made safe to use, or the one to fall back on. */
  const fit = (key, value, fallback) => {
    if (key === 'kind') return value in KINDS ? value : fallback;
    if (key === 'pattern') return value in PATTERNS ? value : fallback;
    if (key === 'sticker') return value in STICKERS ? value : fallback;
    if (key === 'text') return typeof value === 'string' ? value.slice(0, 80) : fallback;
    if (key === 'own') return value === true;
    if (key === 'scale')
      return Number.isFinite(value) ? Math.min(SCALE[1], Math.max(SCALE[0], value)) : fallback;
    if (key === 'turn') return [0, 90, 180, 270].includes(value) ? value : fallback;
    if (key === 'size')
      return Number.isFinite(value) ? Math.min(RUN[1], Math.max(SIGN[0], value)) : fallback;
    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  };
  /** Lay what has been kept for one side over that side's places. On the back
   *  only a place that was given a face of its own has anything kept. */
  const lay = (places, kept, back) => {
      for (const place of places) {
        const mine = kept?.[place.id];
        if (!mine || (back && mine.own !== true)) continue;
        if (back) place.own = true;
        for (const key of FIELDS) if (key in mine) place[key] = fit(key, mine[key], place[key]);
        // The pictures used to be patterns. One kept from then is a sticker.
        if (mine.pattern in STICKERS && !(mine.pattern in PATTERNS) && !('sticker' in mine)) {
          place.kind = 'sticker';
          place.sticker = mine.pattern;
        }
      }
    },
    /** What of one side differs from the racket's own design. */
    moved = (places, back) => {
      const kept = {};
      for (const place of places) {
        if (back && !place.own) continue;
        const stock = STOCK[place.id - 1],
          keys = FIELDS.filter(key => place[key] !== stock[key]);
        if (keys.length || back)
          kept[place.id] = {
            ...(back ? { own: true } : {}),
            ...Object.fromEntries(keys.map(key => [key, place[key]])),
          };
      }
      return kept;
    };
  /** The design in use: the one the racket comes with, with whatever has been
   *  changed on the design page laid over it. Every place has two faces, one
   *  on the front of the racket and one on the back. The back has the same
   *  thing on it as the front, unless the place is given a back of its own
   *  (`own`), which then has its own settings. */
  function read() {
    const book = { front: fresh(), back: fresh().map(place => ({ ...place, own: false })) };
    try {
      const kept = JSON.parse(localStorage.getItem(STORE) || '{}') || {};
      lay(book.front, kept, false);
      lay(book.back, kept.back, true);
    } catch {
      // Nothing kept, or nothing that can be read: the racket's own design.
    }
    return book;
  }
  /** Keep a design. Only what differs from the racket's own is kept, so a
   *  place that was never touched follows that design if it changes. */
  function write(book) {
    const kept = moved(book.front, false),
      back = moved(book.back, true);
    if (Object.keys(back).length) kept.back = back;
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
    // A sticker with words on it, and not a picture.
    worded = place => place.kind === 'sticker' && STICKERS[place.sticker].words,
    sizeOf = place => {
      const [least, most] = place.kind === 'pattern' ? RUN : SIGN;
      return Math.min(most, Math.max(least, place.size));
    },
    // Words that are not there leave a place as empty as none does.
    shown = place =>
      place.kind === 'pattern' ||
      (place.kind === 'sticker' && !worded(place)) ||
      (place.kind !== 'none' && place.text.trim() !== ''),
    // The room a label keeps round its words, both ends together.
    padOf = (place, wall) => (wall ? 96 : place.sticker === 'pill' ? 96 : 70),
    // How tall a run is in units: a wall's rows are less than a unit each.
    tallOf = lane => (lane.y1 - lane.y0) / (lane.flow ? 1 : WALL),
    // A label as it is made, for a run `tall` across: how long and how thick
    // it is, and how much of the run's length it takes up. Turned on its side
    // it has to fit across the run, so it is made smaller (`k`) until it does.
    labelOf = (place, wall, tall) => {
      const long = widthOf(place.text, 54) + padOf(place, wall),
        thick = wall ? tall : tall - 16,
        side = place.turn % 180 !== 0,
        k = side ? Math.min(1, thick / long) : 1;
      return { long, thick, k, along: side ? thick * k : long };
    },
    lengthOf = (place, wall) =>
      place.kind === 'text'
        ? widthOf(place.text, wall ? 54 : 78)
        : worded(place)
          ? labelOf(place, wall, tallOf(LANES[place.lane])).along
          : sizeOf(place);
  /** Where each place of a design falls on one side's strip, in the order of
   *  the design, and by how much each face of the frame is over-full, as a
   *  share of its room.
   *
   *  A place is a spot on the frame, with a face to each side of the racket.
   *  It takes the room of the longer of the two, and each is set in the middle
   *  of that. On a face of the frame what room is left over is shared out as
   *  the gaps, so nothing runs into its neighbour whatever the fonts on this
   *  machine measure. An empty place has no length; it is put in the gap it
   *  leaves, so that it can still be pointed at.
   *
   *  The back's strip runs the other way from the front's, so that it reads
   *  from behind: a place is as far from its end as it is from the front's
   *  start. A place with no back of its own has the same thing there as on
   *  the front, the right way round. `lane` is the run as it is seen from
   *  that side: from behind the legs have changed hands. */
  function layout(book, side = 'front') {
    const over = {},
      boxes = [];
    for (const [name, lane] of Object.entries(LANES)) {
      const long = lane.strip === 'hoop' ? LONG : LEG.long,
        wall = !lane.flow,
        seen =
          side === 'back' && lane.strip === 'legs' ? (name === 'left' ? 'right' : 'left') : name,
        mine = book.front
          .filter(place => place.lane === name)
          .map(front => {
            // What is on the back: its own, or the same thing as on the front.
            const back = book.back[front.id - 1].own ? book.back[front.id - 1] : front,
              lf = shown(front) ? lengthOf(front, wall) : 0,
              lb = shown(back) ? lengthOf(back, wall) : 0;
            return { front, back, lf, lb, room: Math.max(lf, lb), s0: 0, s1: 0 };
          });
      if (wall) for (const spot of mine) [spot.s0, spot.s1] = spot.front.span;
      else {
        const [from, to] = lane.flow,
          on = mine.filter(spot => spot.room > 0),
          used = on.reduce((sum, spot) => sum + spot.room, 0),
          // Round a loop there is a gap after the last thing as well, before
          // the first comes round again, and the join falls in the middle of it.
          gaps = lane.loop ? on.length : on.length - 1,
          gap = gaps > 0 ? Math.max(40, (to - from - used) / gaps) : 0;
        over[name] = Math.max(0, used + 40 * Math.max(0, gaps) - (to - from)) / (to - from);
        let x = lane.loop ? from + gap / 2 : from;
        for (const spot of on) {
          spot.s0 = x;
          spot.s1 = x + spot.room;
          x = spot.s1 + gap;
        }
        for (let i = 0; i < mine.length; i++) {
          if (mine[i].room > 0) continue;
          let j = i;
          while (j < mine.length && mine[j].room <= 0) j++;
          const start = i ? mine[i - 1].s1 : from,
            end = j < mine.length ? mine[j].s0 : Math.max(start, to);
          for (let k = i; k < j; k++)
            mine[k].s0 = mine[k].s1 = start + ((end - start) * (k - i + 1)) / (j - i + 1);
          i = j;
        }
      }
      for (const { front, back, lf, lb, s0, s1 } of mine) {
        const { y0, y1 } = lane,
          // On a wall a thing starts where the stretch does. Nothing has the
          // whole of it, and a pattern as much of it as it is long. The back's
          // strip runs the other way, so there a pattern ends where the
          // stretch does: the two halves of the wall carry it side by side.
          onWall = (place, length, from, to) =>
            !length
              ? { x0: from, x1: to }
              : place.kind !== 'pattern'
                ? { x0: from, x1: from + length }
                : side === 'front'
                  ? { x0: from, x1: Math.min(to, from + length) }
                  : { x0: Math.max(from, to - length), x1: to },
          // On a face it is set in the middle of its room.
          set = (place, length, from, to) =>
            wall
              ? onWall(place, length, from, to)
              : { x0: (from + to - length) / 2, x1: (from + to + length) / 2 },
          from = side === 'front' ? s0 : long - s1,
          place = side === 'front' ? front : back;
        boxes.push({
          place,
          lane: side === 'front' ? name : seen,
          show: shown(place),
          ...set(place, side === 'front' ? lf : lb, from, from + s1 - s0),
          y0,
          y1,
        });
      }
    }
    boxes.sort((a, b) => a.place.id - b.place.id);
    return { boxes, over };
  }
  /** Where a spot of a run is on the racket itself, `x` along its strip: the
   *  point, in the racket's own units, and which way the surface faces there.
   *  A face is given on the front of the racket; the back carries the same. */
  function spot(lane, x) {
    if (LANES[lane].strip === 'hoop') {
      const t = ARC.from(x / LONG) * Math.PI * 2 - Math.PI / 2,
        p = hoopPoint(t),
        q = hoopPoint(t + 0.002),
        l = Math.hypot(q[0] - p[0], q[1] - p[1]),
        out = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l];
      if (lane === 'face') return { at: [p[0], p[1], HEAD.depth], faces: [0, 0, 1] };
      const side = lane === 'outer' ? 1 : -1;
      return {
        at: [p[0] + out[0] * HEAD.band * side, p[1] + out[1] * HEAD.band * side, 0],
        faces: [out[0] * side, out[1] * side, 0],
      };
    }
    const d = (lane === 'right' ? LEG.long - x : x) / PER;
    let i = 0;
    while (i < LEG_LINE.length - 2 && LEG_LINE[i + 1].d < d) i++;
    const a = LEG_LINE[i],
      b = LEG_LINE[i + 1],
      k = Math.min(1, Math.max(0, (d - a.d) / (b.d - a.d || 1))),
      px = a.x + (b.x - a.x) * k;
    return {
      at: [lane === 'right' ? px : -px, a.y + (b.y - a.y) * k, HEAD.depth],
      faces: [0, 0, 1],
    };
  }
  /** The stickers that are stuck on the racket itself, over the design and no
   *  part of it: the design page does not list them. Each is drawn about a
   *  middle, to fit a circle of radius r, in two colours. */
  const stuckOn = c => {
    const dot = (x, y, r, colour) => {
      c.fillStyle = colour;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    };
    // The two stickers with a drawing on them are set out in hundredths of r
    // about the middle, and a word on one is made as wide as it is given.
    const sheet = (x, y, r, art) => {
      c.save();
      c.translate(x, y);
      c.scale(r / 100, r / 100);
      c.lineCap = c.lineJoin = 'round';
      art();
      c.restore();
    };
    const word = (text, wide, y, colour, tall = 1, edge) => {
      c.save();
      c.font = type(50);
      const k = wide / c.measureText(text).width;
      c.translate(0, y);
      c.scale(k, k * tall);
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      if (edge) {
        c.strokeStyle = edge;
        c.lineWidth = 10 / k;
        c.strokeText(text, 0, 0);
      }
      c.fillStyle = colour;
      c.fillText(text, 0, 0);
      c.restore();
    };
    const oval = (x, y, rx, ry, turn = 0) => {
      c.beginPath();
      c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    };
    // A waiter's hand holds up a tray. On it, a tennis ball with a face looks
    // out from under the lid, behind a word, with a glass and a tune beside it.
    const waiter = (x, y, r, colour, ground) =>
      sheet(x, y, r, () => {
        // The sticker is cut round the drawing.
        c.fillStyle = ground;
        oval(-20, -44, 68, 54);
        c.fill();
        oval(48, -36, 48, 48);
        c.fill();
        c.beginPath();
        c.roundRect(-90, -14, 180, 60, 22);
        c.roundRect(-46, 30, 92, 44, 18);
        c.roundRect(-26, 56, 52, 44, 14);
        c.fill();
        c.strokeStyle = c.fillStyle = colour;
        // The ball and its seams.
        c.lineWidth = 5.5;
        oval(-26, -20, 34, 34);
        c.stroke();
        c.save();
        c.clip();
        c.lineWidth = 3;
        for (const side of [-1, 1]) {
          oval(-26 + side * 48, -20, 31, 31);
          c.stroke();
        }
        c.restore();
        // Its face: two eyes looking to the side, and a smile.
        c.lineWidth = 3;
        for (const dx of [-8, 8]) {
          c.fillStyle = ground;
          oval(-26 + dx, -30, 6, 7.5);
          c.fill();
          c.stroke();
          dot(-24 + dx, -28, 3.2, colour);
        }
        c.beginPath();
        c.arc(-26, -22, 9, 0.15 * Math.PI, 0.85 * Math.PI);
        c.stroke();
        // The lid, held up over it at a tilt, with its knob.
        c.save();
        c.translate(-18, -52);
        c.rotate(-0.3);
        c.lineWidth = 5.5;
        c.fillStyle = ground;
        c.beginPath();
        c.ellipse(0, 0, 54, 36, 0, Math.PI, Math.PI * 2);
        c.closePath();
        c.fill();
        c.stroke();
        oval(0, 0, 54, 7);
        c.fill();
        c.stroke();
        oval(0, -41, 5, 5);
        c.fill();
        c.stroke();
        c.lineWidth = 4.5;
        c.beginPath();
        c.moveTo(-34, -14);
        c.lineTo(-27, -22);
        c.stroke();
        c.restore();
        // A tune.
        c.fillStyle = colour;
        for (const [nx, ny] of [
          [40, -46],
          [58, -50],
        ]) {
          oval(nx, ny, 6.5, 5, -0.3);
          c.fill();
          c.fillRect(nx + 3, ny - 24, 3.5, 24);
        }
        c.beginPath();
        c.moveTo(43, -70);
        c.lineTo(64.5, -74);
        c.lineTo(64.5, -66);
        c.lineTo(43, -62);
        c.fill();
        // A glass, half full.
        c.lineWidth = 4.5;
        c.beginPath();
        c.moveTo(40, -34);
        c.bezierCurveTo(40, -14, 50, -6, 55, -6);
        c.bezierCurveTo(60, -6, 70, -14, 70, -34);
        c.closePath();
        c.stroke();
        c.save();
        c.clip();
        c.fillRect(36, -21, 40, 20);
        c.restore();
        c.beginPath();
        c.moveTo(55, -6);
        c.lineTo(55, 4);
        c.stroke();
        // A glint.
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(82, -62);
        c.quadraticCurveTo(82, -53, 91, -53);
        c.quadraticCurveTo(82, -53, 82, -44);
        c.quadraticCurveTo(82, -53, 73, -53);
        c.quadraticCurveTo(82, -53, 82, -62);
        c.stroke();
        // The word, the tray under it, and the hand under that.
        word('HUSO', 116, 26, colour, 1.2);
        c.beginPath();
        c.roundRect(-80, 27, 160, 6.5, 3);
        c.fill();
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(-11, 98);
        c.lineTo(-12, 78);
        c.quadraticCurveTo(-38, 66, -40, 37);
        c.moveTo(11, 98);
        c.lineTo(12, 78);
        c.quadraticCurveTo(38, 66, 40, 37);
        for (const dx of [-20, 0, 20]) {
          c.moveTo(dx, 37);
          c.lineTo(dx * 0.45, 60);
        }
        c.stroke();
      });
    // A label as fruit carries one: an oval with a ring round it, a player
    // serving at the top, and a word across the middle.
    const fruit = (x, y, r, colour, ground) =>
      sheet(x, y, r, () => {
        c.fillStyle = ground;
        oval(0, 0, 78, 98);
        c.fill();
        c.strokeStyle = c.fillStyle = colour;
        c.lineWidth = 5;
        oval(0, 0, 66, 86);
        c.stroke();
        // The player: head, shirt and skirt, legs, an arm up with the racket
        // and the other one out, with the ball just thrown.
        dot(5, -50, 7, colour);
        c.beginPath();
        c.moveTo(-3, -41);
        c.lineTo(13, -41);
        c.lineTo(10, -24);
        c.lineTo(21, -6);
        c.lineTo(-13, -6);
        c.lineTo(-2, -24);
        c.fill();
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(-1, -6);
        c.lineTo(-3, 6);
        c.moveTo(10, -6);
        c.lineTo(12, 6);
        c.moveTo(0, -38);
        c.lineTo(-11, -56);
        c.moveTo(11, -38);
        c.lineTo(25, -48);
        c.stroke();
        c.lineWidth = 3.5;
        oval(-17, -68, 7.5, 10.5, -0.5);
        c.stroke();
        dot(31, -61, 5, colour);
        word('Slice', 134, 46, '#ffffff', 1, ground);
      });
    return { waiter, fruit };
  };
  // Where each of them is stuck. `share` is how far round the hoop from the
  // foot it would like to be: it goes in the nearest gap between the things on
  // the face, so it covers none of them. `mid` is where its middle is across
  // the beam, in units from the inside edge of the front face: the face is
  // half of TALL across, and past it comes the outside wall. `turn` stands it
  // upright where it is.
  const STUCK = [
    // Stuck over the edge at the top of the head: the word on the face, and
    // the player round the corner on the outside wall.
    { art: 'fruit', share: 0.48, mid: TALL / 2, r: 120, turn: 180, inks: [YELLOW, BLUE] },
    // On the face at the side of the head, wider than it, so that it goes a
    // little way down both walls.
    { art: 'waiter', share: 0.7, mid: TALL / 4, r: 108, turn: 270, inks: [BLACK, RED] },
  ];
  /** The middles of the gaps between the things on the front face of the hoop. */
  const gapsOf = book => {
    const on = layout(book, 'front')
      .boxes.filter(box => box.lane === 'face' && box.show)
      .sort((a, b) => a.x0 - b.x0);
    return on.map((box, i) => {
      const last = i + 1 === on.length;
      return ((box.x1 + on[last ? 0 : i + 1].x0 + (last ? LONG : 0)) / 2) % LONG;
    });
  };
  /** Stick them on the hoop's card. The card is the beam's skin laid flat: the
   *  front face, then the outside wall, whole, then the back face, with half
   *  of the inside wall at either end. So a sticker is drawn once for each of
   *  them, squeezed on the walls as everything on a wall is, and what goes
   *  over an edge of the beam carries on round the corner. */
  function stick(c, width, book) {
    const deep = TALL / 4 / WALL,
      face = TALL / 2,
      // Across the card: the first row of each, how many rows it has, the
      // unit its first row is at, and how many rows there are to a unit.
      bands = [
        [0, TALL / 4, -deep, WALL],
        [TALL / 4, TALL / 2, 0, 1],
        [(TALL * 3) / 4, TALL / 2, face, WALL],
        [(TALL * 5) / 4, TALL / 2, face + 2 * deep, 1],
        [(TALL * 7) / 4, TALL / 4, 2 * face + 2 * deep, WALL],
      ],
      gaps = gapsOf(book),
      arts = stuckOn(c),
      apart = (a, b) => Math.min(Math.abs(a - b), LONG - Math.abs(a - b));
    for (const { art, share, mid, r, turn, inks } of STUCK) {
      // The nearest gap that is still free, or its own spot where there is none.
      const want = share * LONG,
        best = gaps.reduce(
          (b, g, i) => (b < 0 || apart(g, want) < apart(gaps[b], want) ? i : b),
          -1,
        ),
        x = best < 0 ? want : gaps.splice(best, 1)[0];
      for (const [row, rows, from, k] of bands) {
        c.save();
        c.beginPath();
        c.rect(0, row, width, rows);
        c.clip();
        c.translate(0, row);
        c.scale(width / LONG, k);
        c.translate(x, mid - from);
        c.rotate((turn * Math.PI) / 180);
        arts[art](0, 0, r, ...inks);
        c.restore();
      }
    }
  }
  /** Draw one strip of a design for the frame shader to wrap, `width` across:
   *  the hoop's, or the one the two legs share. It is a card of two halves.
   *  The top half is the front of the racket. The bottom half is the back,
   *  turned right round: laid the other way up, so that the two halves meet
   *  along the middle of the outside wall as the two sides of the racket do,
   *  and running the other way, so that it reads the right way when the
   *  racket is looked at from behind. */
  function draw(width, book, strip = 'hoop') {
    const card = document.createElement('canvas');
    card.width = width;
    card.height = 2 * TALL;
    const c = card.getContext('2d');
    c.drawImage(drawSide(width, book, 'front', strip), 0, 0);
    c.translate(width, 2 * TALL);
    c.rotate(Math.PI);
    c.drawImage(drawSide(width, book, 'back', strip), 0, 0);
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (strip === 'hoop') stick(c, width, book);
    return card;
  }
  /** Draw one strip of one side of a design, `width` across. */
  function drawSide(width, book, side = 'front', strip = 'hoop') {
    const canvas = document.createElement('canvas'),
      long = strip === 'hoop' ? LONG : LEG.long;
    canvas.width = width;
    canvas.height = TALL;
    const c = canvas.getContext('2d');
    c.fillStyle = PAINT;
    c.fillRect(0, 0, width, TALL);
    c.scale(width / long, 1);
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
    // Runs of one shape after another, each sized to the height they are given.
    const within = (x0, x1, y0, y1, paint) => {
      c.save();
      c.beginPath();
      c.rect(x0, y0, x1 - x0, y1 - y0);
      c.clip();
      paint();
      c.restore();
    };
    const checkers = (x0, x1, y0, y1, colour, ground) =>
      within(x0, x1, y0, y1, () => {
        const rows = y1 - y0 > 70 ? 3 : 2,
          cell = (y1 - y0) / rows;
        c.fillStyle = ground;
        c.fillRect(x0, y0, x1 - x0, y1 - y0);
        c.fillStyle = colour;
        for (let row = 0; row < rows; row++)
          for (let x = x0 + (row % 2) * cell; x < x1; x += 2 * cell)
            c.fillRect(x, y0 + row * cell, cell, cell);
      });
    const strings = (x0, x1, y0, y1, colour) =>
      within(x0, x1, y0, y1, () => {
        const h = y1 - y0,
          pitch = h * 0.34;
        c.strokeStyle = colour;
        c.lineWidth = h * 0.055;
        c.beginPath();
        for (let x = x0 + pitch / 2; x < x1; x += pitch) {
          c.moveTo(x, y0);
          c.lineTo(x, y1);
        }
        for (let k = 0; k < 3; k++) {
          c.moveTo(x0, y0 + (h * (k + 0.5)) / 3);
          c.lineTo(x1, y0 + (h * (k + 0.5)) / 3);
        }
        c.stroke();
      });
    const chevrons = (x0, x1, y0, y1, colour) => {
      const h = y1 - y0,
        thick = h * 0.17,
        deep = h * 0.42;
      c.strokeStyle = colour;
      c.lineWidth = thick;
      c.lineJoin = 'miter';
      c.lineCap = 'butt';
      for (let x = x0 + thick / 2; x + deep + thick <= x1; x += h * 0.62) {
        c.beginPath();
        c.moveTo(x, y0 + thick * 0.4);
        c.lineTo(x + deep, (y0 + y1) / 2);
        c.lineTo(x, y1 - thick * 0.4);
        c.stroke();
      }
    };
    const diamonds = (x0, x1, y0, y1, colour) => {
      const h = y1 - y0,
        wide = h * 0.62;
      c.fillStyle = colour;
      for (let x = x0; x + wide <= x1; x += h * 0.78) {
        c.beginPath();
        c.moveTo(x, (y0 + y1) / 2);
        c.lineTo(x + wide / 2, y0);
        c.lineTo(x + wide, (y0 + y1) / 2);
        c.lineTo(x + wide / 2, y1);
        c.fill();
      }
    };
    const dashes = (x0, x1, y0, y1, colour) => {
      const h = y1 - y0,
        thick = h * 0.26;
      c.fillStyle = colour;
      for (let x = x0; x + h * 0.95 <= x1; x += h * 1.45) {
        c.beginPath();
        c.roundRect(x, (y0 + y1 - thick) / 2, h * 0.95, thick, thick / 2);
        c.fill();
      }
    };
    const crosses = (x0, x1, y0, y1, colour) => {
      const h = y1 - y0,
        side = h * 0.56,
        mid = (y0 + y1) / 2;
      c.strokeStyle = colour;
      c.lineWidth = h * 0.17;
      c.lineCap = 'butt';
      for (let x = x0 + h * 0.06; x + side <= x1; x += h * 0.95) {
        c.beginPath();
        c.moveTo(x, mid - side / 2);
        c.lineTo(x + side, mid + side / 2);
        c.moveTo(x + side, mid - side / 2);
        c.lineTo(x, mid + side / 2);
        c.stroke();
      }
    };
    // Bars of several widths, as on a price label.
    const bars = (x0, x1, y0, y1, colour) => {
      const unit = (y1 - y0) * 0.085,
        widths = [3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 2, 1, 3];
      c.fillStyle = colour;
      for (let x = x0, i = 0; x + widths[i % 16] * unit <= x1; i++) {
        c.fillRect(x, y0, widths[i % 16] * unit, y1 - y0);
        x += (widths[i % 16] + 0.6 + widths[(i + 5) % 16] * 0.8) * unit;
      }
    };
    const dot = (x, y, r, colour) => {
      c.fillStyle = colour;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    };
    const dots = (x0, x1, y0, y1, colour) => {
      const r = (y1 - y0) * 0.27;
      for (let x = x0 + r; x + r <= x1; x += r * 3.2) dot(x, (y0 + y1) / 2, r, colour);
    };
    const runs = { checkers, strings, chevrons, diamonds, dashes, crosses, bars, dots };
    // The pictures. Each is drawn round a middle, to fit a circle of radius r.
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
    // A tennis ball: the two seams curve in from either side.
    const ball = (x, y, r, colour, ground) => {
      dot(x, y, r, ground);
      c.save();
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.clip();
      c.strokeStyle = colour;
      c.lineWidth = r * 0.14;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.arc(x + side * r * 1.22, y, r * 0.92, 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
    };
    // A shape given as corners, in shares of r from the middle.
    const shape = (x, y, r, colour, corners) => {
      c.fillStyle = colour;
      c.beginPath();
      for (const [dx, dy] of corners) c.lineTo(x + dx * r, y + dy * r);
      c.fill();
    };
    const star = (x, y, r, colour) =>
      shape(
        x,
        y,
        r,
        colour,
        Array.from({ length: 10 }, (_, i) => {
          const turn = -Math.PI / 2 + (i * Math.PI) / 5,
            reach = i % 2 ? 0.44 : 1;
          return [Math.cos(turn) * reach, Math.sin(turn) * reach + 0.06];
        }),
      );
    const bolt = (x, y, r, colour) =>
      shape(x, y, r, colour, [
        [0.3, -1],
        [-0.55, 0.12],
        [0, 0.12],
        [-0.3, 1],
        [0.55, -0.2],
        [0.02, -0.2],
      ]);
    const arrow = (x, y, r, colour) =>
      shape(x, y, r, colour, [
        [-1, -0.26],
        [0.12, -0.26],
        [0.12, -0.74],
        [1, 0],
        [0.12, 0.74],
        [0.12, 0.26],
        [-1, 0.26],
      ]);
    const heart = (x, y, r, colour) => {
      c.fillStyle = colour;
      c.beginPath();
      c.moveTo(x, y + r * 0.92);
      c.bezierCurveTo(x - r * 1.55, y - r * 0.08, x - r * 0.8, y - r * 1.2, x, y - r * 0.42);
      c.bezierCurveTo(x + r * 0.8, y - r * 1.2, x + r * 1.55, y - r * 0.08, x, y + r * 0.92);
      c.fill();
    };
    // A warning sign: a triangle with its corners eased, and the mark on it.
    const warning = (x, y, r, colour, ground) => {
      c.fillStyle = c.strokeStyle = ground;
      c.lineJoin = 'round';
      c.lineWidth = r * 0.3;
      c.beginPath();
      c.moveTo(x, y - r * 0.72);
      c.lineTo(x + r * 0.82, y + r * 0.66);
      c.lineTo(x - r * 0.82, y + r * 0.66);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = colour;
      c.fillRect(x - r * 0.09, y - r * 0.36, r * 0.18, r * 0.6);
      dot(x, y + r * 0.5, r * 0.12, colour);
    };
    const eye = (x, y, r, colour, ground) => {
      c.fillStyle = ground;
      c.strokeStyle = colour;
      c.lineWidth = r * 0.14;
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(x - r * 0.95, y);
      c.quadraticCurveTo(x, y - r * 1.2, x + r * 0.95, y);
      c.quadraticCurveTo(x, y + r * 1.2, x - r * 0.95, y);
      c.fill();
      c.stroke();
      dot(x, y, r * 0.34, colour);
    };
    const flower = (x, y, r, colour, ground) => {
      for (let i = 0; i < 6; i++)
        dot(
          x + Math.cos((i * Math.PI) / 3) * r * 0.58,
          y + Math.sin((i * Math.PI) / 3) * r * 0.58,
          r * 0.42,
          ground,
        );
      dot(x, y, r * 0.32, colour);
    };
    const pictures = {
      dot,
      smiley,
      sight,
      ball,
      star,
      bolt,
      arrow,
      heart,
      warning,
      eye,
      flower,
    };
    const paint = ({ place, x0, x1, y0, y1 }) => {
      const wall = !LANES[place.lane].flow,
        mid = (y0 + y1) / 2,
        { kind, text, colour, ground } = place,
        // A pattern is as tall as it comes, times what it is scaled by, but no
        // taller than the run it is on.
        k = place.scale,
        scaled = (a, b) => {
          const half = Math.min((y1 - y0) / 2, ((b - a) / 2) * k);
          return [mid - half, mid + half];
        },
        // A tape fills the height it has; single shapes keep clear of its edges.
        tape = wall ? scaled(y0, y1) : scaled(y0 + 14, y1 - 14),
        loose = wall ? scaled(y0 + 4, y1 - 4) : scaled(y0 + 18, y1 - 18);
      if (kind === 'text') words(x0, text, colour, wall ? 54 : 78, mid);
      else if (worded(place)) {
        // A label is drawn about its own middle, so that it can be turned.
        const { long, thick, k } = labelOf(place, wall, y1 - y0);
        c.save();
        c.translate((x0 + x1) / 2, mid);
        c.rotate((place.turn * Math.PI) / 180);
        c.scale(k, k);
        c.fillStyle = ground;
        c.beginPath();
        c.roundRect(
          -long / 2,
          -thick / 2,
          long,
          thick,
          place.sticker === 'pill' ? thick / 2 : wall ? 0 : 14,
        );
        c.fill();
        words(-long / 2 + padOf(place, wall) / 2, text, colour, 54, 0);
        c.restore();
      } else if (kind === 'sticker') {
        const stuck = (x, r) => {
          c.save();
          c.translate(x, mid);
          c.rotate((place.turn * Math.PI) / 180);
          pictures[place.sticker](0, 0, r, colour, ground);
          c.restore();
        };
        if (wall) {
          // On a wall a picture is too small to stand alone: it is repeated.
          const r = (y1 - y0 - 10) / 2;
          for (let x = x0 + r; x + r <= x1; x += r * 4.8) stuck(x, r);
        } else stuck((x0 + x1) / 2, (x1 - x0) / 2);
      } else if (place.pattern === 'waves' || place.pattern === 'stripes')
        (place.pattern === 'waves' ? waves : stripes)(x0, x1, ...tape, colour, ground);
      else if (place.pattern === 'checkers' || place.pattern === 'strings')
        runs[place.pattern](x0, x1, ...tape, colour, ground);
      else if (place.pattern === 'zigzag')
        wall
          ? line(x0, x1, mid, 22 * k, 56 * k, colour, 14 * k, false)
          : line(x0, x1, mid, 30 * k, 64 * k, colour, 16 * k, false);
      else if (place.pattern === 'wave')
        wall
          ? line(x0, x1, mid, 24 * k, 130 * k, colour, 15 * k, true)
          : line(x0, x1, mid, 30 * k, 160 * k, colour, 16 * k, true);
      else if (place.pattern === 'teeth') teeth(x0, x1, ...loose, colour);
      else runs[place.pattern](x0, x1, ...loose, colour);
    };
    for (const box of layout(book, side).boxes) {
      if (!box.show || LANES[box.lane].strip !== strip) continue;
      c.save();
      // A wall is drawn in units and squeezed into the rows it has, about the
      // middle of them.
      let drawn = box;
      if (!LANES[box.lane].flow) {
        const mid = (box.y0 + box.y1) / 2,
          half = (box.y1 - box.y0) / 2 / WALL;
        c.translate(0, mid);
        c.scale(1, WALL);
        c.translate(0, -mid);
        drawn = { ...box, y0: mid - half, y1: mid + half };
      }
      paint(drawn);
      // What runs off the end of the hoop's strip comes round onto its start.
      if (strip === 'hoop' && box.x1 > long) {
        c.translate(-long, 0);
        paint(drawn);
      }
      c.restore();
    }
    return canvas;
  }
  return {
    LONG,
    TALL,
    FACE,
    PAINT,
    STORE,
    LEG,
    LANES,
    FIELDS,
    KINDS,
    PATTERNS,
    STICKERS,
    RUN,
    SIGN,
    SCALE,
    WALL,
    INKS: [RED, YELLOW, BLACK, GREEN, BLUE, VIOLET, WHITE, PAINT],
    fresh,
    read,
    write,
    layout,
    spot,
    draw,
    drawSide,
  };
})();
