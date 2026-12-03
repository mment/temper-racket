'use strict';
const $ = s => document.querySelector(s),
  canvas = $('#court'),
  gl = canvas.getContext('webgl', { antialias: true, alpha: true });
let tension = S.tension,
  unit = 'kg',
  voice = S.voice,
  muted = false,
  audio,
  master,
  outTone,
  outLimiter,
  hallSend;
let mode = 'sound';
// The guitar voice plays an octave above the sung ones. It is declared up here
// because the key labels are worked out, with it, before the guitar itself is
// reached further down.
const GUITAR_UP = 12;
let guitarIn = null,
  ampIn = null,
  ampShape = null;
const inkCanvas = document.createElement('canvas');
inkCanvas.width = inkCanvas.height = 2048;
const inkContext = inkCanvas.getContext('2d');
let inkTexture,
  inkDirty = true;
const inkExtent = 2.8;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
// The head, the throat and where they join are in skin.js, which the design
// page reads as well.
// The grip, as rings of [y, half-width, half-depth] from the collar at the top
// to the flare of the butt cap. The wrap runs between `wrap[0]` and `wrap[1]`.
const GRIP = {
  rings: [
    [-5.17, 0.235, 0.165],
    [-5.2, 0.275, 0.235],
    [-5.36, 0.275, 0.235],
    [-5.38, 0.3, 0.26],
    [-7.7, 0.31, 0.27],
    [-7.95, 0.36, 0.32],
    [-8.06, 0.36, 0.32],
    [-8.08, 0.33, 0.29],
  ],
  // The tape runs the whole length of the grip, collar and butt included.
  wrap: [-5.16, -8.09],
};
// Tip to butt, which is what the pulled-back view has to fit.
const RACKET = { top: HEAD.b + HEAD.band, butt: GRIP.rings[GRIP.rings.length - 1][0] };
// Sized to the width, and deliberately wider than it: at rest the frame is only
// just in view down the left and right, and the ends run well off the top and
// bottom, the way a racket held up to your face does.
const HEAD_FILL = 1.04;
// Where the strings end: a little way inside the beam, not short of it, so each
// one runs into the frame and is hidden by it the way it vanishes into a grommet.
const BED = { a: HEAD.a - HEAD.band * 0.4, b: HEAD.b - HEAD.band * 0.4 };
// A dense 18 by 20 pattern, and not an even one. Strings sit close through the
// middle, where the ball is meant to land, and open out toward the frame.
// `reach` is how far along its axis a family extends: the outermost mains stop
// just short of the hoop's widest point, and the crosses stop well short of the
// tip and the throat. `open` is how much the spacing grows on the way out: a
// string's position is a cubic in its index, so the gap widens smoothly and the
// one at the edge is (1 + 2 open) / (1 - open) times the one at the centre.
// Both pairs are measured off the same modelled frame as the outline.
const MAINS = 18,
  CROSSES = 20;
const PATTERN = {
  mains: { count: MAINS, reach: 0.94, open: 0.25 },
  crosses: { count: CROSSES, reach: 0.82, open: 0.16 },
};
/** One family's layout: where string `i` sits, and the index a position falls at. */
function family(vertical) {
  const { count, reach, open } = vertical ? PATTERN.mains : PATTERN.crosses,
    span = (vertical ? BED.a : BED.b) * reach,
    last = count - 1;
  const grade = t => (1 - open) * t + open * t * t * t,
    slope = t => 1 - open + 3 * open * t * t;
  // The cubic has no tidy inverse but it is monotonic, so Newton settles in a
  // few steps from anywhere, including past the outermost string.
  const ungrade = y => {
    let t = y;
    for (let k = 0; k < 6; k++) t -= (grade(t) - y) / slope(t);
    return t;
  };
  return {
    count,
    span,
    position: i => span * grade((2 * i) / last - 1),
    /** Fractional index at `p`, and how fast that index changes with distance. */
    index: p => {
      const t = ungrade(p / span);
      return [((t + 1) * last) / 2, last / (2 * span * slope(t))];
    },
    /** The gap at the centre, which is the tightest one. */
    tightest: (span * (1 - open) * 2) / last,
  };
}
/** Half-length of a string at `offset`, where it meets the head. */
function bedHalfLength(offset, vertical) {
  const limit = vertical ? BED.a : BED.b,
    other = vertical ? BED.b : BED.a;
  return other * Math.max(0, 1 - Math.abs(offset / limit) ** HEAD.n) ** (1 / HEAD.n);
}
// The placard reads off the geometry above, so its figures cannot drift from
// the racket actually on screen. The hoop is 4.17 units across and a mid-size
// head measures about 233mm, which is what fixes the scale they are quoted in.
// Head size is the area inside the beam, summed in strips since a superellipse
// has no area formula short of the gamma function. Spacing is quoted at the
// centre of the bed, where it is tightest.
const MM_PER_UNIT = 233 / (2 * (HEAD.a + HEAD.band));
let headArea = 0;
for (let i = 0; i < 2000; i++)
  headArea +=
    (4 *
      (HEAD.a - HEAD.band) *
      (HEAD.b - HEAD.band) *
      (1 - ((i + 0.5) / 2000) ** HEAD.n) ** (1 / HEAD.n)) /
    2000;
headArea *= (MM_PER_UNIT * MM_PER_UNIT) / 645.16;
cockpit.build();
cockpit.placard([
  ['Pattern', MAINS + ' \u00d7 ' + CROSSES],
  ['Head', Math.round(headArea) + ' in\u00b2'],
  ['Mains', (family(true).tightest * MM_PER_UNIT).toFixed(1) + ' mm'],
  ['Crosses', (family(false).tightest * MM_PER_UNIT).toFixed(1) + ' mm'],
  ['Beam', (2 * HEAD.depth * MM_PER_UNIT).toFixed(1) + ' mm'],
  ['Lay-up', 'Graphite'],
]);
const strings = [],
  semitones = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
const sampleNotes = [
    ['C3', 48],
    ['G3', 55],
    ['C4', 60],
    ['G4', 67],
    ['C5', 72],
  ],
  sampleBytes = new Map(),
  decodedSamples = new Map(),
  activeVoices = [];
for (const vowel of ['ah', 'oh'])
  for (const [note] of sampleNotes) {
    const key = vowel + '-' + note;
    sampleBytes.set(
      key,
      fetch('./audio/' + key + '.mp3')
        .then(r => {
          if (!r.ok) throw Error('Sample unavailable');
          return r.arrayBuffer();
        })
        .catch(() => null),
    );
  }
function initAudio() {
  try {
    if (!audio) {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      master = audio.createGain();
      master.gain.value = muted ? 0 : S.volume;
      // Everything leaves through one low-pass, which stands wide open unless
      // the settings close it down.
      outTone = audio.createBiquadFilter();
      outTone.type = 'lowpass';
      outTone.Q.value = 0.5;
      outTone.frequency.value = toneHz();
      outLimiter = audio.createDynamicsCompressor();
      outLimiter.threshold.value = -20;
      outLimiter.ratio.value = 8;
      master.connect(outTone);
      outTone.connect(outLimiter);
      outLimiter.connect(audio.destination);
      if (S.reverb > 0) hall();
    }
    return audio.resume();
  } catch (e) {
    $('#hint').textContent =
      'Audio is unavailable in this browser. You can still play the strings.';
    return Promise.resolve();
  }
}
const toneHz = () => 300 * (22050 / 300) ** S.tone;
/** A room for every voice, built the first time anything is sent to it. */
function hall() {
  if (hallSend) return hallSend;
  const room = audio.createConvolver(),
    length = Math.floor(audio.sampleRate * 2.4),
    impulse = audio.createBuffer(2, length, audio.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = impulse.getChannelData(c);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      smooth = 0.5 * smooth + 0.5 * (Math.random() * 2 - 1);
      data[i] = smooth * (1 - i / length) ** 4 * (i / audio.sampleRate > 0.012 ? 1 : 0);
    }
  }
  room.buffer = impulse;
  hallSend = audio.createGain();
  hallSend.gain.value = S.reverb * 0.8;
  outTone.connect(room);
  room.connect(hallSend);
  hallSend.connect(outLimiter);
  return hallSend;
}
async function getSample(key) {
  if (!decodedSamples.has(key))
    decodedSamples.set(
      key,
      sampleBytes
        .get(key)
        .then(bytes => {
          if (!bytes) throw Error('Vocal sample unavailable');
          return audio.decodeAudioData(bytes.slice(0));
        })
        .catch(e => {
          decodedSamples.delete(key);
          throw e;
        }),
    );
  return decodedSamples.get(key);
}
// Musical tension mapping: two octaves across 16–32 kg, centered at 24 kg.
function tensionSemitones() {
  return (tension - 24) * 1.5 + S.transpose;
}
function noteFrequency(midi) {
  return 440 * Math.pow(2, (midi + tensionSemitones() - 69) / 12);
}
function pitch(s) {
  return noteFrequency(36 + semitones[s.id % 10]);
}
async function pluck(s, strength = 0.55, note = null, sour = 0) {
  const now = performance.now();
  if (now - s.hit < 100) return;
  s.hit = now;
  s.amp = Math.min(strength, 1);
  if (muted) return;
  const selected = voice;
  await initAudio();
  if (!audio || audio.state !== 'running') return;
  if (selected === 'guitar' || selected === 'acoustic') {
    playGuitar(strength, note ?? 36 + semitones[s.id % 10], selected === 'guitar', sour);
    return;
  }
  if (selected === 'opera') {
    await playOpera(strength, note ?? 36 + semitones[s.id % 10], now);
    return;
  }
  if (selected === 'groans') {
    await playGroan(strength, note, now);
    return;
  }
  const baseMidi = note === null ? 36 + semitones[s.id % 10] : note,
    f = noteFrequency(baseMidi),
    midi = 69 + 12 * Math.log2(f / 440),
    nearest = sampleNotes.reduce((a, b) => (Math.abs(b[1] - midi) < Math.abs(a[1] - midi) ? b : a));
  try {
    const vowels = selected === 'ensemble' ? ['ah', 'oh'] : [selected];
    const samples = await Promise.all(vowels.map(v => getSample(v + '-' + nearest[0])));
    if (voice !== selected || muted || document.hidden || performance.now() - now > 1500) return;
    samples.forEach((buffer, i) => {
      const source = audio.createBufferSource(),
        gain = audio.createGain(),
        t = audio.currentTime;
      source.buffer = buffer;
      const detune = i ? 1.004 : 1;
      source.playbackRate.value =
        Math.pow(2, (baseMidi + tensionSemitones() - nearest[1]) / 12) * detune;
      const dur = Math.min(S.noteLength, buffer.duration / source.playbackRate.value - 0.03);
      gain.gain.setValueAtTime(0, t);
      // The rise is kept inside the note, however short the note has been set.
      gain.gain.linearRampToValueAtTime(
        (strength * 0.6) / vowels.length,
        t + Math.min(S.attack, dur * 0.4),
      );
      gain.gain.exponentialRampToValueAtTime(0.035, t + dur * 0.65);
      gain.gain.linearRampToValueAtTime(0, t + dur);
      source.connect(gain);
      gain.connect(master);
      source.start(t);
      source.stop(t + dur + 0.02);
      activeVoices.push({ source, gain, baseMidi, sampleMidi: nearest[1], detune });
      if (activeVoices.length > 24) {
        const old = activeVoices.shift();
        old.gain.gain.cancelScheduledValues(t);
        old.gain.gain.setTargetAtTime(0, t, 0.015);
        old.source.stop(t + 0.06);
      }
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        const j = activeVoices.findIndex(v => v.source === source);
        if (j >= 0) activeVoices.splice(j, 1);
      };
    });
  } catch (e) {
    $('#hint').textContent = 'The voices could not load. Refresh to try again.';
  }
}
let width = 0,
  height = 0,
  scale = 1,
  cx = 0,
  cy = 0,
  playHeight = 0,
  playTop = 0;
// `tiltX/tiltY` are what everything renders and hit-tests with. `aimX/aimY` is
// the part that follows the pointer; the recoil is added on top, so the knock
// keeps its own spring instead of being eaten by the lerp that chases the aim.
let tiltX = 0,
  tiltY = 0,
  aimX = 0,
  aimY = 0,
  targetX = 0,
  targetY = 0;
// The racket also leans toward the pointer a little, bodily, as well as turning
// to face it. `pointX/pointY` is where the pointer is, from the middle of the
// screen; `swayX/swayY` chases it at the pace the aim does; and `driftX/driftY`
// is the slide that comes to, in screen widths and heights, added to whatever
// camera is in use the same way the tilt is.
let pointX = 0,
  pointY = 0,
  swayX = 0,
  swayY = 0,
  driftX = 0,
  driftY = 0;
// Recoil. A ball landing knocks the whole racket: off-centre hits rock it about
// the contact, and every hit pushes it away from you. It springs home at 7.5Hz
// with a damping ratio just under a half, so you get one clear bounce and a
// quick settle rather than a wobble.
const recoilW = () => 2 * Math.PI * S.recoilHz;
// Peak of a damped spring started with velocity v and no displacement, as a
// fraction of v/w. Inverting it lets the kicks below be written as the peak
// they should reach rather than as an impulse nobody can picture.
const RECOIL_PEAK = 0.59;
const impulseFor = peak => (peak * recoilW()) / RECOIL_PEAK;
const recoil = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
let recoilZoom = 1,
  lastFrameAt = null;
function stepRecoil(dt) {
  // Sub-stepped: at 7.5Hz a single 50ms step would be unstable.
  const steps = Math.max(1, Math.ceil(dt / 0.004)),
    h = dt / steps,
    w = recoilW();
  for (let i = 0; i < steps; i++)
    for (const a of ['x', 'y', 'z']) {
      recoil['v' + a] += (-w * w * recoil[a] - 2 * S.recoilDamp * w * recoil['v' + a]) * h;
      recoil[a] += recoil['v' + a] * h;
    }
}
/** Knock the racket, from a ball landing at `x, y` on the bed. */
function knockRacket(x, y, strength) {
  if (reduced) return;
  const s = Math.max(0, Math.min(1.4, strength)) * S.recoil;
  // Rocking is torque about the contact, so an edge hit rocks the hoop and a
  // dead-centre one only pushes it back. Hit high and the top goes away from
  // you, which is negative tilt; hit right and the right side goes away.
  recoil.vy += impulseFor(0.07) * s * Math.max(-1, Math.min(1, x / BED.a));
  recoil.vx += impulseFor(0.07) * s * -Math.max(-1, Math.min(1, y / BED.b));
  recoil.vz += impulseFor(0.4) * s;
}
// A ball that lands on the frame and not on the strings. Nothing gives, so the
// racket is turned by it and not just pushed: the side that was hit goes away
// from you and the other side comes forward. Hit on the left and it swings
// about its upright, left side back; hit at the top and it nods, top back.
// That swing has a spring of its own, slower and looser than the recoil's, so
// it can be seen to go over, come back past true and settle. On top of it the
// racket judders, a fast shake gone in a third of a second, the page shakes,
// and a phone that can buzzes.
const TWIST = { hz: 3.6, damp: 0.3, peak: 0.672 };
const twist = { x: 0, y: 0, vx: 0, vy: 0 };
function stepTwist(dt) {
  const steps = Math.max(1, Math.ceil(dt / 0.004)),
    h = dt / steps,
    w = 2 * Math.PI * TWIST.hz;
  for (let i = 0; i < steps; i++)
    for (const a of ['x', 'y']) {
      twist['v' + a] += (-w * w * twist[a] - 2 * TWIST.damp * w * twist['v' + a]) * h;
      twist[a] += twist['v' + a] * h;
    }
}
const judder = { at: -1e9, size: 0, lean: 0 };
/** How far the judder has the racket off true at `now`, in radians. */
const judderAt = now => {
  const age = (now - judder.at) / 1000;
  return age < 0 || age > 0.6
    ? 0
    : judder.size * Math.exp(-age * 9) * Math.sin(age * 2 * Math.PI * 26);
};
/** Knock the racket, from a ball landing at `x, y` on its frame. */
function knockFrame(x, y, strength) {
  const amount = (0.6 + Math.min(1.4, Math.max(0, strength))) * S.frameShake;
  if (reduced || amount <= 0) return;
  const s = Math.min(2.2, amount),
    // How far out from the middle it landed, each way: the further, the more
    // it turns the racket. On a leg it is low, and near the middle line.
    across = Math.max(-1, Math.min(1, x / HEAD.a)),
    up = Math.max(-1, Math.min(1, y / HEAD.b)),
    // The swing it should reach, as the speed that gets it there.
    kick = (0.36 * s * 2 * Math.PI * TWIST.hz) / TWIST.peak;
  // Positive turn is the right side away; negative tilt is the top away.
  twist.vy += kick * across;
  twist.vx += kick * 0.8 * -up;
  recoil.vz += impulseFor(0.16) * s;
  judder.at = performance.now();
  judder.size = 0.016 * s;
  // Mostly about the upright for a hit at the side, mostly nodding for one at
  // the top or the foot.
  judder.lean = Math.atan2(Math.abs(up), Math.abs(across));
  shakeScreen(s);
}
/** Shake everything on the page together, `amount` hard: a few jolts each way,
 *  each smaller than the last. */
function shakeScreen(amount) {
  const reach = Math.min(16, 6 * amount),
    jolts = 7,
    frames = Array.from({ length: jolts + 1 }, (_, i) => {
      const left = i === 0 || i === jolts ? 0 : reach * (1 - i / jolts) ** 1.4,
        way = Math.random() * Math.PI * 2;
      return {
        translate: `${(Math.cos(way) * left).toFixed(1)}px ${(Math.sin(way) * left).toFixed(1)}px`,
      };
    });
  for (const part of document.body.children)
    if (part.tagName !== 'SCRIPT') part.animate(frames, { duration: 320, easing: 'linear' });
  try {
    navigator.vibrate?.([22, 28, 12]);
  } catch {
    // Not every browser lets a page buzz.
  }
}
// The camera. `zoom` multiplies the view, `lookX/lookY` is the point on the
// racket held at the centre of the screen, and `turn`, `pitch` and `roll` swing
// the racket: about the upright of the screen, toward and away from you, and
// round in the plane of the picture. Everything that maps a pointer to a string
// goes through `project`, so playing lands where it looks like it should from
// any distance and at any angle.
const rad = d => (d * Math.PI) / 180;
// REST is the view the nine keys are laid out in: the bed square on, filling
// the width.
const REST = { zoom: 1, lookX: 0, lookY: 0, turn: 0, pitch: 0, roll: 0, panX: 0, panY: 0 };
/** On a phone the racket is drawn narrow, since it is fitted to the screen's
 *  width, so there the home pose has a zoom of its own, and the strings are
 *  built against that zoom. */
const PHONE = 700,
  phone = () => width > 0 && width < PHONE,
  closeUp = () => (phone() ? S.phoneZoom : 1),
  // Half a string's thickness. It is the same number of pixels across on a
  // phone as on a desk, so standing closer there does not fatten the strings.
  cordRadius = () => 1.85 / (scale * closeUp());
// Which of the two the view was last set up for, so a window that crosses from
// one to the other (a phone turned on its side) can be carried across.
let wasPhone = false;
/** The pose the intro lands on and the wheel comes back to. It is REST until
 *  the settings say otherwise. */
function home() {
  return {
    zoom: phone() ? S.phoneZoom : S.poseZoom,
    lookX: -S.poseX,
    lookY: -S.poseY,
    turn: rad(S.poseYaw),
    pitch: rad(S.posePitch),
    roll: rad(S.poseRoll),
    // `panX/panY` slide the whole picture, in screen widths and heights. The
    // home pose never does; it is how the intro brings the racket in from
    // off the edge.
    panX: 0,
    panY: 0,
  };
}
const cam = home();
// Where the wheel has asked the camera to be; the camera eases after it. `raw`
// is the zoom before the detent that makes the home pose easy to find again.
const goal = { ...home(), raw: home().zoom };
/* Inside the design page (index.html?show) the racket is shown on its own: no
   words, no panels, nothing to play, and always in the white finish, which is
   what is being designed. The design page says from where it is looked at, and
   whether at the whole of it or the head; `show` turns the racket that way
   about its own middle and stands back far enough for all of it to be seen. */
const SHOW = new URLSearchParams(location.search).has('show'),
  // `shift` is how far the view has been scrolled along the racket from where
  // it would otherwise look, in the racket's own units.
  showing = { turn: 0, pitch: 0, part: 'whole', focus: null, shift: 0, set: false };
function show() {
  if (!width || !height) return;
  const low = showing.part === 'head' ? -HEAD.b - HEAD.band : RACKET.butt,
    mid = (low + RACKET.top) / 2,
    half = HEAD.a + HEAD.band,
    sp = Math.sin(showing.pitch),
    cp = Math.cos(showing.pitch),
    st = Math.sin(showing.turn),
    ct = Math.cos(showing.turn);
  let wide = 0,
    tall = 0;
  // The corners of the box it fills, turned as the shader turns them.
  for (const x of [-half, half])
    for (const y of [low - mid, RACKET.top - mid])
      for (const z of [-HEAD.depth, HEAD.depth]) {
        const y2 = y * cp - z * sp,
          z2 = y * sp + z * cp,
          near = 18 / (18 - (-x * st + z2 * ct));
        wide = Math.max(wide, Math.abs(x * ct + z2 * st) * near);
        tall = Math.max(tall, Math.abs(y2) * near);
      }
  // Or it is asked to look at one spot: that spot in the middle of the view,
  // and `span` of the racket's units across the shorter way of it.
  const spot = showing.focus,
    zoom = spot
      ? Math.min(width, height) / (spot.span * scale)
      : 0.88 * Math.min(width / (2 * wide * scale), height / (2 * tall * scale)),
    // Scrolled along its length, but never off either end of it.
    from = spot ? spot.y : mid,
    lookY = Math.min(
      Math.max(from, RACKET.top - 1.4),
      Math.max(RACKET.butt + 1.2, from + showing.shift),
    );
  showing.shift = lookY - from;
  const pose = {
    zoom,
    lookX: spot ? spot.x : 0,
    lookY,
    turn: showing.turn,
    pitch: showing.pitch,
    roll: 0,
    panX: 0,
    panY: 0,
  };
  Object.assign(goal, pose, { raw: zoom });
  // The first time there is nowhere to come from.
  if (!showing.set) Object.assign(cam, pose);
  showing.set = true;
}
if (SHOW) {
  S.livery = 'white';
  document.body.classList.add('showing');
  addEventListener('message', event => {
    const asked = event.data?.temperView;
    if (event.origin !== location.origin || event.source !== parent || !asked) return;
    if (Number.isFinite(asked.turn)) showing.turn = asked.turn;
    if (Number.isFinite(asked.pitch))
      showing.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, asked.pitch));
    if (asked.part === 'whole' || asked.part === 'head') showing.part = asked.part;
    const spot = asked.focus,
      next =
        spot && [spot.x, spot.y, spot.span].every(Number.isFinite) && spot.span > 0
          ? { x: spot.x, y: spot.y, span: spot.span }
          : null;
    // A spot that is asked for is put in the middle of the view. When it is
    // let go of, the view stays at the height it has got to.
    if (next) {
      if (next.x !== showing.focus?.x || next.y !== showing.focus?.y) showing.shift = 0;
    } else if (showing.focus) {
      const low = showing.part === 'head' ? -HEAD.b - HEAD.band : RACKET.butt;
      showing.shift = goal.lookY - (low + RACKET.top) / 2;
    }
    showing.focus = next;
    show();
  });
  // Scrolled over, the view moves down the racket or back up it, by as far on
  // the screen as it was scrolled.
  addEventListener('message', event => {
    const by = event.data?.temperScroll;
    if (event.origin !== location.origin || event.source !== parent || !Number.isFinite(by)) return;
    showing.shift -= by / (scale * goal.zoom);
    show();
  });
  // The design page asks which place of the design is at a point of the view,
  // when the racket is clicked there, and is told which, or that none is.
  addEventListener('message', event => {
    const at = event.data?.temperPick;
    if (event.origin !== location.origin || event.source !== parent || !at) return;
    parent.postMessage({ temperPicked: placeAt(at.x, at.y) }, location.origin);
  });
}
/** The place of the design that is drawn nearest a point of the view, among
 *  those on a side of the frame that is turned toward the eye, as its number
 *  and the side of the design it is on; nothing if nothing is near. Spots along each place are turned and set down as the shader does
 *  it. The faces are tried front and back, since both carry the artwork. */
function placeAt(sx, sy) {
  const sp = Math.sin(tiltX + cam.pitch),
    cp = Math.cos(tiltX + cam.pitch),
    st = Math.sin(tiltY + cam.turn),
    ct = Math.cos(tiltY + cam.turn),
    view = scale * recoilZoom * cam.zoom,
    turned = ([x, y, z]) => {
      const y1 = y * cp - z * sp,
        z1 = y * sp + z * cp;
      return [x * ct + z1 * st, y1, -x * st + z1 * ct];
    };
  let best = null,
    least = 26;
  const book = SKIN.read();
  // The back's strip runs the other way round from the front's, and its faces
  // look the other way.
  for (const [side, across, through] of [
    ['front', 1, 1],
    ['back', -1, -1],
  ])
    for (const box of SKIN.layout(book, side).boxes) {
      const lane = box.lane,
        steps = Math.max(1, Math.ceil((box.x1 - box.x0) / 40));
      for (let i = 0; i <= steps; i++) {
        const { at, faces } = SKIN.spot(lane, box.x0 + ((box.x1 - box.x0) * i) / steps),
          // A wall is one surface with a half to each side of the racket.
          z = faces[2] ? at[2] * through : HEAD.depth * 0.5 * through;
        if (turned([faces[0] * across, faces[1], faces[2] * through])[2] < 0.08) continue;
        const p = turned([at[0] * across - cam.lookX, at[1] - cam.lookY, z]),
          near = 18 / (18 - p[2]),
          far = Math.hypot(
            cx + cam.panX * width + p[0] * view * near - sx,
            cy - cam.panY * height - p[1] * view * near - sy,
          );
        if (far < least) {
          least = far;
          best = { id: box.place.id, side };
        }
      }
    }
  return best;
}
const ZOOM_IN = 2.6;
// On arrival the racket is seen from further back and still turning, and comes
// round into the home pose. Nothing waits on it: the strings play the whole way.
// The panels do wait: the page starts with them hidden, and they fade in once
// the racket is home, so it is seen first and on its own.
let arrival = null;
// The page opens on the words about the string, in the middle of it, with the
// racket low: only the top of the head shows at the foot of the screen. That
// is `hero`. When the words are sent away they go up and off the screen a
// piece at a time, the way they came in, and after the last of them the
// racket drops out of sight at the foot (`leaving`), which clears the page for
// the racket to arrive the way it always has. The panels come in once it is
// home. About, at the top, brings the words and the low racket back.
let hero = S.introCard && !SHOW,
  // On load the racket is not yet in sight: it comes up into its low place.
  rising = hero ? { start: null } : null,
  leaving = null;
const PEEK = 0.16,
  // The words leave in four steps of 140ms, each taking 700ms; the racket
  // starts down as the last of them starts up. The same counts are in the
  // stylesheet.
  LEAVE = { wait: 4 * 140, drop: 480, all: 3 * 140 + 700 + 80 },
  // The racket waits for the words, which come in four steps of 320ms.
  RISE = { wait: 4 * 320 + 200, time: 1400 };
/** The home pose, slid down until the top of the head is `PEEK` of the screen
 *  up from its foot. */
function heroPose() {
  const h = home(),
    top = cy - (RACKET.top - h.lookY) * scale * h.zoom;
  return { ...h, panY: height ? (top - height * (1 - PEEK)) / height : 0 };
}
function arrive(next) {
  arrival = next;
  if (next) document.body.classList.add('arriving');
  else settled();
}
/** The racket is home and nothing is in front of it: the panels' cue. */
function settled() {
  if (arrival || hero || leaving) return;
  document.body.classList.remove('arriving');
}
/** Back to the words: the panels go and the racket sinks to where it began. */
function greet() {
  if (hero || leaving || arrival) return;
  hero = true;
  pace = 3;
  document.body.classList.add('arriving');
  window.about?.open();
}
addEventListener('about:leave', () => {
  if (!hero) return;
  hero = false;
  rising = null;
  goHome();
  if (S.intro && !reduced) {
    // Down from wherever it has got to, which is short of its low place if
    // the words are sent off while it is still coming up; never from higher
    // than its low place.
    leaving = { start: null, from: Math.min(cam.panY, heroPose().panY) };
    window.about?.leave();
  } else {
    window.about?.close();
    settled();
  }
});
if (hero) document.body.classList.add('arriving');
else arrive(S.intro && !reduced && !SHOW ? { start: null } : null);
const EASE = {
  out: t => 1 - (1 - t) ** 3,
  inout: t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  // Runs about three hundredths past the mark and comes back to it.
  settle: t => 1 + 1.9 * (t - 1) ** 3 + 0.9 * (t - 1) ** 2,
};
/** Where to look so the whole racket sits in the middle of the band above the
 *  panel, which is above the middle of the screen by half the panel. */
function centred(zoom) {
  return (RACKET.top + RACKET.butt) / 2 - (cy - (playTop + playHeight) / 2) / (scale * zoom);
}
/** The camera that fits the whole racket in that band. */
function wholeRacket() {
  const zoom = Math.min(
    ((playHeight - playTop) * 0.9) / ((RACKET.top - RACKET.butt) * scale),
    0.8 / HEAD_FILL,
  );
  return { zoom, lookX: 0, lookY: centred(zoom) };
}
/** The view `s` of the way from the home pose back to the whole racket, and on
 *  past it. The point looked at travels in a straight line across the screen as
 *  the view pulls back, rather than lurching, which is what a plain blend of
 *  the two would do. */
function along(s) {
  const h = home(),
    whole = wholeRacket();
  // A home pose already as far back as the whole racket has nowhere to pull
  // back to, so from there the view only recedes.
  if (whole.zoom >= h.zoom * 0.98)
    return { zoom: h.zoom * 0.5 ** s, lookX: h.lookX, lookY: h.lookY };
  const zoom = h.zoom * (whole.zoom / h.zoom) ** s,
    m = Math.min(1, s);
  return {
    zoom,
    lookX: (h.lookX * h.zoom * (1 - m)) / zoom,
    lookY:
      s > 1 ? centred(zoom) : (h.lookY * h.zoom * (1 - m) + whole.lookY * whole.zoom * m) / zoom,
  };
}
/** Where to look at `zoom`, for a view pulled back from the home pose. */
function track(zoom) {
  const h = home(),
    whole = wholeRacket();
  if (zoom >= h.zoom || whole.zoom >= h.zoom * 0.98) return { lookX: h.lookX, lookY: h.lookY };
  const { lookX, lookY } = along(Math.log(zoom / h.zoom) / Math.log(whole.zoom / h.zoom));
  return { lookX, lookY };
}
function stepCamera(now, dt) {
  if (leaving) {
    // The words are on their way up, by the stylesheet's clock. The racket
    // waits for the last of them to start, then drops off the foot of the
    // screen, gathering speed.
    leaving.start ??= now;
    const since = now - leaving.start,
      t = Math.min(1, Math.max(0, (since - LEAVE.wait) / LEAVE.drop));
    Object.assign(cam, heroPose(), { panY: leaving.from - (PEEK + 0.12) * t * t * t });
    if (since >= Math.max(LEAVE.all, LEAVE.wait + LEAVE.drop)) {
      leaving = null;
      window.about?.close();
      arrive({ start: null });
    }
    return;
  }
  if (hero) {
    // The low pose follows the window. On load the racket comes up into it
    // from just below the screen, slowing as it gets there; coming back to it
    // later, from About, the racket eases down.
    const low = heroPose();
    Object.assign(goal, low, { raw: low.zoom });
    if (rising) {
      rising.start ??= now;
      const t = reduced
          ? 1
          : Math.min(1, Math.max(0, (now - rising.start - RISE.wait) / RISE.time)),
        left = (1 - t) ** 3;
      Object.assign(cam, low, { panY: low.panY - (PEEK + 0.12) * left });
      if (t >= 1) rising = null;
      return;
    }
  }
  if (arrival) {
    arrival.start ??= now;
    const h = home(),
      t =
        S.introTime > 0
          ? Math.min(
              1,
              Math.max(0, (now - arrival.start - S.introHold * 1000) / (S.introTime * 1000)),
            )
          : 1,
      // How much of the way is still to go. Distance is counted in ratios of
      // zoom, so the approach looks steady instead of rushing the last stretch.
      left = 1 - (EASE[S.introEase] ?? EASE.out)(t);
    Object.assign(cam, along(left * S.introFar));
    cam.turn = h.turn + rad(S.introSpin) * left;
    cam.pitch = h.pitch + rad(S.introPitch) * left;
    cam.roll = h.roll + rad(S.introRoll) * left;
    cam.panX = (S.introX / 100) * left;
    cam.panY = (S.introY / 100) * left;
    if (t >= 1) {
      // Land on the home pose itself rather than on the last blend towards it.
      Object.assign(cam, h);
      arrive(null);
    }
    return;
  }
  const k = reduced ? 1 : 1 - Math.exp(-dt * pace);
  cam.zoom *= (goal.zoom / cam.zoom) ** k;
  for (const a of ['lookX', 'lookY', 'turn', 'pitch', 'roll', 'panX', 'panY'])
    cam[a] += (goal[a] - cam[a]) * k;
  // A window with no size yet (a tab still opening) frames nothing, and the
  // sums come out as not-a-number, which would otherwise never wear off.
  for (const a in cam)
    if (!Number.isFinite(cam[a])) cam[a] = Number.isFinite(goal[a]) ? goal[a] : home()[a];
}
// How briskly the camera closes on where it is going: quick while it follows
// the wheel, unhurried when it is let go and drifts home.
let pace = 9;
/** Send the camera to the home pose, as the settings now have it. */
function goHome() {
  Object.assign(goal, home(), { raw: home().zoom });
}
function project(x, y, z = 0, c = cam) {
  const view = scale * recoilZoom * c.zoom,
    pitch = tiltX + c.pitch,
    turn = tiltY + c.turn;
  x -= c.lookX;
  y -= c.lookY;
  const py = y * Math.cos(pitch) - z * Math.sin(pitch),
    pz = y * Math.sin(pitch) + z * Math.cos(pitch),
    px = x * Math.cos(turn) + pz * Math.sin(turn),
    depth = -x * Math.sin(turn) + pz * Math.cos(turn),
    rx = px * Math.cos(c.roll) - py * Math.sin(c.roll),
    ry = px * Math.sin(c.roll) + py * Math.cos(c.roll),
    perspective = 18 / (18 - depth);
  return [
    cx + (c.panX + driftX) * width + rx * view * perspective,
    cy - (c.panY + driftY) * height - ry * view * perspective,
    depth,
  ];
}
// The lighting, which both the strings and the frame are drawn under. The key
// comes from `lightX, lightY` with the viewer at 1; the highlight sits two
// thirds of the way round to it and slides as the racket tilts under the
// pointer, and the pool of light on the bed lies out the same way.
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
function light(l) {
  gl.uniform3f(l.keyDir, S.lightX, S.lightY, 1);
  gl.uniform3f(
    l.glint,
    S.lightX * (0.3 / 0.45) + tiltY * 2,
    S.lightY * (0.42 / 0.65) + tiltX * 2,
    1,
  );
  gl.uniform4f(l.lamp, S.lightKey, S.lightFill, S.lightSpec, S.lightAmbient);
  gl.uniform3fv(l.tint, rgb(S.lightTint));
  gl.uniform2f(l.gloss, S.lightGloss, S.exposure);
  gl.uniform1f(l.shine, S.reflect);
}
addEventListener('pointermove', e => {
  if (reduced || e.pointerType === 'touch') return;
  pointX = e.clientX / width - 0.5;
  pointY = e.clientY / height - 0.5;
});
document.addEventListener('pointerleave', () => {
  targetX = targetY = pointX = pointY = 0;
});
function base(s, t) {
  return s.vertical ? [s.offset, (t * 2 - 1) * s.length] : [(t * 2 - 1) * s.length, s.offset];
}
let program, buffer, loc;
const LIGHT = ['keyDir', 'glint', 'lamp', 'tint', 'gloss', 'shine'];
// A studio for the racket to reflect. Gloss black has next to no colour of its
// own: what a photograph of it shows is the room, so without a room it can only
// ever look shaded. This one is five lamps and a dim surround, described by
// direction alone. A soft box up where the key light is, which the settings
// move with it; a weaker one opposite to fill the side the key leaves dark; a
// broad one overhead; and a tall narrow strip a little behind the racket on
// either side, which is what draws the bright line down an edge.
// `rough` blurs it all, for a surface that has lost its shine. Both shaders
// take it, after their own uniforms, and `film` after it rolls the brightest
// reflections off the way a camera does instead of clipping them flat.
const STUDIO = `uniform float shine;
float softbox(vec3 r,vec3 c,vec2 size,float soft){
 float f=dot(r,c);
 vec3 ax=normalize(cross(vec3(0.,1.,0.),c)),ay=cross(c,ax);
 vec2 q=vec2(dot(r,ax),dot(r,ay))/max(f,.05);
 vec2 d=1.-smoothstep(size-soft,size+soft,abs(q));
 return d.x*d.y*smoothstep(0.,.15,f);
}
vec3 studio(vec3 r,float rough){
 float s=rough*.9,dim=1./(1.+3.*rough);
 vec3 room=mix(vec3(.05,.05,.055),vec3(.3,.32,.36),smoothstep(-.3,.9,r.y));
 float key=softbox(r,normalize(keyDir),vec2(.45,.7),.22+s)*12.;
 float top=softbox(r,vec3(0.,.96,.28),vec2(1.4,.5),.45+s)*3.;
 float fill=softbox(r,normalize(vec3(-sign(keyDir.x+.0001)*.7,.05,.71)),vec2(.55,.9),.35+s)*3.;
 float right=softbox(r,normalize(vec3(.92,.12,-.3)),vec2(.16,1.3),.08+s)*14.;
 float left=softbox(r,normalize(vec3(-.95,.3,-.22)),vec2(.12,1.),.08+s)*7.;
 return room+((key+top+fill)*tint+right*vec3(.9,.95,1.)+left*vec3(1.,.96,.9))*dim;
}
vec3 film(vec3 c){return 1.-exp(-c);}
`;
if (gl) {
  const vs = `attribute vec3 pos; attribute vec3 normal; attribute float along; attribute vec2 lace;
uniform vec2 size; uniform vec3 view; uniform vec4 look; uniform vec4 vibration; uniform vec2 tilt; uniform float roll; uniform float hitPoint; uniform vec4 torn;
varying vec3 n; varying vec3 world; varying vec3 eye; varying float direction; varying vec2 inkUV; varying vec2 lap; varying float run;
vec3 rotate(vec3 p){p=vec3(p.x,p.y*cos(tilt.x)-p.z*sin(tilt.x),p.y*sin(tilt.x)+p.z*cos(tilt.x));p=vec3(p.x*cos(tilt.y)+p.z*sin(tilt.y),p.y,-p.x*sin(tilt.y)+p.z*cos(tilt.y));return vec3(p.x*cos(roll)-p.y*sin(roll),p.x*sin(roll)+p.y*cos(roll),p.z);}
void main(){
 vec3 p=pos; inkUV=vec2(.5+pos.x/${(inkExtent * 2).toFixed(3)},.5-pos.y/${(inkExtent * 2).toFixed(3)});
 float wave=sin(along*3.14159265)*sin(vibration.x*vibration.w-along*13.)*vibration.y;
 p.xy+=vec2(vibration.z,1.-vibration.z)*wave*.065;
 p.z+=wave*.045;
 p.z-=exp(-pow((along-hitPoint)*14.,2.))*exp(-vibration.x*12.)*vibration.y*.085;
 // A torn string stays in the racket, broken. torn is where along it the break
 // is, half the width of the gap its ends have sprung back by, which way they
 // spring, and whether it is torn at all. With the tension gone each loose end
 // lifts out of the bed and kicks to one side, the two ends opposite ways and
 // more the nearer the break; the rest of it lies slack, in a slight ripple.
 run=along;
 if(torn.w>.5){
  float d=along-torn.x,loose=1.-smoothstep(0.,.3,abs(d));
  vec2 across=vec2(vibration.z,1.-vibration.z);
  p.xy+=across*(sign(d)*torn.z*loose*loose*.15+sin(along*47.+torn.x*31.)*.011*(1.-loose));
  // Only a little out of the bed: much more and the lens puts them out of focus.
  p.z+=loose*loose*(.03+.05*loose);
 }
 // From far enough back a string is thinner than a pixel and would break up
 // into dots, so it is held at a hairline: look.w is the radius to add.
 p+=normal*look.w;
 p=rotate(p); world=p;
 p-=rotate(vec3(look.xy,0.)); eye=p;
 float perspective=18./(18.-p.z);
 vec2 pixel=vec2(view.x+p.x*view.z*perspective,view.y-p.y*view.z*perspective);
 gl_Position=vec4(pixel.x/size.x*2.-1.,1.-pixel.y/size.y*2.,-p.z*.03,1.);
 n=rotate(normal); direction=vibration.z; lap=lace;
}`;
  const fs = `precision highp float;
uniform sampler2D ink;
uniform vec3 keyDir; uniform vec3 glint; uniform vec4 lamp; uniform vec3 tint; uniform vec2 gloss; uniform vec2 pool; uniform vec2 contact; uniform vec4 torn;
varying vec3 n; varying vec3 world; varying vec3 eye; varying float direction; varying vec2 inkUV; varying vec2 lap; varying float run;
${STUDIO}void main(){
 // Nothing is drawn across the gap where a torn string's ends have parted.
 if(torn.w>.5&&abs(run-torn.x)<torn.y)discard;
 vec3 nn=normalize(n);
 // lamp is the strength of the key, the fill, the highlights and the ambient;
 // gloss is how tight the highlights are, and the exposure of the whole picture.
 float diffuse=max(dot(nn,normalize(keyDir)),0.)*lamp.x;
 float spec=pow(max(dot(nn,normalize(glint)),0.),52.*gloss.x)*lamp.z;
 float rim=pow(1.-abs(nn.z),3.);
 // The eye is 18 out from the middle of the picture. What a string shows of
 // the studio is squeezed across its width, as a bright line or two down it,
 // and the share that is reflected climbs steeply toward its edges.
 vec3 vv=normalize(vec3(-eye.xy,18.-eye.z)),back=reflect(-vv,nn);
 float fres=.05+.95*pow(1.-max(dot(nn,vv),0.),5.),old=max(0.,1.-shine);
 float radial=mix(nn.y,nn.x,direction);
 float grain=sin(radial*160.+sin(dot(world.xy,vec2(25.,31.)))*.8)*.003;
 float abrasion=pow(max(sin(dot(world.xy,vec2(184.,271.))),0.),28.)*.007;
 vec3 black=vec3(.007,.009,.012)*lamp.w+diffuse*vec3(.026,.03,.035)*tint;
 float glow=.28+.72*exp(-dot(world.xy-pool,world.xy-pool)*.045);
 // A torn string has lost its polish along with its tension: its highlights
 // are dulled and spread. That also keeps the bright line down a string, which
 // is a pixel wide from here, from breaking into dots on one that hangs askew.
 float slack=step(.5,torn.w);
 vec3 color=black+spec*vec3(.48,.51,.55)*tint*glow*old*(1.-.6*slack)
  +studio(back,.09/gloss.x+.3*slack)*fres*lamp.z*shine*.6*(.45+.55*glow)*(1.+.25*slack)
  +rim*.038*lamp.w*(.4+.6*old)+grain*.5+abrasion*.6;
 // Stretched past its limit the string has gone pale and matt, the way nylon
 // does, so a torn one shows up against the black of the others.
 color+=slack*(vec3(.016,.017,.018)*lamp.w+diffuse*vec3(.07,.072,.075)*tint);
 vec4 paint=texture2D(ink,inkUV);
 color=mix(color,paint.rgb*(.35+.65*diffuse)+spec*.25+grain,paint.a);
 // Contact shadows. Where two things touch, neither sees much of the room, and
 // it is that darkening that makes them look as if they do touch. A string is
 // shut in twice over: at every crossing, the one underneath far more than the
 // one on top, and at its ends, where it runs in under the wall of the beam.
 // lap.x counts crossings along the string and is whole at each one, and lap.y
 // is how many there are to a unit of length, so their ratio is a distance;
 // contact.y is how far the shadow of a crossing reaches.
 float away=abs(fract(lap.x+.5)-.5)/max(lap.y,.0001);
 float onTop=step(0.,cos(lap.x*3.14159265)*(direction*2.-1.));
 float pinch=exp(-away*away/(contact.y*contact.y))*mix(.8,.3,onTop)*step(.0001,lap.y);
 vec2 at=vec2(inkUV.x-.5,.5-inkUV.y)*${(inkExtent * 2).toFixed(3)};
 float wall=pow(pow(abs(at.x)/${(HEAD.a - HEAD.band).toFixed(4)},${HEAD.n.toFixed(2)})+pow(abs(at.y)/${(HEAD.b - HEAD.band).toFixed(4)},${HEAD.n.toFixed(2)}),${(1 / HEAD.n).toFixed(5)});
 float mouth=pow(smoothstep(.93,1.,wall),1.5)*.6;
 color*=clamp(1.-contact.x*(pinch+mouth),.12,1.);
 gl_FragColor=vec4(film(color*gloss.y),clamp(.5+eye.z/16.,0.,1.));
}`;
  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  try {
    program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, vs));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Shader link failed');
    gl.useProgram(program);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [name, size, offset] of [
      ['pos', 3, 0],
      ['normal', 3, 12],
      ['along', 1, 24],
      ['lace', 2, 28],
    ]) {
      const a = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, size, gl.FLOAT, false, 36, offset);
    }
    loc = {};
    for (const name of [
      'size',
      'view',
      'look',
      'vibration',
      'tilt',
      'roll',
      'hitPoint',
      'torn',
      'ink',
      'pool',
      'contact',
      ...LIGHT,
    ])
      loc[name] = gl.getUniformLocation(program, name);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  } catch (e) {
    $('#hint').textContent = 'The string renderer could not start. Try another browser.';
    program = null;
  }
} else $('#hint').textContent = 'WebGL is unavailable. You can still play with A S D F G H J K.';
// Lit sphere billboards share the string camera. Each strike owns its bounce.
const balls = [];
let ballProgram,
  ballBuffer,
  ballLoc,
  ballPosition,
  ballTexture,
  ballTextureReady = false;
if (gl && program) {
  const bv = `attribute vec2 corner;uniform vec2 viewport;uniform vec2 center;uniform vec2 radius;varying vec2 uv;void main(){uv=corner;vec2 p=center+corner*radius;gl_Position=vec4(p.x/viewport.x*2.-1.,1.-p.y/viewport.y*2.,0.,1.);}`;
  const bf = `precision highp float;varying vec2 uv;uniform float opacity;uniform float spin;uniform float shadow;uniform sampler2D photo;uniform float usePhoto;
 float noise(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
 void main(){float rr=dot(uv,uv);if(rr>1.)discard;
 if(shadow>.5){gl_FragColor=vec4(0.,0.,0.,pow(1.-rr,2.)*.55*opacity);return;}
 vec3 n=vec3(uv.x,-uv.y,sqrt(max(0.,1.-rr)));
 if(usePhoto>.5){
  // Full visible rotation, with a small off-axis tumble of the photographed hemisphere.
  float angle=sin(spin*.7)*.13;
  vec3 rolled=vec3(n.x*cos(spin)-n.y*sin(spin),n.x*sin(spin)+n.y*cos(spin),n.z);
  vec3 surface=vec3(rolled.x*cos(angle)+rolled.z*sin(angle),rolled.y,-rolled.x*sin(angle)+rolled.z*cos(angle));
  vec2 photoUV=vec2(.505,.506)+vec2(surface.x,-surface.y)*.437;
  vec3 photographed=texture2D(photo,photoUV).rgb;
  float edge=1.-smoothstep(.982,1.,rr);
  gl_FragColor=vec4(photographed,opacity*edge);return;
 }
 vec3 q=vec3(n.x*cos(spin)+n.z*sin(spin),n.y,-n.x*sin(spin)+n.z*cos(spin));
 q=vec3(q.x,q.y*.866-q.z*.5,q.y*.5+q.z*.866);
 float seam=abs(q.y-.44*cos(2.*atan(q.z,q.x)));
 float line=1.-smoothstep(.022,.058,seam);
 float felt=noise(floor(n*280.))*.12+noise(floor(n*600.))*.035;
 vec3 color=mix(vec3(.64,.78,.045),vec3(.88,.89,.72),line);
 float light=.19+.81*max(dot(n,normalize(vec3(-.5,.65,1.))),0.);
 color*=light*(.92+felt);color+=pow(max(dot(n,normalize(vec3(-.35,.45,1.))),0.),28.)*.14;
 float edge=1.-smoothstep(.975,1.,rr);gl_FragColor=vec4(color,opacity*edge);
 }`;
  try {
    const compile = (type, source) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
      return sh;
    };
    ballProgram = gl.createProgram();
    gl.attachShader(ballProgram, compile(gl.VERTEX_SHADER, bv));
    gl.attachShader(ballProgram, compile(gl.FRAGMENT_SHADER, bf));
    gl.linkProgram(ballProgram);
    if (!gl.getProgramParameter(ballProgram, gl.LINK_STATUS)) throw Error('Ball shader link');
    ballPosition = gl.getAttribLocation(ballProgram, 'corner');
    ballLoc = {};
    for (const key of [
      'viewport',
      'center',
      'radius',
      'opacity',
      'spin',
      'shadow',
      'photo',
      'usePhoto',
    ])
      ballLoc[key] = gl.getUniformLocation(ballProgram, key);
    ballBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ballBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]),
      gl.STATIC_DRAW,
    );
  } catch (e) {
    ballProgram = null;
  }
}
// The maker's mark, drawn once into a canvas and sampled by the frame shader.
// Canvas x runs along the hoop and y across the beam, so the word reads along
// the frame the way a model name does on a real racket. The wide tracking is
// period: sporting goods of that era set their names loose.
const markCanvas = document.createElement('canvas');
function drawMark(word) {
  const c = markCanvas.getContext('2d'),
    font = '700 96px Futura, "Avenir Next", "Helvetica Neue", Arial, sans-serif',
    tracking = 26,
    pad = 8;
  // Nothing to print: the frame is left bare, pinstripes and all.
  markCanvas.blank = !word.trim();
  if (markCanvas.blank) word = ' ';
  c.font = font;
  let span = -tracking;
  for (const ch of word) span += c.measureText(ch).width + tracking;
  // The canvas is cut to the letters, so the size the mark is set at is the
  // height of the letters and not of some box with air around them.
  const ink = c.measureText(word),
    up = Math.max(1, Math.ceil(ink.actualBoundingBoxAscent)),
    down = Math.max(0, Math.ceil(ink.actualBoundingBoxDescent));
  // Sizing the canvas clears it, and drops the font with everything else.
  markCanvas.width = Math.max(1, Math.ceil(span)) + 2 * pad;
  markCanvas.height = up + down + 2 * pad;
  // How much of the canvas's height the letters fill.
  markCanvas.fill = (up + down) / markCanvas.height;
  c.font = font;
  c.fillStyle = '#fff';
  let x = pad;
  for (const ch of word) {
    c.fillText(ch, x, pad + up);
    x += c.measureText(ch).width + tracking;
  }
}
drawMark(S.markText);
/** Draw the white finish's artwork from the design in use and hand it to the
 *  frame shader, the hoop's strip and the legs': once at the start, and again
 *  whenever the design page, open in another tab or window, changes the
 *  design. */
function loadSkin() {
  if (!skinTexture) return;
  const design = SKIN.read(),
    most = Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE));
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  for (const [unit, texture, strip, width] of [
    [gl.TEXTURE5, skinTexture, 'hoop', most],
    [gl.TEXTURE6, legTexture, 'legs', most / 2],
  ]) {
    gl.activeTexture(unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      SKIN.draw(width, design, strip),
    );
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
}
addEventListener('storage', event => {
  if (event.key === SKIN.STORE || event.key === null) loadSkin();
});
function loadMark() {
  if (!markTexture) return;
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, markTexture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, markCanvas);
}
/** Where the mark sits, for the frame shader. `badge` is where along the frame
 *  it is centred, half of what it spans there, half its height across the beam
 *  and which way up it reads. Round the hoop the first two are angles; down a
 *  leg they are in the leg's own measure of distance. `site` is which part it
 *  is on (0 the hoop, 1 a leg), which leg (-1 left, 1 right, 0 both), how far
 *  off the middle of the beam, and whether the hoop carries a twin opposite.
 *  `gap` is how far either side of it the pinstripes stop, if the letters come
 *  close enough to run into them. */
function markPlace() {
  // `markSize` is the height of the letters as a share of the beam's width, and
  // across the beam the shader counts from -1 at the inside edge to 1 outside.
  const half = S.markSize / markCanvas.fill,
    shape = markCanvas.width / markCanvas.height,
    turn = S.markFlip ? -1 : 1,
    crowded = S.mark > 0 && !markCanvas.blank && S.markSize + Math.abs(S.markAcross) > 0.4;
  if (S.markOn !== 'hoop' && THROAT.walk) {
    // The leg widens on the way down, so the word is sized to the beam where
    // its middle falls.
    const walk = THROAT.walk,
      s = (S.markDown / 100) * walk[walk.length - 1][0];
    let i = 1;
    while (i < walk.length - 1 && walk[i][0] < s) i++;
    const [s0, b0] = walk[i - 1],
      [s1, b1] = walk[i],
      band = b0 + (b1 - b0) * Math.min(1, Math.max(0, (s - s0) / (s1 - s0 || 1))),
      spread = (half * band * shape) / LEG_RUN;
    return {
      badge: [LEG_BASE + s / LEG_RUN, spread, half, turn],
      site: [1, S.markTwin ? 0 : S.markOn === 'left' ? -1 : 1, S.markAcross, 0],
      gap: crowded ? spread * 1.08 : -1,
    };
  }
  const at = rad(S.markAt),
    hoop = t => {
      const c = Math.cos(t),
        s = Math.sin(t),
        r = (Math.abs(c / HEAD.a) ** HEAD.n + Math.abs(s / HEAD.b) ** HEAD.n) ** (-1 / HEAD.n);
      return [r * c, r * s];
    },
    p = hoop(at - 0.01),
    q = hoop(at + 0.01),
    // The hoop is not a circle, so how far a degree carries depends on where.
    perRadian = Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.02,
    spread = (half * HEAD.band * shape) / perRadian;
  return {
    // Above the middle of the hoop it is turned over, to be the right way up
    // there too.
    badge: [at, spread, half, (Math.sin(at) > 0.02 ? -1 : 1) * turn],
    site: [0, 0, S.markAcross, S.markTwin ? 1 : 0],
    gap: crowded ? spread * 1.08 : -1,
  };
}
// The head: a tube swept around the outline the stringbed is inscribed in. It
// shares the string camera, so it tilts and takes perspective with the bed.
let frameProgram,
  frameBuffer,
  frameLoc,
  frameCount,
  frameBare,
  markTexture,
  skinTexture,
  legTexture;
// Builds the frame's mesh and hands it to the card.
let loadFrame = () => {};
if (gl) {
  // Lets the frame shader ask how big a pixel is, which is what keeps the fine
  // wear from breaking up. Without it the shader assumes a middling size.
  gl.getExtension('OES_standard_derivatives');
  const fv = `attribute vec3 pos; attribute vec3 normal; attribute vec2 sect; attribute vec2 part; attribute vec3 dent;
uniform vec2 size; uniform vec3 view; uniform vec2 look; uniform vec2 tilt; uniform float roll; uniform float swell; uniform float bore;
varying vec3 n; varying vec3 world; varying vec3 eye; varying vec2 cs; varying vec2 kin;
vec3 rotate(vec3 p){p=vec3(p.x,p.y*cos(tilt.x)-p.z*sin(tilt.x),p.y*sin(tilt.x)+p.z*cos(tilt.x));p=vec3(p.x*cos(tilt.y)+p.z*sin(tilt.y),p.y,-p.x*sin(tilt.y)+p.z*cos(tilt.y));return vec3(p.x*cos(roll)-p.y*sin(roll),p.x*sin(roll)+p.y*cos(roll),p.z);}
void main(){
 // The knocks in the outline are kept apart from the clean shape, so how
 // beaten the frame is can be turned up and down with the rest of its wear.
 // A grommet keeps the same attribute for another purpose: the way out from
 // its middle, so that how fat it is can follow how fat the strings are drawn.
 vec3 p=rotate(pos+dent*mix(swell,bore,step(2.5,part.x))-vec3(look,0.)); eye=p;
 float perspective=18./(18.-p.z);
 vec2 pixel=vec2(view.x+p.x*view.z*perspective,view.y-p.y*view.z*perspective);
 gl_Position=vec4(pixel.x/size.x*2.-1.,1.-pixel.y/size.y*2.,-p.z*.03,1.);
 n=rotate(normal); world=pos; cs=sect; kin=part;
}`;
  const ff = `#ifdef GL_OES_standard_derivatives
#extension GL_OES_standard_derivatives : enable
#define FW(x) fwidth(x)
#else
#define FW(x) .02
#endif
precision highp float;
uniform sampler2D mark; uniform vec3 accent; uniform vec3 finish; uniform vec4 badge; uniform vec4 site; uniform vec3 paint; uniform sampler2D skin; uniform sampler2D legs; uniform float coat; uniform vec3 plastic; uniform vec2 craze; uniform float contact;
uniform vec3 keyDir; uniform vec3 glint; uniform vec4 lamp; uniform vec3 tint; uniform vec2 gloss;
varying vec3 n; varying vec3 world; varying vec3 eye; varying vec2 cs; varying vec2 kin;
${STUDIO}float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float hash3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
// Smooth noise through the solid of the frame, so it has no seam anywhere and
// is the same size on every face.
float noise3(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash3(i),hash3(i+vec3(1.,0.,0.)),f.x),mix(hash3(i+vec3(0.,1.,0.)),hash3(i+vec3(1.,1.,0.)),f.x),f.y),
  mix(mix(hash3(i+vec3(0.,0.,1.)),hash3(i+vec3(1.,0.,1.)),f.x),mix(hash3(i+vec3(0.,1.,1.)),hash3(i+vec3(1.,1.,1.)),f.x),f.y),f.z);
}
float fbm(vec3 p){float a=.5,sum=0.;for(int i=0;i<4;i++){sum+=a*noise3(p);p=p*2.03+7.1;a*=.5;}return sum/.9375;}
// Smooth noise laid along the beam instead: p.x counts round the hoop and p.y
// round the section, and it repeats after per of each, so it joins up with
// itself where the angles wrap. sd picks which noise.
float pnoise(vec2 p,vec2 per,float sd){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(mod(i,per)+sd),hash(mod(i+vec2(1.,0.),per)+sd),f.x),
  mix(hash(mod(i+vec2(0.,1.),per)+sd),hash(mod(i+vec2(1.,1.),per)+sd),f.x),f.y);
}
// A line thinner than a pixel from most distances, so it is drawn by how much
// of the pixel it covers, and let go altogether once the pattern it belongs to
// is too fine to tell apart. d is the distance from its middle, wide half its
// width and px the size of a pixel, all in the pattern's own units.
float hairline(float d,float wide,float px,float lost){
 return clamp((wide-d)/px+.5,0.,1.)*min(1.,2.*wide/px)*smoothstep(lost,lost*.35,px);
}
// One family of scratches. m lanes run round the section, drifting k lanes
// across for each turn of the hoop, which sets their angle; each lane is cut
// into n pieces a turn and only the share keep of them is a scratch. No two
// are alike: each starts and stops where it likes within its piece, leans a
// little off the lane's line, bows, and has its own width and depth.
float scratches(float t,float vt,float m,float k,float n,float keep,float sd){
 float c=vt*m+k*t,lane=mod(floor(c),m);
 float x=t*n+floor(hash(vec2(lane,k+7.)+sd)*n),piece=mod(floor(x),n),f=fract(x);
 float h1=hash(vec2(piece,lane+m)+sd),h2=hash(vec2(lane+3.,piece)+sd),h3=hash(vec2(piece+11.,lane)+sd);
 float a0=h2*.45,a1=a0+mix(.18,1.-a0,h3);
 float d=fract(c)-.5-(h2-.5)*.4-(f-.5)*(h3-.5)*.3-sin(f*3.14159)*(fract(h1*7.)-.5)*.2;
 return smoothstep(1.-keep,1.,h1)*(.45+.55*h2)*hairline(abs(d),.03+.08*h3*h3,FW(c),.9)
  *smoothstep(a0,a0+.06,f)*smoothstep(a1,a1-.06,f);
}
vec2 hash2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
// Cracks. Lacquer crazes along the borders of a field of scattered cells, so
// that is what this finds: in x how far this point is from the nearest border,
// in cells, and in y a number that is the same all the way along that border
// and different for the next, which is what lets some borders crack and their
// neighbours not. Laid along the beam and wrapping like pnoise.
vec2 crackle(vec2 p,vec2 per,float sd){
 vec2 i=floor(p),f=fract(p),mg=vec2(0.),mr=vec2(0.);
 float md=8.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 g=vec2(float(x),float(y)),r=g+.15+.7*hash2(mod(i+g,per)+sd)-f;
  float d=dot(r,r);
  if(d<md){md=d;mr=r;mg=g;}
 }
 md=8.;
 float id=0.;
 vec2 own=mod(i+mg,per);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 g=mg+vec2(float(x),float(y)),next=mod(i+g,per),r=g+.15+.7*hash2(next+sd)-f;
  if(dot(mr-r,mr-r)>.00001){
   float d=dot(.5*(mr+r),normalize(r-mr));
   if(d<md){md=d;id=fract(hash(own+next+sd)+hash(own*next+sd+3.));}
  }
 }
 return vec2(md,id);
}
void main(){
 vec3 nn=normalize(n);
 // A key from the upper left and a weak fill from the lower right. The faces of
 // a box beam only read as faces if they take the light at visibly different
 // strengths, so there is no wrap-around term to even them out.
 float diffuse=max(dot(nn,normalize(keyDir)),0.)*lamp.x;
 float fill=max(dot(nn,normalize(vec3(.55,-.35,.5))),0.)*lamp.y;
 float lit=max(dot(nn,normalize(glint)),0.);
 float spec=pow(lit,42.*gloss.x)*lamp.z;
 float rim=pow(1.-abs(nn.z),2.2);
 // What the surface reflects, and how much of it: lacquer gives back a
 // twenty-fifth of what it faces square on and nearly all of it at a glancing
 // angle, which is why the edges of a gloss black frame are where the light is.
 // shine brings the studio in, and takes out in step the single highlight
 // and the painted line of light on the chamfers that stood in for it.
 vec3 vv=normalize(vec3(-eye.xy,18.-eye.z)),back=reflect(-vv,nn);
 float fres=.04+.96*pow(1.-max(dot(nn,vv),0.),5.),old=max(0.,1.-shine);
 float v=atan(cs.y,cs.x);
 // kin.x says which part this is: 0 the hoop, 1 a leg of the throat, 2 the grip
 // and 3 the plastic fitted to the hoop, which is the bumper over the tip where
 // kin.y is 1 and a grommet where it runs from -1 at the wall to 0 at its mouth.
 if(kin.x>2.5){
  float guard=step(.5,kin.y);
  // Moulded plastic: black, but satin where the lacquer is gloss, so it takes
  // the studio as a wide soft sheen and never as a clean line.
  vec3 pl=vec3(.0055,.0055,.006)*lamp.w+(diffuse*vec3(.026,.026,.027)+fill*vec3(.006))*tint;
  // On the white racket the plastic is coloured, and takes the light as the
  // paint does. plastic is its colour, and nothing at all on the black one.
  // The bumper is left off the white racket altogether: its strip stood out
  // along the tip as a grey band, and the white frame is meant to show its
  // artwork right to the edge. Only the grommets are there, in their colour.
  if(coat*guard>.5)discard;
  vec3 hue=plastic;
  pl+=hue*(.1*lamp.w+.58*diffuse+.1*fill)*tint;
  pl+=studio(back,.36)*fres*lamp.z*shine*.75+pow(lit,12.)*.02*lamp.z*old;
  // The bumper is there to be scraped, and it shows it: the plastic goes pale
  // and matt along the outside, in streaks down its length, and it is the tip
  // that takes most of it.
  vec3 here=world+craze.y*vec3(.31,.57,.19);
  float turn=atan(world.y,world.x);
  float graze=smoothstep(.2,1.,cs.x)*(.45+.55*pow(max(sin(turn),0.),3.))*(.35+1.3*fbm(here*8.))*finish.x;
  float streaks=pnoise(vec2(turn*.15915494*64.,v*.15915494*44.),vec2(64.,44.),craze.y);
  float scuffed=guard*smoothstep(.34,.6,graze+(streaks-.5)*.12*step(.001,finish.x));
  pl=mix(pl,(vec3(.012)*lamp.w+diffuse*vec3(.075,.075,.073)*tint)*(.7+.6*streaks),scuffed*.85);
  // A grommet stands in the shadow of the wall it comes out of.
  pl*=1.-contact*(1.-guard)*.65*(1.-smoothstep(-1.,-.25,kin.y));
  gl_FragColor=vec4(film(pl*gloss.y),clamp(.5+eye.z/16.,0.,1.));return;
 }
 // kin.x says which part this is: 0 the hoop, 1 a leg of the throat, 2 the grip.
 if(kin.x>1.5){
  // One strip of leather wound up the handle. Each turn laps the one below, so
  // a band runs from a tucked edge to a proud one and the seam between two
  // bands is a shadow line climbing round the grip. The tape covers all of it,
  // from the collar under the throat to the flare at the butt.
  float wrapped=step(${GRIP.wrap[1].toFixed(3)},world.y)*step(world.y,${GRIP.wrap[0].toFixed(3)});
  float w=fract(world.y*2.4+v*.15915494);
  float seam=(1.-smoothstep(0.,.07,w))*wrapped;
  float grainy=.75+.5*hash(floor(vec2(world.y*190.,v*24.)));
  float hide=mix(1.,(.7+.6*w)*grainy,wrapped);
  // Use shows on a grip as polish: where the hand closes on it the leather is
  // pressed smooth and darkened, and it shines where the rest stays matt.
  float held=smoothstep(-5.8,-6.3,world.y)*smoothstep(-7.7,-7.3,world.y)*wrapped;
  float polish=held*smoothstep(.3,.7,fbm(world*vec3(7.,3.,7.)+craze.y*.37))*min(finish.x,2.)*.5;
  hide=mix(hide,.85,polish);
  vec3 g=(vec3(.0045,.0042,.004)*lamp.w+(diffuse*vec3(.03,.028,.026)*hide+fill*vec3(.006,.006,.0065))*tint)*(1.-.7*seam)*(1.-.3*polish);
  float sheen=pow(lit,mix(30.,9.,wrapped)*gloss.x)*lamp.z;
  g+=sheen*vec3(.05,.05,.052)*tint*mix(1.,.22,wrapped)*(1.+polish)*old;
  // Grip tape is matt: it scatters nearly all of what it reflects, so the
  // studio shows on it only as a faint, wide lightening and never as a shine,
  // even where the hand has worn it smooth.
  g+=studio(back,mix(.18,.85,wrapped)-.06*polish)*fres*lamp.z*shine*mix(1.,.14,wrapped)*(1.-.5*seam);
  float trim=1.-smoothstep(.012,.022,abs(world.y-(${(GRIP.wrap[1] - 0.02).toFixed(3)})));
  g=mix(g,g*.3+accent,trim*.9);
  // The top of the collar sits in the shadow of the legs coming down into it.
  g*=1.-contact*.25*smoothstep(-5.24,-5.17,world.y);
  gl_FragColor=vec4(film(g*gloss.y),clamp(.5+eye.z/16.,0.,1.));return;
 }
 // Around the hoop the lay-up and the wear are measured by angle. Down a leg
 // there is no angle to speak of, so kin.y carries distance along it instead,
 // in the same units, and the grain keeps its size from one part to the next.
 float leg=step(.5,kin.x);
 float u=mix(atan(world.y,world.x),kin.y,leg);
 // A woven lay-up: two tow families crossing at about four millimetres each,
 // which is the fine diagonal grain graphite has close up.
 float weave=(pow(max(sin(u*210.+v*9.),0.),6.)+pow(max(sin(u*210.-v*9.),0.),6.))*.0045;
 // The chamfers run a line of light down the length of the hoop the way the
 // edges of a box beam do, falling away to nothing across the flat faces.
 float chamfer=pow(abs(cs.x*cs.y),6.);
 // Wear. Everything is keyed to the unrotated frame, so the marks stay put as
 // it tilts, and none of it has a hard cell edge: the shapes come out of smooth
 // noise and are softened by how much of a pixel they cover, so they hold up
 // at any distance instead of breaking into blocks. finish.x is how much use
 // the racket has had: nothing at 0, a season at 1.
 // craze.y picks the pattern: every draw of chance below is taken from it, so a
 // different number is a different racket with the same amount of use.
 float sd=craze.y,used=finish.x,vt=v*.15915494;
 // The two legs are the same shape, and would otherwise wear alike.
 float t=u*.15915494+leg*step(0.,world.x)*3.3;
 vec3 here=world+sd*vec3(.31,.57,.19);
 // Where the wear falls is settled by lot round the hoop: slow curves that say
 // how much of each kind this stretch gets.
 float lotA=pnoise(vec2(t*7.,.5),vec2(7.,1.),sd+1.),lotB=pnoise(vec2(t*11.,.5),vec2(11.,1.),sd+2.);
 float lotC=pnoise(vec2(t*17.,.5),vec2(17.,1.),sd+3.),lotD=pnoise(vec2(t*23.,.5),vec2(23.,1.),sd+4.);
 // Damage lands mostly where a racket gets knocked, the two sides and the tip,
 // but unevenly, and now and then somewhere it had no business being.
 float knocks=mix((.4+.6*max(pow(abs(cos(u)),3.),pow(max(sin(u),0.),4.)))*(.4+1.2*lotA)
  +.5*smoothstep(.62,.85,lotB),.25+.7*lotA,leg);
 // The shine goes first. Handling takes it off in patches long before
 // anything is scratched.
 float dull=smoothstep(.38,.7,fbm(here*5.))*min(used,2.)*.5;
 // Once it has a studio to reflect, the paint gives up half of its matt
 // shading: lacquer that black is nearly all reflection.
 vec3 base=vec3(.005,.0055,.0065)*lamp.w+(diffuse*vec3(.032,.034,.036)+fill*vec3(.007,.008,.0095))*tint*(1.-.5*min(shine,1.));
 vec3 color=base+(spec*(1.-.6*dull)*vec3(.3,.32,.34)*tint+chamfer*vec3(.052,.055,.061)*lamp.z)*old
  +studio(back,.05/gloss.x+.5*dull)*fres*lamp.z*shine+rim*.004*lamp.w+weave;
 // The other coat: white paint with its artwork, in place of the black. The
 // strip is wrapped with its length round the hoop from the foot, or down each
 // leg, and its height across the beam from the inside wall to the outside,
 // the same on the back as on the front. Paint takes the light as paint does;
 // the lacquer over it keeps some of what the black reflected.
 if(coat>.5){
  // Round the hoop the angle jumps once, at the left-hand side, and a texture
  // read across a jump comes out as a smeared line. So it is read twice, the
  // second time with the jump moved to the right-hand side, and each half of
  // the hoop takes the reading that is smooth there.
  float ringA=(atan(world.y,world.x)+1.5707963)*.15915494,ringB=(atan(-world.y,-world.x)+4.7123890)*.15915494;
  // Those are shares of a full turn, and the hoop is not a circle: equal
  // angles are longer steps at the tip and the foot than at the sides. The
  // strip is laid by distance, so that nothing on it is stretched; this is the
  // share of the way round by distance for a share by angle.
  #define ROUND(u) (u${ARC.terms
    .map(
      (a, k) =>
        `${a < 0 ? '-' : '+'}${Math.abs(a).toFixed(6)}*sin(${(4 * Math.PI * (k + 1)).toFixed(5)}*(u))`,
    )
    .join('')})
  ringA=ROUND(ringA);ringB=ROUND(ringB);
  // The legs have artwork of their own, so that nothing on the hoop is said
  // again on a leg. The two share one strip, shorter than the hoop's and at
  // the same scale: the left leg runs down it from its start, and the right
  // leg up it to its end, so that what is on them reads the way round that the
  // hoop reads.
  float down=(kin.y-4.)*${JOIN.rate.toFixed(4)};
  float legway=mix(${(SKIN.LONG / SKIN.LEG.long).toFixed(4)}*down,1.-${(SKIN.LONG / SKIN.LEG.long).toFixed(4)}*down,step(0.,world.x));
  // Across the beam the strip is laid flat over the box it is: a quarter of
  // its height down the inside wall, half across the face, a quarter down the
  // outside wall, each at an even pace.
  float across=.5+.25*cs.x+.25*sign(cs.x)*(1.-abs(cs.y));
  // A strip is a card of two halves: the front of the racket in the top half,
  // and the back in the bottom half, laid the other way up, so that the two
  // meet along the middle of the outside wall. Each half is read where it is
  // smooth and the side the surface is on takes its own.
  float front=step(0.,world.z);
  vec2 rows=vec2(1.-across*.5,across*.5);
  #define READ(card,along) mix(texture2D(card,vec2(along,rows.x)).rgb,texture2D(card,vec2(along,rows.y)).rgb,front)
  vec3 art=mix(mix(READ(skin,ringB),READ(skin,ringA),step(0.,world.x)),READ(legs,legway),leg);
  // The hoop carries its artwork all the way round. A leg lies against the
  // hoop for a little way below where it joins it, and is plain down to there;
  // it carries its own from there on.
  float plain=leg*(1.-smoothstep(.028-.003,.028+.003,down));
  art=mix(art,vec3(.957,.953,.933),plain);
  art*=art;
  color=art*(.12*lamp.w+.62*diffuse+.1*fill)*tint*(1.-.25*dull)+(color-base)*.55;
 }
 // Then the paint goes where the head scrapes the court: along the outside
 // edge, most at the tip and some at either side, with the odd scrape
 // elsewhere, creeping in across the face behind a ragged front. Rubbed thin
 // first, then through to the lay-up.
 float reach=max(max(pow(max(sin(u),0.),3.)*(.3+1.4*lotB),.5*pow(abs(cos(u)),8.)*(.2+1.8*lotC)),
  .8*smoothstep(.7,.9,lotD))*(1.-leg);
 float outer=smoothstep(-.1,1.,cs.x);
 float streak=pnoise(vec2(t*64.,vt*44.),vec2(64.,44.),sd);
 float worn=outer*outer*reach*(.4+1.2*fbm(here*11.))*used+(streak-.5)*.1*step(.001,used);
 float thin=smoothstep(.3,.62,worn);
 float bare=smoothstep(.6,.68,worn);
 // Chips come off the corners of the beam, which are what meets things, in
 // ragged flakes rather than squares, and more of them where the knocks land.
 float grit=.7*noise3(here*46.)+.3*noise3(here*113.+3.7);
 float level=.9-.21*smoothstep(.04,.28,chamfer)*knocks*sqrt(used)-(noise3(here*3.1)-.5)*.1*step(.001,used);
 float chip=smoothstep(level-FW(grit),level+FW(grit),grit)*step(.001,used);
 // Scratches: long ones down the length of the beam, the way a racket gets
 // dragged, and shorter families cutting across them at their own angles. They
 // come in clusters, some stretches of the hoop marked and others clean.
 float marked=(.25+.75*smoothstep(.3,.7,fbm(here*2.3+11.)))*knocks;
 float more=min(used,3.);
 float hair=(scratches(t,vt,62.,0.,40.,.1*more,sd)+scratches(t,vt,70.,170.,90.,.08*more,sd+5.)*.8
  +scratches(t,vt,58.,-260.,130.,.07*more,sd+9.)*.7+scratches(t,vt,46.,61.,23.,.06*more,sd+13.)
  +scratches(t,vt,84.,-95.,170.,.07*more,sd+17.)*.6)*marked*min(used,1.5);
 // And cracks in the lacquer, in two sizes: a fine crazing a few millimetres
 // across, and longer ones that wander across the beam. Only some borders of
 // the cell field crack, so they show as broken, branching hairlines and not as
 // a net; more of them where the frame is stressed, which is round the throat
 // and wherever it is knocked, and in clusters besides. The field is bent first
 // so that no crack runs dead straight.
 float stress=mix(max(smoothstep(.45,.9,-sin(u)),.7*knocks),1.-smoothstep(4.,4.9,kin.y),leg);
 float amount=craze.x*min(sqrt(used),1.6);
 vec2 bend=vec2(noise3(here*9.),noise3(here*9.+31.))-.5;
 // The cells are longer across the beam than along it, so most of their
 // borders run across: a frame flexes along its length and cracks the other way.
 vec2 pf=vec2(t*242.,vt*6.),pc=vec2(t*110.,vt*2.);
 vec2 fine=crackle(pf+bend*vec2(.9,.4),vec2(242.,6.),sd);
 vec2 wide=crackle(pc+bend*vec2(.5,.2)+(vec2(noise3(here*2.7+3.),noise3(here*2.7+9.))-.5)*vec2(.7,.3),vec2(110.,2.),sd+9.);
 float crack=max(
  hairline(fine.x,.011,max(FW(pf.x),FW(pf.y)),.5)*.8
   *step(fine.y,amount*(.03+.45*smoothstep(.4,.7,fbm(here*1.7+5.))*(.35+.9*stress))),
  hairline(wide.x,.006,max(FW(pc.x),FW(pc.y)),.25)
   *step(wide.y,amount*(.02+.3*smoothstep(.35,.7,fbm(here*.9+13.))*(.3+stress))));
 // Paint goes on before the wear, so scratches cut across the pinstripes and
 // the lettering the way they do on a frame that has seen use.
 // The pinstripes are on both faces of the beam; the lettering only on the
 // front, since read from behind it would run backwards.
 float front=smoothstep(.45,.8,cs.y);
 float face=smoothstep(.45,.8,abs(cs.y));
 // How far along the frame this is from the middle of the maker's mark. Round
 // the hoop that is an angle, taken the short way, and where the mark has a
 // twin, from whichever is nearer: the mark or the same place on the other side
 // of the head. Down a leg it is distance. The two legs are mirror images, so
 // the right one counts it backwards, and the word reads from the left on both.
 float du=mod(u-badge.x+3.14159265,6.2831853)-3.14159265;
 float dv=mod(u+badge.x,6.2831853)-3.14159265;
 du=mix(du,dv,site.w*step(abs(dv),abs(du)));
 du=mix(du,(badge.x-u)*sign(world.x),site.x);
 // Whether this is the part the mark is on at all: site.x picks the hoop or
 // the legs, site.y one leg of the two, or neither in particular.
 float on=mix(1.-leg,leg*step(0.,world.x*site.y),site.x);
 // Two pinstripes down the length of the beam, one inside each edge of the
 // face. finish.z is how far either side of the mark they stand off.
 float broken=step(abs(du),finish.z)*step(0.,cs.y)*on;
 float stripe=(1.-smoothstep(.06,.12,abs(abs(cs.x)-.55)))*face*(1.-broken);
 // The pinstripes belong to the black coat; the white one has its own art.
 color=mix(color,color*.3+accent,stripe*.9*(1.-coat));
 // The mark runs along the frame: badge is where it is centred, half of what
 // it spans and half its height across the beam, and site.z how far off the
 // middle of the beam it sits. It reads left to right with its feet to the
 // outside; badge.w turns it over.
 vec2 duv=vec2(du/badge.y,(cs.x-site.z)/badge.z)*badge.w*.5+.5;
 float inside=step(0.,duv.x)*step(duv.x,1.)*step(0.,duv.y)*step(duv.y,1.)*on;
 float ink=texture2D(mark,vec2(duv.x,duv.y)).a*inside*front*finish.y;
 // It is matt paint over the lacquer: it takes the light the way paint does and
 // reflects none of the studio, which is what lifts it off a frame that is
 // nearly all reflection.
 color=mix(color,paint*(.12*lamp.w+.62*diffuse+.1*fill)*tint,ink*.92);
 // What shows where the paint is gone: the lay-up itself, greyer and matt,
 // with the grain of the abrasion running down the length of the beam.
 vec3 raw=(vec3(.014,.015,.016)*lamp.w+(diffuse*vec3(.07,.073,.077)+fill*vec3(.012,.013,.014))*tint)*(.75+.5*streak)+weave*2.;
 color=mix(color,color*.7+raw*.35,thin*(1.-bare)*.85);
 color=mix(color,raw+spec*vec3(.03)*tint,bare);
 color=mix(color,raw*1.2,chip);
 // A scratch is a groove, so it is brightest where it catches the light.
 // On white a scratch reads dark: it is dirt in a groove, not a glint.
 color+=hair*(1.-.7*bare)*(.2+.8*diffuse+3.*spec)*vec3(.045,.047,.05)*tint*(1.-coat);
 color*=1.-coat*.5*min(1.,hair);
 // A crack is finer than a scratch and whiter: the lacquer has let go either
 // side of it and the light gets in under the edges.
 color+=crack*(1.-bare)*(.3+.7*diffuse+3.*spec)*vec3(.055,.057,.06)*tint*(1.-coat);
 color*=1.-coat*.6*min(1.,crack);
 // Contact shadows, for the places the frame is shut in on itself. On the hoop
 // that is only its inside wall, which faces the strings. Where a leg comes out
 // of the hoop there is no shadow on the hoop at all: the two are one moulding
 // and nothing stands over the join, and a band of dark across the face there
 // read as dirt, plainly so on white paint. On a leg: a slight closing-in at its
 // root, its inner face as the two legs close on each other down the throat,
 // and its foot where it goes into the grip.
 float shut=mix(
  .3*(1.-smoothstep(-1.,-.55,cs.x)),
  max(max((1.-smoothstep(0.,.22,(kin.y-4.)*2.3))*.2,
   (1.-smoothstep(0.,.24,abs(world.x)-.1))*(1.-smoothstep(-.5,.4,cs.x))*.3),
   (1.-smoothstep(-5.18,-4.95,world.y))*.2),leg);
 color*=1.-contact*shut;
 gl_FragColor=vec4(film(color*gloss.y),clamp(.5+eye.z/16.,0.,1.));
}`;
  function frameShader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  try {
    frameProgram = gl.createProgram();
    gl.attachShader(frameProgram, frameShader(gl.VERTEX_SHADER, fv));
    gl.attachShader(frameProgram, frameShader(gl.FRAGMENT_SHADER, ff));
    gl.linkProgram(frameProgram);
    if (!gl.getProgramParameter(frameProgram, gl.LINK_STATUS)) throw Error('Frame shader link');
    frameLoc = {};
    for (const name of [
      'size',
      'view',
      'look',
      'tilt',
      'roll',
      'mark',
      'accent',
      'finish',
      'badge',
      'site',
      'paint',
      'skin',
      'legs',
      'coat',
      'plastic',
      'swell',
      'bore',
      'craze',
      'contact',
      ...LIGHT,
    ])
      frameLoc[name] = gl.getUniformLocation(frameProgram, name);
    const buildFrame = () => {
      const around = 240,
        round = 36,
        data = [];
      const ring = u => {
        const c = Math.cos(u),
          s = Math.sin(u);
        // Walked by angle rather than by the usual powers of sine and cosine, which
        // would bunch the rings at the four ends of the axes. The outward normal is
        // the gradient of the outline, which stays defined all the way round where
        // the tangent of that other form does not.
        const r = (Math.abs(c) ** HEAD.n + Math.abs(s) ** HEAD.n) ** (-1 / HEAD.n);
        const gx = (Math.sign(c) * Math.abs(r * c) ** (HEAD.n - 1)) / HEAD.a,
          gy = (Math.sign(s) * Math.abs(r * s) ** (HEAD.n - 1)) / HEAD.b,
          gl2 = Math.hypot(gx, gy);
        return { e: [HEAD.a * r * c, HEAD.b * r * s], nrm: [gx / gl2, gy / gl2] };
      };
      // The cross-section is a superellipse, |x|^edge + |y|^edge = 1, which at
      // a high edge is a box with tight corners. Its gradient gives normals that
      // hold steady across each face and turn hard at the chamfer, so the beam
      // catches the light in straight lines rather than as one soft tube.
      const section = (v, band = HEAD.band, depth = HEAD.depth, edge = HEAD.edge) => {
        const cv = Math.cos(v),
          sv = Math.sin(v);
        const x = Math.sign(cv) * Math.abs(cv) ** (2 / edge),
          y = Math.sign(sv) * Math.abs(sv) ** (2 / edge);
        const gx = (Math.sign(x) * Math.abs(x) ** (edge - 1)) / band,
          gy = (Math.sign(y) * Math.abs(y) ** (edge - 1)) / depth,
          len = Math.hypot(gx, gy) || 1;
        return { x, y, gx: gx / len, gy: gy / len };
      };
      // A used frame is not a clean sweep. Beating two high frequencies against
      // each other wanders the beam's thickness by a couple of pixels every
      // 150px or so, which dents the edges without making the hoop look wavy.
      // Integer frequencies, so the profile meets itself where the angle wraps.
      const ding = u => {
        const knocks =
          0.4 + 0.6 * Math.max(Math.abs(Math.cos(u)) ** 3, Math.max(Math.sin(u), 0) ** 4);
        return (
          1 +
          knocks *
            (0.07 * Math.sin(u * 23 + 1.7) * Math.sin(u * 61 + 4.2) +
              0.04 * Math.sin(u * 7) * Math.sin(u * 37))
        );
      };
      const at = (u, v) => {
        const { e, nrm } = ring(u),
          s = section(v),
          d = ding(u) - 1;
        return {
          p: [e[0] + HEAD.band * s.x * nrm[0], e[1] + HEAD.band * s.x * nrm[1], HEAD.depth * s.y],
          // How far the knocks move this point off the clean shape.
          d: [HEAD.band * d * s.x * nrm[0], HEAD.band * d * s.x * nrm[1], HEAD.depth * d * s.y],
          n: [s.gx * nrm[0], s.gx * nrm[1], s.gy],
          s: [s.x, s.y],
        };
      };
      for (let i = 0; i < around; i++)
        for (let j = 0; j < round; j++) {
          const u0 = (i / around) * Math.PI * 2,
            u1 = ((i + 1) / around) * Math.PI * 2,
            v0 = (j / round) * Math.PI * 2,
            v1 = ((j + 1) / round) * Math.PI * 2;
          for (const [u, v] of [
            [u0, v0],
            [u1, v0],
            [u1, v1],
            [u0, v0],
            [u1, v1],
            [u0, v1],
          ]) {
            const q = at(u, v);
            data.push(q.p[0], q.p[1], q.p[2], q.n[0], q.n[1], q.n[2], q.s[0], q.s[1], 0, 0, ...q.d);
          }
        }
      // Everything below the head is a stack of rings joined into a skin. A ring
      // is a box section set on a centre: `out` is the direction its width runs
      // in, in the plane of the head, and its depth runs straight out of it.
      const ringAt = (c, out, band, depth, edge, kind, run) =>
        Array.from({ length: round + 1 }, (_, j) => {
          const s = section((j / round) * Math.PI * 2, band, depth, edge);
          return [
            c[0] + band * s.x * out[0],
            c[1] + band * s.x * out[1],
            depth * s.y,
            s.gx * out[0],
            s.gx * out[1],
            s.gy,
            s.x,
            s.y,
            kind,
            run,
          ];
        });
      const skin = (rings, mirror) => {
        for (let i = 0; i < rings.length - 1; i++)
          for (let j = 0; j < round; j++)
            for (const q of [
              rings[i][j],
              rings[i + 1][j],
              rings[i + 1][j + 1],
              rings[i][j],
              rings[i + 1][j + 1],
              rings[i][j + 1],
            ])
              data.push(
                mirror * q[0],
                q[1],
                q[2],
                mirror * q[3],
                q[4],
                q[5],
                q[6],
                q[7],
                q[8],
                q[9],
                0,
                0,
                0,
              );
      };
      // A leg starts on the hoop's own centreline, heading the way the hoop is
      // heading there, so it grows out of the frame instead of butting into it,
      // and then follows the measured line: a Hermite curve through the points,
      // each tangent taken from its neighbours.
      {
        const t0 = Math.abs(THROAT.from) / HEAD.b,
          x0 = HEAD.a * (1 - t0 ** HEAD.n) ** (1 / HEAD.n),
          gx = (x0 / HEAD.a) ** (HEAD.n - 1) / HEAD.a,
          gy = -(t0 ** (HEAD.n - 1)) / HEAD.b,
          gl2 = Math.hypot(gx, gy);
        const pts = [[x0, THROAT.from], ...THROAT.line],
          last = pts.length - 1;
        const reach = Math.hypot(pts[1][0] - x0, pts[1][1] - THROAT.from);
        const tan = pts.map((q, i) =>
          i === 0
            ? [(gy / gl2) * reach, (-gx / gl2) * reach]
            : i === last
              ? [q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]]
              : [(pts[i + 1][0] - pts[i - 1][0]) / 2, (pts[i + 1][1] - pts[i - 1][1]) / 2],
        );
        const steps = 8,
          rings = [],
          walk = [];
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
              d = [6 * s * s - 6 * s, 3 * s * s - 4 * s + 1, -6 * s * s + 6 * s, 3 * s * s - 2 * s];
            const mix = (w, a) =>
              w[0] * pts[i][a] + w[1] * tan[i][a] + w[2] * pts[i + 1][a] + w[3] * tan[i + 1][a];
            const c = [mix(h, 0), mix(h, 1)],
              dir = [mix(d, 0), mix(d, 1)],
              dl = Math.hypot(dir[0], dir[1]);
            travelled += Math.hypot(c[0] - before[0], c[1] - before[1]);
            before = c;
            const low = Math.min(1, Math.max(0, (c[1] + 2.3) / -2.5)),
              band = THROAT.band[0] + (THROAT.band[1] - THROAT.band[0]) * low * low * (3 - 2 * low);
            // Where it is still inside the hoop it is drawn small, by more than the
            // hoop's own dents take off it, so the two skins never lie in the
            // same plane and the leg cannot show through a dent.
            const fit = 0.86 + 0.14 * Math.min(1, travelled / 0.7);
            walk.push([travelled, band * fit]);
            rings.push(
              ringAt(
                c,
                [-dir[1] / dl, dir[0] / dl],
                band * fit,
                HEAD.depth * fit,
                HEAD.edge,
                1,
                LEG_BASE + travelled / LEG_RUN,
              ),
            );
          }
        skin(rings, 1);
        skin(rings, -1);
        // How far down the leg each ring is and how wide the beam is there.
        THROAT.walk = walk;
      }
      // The grip is rounder than the beam, closer to the octagon of a handle, and
      // closed at the butt with a cap.
      {
        const rings = GRIP.rings.map(([y, w, d]) => ringAt([0, y], [1, 0], w, d, 4, 2, 0));
        skin(rings, 1);
        const end = rings[rings.length - 1],
          y = end[0][1];
        for (let j = 0; j < round; j++)
          for (const q of [[0, y, 0], end[j], end[j + 1]])
            data.push(q[0], q[1], q[2], 0, -1, 0, 0, 0, 2, 0, 0, 0, 0);
      }
      // Everything up to here is the racket as moulded. What follows is fitted to
      // it, and can be left off.
      frameBare = data.length / 13;
      // The bumper: a plastic strip over the outside of the tip, which is the part
      // that meets the court. It wraps the outer wall and both chamfers and laps a
      // little way onto each face, standing just proud of the paint, and thins to
      // nothing at either end.
      {
        const from = rad(28),
          to = rad(152),
          steps = 104,
          across = 22,
          reach = 1.25,
          proud = 0.018,
          rows = [];
        for (let i = 0; i <= steps; i++) {
          const { e, nrm } = ring(from + ((to - from) * i) / steps),
            rise = proud * Math.min(1, Math.min(i, steps - i) / 7) + 0.002,
            row = [];
          // `lip` is the strip's edge, turned down onto the face, which looks
          // back across the beam toward the strings.
          const put = (v, lift, lip) => {
            const q = section(v, HEAD.band + lift, HEAD.depth + lift),
              out = (HEAD.band + lift) * q.x;
            row.push([
              e[0] + out * nrm[0],
              e[1] + out * nrm[1],
              (HEAD.depth + lift) * q.y,
              ...(lip ? [-nrm[0], -nrm[1], 0] : [q.gx * nrm[0], q.gx * nrm[1], q.gy]),
              q.x,
              q.y,
              3,
              1,
              0,
              0,
              0,
            ]);
          };
          put(-reach, -0.004, true);
          for (let j = 0; j <= across; j++) put(-reach + (2 * reach * j) / across, rise, false);
          put(reach, -0.004, true);
          rows.push(row);
        }
        for (let i = 0; i < steps; i++)
          for (let j = 0; j < rows[i].length - 1; j++)
            for (const q of [
              rows[i][j],
              rows[i + 1][j],
              rows[i + 1][j + 1],
              rows[i][j],
              rows[i + 1][j + 1],
              rows[i][j + 1],
            ])
              data.push(...q);
      }
      // Grommets: the plastic sleeve each string leaves the frame through, which is
      // why a string never touches the graphite. One at either end of every
      // string, starting inside the beam and standing a little way out of its
      // inner wall along the line of the string. Each vertex sits on the middle
      // of its sleeve and carries the way out from there, so the shader can set
      // how thick the sleeve is.
      {
        const sides = 10,
          inner = [HEAD.a - HEAD.band, HEAD.b - HEAD.band];
        const sleeve = (wall, d) => {
          const ringOf = (along, part, flare) =>
            Array.from({ length: sides + 1 }, (_, j) => {
              const a = (j / sides) * Math.PI * 2,
                c = Math.cos(a),
                sn = Math.sin(a),
                // Across the string in the plane of the head, and out of it.
                out = [-d[1] * c, d[0] * c, sn];
              return [
                wall[0] + d[0] * along,
                wall[1] + d[1] * along,
                0,
                ...out,
                c,
                sn,
                3,
                part,
                ...out.map(v => v * flare),
              ];
            });
          const root = ringOf(-0.03, -1, 1.3),
            mouth = ringOf(0.042, 0, 1),
            middle = [
              wall[0] + d[0] * 0.042,
              wall[1] + d[1] * 0.042,
              0,
              d[0],
              d[1],
              0,
              0,
              0,
              3,
              0,
              0,
              0,
              0,
            ];
          for (let j = 0; j < sides; j++) {
            for (const q of [root[j], mouth[j], mouth[j + 1], root[j], mouth[j + 1], root[j + 1]])
              data.push(...q);
            // The end of the sleeve, facing down the string.
            for (const q of [mouth[j], mouth[j + 1]])
              data.push(q[0], q[1], q[2], d[0], d[1], 0, q[6], q[7], 3, 0, q[10], q[11], q[12]);
            data.push(...middle);
          }
        };
        for (const vertical of [true, false]) {
          const own = family(vertical),
            limit = inner[vertical ? 0 : 1],
            other = inner[vertical ? 1 : 0];
          for (let i = 0; i < own.count; i++) {
            const offset = own.position(i),
              half = other * Math.max(0, 1 - Math.abs(offset / limit) ** HEAD.n) ** (1 / HEAD.n);
            for (const end of [1, -1])
              sleeve(
                vertical ? [offset, end * half] : [end * half, offset],
                vertical ? [0, -end] : [-end, 0],
              );
          }
        }
      }
      return data;
    };
    markTexture = gl.createTexture();
    loadMark();
    for (const [k, val] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, val);
    frameBuffer = gl.createBuffer();
    loadFrame = () => {
      const data = buildFrame();
      frameCount = data.length / 13;
      gl.bindBuffer(gl.ARRAY_BUFFER, frameBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    };
    loadFrame();
    // The second finish: white paint with its graphics, wrapped round the beam.
    skinTexture = gl.createTexture();
    legTexture = gl.createTexture();
    loadSkin();
  } catch (e) {
    // Said out loud: a frame that silently fails to draw is hard to notice
    // against a backdrop this dark.
    console.warn('The frame shader did not build.', e);
    frameProgram = null;
  }
}
function renderFrame() {
  if (!frameProgram) return;
  gl.useProgram(frameProgram);
  gl.bindBuffer(gl.ARRAY_BUFFER, frameBuffer);
  for (const [name, size, offset] of [
    ['pos', 3, 0],
    ['normal', 3, 12],
    ['sect', 2, 24],
    ['part', 2, 32],
    ['dent', 3, 40],
  ]) {
    const a = gl.getAttribLocation(frameProgram, name);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, size, gl.FLOAT, false, 52, offset);
  }
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, markTexture);
  gl.uniform1i(frameLoc.mark, 2);
  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D, skinTexture);
  gl.uniform1i(frameLoc.skin, 5);
  gl.activeTexture(gl.TEXTURE6);
  gl.bindTexture(gl.TEXTURE_2D, legTexture);
  gl.uniform1i(frameLoc.legs, 6);
  gl.uniform1f(frameLoc.coat, S.livery === 'white' ? 1 : 0);
  // The grommets and the bumper: coloured on the white racket, black on the black.
  gl.uniform3fv(
    frameLoc.plastic,
    S.livery === 'white' ? rgb(S.fittingsColour).map(v => v ** 2.2) : [0, 0, 0],
  );
  gl.uniform2f(frameLoc.tilt, tiltX + cam.pitch, tiltY + cam.turn);
  gl.uniform1f(frameLoc.roll, cam.roll);
  light(frameLoc);
  // The picker shows the accent at full strength; on a frame this dark it is
  // laid down at a small fraction of that.
  gl.uniform3fv(
    frameLoc.accent,
    rgb(S.accent).map(v => v * 0.075),
  );
  // The picker's colour is the paint's own; the shader lights it. Screen
  // colours are stored bent, so they are straightened first.
  gl.uniform3fv(
    frameLoc.paint,
    rgb(S.markColour).map(v => v ** 2.2),
  );
  const place = markPlace();
  gl.uniform4fv(frameLoc.badge, place.badge);
  gl.uniform4fv(frameLoc.site, place.site);
  gl.uniform3f(frameLoc.finish, S.wear, S.mark, place.gap);
  gl.uniform2f(frameLoc.craze, S.cracks, S.wearSeed);
  gl.uniform1f(frameLoc.contact, S.contact);
  // The legs are fitted inside the hoop's deepest knock, so it stops at that.
  gl.uniform1f(frameLoc.swell, Math.min(1, S.wear * 0.35));
  // A sleeve is a little over twice as thick as the string through it, however
  // thick that is being drawn from here.
  gl.uniform1f(frameLoc.bore, 2.3 * Math.max(cordRadius(), 0.55 / (scale * cam.zoom)));
  gl.uniform2f(frameLoc.size, width, height);
  gl.uniform3f(
    frameLoc.view,
    cx + (cam.panX + driftX) * width,
    cy - (cam.panY + driftY) * height,
    scale * recoilZoom * cam.zoom,
  );
  gl.uniform2f(frameLoc.look, cam.lookX, cam.lookY);
  gl.enable(gl.DEPTH_TEST);
  gl.drawArrays(gl.TRIANGLES, 0, S.fittings ? frameCount : frameBare);
}
// The camera. The racket used to be drawn straight to the screen, every pixel
// exactly as computed, which is the one thing a photograph never is. So the
// picture is now finished the way a lens and a sensor would finish it: what is
// out of the plane of focus goes soft, the brightest reflections spill a little
// light round themselves, the corners fall away, the colours part by a hair
// toward the edges, and there is grain over all of it.
//
// That needs the whole picture in one place, backdrop included, so the backdrop
// is painted here as well and the canvas is opaque. While the racket is drawn
// the alpha channel is free, and holds how far each point is from the plane of
// focus: a half is in it. The finished frame is copied to a texture, which
// keeps the smooth edges the canvas gives, and drawn back through the lens.
let lens = null;
if (gl && program) {
  try {
    const QUAD = `attribute vec2 corner;void main(){gl_Position=vec4(corner,0.,1.);}`;
    const build = (fragment, names) => {
      const made = gl.createProgram();
      for (const [type, source] of [
        [gl.VERTEX_SHADER, QUAD],
        [gl.FRAGMENT_SHADER, fragment],
      ]) {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, source);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
        gl.attachShader(made, sh);
      }
      gl.linkProgram(made);
      if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw Error('Lens shader link');
      const at = {};
      for (const name of names) at[name] = gl.getUniformLocation(made, name);
      return { program: made, at, corner: gl.getAttribLocation(made, 'corner') };
    };
    // The same gradient the page has behind the canvas, so nothing jumps when
    // the first frame lands on top of it.
    const back = build(
      `precision highp float;uniform vec2 size;uniform vec3 c0;uniform vec3 c1;uniform vec3 c2;
void main(){
 vec2 p=gl_FragCoord.xy/size;p.y=1.-p.y;
 vec2 o=vec2(.38,.3);
 float t=length((p-o)/(max(o,1.-o)*1.41421356));
 gl_FragColor=vec4(t<.5?mix(c0,c1,t*2.):mix(c1,c2,min(1.,t*2.-1.)),.5);
}`,
      ['size', 'c0', 'c1', 'c2'],
    );
    // What glows: the picture at a quarter of its size, keeping only what is
    // bright. Each tap sits on the corner of four pixels and so reads all four.
    const bright = build(
      `precision highp float;uniform sampler2D scene;uniform vec2 px;
void main(){
 vec2 uv=gl_FragCoord.xy*4.*px;
 vec3 c=(texture2D(scene,uv+vec2(-1.,-1.)*px).rgb+texture2D(scene,uv+vec2(1.,-1.)*px).rgb
  +texture2D(scene,uv+vec2(-1.,1.)*px).rgb+texture2D(scene,uv+vec2(1.,1.)*px).rgb)*.25;
 gl_FragColor=vec4(c*smoothstep(.2,.55,max(c.r,max(c.g,c.b))),1.);
}`,
      ['scene', 'px'],
    );
    // Spread one way and then the other.
    const blur = build(
      `precision highp float;uniform sampler2D scene;uniform vec2 size;uniform vec2 way;
void main(){
 vec2 uv=gl_FragCoord.xy/size;
 vec3 c=texture2D(scene,uv).rgb*.2;
 c+=(texture2D(scene,uv+way).rgb+texture2D(scene,uv-way).rgb)*.17;
 c+=(texture2D(scene,uv+way*2.).rgb+texture2D(scene,uv-way*2.).rgb)*.12;
 c+=(texture2D(scene,uv+way*3.).rgb+texture2D(scene,uv-way*3.).rgb)*.07;
 c+=(texture2D(scene,uv+way*4.).rgb+texture2D(scene,uv-way*4.).rgb)*.04;
 gl_FragColor=vec4(c,1.);
}`,
      ['scene', 'size', 'way'],
    );
    // lens is the blur in pixels for each unit out of focus, the widest blur
    // anywhere in this frame, how much glow and how much grain. trim is the
    // vignette, the colour fringe in pixels at the corner, and a number that
    // is different every frame.
    const post = build(
      `precision highp float;
uniform sampler2D scene;uniform sampler2D glow;uniform vec2 px;uniform vec4 lens;uniform vec3 trim;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float blurOf(float a){return min(abs(a-.5)*16.*lens.x,lens.y);}
void main(){
 vec2 uv=gl_FragCoord.xy*px,off=uv-.5;
 vec4 mid=texture2D(scene,uv);
 vec3 color=mid.rgb;
 if(trim.y>0.){
  vec2 f=off*2.*trim.y*px;
  color.r=texture2D(scene,uv+f).r;color.b=texture2D(scene,uv-f).b;
 }
 if(lens.y>0.){
  // Focus. A point out of focus is not blurred where it stands; it is spread
  // over a disc, and lands on its neighbours. So each pixel asks the ones
  // round it whether their disc reaches this far, and takes its share of each
  // that does. That is what lets a soft edge spill over the sharp backdrop
  // beside it. The taps are turned by a different angle at every pixel, which
  // trades the banding of so few of them for a noise the grain then covers.
  float mine=blurOf(mid.a),turn=hash(gl_FragCoord.xy)*6.2831853;
  float w=1./max(3.14159*mine*mine,1.),total=w;
  vec3 sum=color*w;
  for(int i=0;i<28;i++){
   float r=lens.y*sqrt((float(i)+.5)/28.),a=float(i)*2.399963+turn;
   vec4 tap=texture2D(scene,uv+vec2(cos(a),sin(a))*r*px);
   float reach=blurOf(tap.a);
   float k=clamp(reach-r+.5,0.,1.)*lens.y*lens.y/(28.*max(reach*reach,.32));
   sum+=tap.rgb*k;total+=k;
  }
  color=sum/total;
 }
 color+=texture2D(glow,uv).rgb*lens.z*.9;
 color*=1.-trim.x*.55*smoothstep(.45,2.,dot(off,off)*4.);
 // Two draws make the grain bell-shaped, the way it is on film, rather than
 // flat; and it shows most in the darks and mid-tones.
 float n=hash(gl_FragCoord.xy+trim.z)+hash(gl_FragCoord.xy*1.37+trim.z*1.7+11.)-1.;
 color+=n*lens.w*.009*(1.-.5*min(1.,dot(color,vec3(.3,.6,.1))));
 gl_FragColor=vec4(color,1.);
}`,
      ['scene', 'glow', 'px', 'lens', 'trim'],
    );
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]),
      gl.STATIC_DRAW,
    );
    const texture = () => {
      const made = gl.createTexture();
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, made);
      for (const [key, value] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, key, value);
      return made;
    };
    lens = {
      back,
      bright,
      blur,
      post,
      quad,
      attribs: gl.getParameter(gl.MAX_VERTEX_ATTRIBS),
      scene: texture(),
      // Two quarter-size surfaces for the glow to be spread between.
      small: [0, 1].map(() => ({ texture: texture(), target: gl.createFramebuffer(), w: 1, h: 1 })),
    };
  } catch (e) {
    console.warn('The camera pass did not build.', e);
    lens = null;
  }
}
/** Give the lens surfaces to match the canvas, whenever it changes size. */
function sizeLens() {
  if (!lens) return;
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, lens.scene);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    canvas.width,
    canvas.height,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null,
  );
  for (const s of lens.small) {
    s.w = Math.max(1, Math.ceil(canvas.width / 4));
    s.h = Math.max(1, Math.ceil(canvas.height / 4));
    gl.bindTexture(gl.TEXTURE_2D, s.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, s.w, s.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.texture, 0);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
/** Make `pass` the program and its one square the thing to draw. */
function useQuad(pass) {
  gl.useProgram(pass.program);
  gl.bindBuffer(gl.ARRAY_BUFFER, lens.quad);
  for (let i = 0; i < lens.attribs; i++) gl.disableVertexAttribArray(i);
  gl.enableVertexAttribArray(pass.corner);
  gl.vertexAttribPointer(pass.corner, 2, gl.FLOAT, false, 8, 0);
}
function paintBackdrop() {
  if (!lens) return;
  const centre = rgb(S.bgCentre),
    edge = rgb(S.bgEdge);
  gl.disable(gl.DEPTH_TEST);
  useQuad(lens.back);
  gl.uniform2f(lens.back.at.size, canvas.width, canvas.height);
  gl.uniform3fv(lens.back.at.c0, centre);
  gl.uniform3fv(
    lens.back.at.c1,
    centre.map((v, i) => Math.round(255 * (v + (edge[i] - v) * 0.6)) / 255),
  );
  gl.uniform3fv(lens.back.at.c2, edge);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}
/** How far out of the plane of focus the racket gets, among the parts of it
 *  that are on the screen. Face on, that is next to nothing, and the focus
 *  pass can be skipped altogether. */
function depthInView() {
  let deepest = 0;
  const check = (x, y) => {
    const p = project(x, y);
    if (p[0] > -40 && p[0] < width + 40 && p[1] > -40 && p[1] < height + 40)
      deepest = Math.max(deepest, Math.abs(p[2]));
  };
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    check(HEAD.a * Math.cos(a), HEAD.b * Math.sin(a));
  }
  for (const y of [-3.5, -4.5, GRIP.rings[0][0], -6.6, RACKET.butt]) check(0, y);
  return deepest;
}
function finishPicture(now) {
  gl.disable(gl.BLEND);
  gl.disable(gl.DEPTH_TEST);
  if (!lens || !(S.focus > 0 || S.glow > 0 || S.grain > 0 || S.vignette > 0 || S.fringe > 0)) {
    // Nothing to do but hand back an opaque picture.
    gl.colorMask(false, false, false, true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.colorMask(true, true, true, true);
    return;
  }
  const dense = canvas.width / width,
    px = [1 / canvas.width, 1 / canvas.height];
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, lens.scene);
  gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, canvas.width, canvas.height);
  const [a, b] = lens.small;
  gl.activeTexture(gl.TEXTURE4);
  if (S.glow > 0) {
    gl.viewport(0, 0, a.w, a.h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, a.target);
    useQuad(lens.bright);
    gl.uniform1i(lens.bright.at.scene, 3);
    gl.uniform2fv(lens.bright.at.px, px);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    useQuad(lens.blur);
    gl.uniform1i(lens.blur.at.scene, 4);
    gl.uniform2f(lens.blur.at.size, a.w, a.h);
    for (const [from, to, way] of [
      [a, b, [1.5 / a.w, 0]],
      [b, a, [0, 1.5 / a.h]],
    ]) {
      gl.bindTexture(gl.TEXTURE_2D, from.texture);
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.target);
      gl.uniform2fv(lens.blur.at.way, way);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  gl.bindTexture(gl.TEXTURE_2D, a.texture);
  // The blur is a size on the racket, so it grows and shrinks with the view:
  // a little over one hundredth of a unit across for each unit out of focus.
  const perUnit = S.focus * 0.012 * scale * cam.zoom * dense,
    widest = Math.min(14 * dense, perUnit * depthInView());
  useQuad(lens.post);
  gl.uniform1i(lens.post.at.scene, 3);
  gl.uniform1i(lens.post.at.glow, 4);
  gl.uniform2fv(lens.post.at.px, px);
  gl.uniform4f(lens.post.at.lens, perUnit, widest > 0.75 * dense ? widest : 0, S.glow, S.grain);
  gl.uniform3f(
    lens.post.at.trim,
    S.vignette,
    S.fringe * dense,
    // Grain that boils is motion like any other, so it holds still for anyone
    // who has asked for less of that.
    reduced ? 7 : (now * 0.06) % 97,
  );
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}
// Keep the supplied photo intact; upload it directly as the ball's front texture.
if (ballProgram) {
  ballTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, ballTexture);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([180, 200, 20, 255]),
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const photo = new Image();
  photo.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, ballTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
    ballTextureReady = true;
  };
  photo.onerror = () => {
    $('#hint').textContent = 'The ball photo could not load. Refresh to try again.';
  };
  photo.src = './textures/tennis-ball-photo-v2.png';
}
/** The point on the bed under a pixel: the ray from the eye through that pixel,
 *  taken back through the rotations to where it meets the plane of the strings.
 *  Exact at any angle, where stepping toward it only converged near square on. */
function unproject(px, py, c = cam) {
  const view = scale * recoilZoom * c.zoom,
    pitch = tiltX + c.pitch,
    turn = tiltY + c.turn,
    sx = (px - cx - (c.panX + driftX) * width) / view,
    sy = (cy - (c.panY + driftY) * height - py) / view,
    u = sx * Math.cos(c.roll) + sy * Math.sin(c.roll),
    v = -sx * Math.sin(c.roll) + sy * Math.cos(c.roll);
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    ct = Math.cos(turn),
    st = Math.sin(turn);
  // The eye is 18 out. A point `t` of the way along the ray is at (t u, t v) and
  // depth 18 (1 - t); `t` is whichever value puts it in the plane of the bed.
  // Seen edge-on there is no such point, and the centre of the view stands in.
  const facing = 18 * ct * cp,
    reach = facing + v * sp - u * st * cp;
  if (Math.abs(reach) < 1e-4) return [c.lookX, c.lookY];
  const t = facing / reach,
    depth = 18 * (1 - t),
    pz = t * u * st + depth * ct,
    far = n => Math.max(-40, Math.min(40, n));
  return [far(c.lookX + t * u * ct - depth * st), far(c.lookY + t * v * cp + pz * sp)];
}
// The ball is sized against the racket, not the screen: 0.295 of a racket unit,
// which is what it was on a window 1700 wide, where it looked right. So on a
// phone, where the racket is drawn small, the ball is small with it. This is
// its size at a zoom of 1: wherever it is drawn or met, the view's zoom is
// multiplied on, so it must not be counted here as well.
const ballPx = () => 0.295 * scale * S.ballSize;
function edgeOffset(px, py, angle) {
  // Far enough off the screen that a ball drawn close up is out of sight too.
  const margin = ballPx() * 1.7 * Math.max(1, cam.zoom),
    dx = Math.cos(angle),
    dy = Math.sin(angle),
    distances = [];
  if (dx > 1e-5) distances.push((width + margin - px) / dx);
  else if (dx < -1e-5) distances.push((-margin - px) / dx);
  if (dy > 1e-5) distances.push((height + margin - py) / dy);
  else if (dy < -1e-5) distances.push((-margin - py) / dy);
  const distance = Math.min(...distances.filter(d => d > 0));
  return [dx * distance, dy * distance];
}
// ---------------------------------------------------------------------------
// Wear. Every place a main crosses a cross keeps a figure for how much it has
// been used, from 0 to 1. A ball adds to the crossings under it: more the
// harder it is hit and the tighter the bed is strung. When a crossing reaches
// 1 a string tears there, the main first, since it is the main the crosses saw
// at; the cross goes the next time the same place wears through. A torn string
// stays in the racket, broken and slack, until it is restrung, and cannot be
// played. Simulated, like the charts.
const wear = (() => {
  const xs = Array.from({ length: MAINS }, (_, i) => family(true).position(i)),
    ys = Array.from({ length: CROSSES }, (_, j) => family(false).position(j)),
    // The corners of the pattern fall outside the hoop: no crossing there.
    exists = xs.map(x =>
      ys.map(y => Math.abs(y) <= bedHalfLength(x, true) && Math.abs(x) <= bedHalfLength(y, false)),
    ),
    // How far from where the ball lands its wear still reaches, in bed units.
    REACH = 0.42,
    // Full-strength hits on one spot that it takes to tear a string at 24 kg.
    LIFE = 45,
    level = xs.map(() => ys.map(() => 0)),
    // Which strings have torn, and when and where each went, for the break to
    // be drawn where it happened.
    torn = { main: new Map(), cross: new Map() },
    map = labGraphs.wear;
  const gone = (i, j) => (torn.main.has(i) ? 1 : 0) + (torn.cross.has(j) ? 2 : 0);
  /** The tension at a crossing, in kg. The bed is strung to one tension, but it
   *  does not keep it evenly: a worn crossing has given up some of it, and a
   *  torn string lets go of the strings beside it, less the further off they
   *  are. Where both strings are gone there is none. */
  function tensionAt(i, j) {
    if (gone(i, j) === 3) return 0;
    let kept = 1 - 0.25 * Math.min(1, level[i][j]);
    for (const m of torn.main.keys()) kept *= 1 - 0.55 * Math.exp(-((i - m) ** 2) / 3);
    for (const c of torn.cross.keys()) kept *= 1 - 0.55 * Math.exp(-((j - c) ** 2) / 3);
    return tension * kept;
  }
  const paint = (i, j) => {
    const kg = tensionAt(i, j);
    // With how much of the bed's tension is left there, for the map to dim
    // the places that have gone slack.
    map?.cell(i, j, level[i][j], gone(i, j), kg, kg / tension);
  };
  /** Draw the whole map again: after a tear, a restring or a change of tension. */
  function refresh() {
    let max = 0,
      low = tension;
    for (let i = 0; i < MAINS; i++)
      for (let j = 0; j < CROSSES; j++) {
        if (!exists[i][j]) continue;
        paint(i, j);
        if (gone(i, j) === 3) continue;
        max = Math.max(max, level[i][j]);
        low = Math.min(low, tensionAt(i, j));
      }
    map?.totals(max, torn.main.size + torn.cross.size, low, tension);
  }
  function restring() {
    torn.main.clear();
    torn.cross.clear();
    for (const column of level) column.fill(0);
    refresh();
  }
  map?.init({
    mains: MAINS,
    crosses: CROSSES,
    exists,
    // Tensions are written in whichever unit the tension bar is showing.
    figure: kg => (unit === 'kg' ? kg : kg * 2.20462262).toFixed(1),
    unit: () => unit,
  });
  map?.onRestring(restring);
  restring();
  const nearest = (list, v) =>
    list.reduce((best, p, k) => (Math.abs(p - v) < Math.abs(list[best] - v) ? k : best), 0);
  return {
    restring,
    refresh,
    /** A ball has landed at (x, y). Returns true if a string tore under it. */
    hit(x, y, strength, now) {
      const rate = ((S.stringWear * strength) / LIFE) * (tension / 24) ** 1.5;
      if (!(rate > 0)) return false;
      let worst = null;
      for (let i = 0; i < MAINS; i++)
        for (let j = 0; j < CROSSES; j++) {
          if (!exists[i][j] || gone(i, j) === 3) continue;
          const d2 = (xs[i] - x) ** 2 + (ys[j] - y) ** 2;
          if (d2 > REACH * REACH * 6) continue;
          level[i][j] += rate * Math.exp(-d2 / (REACH * REACH));
          if (level[i][j] >= 1 && (!worst || level[i][j] > level[worst[0]][worst[1]]))
            worst = [i, j];
        }
      if (worst) {
        // One string at a time. The one that goes takes the strain off its
        // neighbours for a while, so the rest do not follow on the next hit.
        const [i, j] = worst,
          main = !torn.main.has(i);
        (main ? torn.main : torn.cross).set(main ? i : j, { at: now, x: xs[i], y: ys[j] });
        for (let a = 0; a < MAINS; a++)
          for (let b = 0; b < CROSSES; b++) {
            if (!exists[a][b]) continue;
            const near = (xs[a] - xs[i]) ** 2 + (ys[b] - ys[j]) ** 2 < REACH * REACH * 4;
            if (near) level[a][b] = Math.min(level[a][b], 0.98) * 0.6;
          }
      }
      refresh();
      return Boolean(worst);
    },
    /** When this string tore, or 0 if it is whole. */
    tornAt: s => (s.vertical ? torn.main : torn.cross).get(s.index)?.at ?? 0,
    /** When and where this string tore, if it has. */
    tear: s => (s.vertical ? torn.main : torn.cross).get(s.index),
    /** Whether there is nothing left to hit at (x, y): both strings there gone. */
    dead: (x, y) => gone(nearest(xs, x), nearest(ys, y)) === 3,
  };
})();
/** A string letting go: a crack, and the pitch of the loose end falling away. */
function snapSound() {
  if (!audio || !master) return;
  const t = audio.currentTime,
    length = Math.floor(audio.sampleRate * 0.09),
    noise = audio.createBuffer(1, length, audio.sampleRate),
    samples = noise.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  const crack = audio.createBufferSource(),
    edge = audio.createBiquadFilter(),
    twang = audio.createOscillator(),
    out = audio.createGain();
  crack.buffer = noise;
  edge.type = 'highpass';
  edge.frequency.value = 1800;
  twang.type = 'triangle';
  twang.frequency.setValueAtTime(880, t);
  twang.frequency.exponentialRampToValueAtTime(110, t + 0.22);
  out.gain.setValueAtTime(0.5, t);
  out.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
  crack.connect(edge).connect(out);
  twang.connect(out);
  out.connect(master);
  crack.start(t);
  twang.start(t);
  twang.stop(t + 0.28);
}
/** A ball on the frame: a dry, hollow knock. It is worked out sample by sample
 *  and not played on oscillators, which rang like a tone: the beam is struck
 *  and answers at a handful of pitches that are not in tune with each other,
 *  each gone in a few hundredths of a second, with the click of the ball on it
 *  at the front and a breath of the strings buzzing after. No two are quite
 *  alike. `low` is how near the handle it landed, 0 to 1: there it is duller. */
function frameSound(strength, low = 0) {
  if (!audio || !master) return;
  const rate = audio.sampleRate,
    length = Math.floor(rate * 0.22),
    buffer = audio.createBuffer(1, length, rate),
    samples = buffer.getChannelData(0),
    pitch = 0.94 + Math.random() * 0.12,
    bright = 1 - 0.6 * low,
    // Each: its pitch, how loud it starts, and how long it takes to fall away.
    modes = [
      [96, 0.5 + 0.3 * low, 0.04],
      [262, 0.55, 0.028],
      [487, 0.42, 0.034],
      [934, 0.34 * bright, 0.026],
      [1560, 0.2 * bright, 0.019],
      [2370, 0.11 * bright, 0.012],
      [3420, 0.05 * bright, 0.008],
    ].map(([hz, level, lasts]) => [
      2 * Math.PI * hz * pitch * (0.98 + Math.random() * 0.04),
      level,
      lasts,
    ]);
  let peak = 0,
    last = 0;
  for (let i = 0; i < length; i++) {
    const t = i / rate,
      hiss = Math.random() * 2 - 1;
    let v = 0;
    for (const [w, level, lasts] of modes) v += level * Math.exp(-t / lasts) * Math.sin(w * t);
    // The click, and the strings: only the top of the hiss, and quiet.
    v += 0.5 * bright * hiss * Math.exp(-t / 0.0014);
    v += 0.04 * (hiss - last) * Math.exp(-t / 0.045);
    last = hiss;
    samples[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  // Faded out at the end, so that it does not stop with a tick.
  for (let i = 0; i < length; i++)
    samples[i] *= Math.min(1, (length - i) / (rate * 0.02)) / (peak || 1);
  const knock = audio.createBufferSource(),
    out = audio.createGain();
  knock.buffer = buffer;
  out.gain.value = 0.4 + 0.35 * Math.min(1, strength);
  knock.connect(out).connect(master);
  knock.start();
}
/** Rpm on the spin chart for each radian a second the drawn ball turns at. */
const SPIN_SLOWED = 170;
function launchBall(x, y, onImpact, strength = 0.75, onFrame = false) {
  initAudio();
  const now = performance.now(),
    hit = project(x, y);
  const angle = (Math.floor(Math.random() * 8) * Math.PI) / 4 + (Math.random() - 0.5) * 0.42;
  // How far off the line it came in on the ball leaves, and how its flight bends.
  const swerve = (Math.random() - 0.5) * 1.1,
    curve = (Math.random() - 0.5) * 55;
  const incoming = edgeOffset(hit[0], hit[1], angle),
    outgoing = edgeOffset(hit[0], hit[1], angle + Math.PI + swerve);
  // Its spin, in rpm. It arrives turning; the strings then put their own spin on
  // it: more the harder the hit and the nearer the sweet spot, with sidespin
  // from how far it is turned off its line and from which side of the bed it
  // landed on. Simulated, like the figures on the other cards.
  // If a spin has been set by hand on the spin chart, the ball leaves with that:
  // all of it for a clean hit of ordinary strength, less for a weak one or one
  // off the sweet spot.
  const dialled = labGraphs.spinSet(),
    sense = dialled ? (dialled.slice ? -1 : 1) : Math.random() < 0.5 ? -1 : 1,
    off = Math.min(1, Math.hypot(x / BED.a, y / BED.b)),
    bite = (0.55 + 0.6 * Math.min(1, strength)) * (1 - 0.45 * off),
    spinIn = { top: 900 + Math.random() * 900, side: curve * 18 },
    spinOut = dialled
      ? { top: dialled.top * bite, side: dialled.side * bite }
      : {
          top: (1200 + 2600 * strength) * (1 - 0.45 * off),
          side: 2400 * strength * Math.sin(swerve) + 700 * (x / BED.a),
        };
  const ball = {
    x,
    y,
    strength,
    offsetX: 0,
    offsetY: 0,
    dvx: 0,
    dvy: 0,
    start: now,
    impact: reduced ? 0 : 240,
    done: false,
    onImpact,
    // Bound for the frame and not the strings.
    onFrame,
    spin: Math.random() * 6.28,
    // The drawn ball turns far slower than the figure says, so it can be seen
    // to turn at all; the two keep the same proportion.
    spinRate: (sense * Math.hypot(spinIn.top, spinIn.side)) / SPIN_SLOWED,
    spinAfter: (sense * Math.hypot(spinOut.top, spinOut.side)) / SPIN_SLOWED,
    incoming,
    outgoing,
    curve,
  };
  if (!onFrame)
    labGraphs.spin({
      start: now,
      impact: ball.impact,
      inTop: spinIn.top,
      inSide: spinIn.side,
      top: spinOut.top,
      side: spinOut.side,
      slice: sense < 0,
    });
  if (balls.length >= 24) {
    const first = balls.shift();
    if (!first.done) {
      first.done = true;
      first.onImpact();
    }
  }
  balls.push(ball);
}
function bounceState(ball, now) {
  const age = Math.max(0, now - ball.start),
    after = age - ball.impact;
  if (reduced)
    return {
      height: 0,
      dx: 0,
      dy: 0,
      squash: 0,
      opacity: Math.max(0, 1 - age / 220),
      finished: age > 220,
    };
  if (after < 0) {
    const t = age / ball.impact,
      travel = 1 - t * t,
      curve = Math.sin(t * Math.PI) * ball.curve;
    return {
      height: 1.6 * travel,
      dx: ball.incoming[0] * travel + curve,
      dy: ball.incoming[1] * travel,
      squash: 0,
      opacity: 1,
      finished: false,
    };
  }
  const t = Math.min(1, after / 560),
    travel = t * (1.35 - 0.35 * t);
  return {
    height: 2.1 * travel,
    dx: ball.outgoing[0] * travel,
    dy: ball.outgoing[1] * travel + Math.sin(t * Math.PI) * ball.curve,
    squash: Math.exp(-after / 48) * 0.13,
    opacity: 1 - Math.max(0, (t - 0.95) / 0.05),
    finished: t >= 1,
  };
}
let collisionTime = null;
function ballBody(ball, time) {
  const state = bounceState(ball, time),
    r = ballPx(),
    p = project(ball.x, ball.y, r / scale);
  return {
    x: p[0] + state.dx + (ball.offsetX ?? 0),
    y: p[1] + state.dy + (ball.offsetY ?? 0),
    r: ((((r * cam.zoom * 18) / (18 - p[2])) * 18) / (18 - state.height)) * (1 + state.squash),
  };
}
function ballVelocity(ball, time) {
  const a = bounceState(ball, time),
    b = bounceState(ball, time + 1);
  return { x: (b.dx - a.dx) * 1000 + (ball.dvx ?? 0), y: (b.dy - a.dy) * 1000 + (ball.dvy ?? 0) };
}
function resolvePair(a, b, time) {
  const pa = ballBody(a, time),
    pb = ballBody(b, time),
    dx = pb.x - pa.x,
    dy = pb.y - pa.y,
    distance = Math.hypot(dx, dy),
    limit = pa.r + pb.r;
  if (distance >= limit) return false;
  const nx = distance > 0.001 ? dx / distance : 1,
    ny = distance > 0.001 ? dy / distance : 0;
  const separation = (limit - distance + 0.1) * 0.5;
  a.offsetX -= nx * separation;
  a.offsetY -= ny * separation;
  b.offsetX += nx * separation;
  b.offsetY += ny * separation;
  const va = ballVelocity(a, time),
    vb = ballVelocity(b, time),
    closing = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
  if (closing < 0) {
    const impulse = (-(1 + 0.82) * closing) / 2;
    a.dvx -= impulse * nx;
    a.dvy -= impulse * ny;
    b.dvx += impulse * nx;
    b.dvy += impulse * ny;
    const tx = -ny,
      ty = nx,
      slip = (vb.x - va.x) * tx + (vb.y - va.y) * ty - a.spinRate * pa.r - b.spinRate * pb.r;
    const friction = Math.max(-impulse * 0.12, Math.min(impulse * 0.12, -slip / 7));
    a.dvx -= friction * tx;
    a.dvy -= friction * ty;
    b.dvx += friction * tx;
    b.dvy += friction * ty;
    a.spinRate = Math.max(-22, Math.min(22, a.spinRate - (2.5 * friction) / pa.r));
    b.spinRate = Math.max(-22, Math.min(22, b.spinRate - (2.5 * friction) / pb.r));
  }
  return true;
}
function updateBalls(now) {
  const elapsed = collisionTime === null ? 0 : Math.max(0, Math.min(50, now - collisionTime));
  collisionTime = now;
  const steps = Math.max(1, Math.ceil(elapsed / 8)),
    dt = elapsed / steps / 1000;
  for (let step = 1; step <= steps; step++) {
    const time = now - elapsed + (step * elapsed) / steps;
    for (const ball of balls) {
      ball.offsetX += ball.dvx * dt;
      ball.offsetY += ball.dvy * dt;
      if (!reduced) ball.spin += ball.spinRate * dt;
    }
    if (!reduced)
      for (let pass = 0; pass < 3; pass++)
        for (let i = 0; i < balls.length; i++)
          for (let j = i + 1; j < balls.length; j++) {
            if (
              time < balls[i].start ||
              time < balls[j].start ||
              bounceState(balls[i], time).finished ||
              bounceState(balls[j], time).finished
            )
              continue;
            resolvePair(balls[i], balls[j], time);
          }
  }
  for (const ball of balls)
    if (!ball.done && now - ball.start >= ball.impact) {
      ball.done = true;
      ball.spinRate = ball.spinAfter;
      const contact = project(ball.x, ball.y),
        world = unproject(contact[0] + ball.offsetX, contact[1] + ball.offsetY);
      ball.onImpact(world[0], world[1]);
      // The frame takes no wear and tells the strings' charts nothing.
      if (ball.onFrame) {
        knockFrame(world[0], world[1], ball.strength);
        continue;
      }
      if (wear.hit(world[0], world[1], ball.strength, now)) snapSound();
      knockRacket(world[0], world[1], ball.strength);
      cockpit.strike(ball.strength);
      labGraphs.hit(ball.strength, { tension, sustain: S.sustain });
    }
  for (let i = balls.length - 1; i >= 0; i--)
    if (bounceState(balls[i], now).finished) balls.splice(i, 1);
}
function stringsNear(x, y) {
  return [
    ...strings
      .filter(s => s.vertical)
      .sort((a, b) => Math.abs(a.offset - x) - Math.abs(b.offset - x))
      .slice(0, 2),
    ...strings
      .filter(s => !s.vertical)
      .sort((a, b) => Math.abs(a.offset - y) - Math.abs(b.offset - y))
      .slice(0, 2),
  ];
}
function renderBalls(now) {
  if (!ballProgram || !balls.length) return;
  // Blended over the picture, but leaving alone the alpha under them, which by
  // now holds how far each point is from the plane of focus.
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
  gl.useProgram(ballProgram);
  gl.bindBuffer(gl.ARRAY_BUFFER, ballBuffer);
  for (let i = 0; i < gl.getParameter(gl.MAX_VERTEX_ATTRIBS); i++) gl.disableVertexAttribArray(i);
  gl.enableVertexAttribArray(ballPosition);
  gl.vertexAttribPointer(ballPosition, 2, gl.FLOAT, false, 8, 0);
  gl.disable(gl.DEPTH_TEST);
  gl.uniform2f(ballLoc.viewport, width, height);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, ballTexture);
  gl.uniform1i(ballLoc.photo, 0);
  gl.uniform1f(ballLoc.usePhoto, ballTextureReady ? 1 : 0);
  // Random offscreen entries converge on the played string, then deflect to another edge.
  for (const shadow of [1, 0])
    for (const ball of balls) {
      const state = bounceState(ball, now),
        r = ballPx(),
        ground = project(ball.x, ball.y),
        contact = project(ball.x, ball.y, r / scale);
      const perspective = 18 / (18 - contact[2]),
        depthScale = 18 / (18 - state.height);
      gl.uniform1f(ballLoc.shadow, shadow);
      gl.uniform1f(ballLoc.spin, ball.spin);
      gl.uniform1f(ballLoc.opacity, state.opacity * (shadow ? 1 / (1 + state.height * 0.65) : 1));
      gl.uniform2f(
        ballLoc.center,
        (shadow ? ground[0] + 6 * cam.zoom : contact[0]) + state.dx + ball.offsetX,
        (shadow ? ground[1] + 5 * cam.zoom : contact[1]) + state.dy + ball.offsetY,
      );
      // A ball is a size on the racket, not on the screen, so it shrinks with
      // the racket as the view pulls back.
      const radius =
        cam.zoom *
        (shadow
          ? r * (1.05 + state.height * 0.07)
          : r * perspective * depthScale * (1 + state.squash));
      gl.uniform2f(ballLoc.radius, radius, shadow ? radius * 0.9 : radius);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
}
function bindStrings() {
  gl.useProgram(program);
  gl.activeTexture(gl.TEXTURE1);
  if (!inkTexture) {
    inkTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, inkTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  gl.bindTexture(gl.TEXTURE_2D, inkTexture);
  if (inkDirty) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, inkCanvas);
    inkDirty = false;
  }
  gl.uniform1i(loc.ink, 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [name, size, offset] of [
    ['pos', 3, 0],
    ['normal', 3, 12],
    ['along', 1, 24],
    ['lace', 2, 28],
  ]) {
    const a = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, size, gl.FLOAT, false, 36, offset);
  }
}
function strikeStrings(list, x, y, strength) {
  const now = performance.now();
  for (const s of list) {
    s.hit = now;
    s.amp = strength;
    s.strike = Math.max(0, Math.min(1, ((s.vertical ? y : x) / s.length + 1) / 2));
  }
}
/** The band the racket is played in: from the top down to the panel, or to the
 *  foot of the screen while the panel is stowed. */
function layoutBand() {
  playTop = 12;
  playHeight = Math.max(height * 0.35, height - (S.panel ? $('.dock').offsetHeight + 16 : 0) - 12);
  $('#keymap').style.top = playTop + 'px';
  $('#keymap').style.bottom = height - playHeight + 'px';
  // A pulled-back view was framed for the band as it was.
  const h = home();
  if (goal.zoom < h.zoom) {
    goal.raw = goal.zoom = Math.max(goal.zoom, Math.min(h.zoom, wholeRacket().zoom));
    Object.assign(goal, track(goal.zoom));
  }
}
function resize() {
  const r = canvas.getBoundingClientRect(),
    d = Math.min(devicePixelRatio, 2);
  width = r.width;
  height = r.height;
  canvas.width = Math.round(width * d);
  canvas.height = Math.round(height * d);
  scale = (width * HEAD_FILL) / (2 * (HEAD.a + HEAD.band));
  cx = width / 2;
  cy = height / 2;
  // Whatever the view is doing, it is doing it that much closer or further.
  if (phone() !== wasPhone) {
    const by = wasPhone ? S.poseZoom / S.phoneZoom : S.phoneZoom / S.poseZoom;
    wasPhone = phone();
    cam.zoom *= by;
    goal.zoom *= by;
    goal.raw *= by;
  }
  layoutBand();
  if (SHOW) show();
  strings.length = 0;
  for (const vertical of [true, false]) {
    const own = family(vertical),
      // The family this one crosses sets the weave, so the over-under alternates
      // exactly at the crossings however unevenly they are spaced.
      crossing = family(!vertical);
    for (let i = 0; i < own.count; i++) {
      const offset = own.position(i);
      strings.push({
        vertical,
        offset,
        length: bedHalfLength(offset, vertical),
        crossing,
        amp: 0,
        hit: 0,
        id: strings.length,
        index: i,
      });
    }
  }
  if (!program) return;
  gl.viewport(0, 0, canvas.width, canvas.height);
  sizeLens();
  const data = [],
    radius = cordRadius();
  for (const s of strings) {
    s.first = data.length / 9;
    const segments = Math.ceil(((s.length * 2) / s.crossing.tightest) * 8);
    // Height of the weave at a point along the string, and its slope there. The
    // string is over one crossing and under the next, so the phase is the index
    // of the crossing it is passing. Past the last one there is nothing left to
    // go over, and it settles back to the plane of the bed within one more gap.
    const lift = radius * 1.12 * (s.vertical ? 1 : -1);
    const weaveAt = axis => {
      const [index, rate] = s.crossing.index(axis),
        last = s.crossing.count - 1,
        past = index < 0 ? -index : index > last ? index - last : 0;
      if (!past) {
        const phase = (index + s.index) * Math.PI;
        return [
          Math.cos(phase) * lift,
          -Math.sin(phase) * lift * Math.PI * rate,
          index + s.index,
          rate,
        ];
      }
      const end = Math.cos(((index < 0 ? 0 : last) + s.index) * Math.PI) * lift,
        d = Math.min(1, past);
      return [
        end * (0.5 + 0.5 * Math.cos(Math.PI * d)),
        -end * 0.5 * Math.PI * Math.sin(Math.PI * d) * rate * Math.sign(index),
        index + s.index,
        // Half a gap past the last crossing there is nothing more to touch.
        past > 0.5 ? 0 : rate,
      ];
    };
    for (let j = 0; j < segments; j++)
      for (let q = 0; q < 12; q++)
        for (const [end, side] of [
          [0, q],
          [1, q],
          [1, q + 1],
          [0, q],
          [1, q + 1],
          [0, q + 1],
        ]) {
          const t = (j + end) / segments,
            p = base(s, t),
            [weave, slope, lap, pace] = weaveAt(s.vertical ? p[1] : p[0]);
          const a = (side / 12) * Math.PI * 2,
            c = Math.cos(a),
            sn = Math.sin(a);
          data.push(
            p[0] + (s.vertical ? c * radius : 0),
            p[1] + (s.vertical ? 0 : c * radius),
            weave + sn * radius,
            s.vertical ? c : -slope * sn,
            s.vertical ? -slope * sn : c,
            sn,
            t,
            lap,
            pace,
          );
        }
    s.count = data.length / 9 - s.first;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
}
addEventListener('resize', resize);
resize();
function frame(now) {
  const dt = lastFrameAt === null ? 0 : Math.min(0.05, (now - lastFrameAt) / 1000);
  lastFrameAt = now;
  if (!document.hidden) {
    updateBalls(now);
    labGraphs.tick(now);
  }
  // Eased by the clock rather than by the frame, so it follows at the same
  // pace on any display.
  const chase = 1 - Math.exp(-dt * S.follow);
  // Worked out here and not when the pointer moves, so the amount can be
  // changed in the settings and seen without touching the mouse again.
  targetX = pointY * 0.13 * S.aim;
  targetY = pointX * 0.16 * S.aim;
  aimX += (targetX - aimX) * chase;
  aimY += (targetY - aimY) * chase;
  swayX += (pointX - swayX) * chase;
  swayY += (pointY - swayY) * chase;
  // `drift` is how far it has gone, as a share of the screen, by the time the
  // pointer is at the edge.
  driftX = (swayX * 2 * S.drift) / 100;
  driftY = (-swayY * 2 * S.drift) / 100;
  stepRecoil(dt);
  stepTwist(dt);
  stepCamera(now, dt);
  const shake = judderAt(now);
  tiltX = aimX + recoil.x + twist.x + shake * Math.sin(judder.lean);
  tiltY = aimY + recoil.y + twist.y + shake * Math.cos(judder.lean);
  // Pushed away from you, so the whole racket takes a little perspective.
  recoilZoom = 18 / (18 + recoil.z);
  if (program && !document.hidden) {
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    paintBackdrop();
    bindStrings();
    gl.uniform2f(loc.tilt, tiltX + cam.pitch, tiltY + cam.turn);
    gl.uniform1f(loc.roll, cam.roll);
    light(loc);
    gl.uniform2f(loc.pool, S.lightX * (1.5 / 0.45), S.lightY * (1.7 / 0.65));
    // A crossing's shadow reaches a little over two string-widths, counting the
    // width the string is actually drawn at from this far back.
    gl.uniform2f(loc.contact, S.contact, 2.4 * Math.max(cordRadius(), 0.55 / (scale * cam.zoom)));
    gl.uniform2f(loc.size, width, height);
    gl.uniform3f(
      loc.view,
      cx + (cam.panX + driftX) * width,
      cy - (cam.panY + driftY) * height,
      scale * recoilZoom * cam.zoom,
    );
    gl.uniform4f(
      loc.look,
      cam.lookX,
      cam.lookY,
      cam.zoom,
      Math.max(0, 0.55 / (scale * cam.zoom) - cordRadius()),
    );
    // Exaggerated visual response: loose strings flex farther and ring longer.
    const tightness = Math.max(0, Math.min(1, (tension - 16) / 16));
    const flex = S.flex * 2.6 * Math.pow(0.45 / 2.6, tightness),
      damping = (1.3 + 2.3 * tightness) / S.sustain,
      frequency = 58 * Math.sqrt(tension / 24);
    gl.enable(gl.DEPTH_TEST);
    for (const s of strings) {
      // A string that has torn whips as it lets go, then hangs there broken:
      // parted where it tore, by about a ball's seam either side, its ends
      // sprung one way or the other, and past ringing.
      const tear = wear.tear(s),
        age = (now - (tear ? tear.at : s.hit)) / 1000,
        energy = reduced
          ? 0
          : tear
            ? 3.5 * Math.exp(-age * 9)
            : s.amp * flex * Math.exp(-age * damping);
      if (tear)
        gl.uniform4f(
          loc.torn,
          ((s.vertical ? tear.y : tear.x) / s.length + 1) / 2,
          0.05 / s.length,
          s.index % 2 ? 1 : -1,
          1,
        );
      else gl.uniform4f(loc.torn, 0, 0, 0, 0);
      gl.uniform4f(loc.vibration, age, energy, s.vertical ? 1 : 0, frequency);
      gl.uniform1f(loc.hitPoint, s.strike ?? 0.5);
      gl.drawArrays(gl.TRIANGLES, s.first, s.count);
    }
    renderFrame();
  }
  if (!document.hidden) renderBalls(now);
  if (program && !document.hidden) finishPicture(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
let down = false,
  prev = null;
function distance(p, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
let lastPointerBall = 0;
function playPoint(p, old) {
  const hits = [];
  for (const s of strings) {
    if (wear.tornAt(s)) continue;
    const a = project(...base(s, 0)),
      b = project(...base(s, 1));
    let hit = distance(p, a, b) < 8;
    if (old) {
      const cross = (v, w, z) => (w[0] - v[0]) * (z[1] - v[1]) - (w[1] - v[1]) * (z[0] - v[0]);
      hit =
        hit || (cross(a, b, p) * cross(a, b, old) < 0 && cross(old, p, a) * cross(old, p, b) < 0);
    }
    if (hit) hits.push(s);
  }
  // A press between the strings is a hit all the same: the ball lands there,
  // on the strings round it. A drag still has to cross a string to play it.
  if (!hits.length && !old) {
    const [x, y] = unproject(...p);
    if (inTheBed(x, y)) hits.push(...stringsNear(x, y).filter(s => !wear.tornAt(s)));
  }
  if (!hits.length) {
    // A press that misses the bed may land on the frame. A drag does not
    // count: a strum that runs off the bed would shake the racket every time.
    if (!old) frameShot(p);
    return;
  }
  const now = performance.now();
  // A drag strums, and in a melody each ball is the next note of the tune, so
  // they are let through at a pace a tune can be heard at.
  if (old && now - lastPointerBall < (S.melody ? 150 : 75)) return;
  lastPointerBall = now;
  const [x, y] = unproject(...p),
    strength =
      S.hitStrength *
      (old ? Math.min(0.9, 0.28 + Math.hypot(p[0] - old[0], p[1] - old[1]) / 100) : 0.7);
  const region = regionAtPoint(p);
  launchBall(
    x,
    y,
    (ix = x, iy = y) => {
      const affected = Math.hypot(ix - x, iy - y) > 0.1 ? stringsNear(ix, iy) : hits;
      sound(region, ix, iy, strength);
      strikeStrings(affected, ix, iy, strength);
    },
    strength,
  );
}
/** How far out a point of the plane of the strings is, against a hoop with
 *  half-axes `a` and `b`: under 1 inside it, 1 on it. */
const outOf = (x, y, a, b) =>
  (Math.abs(x / a) ** HEAD.n + Math.abs(y / b) ** HEAD.n) ** (1 / HEAD.n);
/** Whether a point of that plane is in the bed: inside the hoop's inside wall. */
const inTheBed = (x, y) => outOf(x, y, HEAD.a - HEAD.band, HEAD.b - HEAD.band) < 1;
/** Whether it is on the frame: the beam of the hoop, between its inside wall
 *  and its outside one, or one of the legs. */
function onTheFrame(x, y) {
  if (outOf(x, y, HEAD.a + HEAD.band, HEAD.b + HEAD.band) <= 1 && !inTheBed(x, y)) return true;
  return LEG_LINE.some(step => Math.hypot(Math.abs(x) - step.x, y - step.y) <= step.band);
}
/** A ball at the frame, where the pointer is: it knocks, the strings beside it
 *  shiver, and the racket and the page shake. */
function frameShot(p) {
  const [x, y] = unproject(...p);
  if (!onTheFrame(x, y)) return;
  const strength = S.hitStrength * 0.7;
  launchBall(
    x,
    y,
    (ix = x, iy = y) => {
      // Down a leg, toward the handle, it knocks duller.
      frameSound(strength, Math.max(0, Math.min(1, (-iy - HEAD.b * 0.7) / (HEAD.b * 1.4))));
      strikeStrings(
        stringsNear(ix, iy).filter(s => !wear.tornAt(s)),
        ix,
        iy,
        0.2 + strength * 0.3,
      );
    },
    strength,
    true,
  );
}
function pointer(e) {
  const r = canvas.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0 || down) return;
  down = true;
  prev = pointer(e);
  canvas.setPointerCapture(e.pointerId);
  if (mode === 'stencil') beginStroke(prev);
  else {
    initAudio();
    playPoint(prev, null);
  }
});
canvas.addEventListener('pointermove', e => {
  if (!down) return;
  const p = pointer(e);
  if (mode === 'stencil') extendStroke(p);
  else playPoint(p, prev);
  prev = p;
});
// The wheel, or a pinch on a trackpad, moves the camera: back as far as the
// whole racket, in to a close look at the strings. Pushing in holds whatever is
// under the pointer where it is; pulling back past the home pose follows the
// line the arrival came in on.
canvas.addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    const h = home();
    if (arrival) {
      // Caught mid-turn: finish by the short way round rather than unwinding.
      // The wheel has the racket now, so nothing is cued until it lets go.
      arrival = null;
      const near = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b));
      cam.turn = near(cam.turn, h.turn);
      cam.roll = near(cam.roll, h.roll);
      Object.assign(goal, h, { zoom: cam.zoom, lookX: cam.lookX, lookY: cam.lookY, raw: cam.zoom });
    }
    const step = (e.deltaMode === 1 ? 16 : 1) * e.deltaY * (e.ctrlKey ? 0.012 : 0.0018);
    // The wheel scrubs the racket's entrance, backwards. `spun` is how far it
    // has been wound, from 0 at the home pose: the racket turns once round,
    // pitches and rolls as the intro has it, and draws back until the whole
    // of it is in view, all in step with the wheel,
    // so a little scrolling moves it a little and stopping part-way holds it
    // part-way. Winding the other way turns it the other way round. Past the
    // full wind it is as far back as it goes and only keeps turning.
    spun = Math.max(-2, Math.min(2, spun + step * 0.25));
    const far = Math.abs(spun),
      way = Math.sign(spun),
      part = Math.min(1, far),
      eased = part * part * (3 - 2 * part),
      // The panels are out of the way by then, so the racket has the whole
      // height of the screen and ends up in the middle of it.
      back = Math.min(h.zoom, (height * 0.8) / ((RACKET.top - RACKET.butt) * scale)),
      zoom = h.zoom * (back / h.zoom) ** eased,
      middle = (RACKET.top + RACKET.butt) / 2;
    Object.assign(goal, {
      zoom,
      raw: zoom,
      // The point looked at travels in a straight line across the screen.
      lookX: (h.lookX * h.zoom * (1 - eased)) / zoom,
      lookY: (h.lookY * h.zoom * (1 - eased) + middle * back * eased) / zoom,
      // One whole turn to the full wind, so it is face on again when it gets
      // there, tipped and rolled as the intro starts it.
      turn: h.turn + way * 2 * Math.PI * far,
      pitch: h.pitch + way * rad(S.introPitch) * part,
      roll: h.roll + way * rad(S.introRoll) * part,
    });
    wheeled();
  },
  { passive: false },
);
// While the wheel is turning the panels get out of the way, and the racket is
// only on loan: a moment after the wheel stops it drifts back to the home pose,
// and the panels come back in behind it. `spun` is how far the wheel has wound
// it since it was last home: 1 is the whole of the intro's turn.
let wheelRest = 0,
  panelsBack = 0,
  spun = 0;
function wheeled() {
  document.body.classList.add('arriving');
  pace = 9;
  clearTimeout(wheelRest);
  clearTimeout(panelsBack);
  wheelRest = setTimeout(() => {
    pace = 3;
    // However many times round it has been, it goes home by the short way.
    const h = home();
    cam.turn = h.turn + Math.atan2(Math.sin(cam.turn - h.turn), Math.cos(cam.turn - h.turn));
    spun = 0;
    goHome();
    panelsBack = setTimeout(settled, 500);
  }, 700);
}
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
  canvas.addEventListener(ev, () => {
    down = false;
    prev = null;
    finishStroke();
  });
// Nine ascending C-major notes across a 3 by 3 grid (Z aliases Y).
const keyboardRows = ['qwe', 'asd', 'zxc'],
  majorScale = [0, 2, 4, 5, 7, 9, 11, 12, 14],
  heldKeys = new Set();
const regions = keyboardRows.flatMap((row, r) =>
  [...row].map((key, c) => ({
    key,
    row: r,
    col: c,
    midi: 36 + majorScale[r * 3 + c],
    hit: 0,
    amp: 0,
    element: null,
  })),
);
const regionByKey = new Map(regions.map(r => [r.key, r]));
function regionAtPoint([px, py]) {
  const col = Math.max(0, Math.min(2, Math.floor((px / width) * 3)));
  const row = Math.max(
    0,
    Math.min(2, Math.floor(((py - playTop) / Math.max(1, playHeight - playTop)) * 3)),
  );
  return regions[row * 3 + col];
}
for (const region of regions) {
  const zone = document.createElement('div');
  zone.className = 'key-zone';
  const key = document.createElement('kbd');
  key.textContent = region.key === 'z' ? 'Y' : region.key.toUpperCase();
  const note = document.createElement('span');
  note.textContent = '';
  region.noteLabel = note;
  zone.append(key, note);
  $('#keymap').append(zone);
  region.element = zone;
}
// Melodies. With `melody` on, it does not matter which key or which string: every
// hit is the next note of the tune, so there is no wrong note to play, only the
// rhythm to find. What a hit can still get wrong is where on the bed it lands.
// In the sweet spot the note is true; out toward the frame it comes out flat,
// weak and sour, as a ball does off the edge of a real racket.
//
// The tunes are old enough to belong to everyone, apart from the boogie, which
// is the stock twelve-bar figure and nobody's. Each is a run of notes counted
// in semitones from its key note; the timing is the player's.
const SONGS = {
  // When the Saints Go Marching In, traditional.
  saints: [
    0, 4, 5, 7, 0, 4, 5, 7, 0, 4, 5, 7, 4, 0, 4, 2, 4, 4, 2, 0, 0, 4, 7, 7, 5, 4, 5, 7, 4, 0, 2, 0,
  ],
  // The Ode to Joy from Beethoven's ninth, 1824.
  ode: [
    4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4, 4, 2, 2, 4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4, 2, 0, 0, 2, 2,
    4, 0, 2, 4, 5, 4, 0, 2, 4, 5, 4, 2, 0, 2, -5, 4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4, 2, 0, 0,
  ],
  // In the Hall of the Mountain King, from Grieg's Peer Gynt, 1875.
  mountain: [0, 2, 3, 5, 7, 3, 7, 6, 2, 6, 5, 1, 5, 0, 2, 3, 5, 7, 3, 7, 12, 10, 7, 3, 7, 10],
  // Twelve bars of boogie: the same eight-note figure walked up and back, on the
  // first, fourth and fifth degrees in the order the blues has always had them.
  boogie: [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 7].flatMap(root =>
    [0, 4, 7, 9, 10, 9, 7, 4].map(step => root + step),
  ),
};
let songAt = 0,
  songLast = -Infinity;
/** The next note of the tune, as a MIDI number. Left alone for a few seconds, it
 *  starts again from the top instead of picking up mid-phrase. */
function nextNote() {
  const song = SONGS[S.song] ?? SONGS.saints,
    now = performance.now();
  if (now - songLast > 5000) songAt = 0;
  songLast = now;
  return 36 + song[songAt++ % song.length];
}
/** What a ball landing at `x, y` sounds. */
function sound(region, x, y, strength) {
  // Where both strings have torn there is nothing for the ball to sound.
  if (wear.dead(x, y)) return;
  if (!S.melody) return pluck(region, strength, region.midi);
  // Checked here as well as in `pluck`, so a hit that is going to be dropped
  // for coming too soon does not use up a note of the tune.
  if (performance.now() - region.hit < 100) return;
  // How far out from the middle of the bed, from 0 to 1 at the frame. The
  // inner fifth is all sweet spot.
  const out = Math.min(1, Math.hypot(x / BED.a, y / BED.b)),
    sour = Math.min(1, S.sourness * Math.max(0, (out - 0.22) / 0.78) ** 1.3);
  // Up to three quarters of a semitone flat: plainly off, and still the tune.
  pluck(region, strength * (1 - 0.4 * sour), nextNote() - 0.75 * sour, sour);
}
/** A ball dead on the sweet spot, which is what the space bar plays. */
function playSweet() {
  const region = regions[4],
    strength = 0.8 * S.hitStrength;
  launchBall(
    0,
    0,
    (ix = 0, iy = 0) => {
      strikeStrings(stringsNear(ix, iy), ix, iy, strength);
      sound(region, ix, iy, strength);
    },
    strength,
  );
}
function playRegion(region) {
  const px = ((region.col + 0.5) * width) / 3,
    py = playTop + ((region.row + 0.5) * (playHeight - playTop)) / 3;
  // The nine keys are nine places on the bed, fixed by the playing view, so they
  // still land on the strings when the camera is somewhere else.
  const [x, y] = unproject(px, py, REST);
  const vertical = strings
    .filter(s => s.vertical)
    .sort((a, b) => Math.abs(a.offset - x) - Math.abs(b.offset - x));
  const horizontal = strings
    .filter(s => !s.vertical)
    .sort((a, b) => Math.abs(a.offset - y) - Math.abs(b.offset - y));
  region.element.classList.add('active');
  const strength = 0.75 * S.hitStrength;
  launchBall(
    x,
    y,
    (ix = x, iy = y) => {
      strikeStrings(stringsNear(ix, iy), ix, iy, strength);
      sound(region, ix, iy, strength);
    },
    strength,
  );
}
function releaseKey(key) {
  heldKeys.delete(key);
  const region = regionByKey.get(key);
  if (region) region.element.classList.remove('active');
}
function releaseKeys() {
  for (const key of heldKeys) releaseKey(key);
}
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || tune.typing()) return;
  // The space bar is the hit that cannot miss. Left alone while a button or a
  // switch has the focus, where it already means press this.
  if (e.code === 'Space') {
    if (['BUTTON', 'INPUT', 'SUMMARY', 'A'].includes(document.activeElement?.tagName)) return;
    e.preventDefault();
    if (!e.repeat) playSweet();
    return;
  }
  const key = e.key.toLowerCase() === 'y' ? 'z' : e.key.toLowerCase(),
    region = regionByKey.get(key);
  if (!region) return;
  e.preventDefault();
  if (e.repeat || heldKeys.has(key)) return;
  heldKeys.add(key);
  playRegion(region);
});
addEventListener('keyup', e => releaseKey(e.key.toLowerCase() === 'y' ? 'z' : e.key.toLowerCase()));
addEventListener('blur', releaseKeys);
function updateTension() {
  const val = unit === 'kg' ? tension : tension * 2.20462262,
    other = unit === 'kg' ? 'pounds' : 'kilograms';
  $('#tensionValue').textContent = val.toFixed(1);
  // How far along its bar the tension stands, for the bar to fill itself to.
  $('#tension').style.setProperty('--fill', ((tension - 16) / 16) * 100 + '%');
  // The unit is a button that says which one is showing and switches to the other.
  $('#unit').textContent = unit.toUpperCase();
  $('#unit').title = 'Show in ' + other;
  $('#unit').setAttribute(
    'aria-label',
    'Unit: ' + (unit === 'kg' ? 'kilograms' : 'pounds') + '. Show in ' + other,
  );
  cockpit.tension(tension);
  $('#tension').setAttribute(
    'aria-valuetext',
    tension + ' kilograms, ' + (tension * 2.20462262).toFixed(1) + ' pounds',
  );
  if (audio)
    for (const v of activeVoices)
      v.source.playbackRate.setTargetAtTime(
        Math.pow(2, (v.baseMidi + tensionSemitones() - v.sampleMidi) / 12) * v.detune,
        audio.currentTime,
        0.04,
      );
  for (const region of regions) {
    const midi =
        region.midi +
        tensionSemitones() +
        (voice === 'guitar' || voice === 'acoustic' ? GUITAR_UP : 0),
      nearest = Math.round(midi),
      cents = Math.round((midi - nearest) * 100);
    // In a melody a key has no note of its own, so there is nothing to print.
    region.noteLabel.textContent = S.melody
      ? ''
      : ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][
          ((nearest % 12) + 12) % 12
        ] +
        (Math.floor(nearest / 12) - 1) +
        (cents ? ' ' + (cents > 0 ? '+' : '') + cents + '¢' : '');
  }
}
// The dial and the voice list are two of the settings, so they go through the
// table and it keeps the panel and the sheet in step.
$('#tension').oninput = e => tune.set('tension', e.target.value);
$('#unit').onclick = () => {
  unit = unit === 'kg' ? 'lbs' : 'kg';
  updateTension();
  wear.refresh();
};
updateTension();
$('#sound').onclick = () => {
  initAudio();
  muted = !muted;
  if (master) master.gain.setTargetAtTime(muted ? 0 : S.volume, audio.currentTime, 0.03);
  $('#sound').setAttribute('aria-checked', String(!muted));
  $('#sound').title = muted ? 'Unmute sound' : 'Mute sound';
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    balls.length = 0;
    releaseKeys();
    if (audio) audio.suspend();
  } else if (audio) audio.resume();
});

// Paint in the string bed's local coordinates so it follows the woven 3D surface.
let strokes = [],
  currentStroke = null;
// Black is the one ink that takes ink off. The strings are black, so that is
// what painting them black comes to, and it leaves them as they were strung.
const ERASES = '#000000';
function inkPoint(p) {
  const [x, y] = unproject(...p);
  return [(0.5 + x / (inkExtent * 2)) * 2048, (0.5 - y / (inkExtent * 2)) * 2048];
}
function paintSegment(stroke, a, b) {
  const ctx = inkContext;
  ctx.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over';
  ctx.strokeStyle = ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.size;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  if (a[0] === b[0] && a[1] === b[1]) {
    ctx.arc(a[0], a[1], stroke.size / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  }
  inkDirty = true;
}
function beginStroke(p) {
  currentStroke = {
    color: $('#ink-color').value,
    erase: $('#ink-color').value === ERASES,
    size: (Number($('#brush-size').value) / (scale * cam.zoom) / (inkExtent * 2)) * 2048,
    points: [inkPoint(p)],
  };
  paintSegment(currentStroke, currentStroke.points[0], currentStroke.points[0]);
}
function extendStroke(p) {
  if (!currentStroke) return;
  const point = inkPoint(p);
  paintSegment(currentStroke, currentStroke.points.at(-1), point);
  currentStroke.points.push(point);
}
function finishStroke() {
  if (currentStroke) {
    strokes.push(currentStroke);
    currentStroke = null;
  }
}
function redrawInk() {
  inkContext.clearRect(0, 0, 2048, 2048);
  for (const s of strokes) {
    paintSegment(s, s.points[0], s.points[0]);
    for (let i = 1; i < s.points.length; i++) paintSegment(s, s.points[i - 1], s.points[i]);
  }
  inkDirty = true;
}
// Stencil mode changes two things and nothing else: a drag on the strings
// paints instead of playing, and the stencil's tools take the place of the
// sound panels. The racket still follows the pointer, the keys and the space
// bar still play, balls in flight carry on, and the wheel still turns it.
let panelSwap = 0;
function setMode(next) {
  finishStroke();
  down = false;
  prev = null;
  mode = next;
  markSwitch();
  canvas.setAttribute(
    'aria-label',
    mode === 'stencil'
      ? 'Draw on the tennis strings. Drag to paint. The keys still play: Q W E A S D Y X C.'
      : 'Interactive tennis strings. Ascending notes: Q W E A S D Y X C. Z also works in place of Y.',
  );
  // The panels change places. Those of the mode being left drop away; the page
  // is switched over while nothing of them shows; and the other mode's come up.
  document.body.classList.add('swapping');
  clearTimeout(panelSwap);
  panelSwap = setTimeout(
    () => {
      document.body.dataset.mode = mode;
      $('#stencil-tools').hidden = mode !== 'stencil';
      layoutBand();
      // Two frames, so the incoming panels are laid out below the screen
      // before they are let go.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => document.body.classList.remove('swapping')),
      );
    },
    // As long as the panels take to drop away.
    reduced ? 0 : 460,
  );
}
// The switch above the panel: Play and Stencil. Pressing one brings its panel
// up; pressing the one that is lit puts the panel away, and then neither is
// lit. Stencilling only lasts as long as its panel is up: with no panel, or
// with Play's, a drag on the strings plays.
function markSwitch() {
  for (const [id, which, name] of [
    ['#mode-sound', 'sound', 'play'],
    ['#mode-stencil', 'stencil', 'stencil'],
  ]) {
    const lit = S.panel && mode === which;
    $(id).setAttribute('aria-pressed', String(lit));
    $(id).title = (lit ? 'Hide' : 'Show') + ' the ' + name + ' panel';
  }
}
for (const [id, which] of [
  ['#mode-sound', 'sound'],
  ['#mode-stencil', 'stencil'],
])
  $(id).onclick = () => {
    if (S.panel && mode === which) return tune.set('panel', false);
    if (mode !== which) setMode(which);
    tune.set('panel', true);
  };
// The brush and the ink are each chosen from a few, drawn as circles: the one
// in use solid, the rest dotted. What is chosen is kept in a hidden field, which
// is where the painting reads it from.
function pick(group, chosen) {
  for (const c of group.querySelectorAll('.choice')) {
    c.setAttribute('aria-checked', String(c === chosen));
    // One stop for the Tab key in each group; the arrows move within it.
    c.setAttribute('tabindex', c === chosen ? '0' : '-1');
  }
}
function setBrush(ring) {
  pick($('#brush-sizes'), ring);
  $('#brush-size').value = ring.dataset.size;
  $('#brush-value').value = ring.dataset.size + ' px';
  updateCursorSize();
}
function setInk(swatch) {
  pick($('#ink-colours'), swatch);
  $('#ink-color').value = swatch.dataset.ink;
  $('#ink-value').value = swatch.dataset.name;
  // The ring in use on the brush card is washed with the ink it will paint,
  // or for black, which would not show, with the grey its swatch is drawn in.
  $('#tool-brush').style.setProperty('--ink-now', swatch.dataset.edge ?? swatch.dataset.ink);
}
// The rings of the brush lie one inside the other, so a click is read by how
// far it is from the middle: it takes the smallest ring it falls inside.
$('#brush-sizes').addEventListener('click', e => {
  const svg = e.currentTarget,
    box = svg.getBoundingClientRect(),
    unit = 210 / Math.min(box.width, box.height),
    far =
      Math.hypot(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2) * unit,
    rings = [...svg.querySelectorAll('.choice')].sort(
      (a, b) => a.r.baseVal.value - b.r.baseVal.value,
    );
  // Half way to the next ring out still counts as this one.
  const ring =
    rings.find((r, i) => {
      const next = rings[i + 1];
      return far <= (next ? (r.r.baseVal.value + next.r.baseVal.value) / 2 : Infinity);
    }) ?? rings.at(-1);
  setBrush(ring);
  ring.focus({ preventScroll: true });
});
$('#ink-colours').addEventListener('click', e => {
  const swatch = e.target.closest('.choice');
  if (swatch) setInk(swatch);
});
for (const [group, set] of [
  ['#brush-sizes', setBrush],
  ['#ink-colours', setInk],
])
  $(group).addEventListener('keydown', e => {
    const all = [...e.currentTarget.querySelectorAll('.choice')],
      at = all.indexOf(document.activeElement),
      step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (at < 0) return;
    if (step) {
      e.preventDefault();
      const next = all[(at + step + all.length) % all.length];
      set(next);
      next.focus({ preventScroll: true });
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      set(all[at]);
    }
  });
// There is no button for it any more, but the usual keys still take back the
// last stroke.
addEventListener('keydown', e => {
  if (
    mode === 'stencil' &&
    (e.ctrlKey || e.metaKey) &&
    e.key.toLowerCase() === 'z' &&
    !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)
  ) {
    e.preventDefault();
    finishStroke();
    strokes.pop();
    redrawInk();
  }
});

const playCursor = $('#play-cursor');
function updateCursorSize() {
  playCursor.style.setProperty('--brush-size', $('#brush-size').value + 'px');
}
setBrush($('#brush-sizes [data-size="56"]'));
setInk($('#ink-colours .choice'));
function hideCursor() {
  playCursor.classList.remove('visible');
  resetCursorPress();
}
addEventListener('pointermove', e => {
  if (e.pointerType === 'touch' || e.target !== canvas) {
    hideCursor();
    return;
  }
  playCursor.style.left = e.clientX + 'px';
  playCursor.style.top = e.clientY + 'px';
  playCursor.classList.add('visible');
});
canvas.addEventListener('pointerleave', hideCursor);
addEventListener('blur', hideCursor);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hideCursor();
});
updateCursorSize();

let cursorAnimation = null,
  cursorPointer = null;
function resetCursorPress() {
  cursorPointer = null;
  playCursor.classList.remove('pressed');
  if (cursorAnimation) {
    cursorAnimation.cancel();
    cursorAnimation = null;
  }
}
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0 || e.pointerType === 'touch' || cursorPointer !== null) return;
  resetCursorPress();
  cursorPointer = e.pointerId;
  playCursor.style.left = e.clientX + 'px';
  playCursor.style.top = e.clientY + 'px';
  playCursor.classList.add('visible');
  playCursor.classList.add('pressed');
  if (reduced) return;
  const centered = 'translate(-50%,-50%)';
  const frames =
    mode === 'sound'
      ? [
          { transform: centered + ' scale(.7)', boxShadow: '0 0 0 0 rgba(255,255,255,.5)' },
          {
            transform: centered + ' scale(1.35)',
            boxShadow: '0 0 0 7px rgba(255,255,255,.15)',
            offset: 0.4,
          },
          { transform: centered + ' scale(1)', boxShadow: '0 0 0 14px rgba(255,255,255,0)' },
        ]
      : [
          { transform: centered + ' scale(1)', boxShadow: '0 0 0 0 rgba(255,255,255,.3)' },
          {
            transform: centered + ' scale(.95)',
            boxShadow: '0 0 0 3px rgba(255,255,255,.12)',
            offset: 0.35,
          },
          { transform: centered + ' scale(1)', boxShadow: '0 0 0 6px rgba(255,255,255,0)' },
        ];
  cursorAnimation = playCursor.animate(frames, {
    duration: mode === 'sound' ? 320 : 220,
    easing: 'ease-out',
  });
});
addEventListener('pointerup', e => {
  if (e.pointerId !== cursorPointer) return;
  cursorPointer = null;
  playCursor.classList.remove('pressed');
  if (mode !== 'stencil' || reduced) return;
  if (cursorAnimation) cursorAnimation.cancel();
  cursorAnimation = playCursor.animate(
    [
      { transform: 'translate(-50%,-50%) scale(.98)' },
      { transform: 'translate(-50%,-50%) scale(1.025)', offset: 0.45 },
      { transform: 'translate(-50%,-50%) scale(1)' },
    ],
    { duration: 180, easing: 'ease-out' },
  );
});
canvas.addEventListener('pointercancel', resetCursorPress);
canvas.addEventListener('lostpointercapture', () => {
  if (cursorPointer !== null) resetCursorPress();
});

// The guitars. Neither is a recording: each note is a plucked string worked out
// when it is played, by the method Karplus and Strong found. A burst the length
// of one cycle is fed round a loop that averages each sample with its
// neighbour and loses a little each time round, so the upper partials die first
// and the note darkens as it rings, the way a string's does. Since the burst is
// drawn afresh, no two plucks are quite alike. The nine keys sit an octave
// below a guitar's range, so both play them an octave up.
//
// What differs is what the string is plugged into. The acoustic one goes through
// a few resonances that stand for a wooden body. The electric one goes into an
// amplifier turned up until it clips, which is the whole sound of rock and
// roll: it plays each key as a power chord, root and fifth and octave, because
// those are the intervals that stay clean when they are distorted together.
/** The acoustic body: what a soundboard adds to a bare string. Two low
 *  resonances for the air in the box and the top, a little presence, and the
 *  far top rolled off. */
function guitarBody() {
  if (guitarIn) return guitarIn;
  guitarIn = audio.createGain();
  chain(guitarIn, [
    ['highpass', 70, 0.7, 0],
    ['peaking', 105, 2.2, 5],
    ['peaking', 210, 2.5, 4],
    ['peaking', 420, 3, 2],
    ['peaking', 2800, 1.1, 2.5],
    ['lowpass', 7000, 0.7, 0],
  ]).connect(master);
  return guitarIn;
}
/** Run `from` through a row of filters, each [type, Hz, Q, dB], and hand back
 *  the last of them. */
function chain(from, filters) {
  let node = from;
  for (const [type, hz, q, db] of filters) {
    const filter = audio.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;
    filter.gain.value = db;
    node.connect(filter);
    node = filter;
  }
  return node;
}
/** How the amplifier bends the wave: the harder it is driven, the squarer.
 *  Leaning it a little to one side clips the two halves unequally, as a valve
 *  does, which is where the warmth in the grit comes from. */
function driveCurve() {
  const push = 2 + 60 * S.drive * S.drive,
    curve = new Float32Array(2048);
  for (let i = 0; i < curve.length; i++)
    curve[i] = Math.tanh(push * ((i / (curve.length - 1)) * 2 - 1) + 0.12) - Math.tanh(0.12);
  return curve;
}
/** The amplifier. The lows are trimmed and the mids pushed before the clipping,
 *  so it stays tight instead of flubbing; after it comes the speaker cabinet,
 *  which is mostly a matter of what it cannot reproduce, the fizz above four or
 *  five kilohertz. And a single quick echo behind it all, the slapback every
 *  rock and roll record of the fifties was made with. */
function guitarAmp() {
  if (ampIn) return ampIn;
  ampIn = audio.createGain();
  ampShape = audio.createWaveShaper();
  ampShape.curve = driveCurve();
  ampShape.oversample = '4x';
  chain(ampIn, [
    ['highpass', 110, 0.7, 0],
    ['peaking', 900, 0.8, 5],
  ]).connect(ampShape);
  const out = audio.createGain(),
    echo = audio.createDelay(0.5),
    again = audio.createGain(),
    wet = audio.createGain();
  out.gain.value = 0.2;
  chain(ampShape, [
    ['highpass', 85, 0.7, 0],
    ['peaking', 160, 1.2, 3],
    ['peaking', 2300, 1.4, 4],
    ['lowpass', 4300, 0.9, 0],
    ['lowpass', 6000, 0.6, 0],
  ]).connect(out);
  out.connect(master);
  echo.delayTime.value = 0.115;
  again.gain.value = 0.22;
  wet.gain.value = 0.2;
  out.connect(echo);
  echo.connect(again);
  again.connect(echo);
  echo.connect(wet);
  wet.connect(master);
  return ampIn;
}
function playGuitar(strength, note, electric, sour = 0) {
  if (!electric) return pluckString(note + GUITAR_UP, strength, 0.26 + 0.34 * strength, false);
  // A mis-hit puts the three strings out with each other as well as flat, by
  // up to half a semitone either way, so the chord itself curdles.
  const stray = () => (Math.random() * 2 - 1) * 0.5 * sour;
  // Root, fifth, octave: quieter as they go up, so the root still leads.
  for (const [above, level] of [
    [0, 1],
    [7, 0.8],
    [12, 0.5],
  ])
    pluckString(
      note + GUITAR_UP + above + stray(),
      strength,
      (0.22 + 0.2 * strength) * level,
      true,
    );
}
function pluckString(midi, strength, level, electric) {
  strength = Math.min(1, strength);
  const rate = audio.sampleRate,
    hz = noteFrequency(midi),
    // A whole number of samples to the cycle; the loop's averaging adds half
    // a sample, and playing the result a shade fast or slow makes up the rest.
    period = Math.max(2, Math.round(rate / hz - 0.5)),
    made = rate / (period + 0.5),
    // How long it rings: longer for low strings than high, longer still for
    // a solid guitar with nothing to give its energy to, and scaled by the
    // note length in the settings.
    ring = Math.min(
      7,
      S.noteLength * (electric ? 3.4 : 2.2) * Math.min(1.6, Math.max(0.45, (165 / hz) ** 0.4)),
    ),
    length = Math.floor(rate * Math.min(electric ? 4.5 : 5, ring * 1.05)),
    loss = 10 ** (-3 / (ring * made)),
    buffer = audio.createBuffer(1, length, rate),
    data = buffer.getChannelData(0);
  // The pluck. A plucked string starts as a bend, not a hiss: nearly all of its
  // energy is in the first dozen or so partials, more of them the harder it is
  // struck, and more again off a pick on steel. So the noise is smoothed twice
  // over, with the turnover a multiple of the note itself, and each pass is run
  // round the cycle twice so that its end meets its beginning. Then a copy of
  // it moved part of the way round is taken from it, which is what plucking
  // that far along the string does: the partials with a node there go missing.
  const turnover = hz * (electric ? 7 + 14 * strength : 4 + 11 * strength),
    edge = 1 - Math.exp((-2 * Math.PI * turnover) / rate),
    burst = Float32Array.from({ length: period }, () => Math.random() * 2 - 1),
    pick = Math.max(1, Math.round(period * (electric ? 0.13 : 0.19)));
  for (let pass = 0; pass < 2; pass++) {
    let smooth = 0;
    for (let i = 0; i < period * 2; i++) {
      smooth += edge * (burst[i % period] - smooth);
      if (i >= period) burst[i - period] = smooth;
    }
  }
  let mean = 0;
  for (let i = 0; i < period; i++) {
    data[i] = burst[i] - burst[(i - pick + period) % period];
    mean += data[i] / period;
  }
  let peak = 0;
  for (let i = 0; i < period; i++) {
    data[i] -= mean;
    peak = Math.max(peak, Math.abs(data[i]));
  }
  for (let i = 0; i < period; i++) data[i] *= 0.9 / (peak || 1);
  for (let i = period + 1; i < length; i++)
    data[i] = loss * 0.5 * (data[i - period] + data[i - period - 1]);
  data[period] = loss * data[0];
  // Let go of the end rather than cutting it.
  const tail = Math.min(length, Math.floor(rate * 0.06));
  for (let i = 0; i < tail; i++) data[length - 1 - i] *= i / tail;
  const source = audio.createBufferSource(),
    gain = audio.createGain(),
    t = audio.currentTime,
    sampleMidi = 69 + 12 * Math.log2(made / 440);
  source.buffer = buffer;
  source.playbackRate.value = hz / made;
  gain.gain.value = level;
  source.connect(gain);
  gain.connect(electric ? guitarAmp() : guitarBody());
  // Kept in the terms the other voices use, so turning the tension dial bends
  // a ringing note along with the rest.
  const entry = { source, gain, baseMidi: midi, sampleMidi, detune: 1 };
  activeVoices.push(entry);
  if (activeVoices.length > 24) {
    const old = activeVoices.shift();
    old.gain.gain.cancelScheduledValues(t);
    old.gain.gain.setTargetAtTime(0, t, 0.015);
    old.source.stop(t + 0.06);
  }
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
    const i = activeVoices.indexOf(entry);
    if (i >= 0) activeVoices.splice(i, 1);
  };
  source.start(t);
}

let lastGroan = -1,
  lastGroanHit = -Infinity;
function loadGroans() {
  for (let i = 1; i <= 5; i++) {
    const key = 'groan-' + i;
    if (!sampleBytes.has(key))
      sampleBytes.set(
        key,
        fetch('./audio/' + key + '.mp3')
          .then(r => {
            if (!r.ok) throw Error('Groan unavailable');
            return r.arrayBuffer();
          })
          .catch(() => null),
      );
  }
}
async function playGroan(strength, note, hitTime) {
  // A ball touches several strings; give each contact one vocal hit.
  if (hitTime - lastGroanHit < 65) return;
  lastGroanHit = hitTime;
  loadGroans();
  let index;
  do {
    index = 1 + Math.floor(Math.random() * 5);
  } while (index === lastGroan);
  lastGroan = index;
  try {
    const buffer = await getSample('groan-' + index);
    if (
      voice !== 'groans' ||
      muted ||
      document.hidden ||
      performance.now() - hitTime > 700 ||
      audio.state !== 'running'
    )
      return;
    const source = audio.createBufferSource(),
      gain = audio.createGain(),
      t = audio.currentTime;
    const baseMidi = 48 + ((note ?? 48) - 48) * 0.2,
      detune = 0.96 + Math.random() * 0.08;
    source.buffer = buffer;
    source.playbackRate.value = Math.pow(2, (baseMidi + tensionSemitones() - 48) / 12) * detune;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.5 + strength * 0.35, t + 0.01);
    source.connect(gain);
    gain.connect(master);
    const entry = { source, gain, baseMidi, sampleMidi: 48, detune };
    activeVoices.push(entry);
    if (activeVoices.length > 24) {
      const old = activeVoices.shift();
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setTargetAtTime(0, t, 0.015);
      old.source.stop(t + 0.06);
    }
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      const i = activeVoices.indexOf(entry);
      if (i >= 0) activeVoices.splice(i, 1);
    };
    source.start(t);
  } catch (e) {
    $('#hint').textContent = 'The groans could not load. Refresh to try again.';
  }
}

let operaVowel = 0.55,
  operaLastHit = -Infinity,
  operaRoom = null,
  operaGeneration = 0;
function operaReverb() {
  if (operaRoom) return operaRoom;
  const reverb = audio.createConvolver(),
    wet = audio.createGain(),
    length = Math.floor(audio.sampleRate * 0.65),
    impulse = audio.createBuffer(2, length, audio.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = impulse.getChannelData(c);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      smooth = 0.65 * smooth + 0.35 * (Math.random() * 2 - 1);
      data[i] = smooth * Math.pow(1 - i / length, 3) * (i / audio.sampleRate > 0.025 ? 1 : 0);
    }
  }
  reverb.buffer = impulse;
  wet.gain.value = 0.07;
  reverb.connect(wet);
  wet.connect(master);
  operaRoom = reverb;
  return reverb;
}
function shapeOpera(e) {
  if (voice !== 'opera' || e.target !== canvas) return;
  operaVowel = Math.max(0, Math.min(1, e.clientX / width));
  if (audio)
    for (const v of activeVoices)
      if (v.opera) {
        const amount =
          v.vowel === 'ah'
            ? Math.sin((operaVowel * Math.PI) / 2)
            : Math.cos((operaVowel * Math.PI) / 2);
        v.vowelGain.gain.setTargetAtTime(amount, audio.currentTime, 0.09);
      }
}
canvas.addEventListener('pointermove', shapeOpera);
canvas.addEventListener('pointerdown', shapeOpera);
function fadePreviousVoices() {
  if (!audio) return;
  const t = audio.currentTime;
  for (const v of activeVoices.splice(0)) {
    if (v.gain.gain.cancelAndHoldAtTime) v.gain.gain.cancelAndHoldAtTime(t);
    else v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setTargetAtTime(0, t, 0.018);
    v.source.stop(t + 0.085);
  }
}
async function playOpera(strength, note, hitTime) {
  if (hitTime - operaLastHit < 90) return;
  operaLastHit = hitTime;
  const generation = ++operaGeneration;
  // A stable C/G accompaniment keeps the major-scale melody in one tonal home.
  // Preserve the exact played interval, transposed one octave for the opera lead.
  const parts = [36, 43, 55, note + 12];
  try {
    const layers = await Promise.all(
      parts.flatMap((midi, part) =>
        ['oh', 'ah'].map(async vowel => {
          const target = midi + tensionSemitones(),
            nearest = sampleNotes.reduce((a, b) =>
              Math.abs(b[1] - target) < Math.abs(a[1] - target) ? b : a,
            );
          return {
            buffer: await getSample(vowel + '-' + nearest[0]),
            midi,
            part,
            vowel,
            sampleMidi: nearest[1],
          };
        }),
      ),
    );
    if (
      generation !== operaGeneration ||
      voice !== 'opera' ||
      muted ||
      document.hidden ||
      performance.now() - hitTime > 1000 ||
      audio.state !== 'running'
    )
      return;
    fadePreviousVoices();
    const t = audio.currentTime,
      room = operaReverb();
    for (const layer of layers) {
      const { buffer, midi, part, vowel, sampleMidi } = layer;
      const source = audio.createBufferSource(),
        gain = audio.createGain(),
        vowelGain = audio.createGain(),
        tone = audio.createBiquadFilter(),
        vibrato = audio.createOscillator(),
        depth = audio.createGain();
      const detune = Math.pow(2, [-2, 1, -1, 2][part] / 1200),
        rate = Math.pow(2, (midi + tensionSemitones() - sampleMidi) / 12) * detune;
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = 0.45;
      source.loopEnd = Math.min(1.45, buffer.duration - 0.15);
      source.playbackRate.setValueAtTime(rate * 0.997, t);
      source.playbackRate.exponentialRampToValueAtTime(rate, t + 0.16);
      vibrato.frequency.value = 4.8 + part * 0.23;
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(12 + part * 2, t + 0.5);
      vibrato.connect(depth);
      depth.connect(source.detune);
      tone.type = 'lowpass';
      tone.frequency.value = 3200 + part * 650;
      tone.Q.value = 0.5;
      vowelGain.gain.value =
        vowel === 'ah'
          ? Math.sin((operaVowel * Math.PI) / 2)
          : Math.cos((operaVowel * Math.PI) / 2);
      const level = (0.055 + strength * 0.06) * (part === 3 ? 1.4 : 0.55),
        end = t + 1.45 + part * 0.06;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(level, t + 0.14);
      gain.gain.setValueAtTime(level * 0.9, t + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.001, end);
      source.connect(tone);
      tone.connect(vowelGain);
      vowelGain.connect(gain);
      gain.connect(master);
      gain.connect(room);
      const entry = {
        source,
        gain,
        baseMidi: midi,
        sampleMidi,
        detune,
        opera: true,
        vowel,
        vowelGain,
      };
      activeVoices.push(entry);
      if (activeVoices.length > 24) {
        const old = activeVoices.shift();
        old.gain.gain.cancelScheduledValues(t);
        old.gain.gain.setTargetAtTime(0, t, 0.03);
        old.source.stop(t + 0.12);
      }
      source.onended = () => {
        vibrato.stop();
        for (const node of [source, tone, vowelGain, gain, vibrato, depth]) node.disconnect();
        const i = activeVoices.indexOf(entry);
        if (i >= 0) activeVoices.splice(i, 1);
      };
      vibrato.start(t);
      source.start(t);
      source.stop(end + 0.05);
    }
  } catch (e) {
    $('#hint').textContent = 'The opera voices could not load. Refresh to try again.';
  }
}

// The settings that need something done when they change, rather than being
// read off the table each frame.
tune.on(['poseZoom', 'poseX', 'poseY', 'poseYaw', 'posePitch', 'poseRoll'], goHome);
// The strings are built as thick as the phone's zoom leaves them, so they are
// built again when it changes.
tune.on(['phoneZoom'], () => {
  resize();
  goHome();
});
// The design page opens beside this one, so the racket can be watched while
// its artwork is changed there.
// This page has a name so that the design page's way back lands here again.
if (!window.name) window.name = 'temper-racket';
tune.action('design', () => window.open('./design.html', 'temper-design'));
tune.action('replay', () => {
  goHome();
  arrive({ start: null });
});
tune.on('markText', word => {
  drawMark(word);
  loadMark();
});
// The fittings' colour is only read on the white racket, so it is greyed on the
// black one.
tune.on(
  'livery',
  coat =>
    document
      .getElementById('tune-fittingsColour')
      ?.closest('.tune-row')
      .classList.toggle('idle', coat !== 'white'),
  true,
);
// Only one of the two positions is read at a time, so the other is greyed.
tune.on(
  'markOn',
  on => {
    for (const [key, hoop] of [
      ['markAt', true],
      ['markDown', false],
    ])
      document
        .getElementById('tune-' + key)
        ?.closest('.tune-row')
        .classList.toggle('idle', (on === 'hoop') !== hoop);
  },
  true,
);
// The usual places for a name on a racket, as one press each.
for (const [name, put] of [
  ['markFoot', { markOn: 'hoop', markAt: -90, markTwin: false }],
  ['markTip', { markOn: 'hoop', markAt: 90, markTwin: false }],
  ['markSides', { markOn: 'hoop', markAt: 0, markTwin: true }],
  ['markThroat', { markOn: 'right', markTwin: true }],
])
  tune.action(name, () => {
    for (const [key, value] of Object.entries(put)) tune.set(key, value);
  });
tune.action('capture', () => {
  // The angles are the pose's already; what the wheel has changed is how close
  // the view is and where it looks.
  const { zoom, lookX, lookY } = goal;
  tune.set(phone() ? 'phoneZoom' : 'poseZoom', zoom);
  tune.set('poseX', -lookX);
  tune.set('poseY', -lookY);
});
tune.on(
  ['bgCentre', 'bgEdge'],
  () => {
    const centre = rgb(S.bgCentre),
      edge = rgb(S.bgEdge),
      mid = centre.map((v, i) => Math.round(255 * (v + (edge[i] - v) * 0.6)));
    $('main').style.background =
      `radial-gradient(ellipse at 38% 30%, ${S.bgCentre} 0%, rgb(${mid}) 50%, ${S.bgEdge} 100%)`;
  },
  true,
);
tune.on(
  'tension',
  kg => {
    tension = kg;
    $('#tension').value = kg;
    updateTension();
    wear.refresh();
  },
  true,
);
tune.on(
  'voice',
  name => {
    voice = name;
    operaGeneration++;
    fadePreviousVoices();
    if (name === 'groans') loadGroans();
    // The guitar sounds an octave up, and the keys are labelled to match.
    updateTension();
  },
  true,
);
tune.on('transpose', updateTension);
tune.on('volume', level => {
  if (master && !muted) master.gain.setTargetAtTime(level, audio.currentTime, 0.03);
});
tune.on('tone', () => {
  if (outTone) outTone.frequency.setTargetAtTime(toneHz(), audio.currentTime, 0.03);
});
tune.on(['melody', 'song'], () => {
  songAt = 0;
  updateTension();
});
tune.on('drive', () => {
  if (ampShape) ampShape.curve = driveCurve();
});
tune.on('reverb', amount => {
  if (audio) hall().gain.setTargetAtTime(amount * 0.8, audio.currentTime, 0.05);
});
// The panel slides off the foot of the screen and leaves its switch behind.
// The band the racket is played in grows to match, and the stowed panel is
// taken out of the tab order along with it.
tune.on(
  'panel',
  shown => {
    $('.dock').classList.toggle('stowed', !shown);
    $('#panel-face').inert = !shown;
    // Put away, the stencil is over: the strings are for playing again.
    if (!shown && mode === 'stencil') setMode('sound');
    markSwitch();
    layoutBand();
  },
  true,
);
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || tune.typing()) return;
  if (e.key.toLowerCase() === 'p') tune.set('panel', !S.panel);
});
