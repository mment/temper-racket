'use strict';
// Everything about the look, the motion and the sound that is a matter of taste
// rather than of measurement lives here, as one flat table. Each row is a value
// the app reads live and a control that sets it, so a number can be found by
// eye and ear on the running page and then written back here as the default.
const tune = (() => {
  const GROUPS = [
    {
      name: 'View',
      open: true,
      rows: [{ key: 'panel', label: 'Show panel', kind: 'toggle', value: true, hint: 'P' }],
    },
    {
      name: 'Intro',
      open: true,
      rows: [
        { key: 'intro', label: 'Play on load', kind: 'toggle', value: true },
        // Whether the page opens on the words about the string, racket low and
        // panels away, and plays the intro when they are sent off. Read when
        // the page loads.
        { key: 'introCard', label: 'Open on the title', kind: 'toggle', value: true },
        { key: 'introTime', label: 'Duration', unit: 's', min: 0.3, max: 8, step: 0.1, value: 3 },
        { key: 'introHold', label: 'Delay', unit: 's', min: 0, max: 3, step: 0.05, value: 0.35 },
        // How far the racket has still to turn when it appears, in each axis,
        // and how far back it starts: 1 is the whole racket in view.
        { key: 'introSpin', label: 'Spin', unit: '°', min: -1080, max: 1080, step: 5, value: 450 },
        {
          key: 'introPitch',
          label: 'Start pitch',
          unit: '°',
          min: -90,
          max: 90,
          step: 1,
          value: -54,
        },
        {
          key: 'introRoll',
          label: 'Start roll',
          unit: '°',
          min: -180,
          max: 180,
          step: 1,
          value: 50,
        },
        { key: 'introFar', label: 'Start distance', min: 0, max: 2, step: 0.05, value: 1 },
        // Where on the screen it starts, as a share of the screen's width and
        // height from where it ends up: -125 down is well off the foot of it.
        { key: 'introX', label: 'Start X', unit: '%', min: -200, max: 200, step: 5, value: 0 },
        { key: 'introY', label: 'Start Y', unit: '%', min: -200, max: 200, step: 5, value: -125 },
        {
          key: 'introEase',
          label: 'Easing',
          kind: 'select',
          value: 'out',
          options: [
            ['out', 'Ease out'],
            ['inout', 'Ease in and out'],
            ['settle', 'Overshoot and settle'],
          ],
        },
        { kind: 'buttons', buttons: [['Replay intro', 'replay']] },
      ],
    },
    {
      name: 'End pose',
      open: true,
      rows: [
        { key: 'poseZoom', label: 'Zoom', min: 0.1, max: 3, step: 0.01, value: 1 },
        // Used in its place on a screen under 700 wide.
        {
          key: 'phoneZoom',
          label: 'Zoom on a phone',
          min: 0.1,
          max: 3,
          step: 0.01,
          value: 1.87,
        },
        // In racket units: the head is a little over four across.
        { key: 'poseX', label: 'Shift X', min: -6, max: 6, step: 0.01, value: 0 },
        { key: 'poseY', label: 'Shift Y', min: -9, max: 9, step: 0.01, value: 0 },
        { key: 'poseYaw', label: 'Turn', unit: '°', min: -180, max: 180, step: 0.5, value: 0 },
        { key: 'posePitch', label: 'Pitch', unit: '°', min: -80, max: 80, step: 0.5, value: 0 },
        { key: 'poseRoll', label: 'Roll', unit: '°', min: -180, max: 180, step: 0.5, value: 0 },
        { kind: 'buttons', buttons: [['Use current view', 'capture']] },
      ],
    },
    {
      // What the racket does as the pointer crosses the screen.
      name: 'Mouse',
      open: true,
      rows: [
        // Times the built-in amount, which is about four degrees at the edge.
        { key: 'aim', label: 'Tilt', unit: '×', min: 0, max: 4, step: 0.05, value: 3 },
        // How far the racket slides toward the pointer, as a share of the screen,
        // by the time the pointer reaches the edge. Negative slides it away.
        { key: 'drift', label: 'Move', unit: '%', min: -6, max: 6, step: 0.1, value: 2.9 },
        // How quickly both catch up with the pointer: higher is snappier.
        { key: 'follow', label: 'Follow speed', min: 0.5, max: 15, step: 0.1, value: 1.6 },
      ],
    },
    {
      name: 'Light',
      rows: [
        { key: 'exposure', label: 'Exposure', min: 0.2, max: 6, step: 0.05, value: 2.15 },
        { key: 'lightX', label: 'Direction X', min: -2, max: 2, step: 0.01, value: -0.63 },
        { key: 'lightY', label: 'Direction Y', min: -2, max: 2, step: 0.01, value: -0.34 },
        { key: 'lightKey', label: 'Key light', min: 0, max: 4, step: 0.05, value: 1 },
        { key: 'lightFill', label: 'Fill light', min: 0, max: 8, step: 0.05, value: 1 },
        { key: 'lightAmbient', label: 'Ambient', min: 0, max: 8, step: 0.05, value: 1 },
        { key: 'lightSpec', label: 'Highlights', min: 0, max: 4, step: 0.05, value: 0.45 },
        { key: 'lightGloss', label: 'Gloss', min: 0.1, max: 4, step: 0.05, value: 1 },
        // How much of the studio the racket reflects. At 0 it goes back to the
        // single painted highlight it had before there was a studio.
        { key: 'reflect', label: 'Reflections', min: 0, max: 3, step: 0.05, value: 1 },
        // How dark it gets where parts touch: strings crossing, strings running
        // into the frame, the legs joining the hoop and the grip.
        { key: 'contact', label: 'Contact shadows', min: 0, max: 2, step: 0.05, value: 1 },
        { key: 'lightTint', label: 'Light colour', kind: 'colour', value: '#ffffff' },
        { key: 'bgCentre', label: 'Backdrop centre', kind: 'colour', value: '#101316' },
        { key: 'bgEdge', label: 'Backdrop edge', kind: 'colour', value: '#030405' },
      ],
    },
    {
      // What a lens and a sensor would do to the picture.
      name: 'Camera',
      rows: [
        { key: 'focus', label: 'Depth of field', min: 0, max: 4, step: 0.05, value: 0 },
        { key: 'glow', label: 'Glow', min: 0, max: 3, step: 0.05, value: 0 },
        { key: 'grain', label: 'Grain', min: 0, max: 4, step: 0.05, value: 3.5 },
        { key: 'vignette', label: 'Vignette', min: 0, max: 2, step: 0.05, value: 0 },
        {
          key: 'fringe',
          label: 'Colour fringe',
          unit: 'px',
          min: 0,
          max: 3,
          step: 0.05,
          value: 0,
        },
      ],
    },
    {
      name: 'Racket',
      rows: [
        // Which coat the frame wears: the black lacquer with its pinstripes, or
        // white paint covered in tape, lettering, stickers and patterns. What the
        // white one carries is chosen on a page of its own, design.html.
        {
          key: 'livery',
          label: 'Finish',
          kind: 'select',
          value: 'white',
          options: [
            ['black', 'Black lacquer'],
            ['white', 'White, graphic'],
          ],
        },
        { kind: 'buttons', buttons: [['Design the white finish', 'design']] },
        { key: 'accent', label: 'Accent colour', kind: 'colour', value: '#822b30' },
        { key: 'wear', label: 'Wear', min: 0, max: 4, step: 0.05, value: 0.75 },
        // How readily the lacquer cracks for that much wear, and which racket
        // this is: the same amount of use, landed differently.
        { key: 'cracks', label: 'Cracks', min: 0, max: 3, step: 0.05, value: 2.3 },
        // The plastic fitted to the hoop: a grommet at each string end and the
        // bumper strip over the tip.
        { key: 'fittings', label: 'Grommets, bumper', kind: 'toggle', value: true },
        // The grommets' colour on the white racket, which has no bumper. On
        // the black racket both are black.
        { key: 'fittingsColour', label: 'Grommet colour', kind: 'colour', value: '#ae4c51' },
        { key: 'wearSeed', label: 'Wear pattern', min: 0, max: 99, step: 1, value: 90 },
      ],
    },
    {
      // Where the name is painted. It goes on the hoop or down a leg of the
      // throat, and can be repeated on the other side of the racket.
      name: 'Wordmark',
      rows: [
        // What it says, in what paint, and how tall: the height of the letters
        // as a share of the beam's width.
        { key: 'markText', label: 'Text', kind: 'text', value: '', max: 24 },
        { key: 'markColour', label: 'Colour', kind: 'colour', value: '#ecd9ac' },
        { key: 'markSize', label: 'Size', min: 0.1, max: 0.8, step: 0.01, value: 0.18 },
        { key: 'mark', label: 'Strength', min: 0, max: 1, step: 0.01, value: 1 },
        {
          key: 'markOn',
          label: 'Painted on',
          kind: 'select',
          value: 'hoop',
          options: [
            ['hoop', 'The hoop'],
            ['left', 'Throat, left leg'],
            ['right', 'Throat, right leg'],
          ],
        },
        {
          kind: 'buttons',
          buttons: [
            ['Foot', 'markFoot'],
            ['Tip', 'markTip'],
            ['Sides', 'markSides'],
            ['Throat', 'markThroat'],
          ],
        },
        // Round the hoop from the right-hand side, so -90 is the foot of the
        // head and 90 the tip. Only read when the mark is on the hoop.
        {
          key: 'markAt',
          label: 'Round the hoop',
          unit: '°',
          min: -180,
          max: 180,
          step: 1,
          value: -1,
        },
        // From where a leg leaves the hoop to where it meets the grip. Only
        // read when the mark is on a leg.
        { key: 'markDown', label: 'Down the leg', unit: '%', min: 0, max: 100, step: 1, value: 45 },
        // Off the middle of the beam: negative toward the strings, positive
        // toward the outside edge. 1 would be the edge itself.
        { key: 'markAcross', label: 'Across the beam', min: -0.6, max: 0.6, step: 0.01, value: 0 },
        { key: 'markTwin', label: 'Mirror it', kind: 'toggle', value: false },
        { key: 'markFlip', label: 'Turn it over', kind: 'toggle', value: false },
      ],
    },
    {
      name: 'Feel',
      rows: [
        { key: 'hitStrength', label: 'Hit strength', min: 0.2, max: 2, step: 0.05, value: 0.2 },
        { key: 'recoil', label: 'Recoil', min: 0, max: 4, step: 0.05, value: 0.45 },
        // A ball on the frame: how hard the racket and the page shake. 0 is not at all.
        { key: 'frameShake', label: 'Frame hit shake', min: 0, max: 3, step: 0.05, value: 1 },
        {
          key: 'recoilHz',
          label: 'Recoil speed',
          unit: 'Hz',
          min: 2,
          max: 15,
          step: 0.1,
          value: 7.5,
        },
        {
          key: 'recoilDamp',
          label: 'Recoil damping',
          min: 0.05,
          max: 1.2,
          step: 0.01,
          value: 0.42,
        },
        { key: 'flex', label: 'String flex', min: 0, max: 3, step: 0.05, value: 0.35 },
        { key: 'sustain', label: 'String ring', min: 0.2, max: 4, step: 0.05, value: 0.35 },
        { key: 'ballSize', label: 'Ball size', min: 0.3, max: 2, step: 0.05, value: 1.35 },
        // How fast the strings wear where the ball lands. At 1, about sixty
        // ordinary hits on one spot tear a string; at 0 they never wear.
        { key: 'stringWear', label: 'String wear', min: 0, max: 5, step: 0.1, value: 1 },
      ],
    },
    {
      name: 'Sound',
      rows: [
        // What the strings sound like. This is the only place it is chosen.
        {
          key: 'voice',
          label: 'Voice',
          kind: 'select',
          value: 'guitar',
          options: [
            ['guitar', 'Electric guitar'],
            ['acoustic', 'Acoustic guitar'],
            ['ah', 'Ah'],
            ['oh', 'Oh'],
            ['ensemble', 'Ensemble'],
            ['groans', 'Tennis groans'],
            ['opera', 'Opera quartet'],
          ],
        },
        // Every hit plays the next note of a tune, whichever key or string it
        // was; where it lands on the bed decides how true the note is.
        { key: 'melody', label: 'Play a melody', kind: 'toggle', value: true, hint: 'Space' },
        {
          key: 'song',
          label: 'Tune',
          kind: 'select',
          value: 'saints',
          options: [
            ['saints', 'When the Saints'],
            ['ode', 'Ode to Joy'],
            ['mountain', 'Mountain King'],
            ['boogie', 'Twelve-bar boogie'],
          ],
        },
        // How far off a hit away from the sweet spot sounds.
        { key: 'sourness', label: 'Miss penalty', min: 0, max: 2, step: 0.05, value: 1 },
        { key: 'tension', label: 'Tension', unit: 'kg', min: 16, max: 32, step: 0.5, value: 32 },
        { key: 'volume', label: 'Volume', min: 0, max: 1, step: 0.01, value: 0.65 },
        { key: 'transpose', label: 'Transpose', unit: 'st', min: -12, max: 12, step: 1, value: 0 },
        {
          key: 'attack',
          label: 'Attack',
          unit: 's',
          min: 0.005,
          max: 0.4,
          step: 0.005,
          value: 0.045,
        },
        {
          key: 'noteLength',
          label: 'Note length',
          unit: 's',
          min: 0.2,
          max: 3,
          step: 0.05,
          value: 1.7,
        },
        { key: 'tone', label: 'Brightness', min: 0, max: 1, step: 0.01, value: 1 },
        { key: 'reverb', label: 'Reverb', min: 0, max: 1, step: 0.01, value: 0 },
        // How hard the electric guitar's amplifier is pushed: clean at 0, a
        // crunch in the middle, a wall at 1.
        { key: 'drive', label: 'Guitar drive', min: 0, max: 1, step: 0.01, value: 0.6 },
      ],
    },
  ];
  const STORE = 'temper.settings.1';
  const rows = new Map(),
    defaults = {};
  for (const group of GROUPS)
    for (const row of group.rows)
      if (row.key) {
        rows.set(row.key, row);
        defaults[row.key] = row.value;
      }
  /** A value made safe for its row: in range, on the list, or the right type. */
  function fit(key, value) {
    const row = rows.get(key);
    if (row.kind === 'toggle') return Boolean(value);
    if (row.kind === 'select') return row.options.some(o => o[0] === value) ? value : row.value;
    if (row.kind === 'colour')
      return /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : row.value;
    if (row.kind === 'text') return String(value ?? '').slice(0, row.max);
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(row.max, Math.max(row.min, n)) : row.value;
  }
  const S = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
    for (const key of Object.keys(saved)) if (rows.has(key)) S[key] = fit(key, saved[key]);
  } catch (e) {
    // Private windows and blocked storage: the defaults stand.
  }
  let saving = null,
    open = false;
  function save() {
    clearTimeout(saving);
    saving = setTimeout(() => {
      try {
        // Only what has been moved off its default is kept, so a default that
        // changes later reaches everyone who had left it alone.
        const moved = Object.entries(S).filter(([key, value]) => value !== defaults[key]);
        localStorage.setItem(STORE, JSON.stringify({ ...Object.fromEntries(moved), open }));
      } catch (e) {
        // Nothing to do: the page works the same without it.
      }
    }, 150);
  }
  const listeners = new Map(),
    actions = new Map(),
    syncs = new Map();
  function set(key, value) {
    if (!rows.has(key)) return;
    value = fit(key, value);
    const changed = S[key] !== value;
    S[key] = value;
    syncs.get(key)?.();
    if (!changed) return;
    save();
    for (const fn of listeners.get(key) ?? []) fn(value, key);
  }
  /** Call `fn` when any of `keys` changes, and once now if `now` is set. */
  function on(keys, fn, now = false) {
    for (const key of [keys].flat()) {
      if (!listeners.has(key)) listeners.set(key, []);
      listeners.get(key).push(fn);
      if (now) fn(S[key], key);
    }
  }
  function reset(keys = [...rows.keys()]) {
    for (const key of keys) set(key, defaults[key]);
  }
  /** True while the keyboard belongs to a field: a slider or a switch does not
   *  take letters, so the strings stay playable with one of those focused. */
  function typing() {
    const a = document.activeElement;
    if (!a || a === document.body) return false;
    if (a.isContentEditable || a.tagName === 'SELECT' || a.tagName === 'TEXTAREA') return true;
    return (
      a.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'color', 'button'].includes(a.type)
    );
  }

  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs))
      if (k === 'text') n.textContent = v;
      else n.setAttribute(k, v);
    n.append(...kids.filter(Boolean));
    return n;
  };
  const toggle = el('button', {
    id: 'tune-toggle',
    type: 'button',
    'aria-controls': 'tune',
    'aria-expanded': 'false',
    'aria-label': 'Settings',
    title: 'Settings (G)',
  });
  toggle.innerHTML =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9m4 0h3M4 12h3m4 0h9M4 17h11m4 0h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/></svg>';
  const sheet = el('aside', { id: 'tune', 'aria-label': 'Settings', hidden: '' });
  const status = el('span', { class: 'tune-status', role: 'status' });
  const copy = el('button', { type: 'button', text: 'Copy settings' }),
    resetAll = el('button', { type: 'button', text: 'Reset all' });
  copy.title = 'Copy every value to the clipboard, as JSON';
  // Where the values are put up, selected, whenever they are copied.
  const spill = el('textarea', { class: 'tune-spill', readonly: '', rows: 8, hidden: '' });
  spill.setAttribute('aria-label', 'Settings as JSON');
  sheet.append(el('header', {}, el('strong', { text: 'Settings' }), status, copy, resetAll), spill);
  function say(message) {
    status.textContent = message;
    clearTimeout(say.timer);
    say.timer = setTimeout(() => (status.textContent = ''), 1800);
  }
  // Every value as it stands, as text that can be pasted somewhere and read
  // back as the defaults. Some browsers, and panes that embed one, never answer
  // when the clipboard is asked for: no yes, no no. So nothing here waits on
  // it. The text is put up in the sheet and selected, which is always possible;
  // it is copied the old way, in the same breath as the click; and the modern
  // way is tried on the side. If neither took, the text is still there with the
  // cursor in it, one keystroke from being copied by hand.
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘C' : 'Ctrl+C';
  copy.onclick = () => {
    const text = JSON.stringify(S, null, 2);
    spill.value = text;
    spill.hidden = false;
    spill.focus();
    spill.select();
    let done = false;
    try {
      done = document.execCommand('copy');
    } catch (e) {
      // Not permitted; the text stays up to be copied by hand.
    }
    say(done ? 'Copied' : 'Press ' + shortcut);
    try {
      navigator.clipboard?.writeText(text).then(
        () => say('Copied'),
        () => {},
      );
    } catch (e) {
      // As above.
    }
  };
  // The text goes away again once it has been left.
  spill.addEventListener('blur', () => (spill.hidden = true));
  resetAll.onclick = () => {
    reset();
    say('Defaults');
  };
  const places = step => (String(step).split('.')[1] ?? '').length;
  function buildRow(row) {
    if (row.kind === 'buttons') {
      const line = el('div', { class: 'tune-row tune-buttons' });
      for (const [label, name] of row.buttons) {
        const b = el('button', { type: 'button', text: label });
        b.onclick = () => actions.get(name)?.();
        line.append(b);
      }
      return line;
    }
    const id = 'tune-' + row.key,
      label = el('label', { for: id, text: row.label }),
      line = el('div', { class: 'tune-row' }, label);
    // Double-click a name to put that one value back.
    label.title = 'Double-click to reset';
    label.ondblclick = e => {
      e.preventDefault();
      set(row.key, defaults[row.key]);
    };
    const mark = () => line.classList.toggle('changed', S[row.key] !== defaults[row.key]);
    if (row.kind === 'toggle') {
      const box = el('input', { id, type: 'checkbox', role: 'switch' });
      box.onchange = () => set(row.key, box.checked);
      line.append(box);
      if (row.hint) line.append(el('kbd', { text: row.hint }));
      syncs.set(row.key, () => {
        box.checked = S[row.key];
        mark();
      });
    } else if (row.kind === 'select') {
      const list = el('select', { id });
      for (const [value, text] of row.options) list.append(el('option', { value, text }));
      list.onchange = () => set(row.key, list.value);
      line.append(list);
      syncs.set(row.key, () => {
        list.value = S[row.key];
        mark();
      });
    } else if (row.kind === 'text') {
      const field = el('input', {
        id,
        type: 'text',
        maxlength: row.max,
        spellcheck: 'false',
        autocomplete: 'off',
      });
      field.oninput = () => set(row.key, field.value);
      line.append(field);
      syncs.set(row.key, () => {
        // Left alone while it is being typed into, or the caret would jump.
        if (field.value !== S[row.key]) field.value = S[row.key];
        mark();
      });
    } else if (row.kind === 'colour') {
      const well = el('input', { id, type: 'color' }),
        code = el('code');
      well.oninput = () => set(row.key, well.value);
      line.append(well, code);
      syncs.set(row.key, () => {
        well.value = code.textContent = S[row.key];
        mark();
      });
    } else {
      const range = { min: row.min, max: row.max, step: row.step },
        slider = el('input', { id, type: 'range', ...range }),
        figure = el('input', { type: 'number', 'aria-label': row.label + ' value', ...range });
      slider.oninput = () => set(row.key, slider.value);
      figure.onchange = () => set(row.key, figure.value);
      line.append(slider, figure, el('span', { class: 'tune-unit', text: row.unit ?? '' }));
      syncs.set(row.key, () => {
        slider.value = S[row.key];
        // Left alone while it is being typed into, or the caret would jump.
        if (document.activeElement !== figure || Number(figure.value) !== S[row.key])
          figure.value = S[row.key].toFixed(places(row.step));
        mark();
      });
    }
    return line;
  }
  for (const group of GROUPS) {
    const back = el('button', { type: 'button', class: 'tune-reset', text: 'Reset' }),
      box = el('details', {}, el('summary', {}, el('span', { text: group.name }), back));
    box.open = Boolean(group.open);
    back.title = 'Reset ' + group.name.toLowerCase();
    back.onclick = e => {
      // It sits in the summary, so without this it would also fold the group.
      e.preventDefault();
      reset(group.rows.map(r => r.key).filter(Boolean));
    };
    for (const row of group.rows) box.append(buildRow(row));
    sheet.append(box);
  }
  document.body.append(toggle, sheet);
  for (const sync of syncs.values()) sync();
  function show(next = !open) {
    open = next;
    sheet.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    save();
  }
  toggle.onclick = () => show();
  try {
    if (JSON.parse(localStorage.getItem(STORE) || '{}').open) show(true);
  } catch (e) {
    // As above.
  }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || typing()) return;
    if (e.key.toLowerCase() === 'g') show();
  });
  return {
    S,
    defaults,
    set,
    on,
    reset,
    typing,
    show,
    /** Give a button in the table something to do. */
    action: (name, fn) => actions.set(name, fn),
  };
})();
const S = tune.S;
