/* The design page. On the left the racket itself, as its own page draws it,
   to be scrolled along, turned and clicked; on the right its places as a list,
   each to be left empty or given lettering, a sticker or a pattern. The design
   is kept in this browser by skin.js, where the racket's own page reads it, so
   the racket here, or one open in another tab, repaints as the design
   changes. */
(() => {
  const $ = selector => document.querySelector(selector),
    el = (tag, props = {}, ...kids) => {
      const node = Object.assign(document.createElement(tag), props);
      node.append(...kids);
      return node;
    },
    { LONG, TALL, LANES, KINDS, PATTERNS, STICKERS, RUN, SIGN, LEG } = SKIN,
    still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Every place has a face to each side of the racket. The back has the same
  // thing on it as the front unless the place has been given a back of its
  // own. `side` is the side being looked at.
  const book = SKIN.read(),
    plans = { front: SKIN.layout(book, 'front'), back: SKIN.layout(book, 'back') },
    rows = new Map();
  let side = 'front',
    // Which place is chosen, by its number; 0 for none.
    chosen = 0;
  // How much of a strip's length each run can show: all of the hoop's, and a
  // leg's from where it stops lying against the hoop.
  const SEEN = {
      hoop: [0, LONG],
      left: [LEG.bare, LEG.length],
      right: [LEG.long - LEG.length, LEG.long - LEG.bare],
    },
    /** The stretch of its strip a place can be seen on. */
    stretch = box => {
      const [low, high] = SEEN[LANES[box.lane].strip === 'hoop' ? 'hoop' : box.lane],
        from = Math.min(high, Math.max(low, box.x0));
      return { from, to: Math.max(from, Math.min(high, box.x1)) };
    };

  /** A small look at what a place holds on one side, cut from that side's
   *  strip. */
  function drawThumb(canvas, box, strips) {
    const dpr = Math.min(2, devicePixelRatio || 1),
      w = canvas.clientWidth || 150,
      h = canvas.clientHeight || 34,
      c = canvas.getContext('2d');
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    c.fillStyle = SKIN.PAINT;
    c.fillRect(0, 0, canvas.width, canvas.height);
    if (!box.show) return;
    const strip = strips[LANES[box.lane].strip],
      long = LANES[box.lane].strip === 'hoop' ? LONG : LEG.long,
      k = strip.width / long,
      sy = Math.max(0, box.y0 - 6),
      sh = Math.min(TALL, box.y1 + 6) - sy,
      // A wall's rows are less than a unit tall; the look is drawn as the
      // racket shows it, not as the strip holds it.
      scale = (canvas.height / sh) * (LANES[box.lane].flow ? 1 : SKIN.WALL),
      sx = Math.max(0, box.x0 - 16),
      // As much of its length as the look has room for, from its start.
      reach = Math.min(canvas.width / scale, box.x1 - box.x0 + 32, long - sx);
    c.imageSmoothingQuality = 'high';
    c.drawImage(strip, sx * k, sy, reach * k, sh, 0, 0, reach * scale, canvas.height);
  }

  /** Lay the design out again, and draw the small looks in the list from it. */
  function render() {
    for (const which of ['front', 'back']) plans[which] = SKIN.layout(book, which);
    // Both sides are drawn: a place with a back of its own shows a look at each.
    const strips = Object.fromEntries(
      ['front', 'back'].map(which => [
        which,
        {
          hoop: SKIN.drawSide(8192, book, which),
          legs: SKIN.drawSide(4096, book, which, 'legs'),
        },
      ]),
    );
    for (const { id } of book.front) {
      const row = rows.get(id),
        front = plans.front.boxes[id - 1],
        back = plans.back.boxes[id - 1],
        own = book.back[id - 1].own,
        empty = !front.show && !(own && back.show);
      drawThumb(row.querySelector('.thumb.front'), front, strips.front);
      if (own) drawThumb(row.querySelector('.thumb.back'), back, strips.back);
      row.dataset.shown = empty ? 'no' : 'yes';
      row.querySelector('.what').textContent = empty ? 'Empty' : '';
    }
    const fit = $('#fit'),
      over = Object.entries(plans.front.over).filter(([, share]) => share > 0);
    fit.hidden = !over.length;
    if (over.length)
      fit.textContent = `Too much for ${over
        .map(
          ([lane, share]) =>
            `the ${LANES[lane].name.toLowerCase()} (${Math.ceil(share * 100)}% over)`,
        )
        .join(
          ' and ',
        )}: there is no room left, so the last things run into the first or off the end. Shorten something, or set a place to None.`;
  }
  let waiting = 0;
  const later = () => {
      if (!waiting)
        waiting = requestAnimationFrame(() => {
          waiting = 0;
          render();
        });
    },
    say = text => {
      $('#said').textContent = text;
      clearTimeout(say.timer);
      say.timer = setTimeout(() => ($('#said').textContent = ''), 2400);
    };

  /* The racket itself. It is the racket's own page, shown here with nothing
     but the racket in it; this page tells it from where to look. It shows the
     head, and is scrolled down the racket and back up it. `turn` and `pitch`
     are angles, about the racket's length and about its width. */
  const look = { turn: 0, pitch: 0, part: 'head', focus: null },
    live = $('#live-racket'),
    tell = () => live.contentWindow?.postMessage({ temperView: look }, location.origin);
  /** Turn the racket to a place and stand close to it: straight on for a
   *  face, and from a slant on its own side for a wall, which is seen edge-on
   *  from the front. With no place, it stands back to where it was. */
  function lookAt(id) {
    const box = plans[side].boxes[id - 1];
    if (!box) {
      look.focus = null;
      tell();
      return;
    }
    const { from, to } = stretch(box),
      lane = box.lane,
      spot = SKIN.spot(lane, (from + to) / 2),
      a = SKIN.spot(lane, from).at,
      b = SKIN.spot(lane, to).at,
      lean = ((lane === 'outer' ? 62 : 50) * Math.PI) / 180,
      // The back's design is laid the other way round, to read from behind,
      // and its faces look away from the front.
      flip = side === 'back' ? -1 : 1,
      // The way to the eye from the place.
      eye = spot.faces[2]
        ? [0, 0, flip]
        : [
            spot.faces[0] * flip * Math.sin(lean),
            spot.faces[1] * Math.sin(lean),
            flip * Math.cos(lean),
          ],
      // From behind, the racket is turned right round first, and what is left
      // to do is worked out for the way to the eye as it then is.
      seen = [eye[0] * flip, eye[1], eye[2] * flip],
      turn = -Math.atan2(seen[0], Math.hypot(seen[1], seen[2])),
      pitch = Math.atan2(seen[1], seen[2]);
    look.turn = flip < 0 ? Math.PI + turn : turn;
    look.pitch = pitch * flip;
    look.focus = {
      x: spot.at[0] * flip,
      y: spot.at[1],
      span: Math.max(1.7, Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.25 + 0.9),
    };
    tell();
  }
  /** Choose a place: it opens in the list, and the racket is brought to it
   *  when it was its line that was clicked; when it was the racket, the racket
   *  is there already. Choosing none lets go of the one that is chosen. */
  function choose(id, move = true) {
    chosen = id;
    for (const [number, row] of rows) {
      const open = number === id;
      row.classList.toggle('open', open);
      row.querySelector('.head').setAttribute('aria-expanded', String(open));
      row.querySelector('.details').hidden = !open;
    }
    if (id) rows.get(id).scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
    if (move) lookAt(id);
  }

  /* The list. A place is a line with its number and a look at what it holds;
     the one that is chosen opens to show its controls. They are a set for the
     thing on its front, which is on its back as well; ticking Different on the
     back adds a second set under it, for another thing on the back. Each set
     has all the controls; `syncSet` shows the ones that what the thing is now
     can use, and names the colours for it. */
  const field = (name, caption, control) =>
      el('label', { className: 'field ' + name }, el('span', { textContent: caption }), control),
    options = entries => entries.map(([value, text]) => el('option', { value, textContent: text }));
  /** Fill a size's bar as far as it is set. */
  const fill = bar =>
    bar.style.setProperty('--fill', ((bar.value - bar.min) / (bar.max - bar.min)) * 100 + '%');
  /** How long a place's pattern, or how big its picture, can be: the least,
   *  the most, the step between, and what to fall back on. On a wall a pattern
   *  starts where its stretch does and is at most as long as that; the most is
   *  the first step at or past the stretch's end, so the bar can reach it. */
  function reach(place) {
    if (place.kind !== 'pattern') return { least: SIGN[0], most: SIGN[1], step: 2, usual: 96 };
    if (LANES[place.lane].flow) return { least: RUN[0], most: RUN[1], step: 20, usual: 480 };
    const room = place.span[1] - place.span[0];
    return {
      least: RUN[0],
      most: RUN[0] + Math.ceil((room - RUN[0]) / 20) * 20,
      step: 20,
      usual: RUN[1],
    };
  }
  function syncSet(set, place) {
    const get = name => set.querySelector('.field.' + name),
      { kind } = place,
      // What it is made of: the pattern, or the sticker, it is set to.
      made = kind === 'pattern' ? PATTERNS[place.pattern] : STICKERS[place.sticker],
      label = kind === 'sticker' && made.words,
      // A pattern has a length wherever it is; a picture has a size on a face.
      sized = kind === 'pattern' || (kind === 'sticker' && !label && !!LANES[place.lane].flow),
      { least, most, step } = reach(place),
      range = get('size').querySelector('input');
    get('words').hidden = kind !== 'text' && !label;
    get('pattern').hidden = kind !== 'pattern';
    get('sticker').hidden = kind !== 'sticker';
    get('colour').hidden = kind === 'none';
    get('ground').hidden = kind === 'none' || kind === 'text' || !(label || made.inks);
    get('size').hidden = !sized;
    get('turn').hidden = kind !== 'sticker';
    get('scale').hidden = kind !== 'pattern';
    get('scale').querySelector('input').value = Math.round(place.scale * 100);
    get('turn').querySelector('button').textContent = place.turn + '°';
    get('colour').firstChild.textContent = label
      ? 'Text'
      : kind !== 'text' && made.inks
        ? made.inks[0]
        : 'Colour';
    get('ground').firstChild.textContent = label ? 'Label' : (made.inks?.[1] ?? 'Second');
    get('size').firstChild.textContent = kind === 'pattern' ? 'Length' : 'Size';
    Object.assign(range, { min: least, max: most, step });
    range.value = Math.min(most, Math.max(least, place.size));
    for (const bar of set.querySelectorAll('input[type=range]')) fill(bar);
    get('sticker').querySelector('select').value = place.sticker;
    get('kind').querySelector('select').value = kind;
    get('pattern').querySelector('select').value = place.pattern;
    get('words').querySelector('input').value = place.text;
    get('colour').querySelector('input').value = place.colour;
    get('ground').querySelector('input').value = place.ground;
  }
  /** Bring a place's line up to date with the design: its controls, and
   *  whether it has a second set of them, for a back of its own. */
  function sync(id) {
    const row = rows.get(id),
      own = book.back[id - 1].own;
    syncSet(row.querySelector('.set.front'), book.front[id - 1]);
    syncSet(row.querySelector('.set.back'), book.back[id - 1]);
    row.querySelector('.own input').checked = own;
    row.querySelector('.set.back').hidden = !own;
    row.classList.toggle('two', own);
  }
  /** One set of controls: for the thing on a place's front, or on its back. */
  function buildSet(id, which) {
    const change = (key, read) => event => {
        const place = book[which][id - 1];
        place[key] = read(event.target);
        // A picture cannot be as long as a pattern, nor a pattern as short as
        // a picture.
        const sized =
          place.kind === 'pattern' || (place.kind === 'sticker' && !STICKERS[place.sticker].words);
        if ((key === 'kind' || key === 'sticker') && sized) {
          const { least, usual } = reach(place),
            most = place.kind === 'pattern' ? RUN[1] : SIGN[1];
          if (place.size < least || place.size > most) place.size = usual;
        }
        if (key === 'kind' || key === 'pattern' || key === 'sticker') syncSet(set, place);
        SKIN.write(book);
        later();
      },
      input = (props, key, read = target => target.value) => {
        const node = el('input', props);
        node.addEventListener('input', change(key, read));
        if (props.type === 'range') node.addEventListener('input', () => fill(node));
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
      named = things => Object.entries(things).map(([key, { name }]) => [key, name]),
      // A sticker is turned a quarter turn further at each press.
      turner = el('button', { type: 'button', title: 'Turn it a quarter turn' }),
      set = el(
        'div',
        { className: 'set ' + which },
        el('p', { className: 'side-name', textContent: which === 'front' ? 'Front' : 'Back' }),
        el(
          'div',
          { className: 'fields' },
          field('kind', 'Kind', select(Object.entries(KINDS), 'kind')),
          field('pattern', 'Pattern', select(named(PATTERNS), 'pattern')),
          field('sticker', 'Sticker', select(named(STICKERS), 'sticker')),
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
          field(
            'scale',
            'Size',
            input(
              {
                type: 'range',
                min: SKIN.SCALE[0] * 100,
                max: SKIN.SCALE[1] * 100,
                step: 5,
              },
              'scale',
              target => Number(target.value) / 100,
            ),
          ),
          field('turn', 'Turned', turner),
        ),
      );
    turner.addEventListener('click', () => {
      const place = book[which][id - 1];
      place.turn = (place.turn + 90) % 360;
      turner.textContent = place.turn + '°';
      SKIN.write(book);
      later();
    });
    for (const picker of set.querySelectorAll('input[type=color]'))
      picker.setAttribute('list', 'inks');
    // Where a place has two things, setting one shows the side it is on.
    set.addEventListener('focusin', () => {
      if (book.back[id - 1].own && side !== which) setSide(which);
    });
    return set;
  }
  /* The order of things. A place is a spot on the frame and keeps its number;
     what is put there can be taken to another place on the same run, and the
     things in between move along by one to make room. Both faces of a place
     go together. */
  const runOf = id =>
    book.front.filter(place => place.lane === book.front[id - 1].lane).map(place => place.id);
  function moveTo(from, to) {
    const run = runOf(from),
      a = run.indexOf(from),
      b = run.indexOf(to);
    if (a < 0 || b < 0 || a === b) return;
    // Where each thing ends up: the places of the run, in their new order.
    const order = run.map((_, i) => i);
    order.splice(b, 0, order.splice(a, 1)[0]);
    for (const [places, keys] of [
      [book.front, SKIN.FIELDS],
      [book.back, [...SKIN.FIELDS, 'own']],
    ]) {
      const held = run.map(id => Object.fromEntries(keys.map(key => [key, places[id - 1][key]])));
      run.forEach((id, i) => Object.assign(places[id - 1], held[order[i]]));
    }
    SKIN.write(book);
    run.forEach(sync);
    render();
    // The place that was open is followed to where its thing has gone.
    if (run.includes(chosen)) choose(run[order.indexOf(run.indexOf(chosen))]);
  }
  /** Make a line's number a handle to drag the line's thing by. While it is
   *  dragged the list shows the order there would be: the look at the thing
   *  goes with the pointer, and the looks it passes move along by a line, each
   *  into the place it would have, so the one it would land on is always clear
   *  under it. The numbers stay where they are: they are the places. */
  let dragged = false;
  function dragHandle(handle, id) {
    let held = null;
    const place = (row, by, lifted = false) => {
        for (const part of row.querySelectorAll('.thumbs, .what'))
          part.style.transform = by ? `translateY(${by}px)` : '';
        row.classList.toggle('lifted', lifted);
      },
      // Where down the page the pointer is, whatever the page has scrolled.
      down = event => event.clientY + scrollY;
    handle.addEventListener('pointerdown', event => {
      if (event.button) return;
      held = { from: down(event), moving: false, to: id, pitch: 0 };
      // The handle keeps the pointer, wherever it goes; where it cannot, the
      // drag still works while the pointer is over the handle.
      try {
        handle.setPointerCapture(event.pointerId);
      } catch {}
    });
    handle.addEventListener('pointermove', event => {
      if (!held) return;
      const run = runOf(id),
        a = run.indexOf(id);
      if (!held.moving) {
        if (Math.abs(down(event) - held.from) < 5) return;
        held.moving = true;
        // An open line is shut while the order is changed, so that every line
        // is as tall as the next; the page is kept still under the pointer.
        const before = handle.getBoundingClientRect().top;
        $('#list').classList.add('sorting');
        scrollBy(0, handle.getBoundingClientRect().top - before);
        held.from = down(event);
        held.pitch =
          run.length > 1
            ? rows.get(run[1]).offsetTop - rows.get(run[0]).offsetTop
            : rows.get(id).offsetHeight;
      }
      const { pitch } = held,
        by = Math.min((run.length - 1 - a) * pitch, Math.max(-a * pitch, down(event) - held.from)),
        b = a + Math.round(by / pitch);
      held.to = run[b];
      run.forEach((other, i) =>
        place(
          rows.get(other),
          other === id ? by : a < i && i <= b ? -pitch : b <= i && i < a ? pitch : 0,
          other === id,
        ),
      );
      // Near the top or the foot of the window the list is scrolled along.
      if (event.clientY < 70) scrollBy(0, -14);
      else if (event.clientY > innerHeight - 70) scrollBy(0, 14);
    });
    const drop = event => {
      if (!held) return;
      const { moving, to } = held;
      held = null;
      if (!moving) return;
      for (const other of runOf(id)) place(rows.get(other), 0);
      $('#list').classList.remove('sorting');
      // The click that ends a drag is not a click on the line.
      dragged = true;
      setTimeout(() => (dragged = false), 0);
      if (event.type === 'pointerup') moveTo(id, to);
    };
    handle.addEventListener('pointerup', drop);
    handle.addEventListener('pointercancel', drop);
  }
  function buildRow({ id, lane }) {
    const own = el('input', { type: 'checkbox' }),
      head = el(
        'button',
        { type: 'button', className: 'head' },
        el('span', { className: 'num', textContent: id }),
        el(
          'span',
          { className: 'thumbs' },
          el('canvas', { className: 'thumb front' }),
          el('canvas', { className: 'thumb back' }),
        ),
        el('span', { className: 'what' }),
      ),
      row = el(
        'div',
        { className: 'place' + (LANES[lane].flow ? '' : ' wall') },
        head,
        el(
          'div',
          { className: 'details', hidden: true },
          buildSet(id, 'front'),
          el(
            'label',
            { className: 'own' },
            own,
            el('span', { textContent: 'Different on the back' }),
          ),
          buildSet(id, 'back'),
        ),
      );
    // Another thing for the back starts out as the one on the front. Given up,
    // the back has the front's thing again, and nothing of its own is kept.
    own.addEventListener('change', () => {
      Object.assign(book.back[id - 1], own.checked ? book.front[id - 1] : SKIN.fresh()[id - 1], {
        own: own.checked,
      });
      SKIN.write(book);
      sync(id);
      render();
    });
    head.setAttribute('aria-expanded', 'false');
    head.setAttribute('aria-label', `Place ${id}, ${LANES[lane].name.toLowerCase()}`);
    // A click on the one that is open closes it, and the racket stands back.
    head.addEventListener('click', () => {
      if (!dragged) choose(chosen === id ? 0 : id);
    });
    // Its number is a handle: dragged up or down the list it takes the thing
    // to another place on the same run. With the keyboard, Alt and an arrow.
    dragHandle(head.querySelector('.num'), id);
    head.addEventListener('keydown', event => {
      const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0,
        run = runOf(id),
        to = run[run.indexOf(id) + step];
      if (!event.altKey || !step || !to) return;
      event.preventDefault();
      moveTo(id, to);
      rows.get(to).querySelector('.head').focus();
    });
    rows.set(id, row);
    return row;
  }
  const NOTES = {
    face: 'round the hoop from the foot, anticlockwise, with the room shared out between them',
    outer: 'each with a stretch of its own',
    inner: 'the wall that faces the strings',
    left: 'down the leg from the hoop, on the left as the racket is looked at',
    right: 'up the leg from the grip, on the right as the racket is looked at',
  };
  for (const [lane, { name }] of Object.entries(LANES)) {
    const places = book.front.filter(place => place.lane === lane);
    $('#list').append(
      el(
        'section',
        { className: 'group' },
        el(
          'h2',
          { textContent: name },
          el('small', {
            textContent: `${places[0].id} to ${places.at(-1).id}, ${NOTES[lane]}`,
          }),
        ),
        ...places.map(buildRow),
      ),
    );
  }
  $('#inks').append(...SKIN.INKS.map(value => el('option', { value })));
  book.front.forEach(({ id }) => sync(id));
  addEventListener('keydown', event => {
    if (event.key === 'Escape' && chosen && !event.target.closest?.('input, select')) choose(0);
  });

  /* The two sides. Front and Back choose which is looked at. */
  /** Look at the other side. `move` says whether the racket is brought round
   *  to it; it is not when the racket was clicked there, and is round already. */
  function setSide(next, move = true) {
    side = next;
    for (const button of $('#side').querySelectorAll('button'))
      button.setAttribute('aria-pressed', String(button.dataset.side === side));
    if (!move) return;
    // To the place that is chosen, or else to that side of the racket.
    if (chosen) lookAt(chosen);
    else {
      look.turn = side === 'back' ? Math.PI : 0;
      look.pitch = 0;
      look.focus = null;
      tell();
    }
  }
  $('#side').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button && button.dataset.side !== side) setSide(button.dataset.side);
  });

  $('#copy').addEventListener('click', async () => {
    const bare = places =>
        places.map(
          ({ id, lane, kind, text, colour, ground, pattern, sticker, size, turn, scale }) => ({
            id,
            lane,
            kind,
            text,
            colour,
            ground,
            pattern,
            sticker,
            size,
            turn,
            scale,
          }),
        ),
      text = JSON.stringify(
        book.back.some(place => place.own)
          ? { front: bare(book.front), back: bare(book.back.filter(place => place.own)) }
          : bare(book.front),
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
    SKIN.fresh().forEach((stock, i) => {
      Object.assign(book.front[i], stock);
      Object.assign(book.back[i], stock, { own: false });
    });
    SKIN.write(book);
    book.front.forEach(({ id }) => sync(id));
    setSide('front');
    say('Reset');
  });

  live.addEventListener('load', tell);
  live.src = './index.html?show';
  /* Over the racket lies a sheet that takes the pointer. Scrolling on it moves
     the view down the racket and back up; dragging across it turns the racket
     by hand; and a click that does not drag asks the racket which place is
     there. */
  const sheet = $('#turn');
  let held = null;
  sheet.addEventListener(
    'wheel',
    event => {
      event.preventDefault();
      live.contentWindow?.postMessage(
        { temperScroll: event.deltaY * (event.deltaMode === 1 ? 16 : 1) },
        location.origin,
      );
    },
    { passive: false },
  );
  sheet.addEventListener('pointerdown', event => {
    held = { x: event.clientX, y: event.clientY, moved: 0 };
    sheet.setPointerCapture(event.pointerId);
  });
  sheet.addEventListener('pointermove', event => {
    if (!held) return;
    const dx = event.clientX - held.x,
      dy = event.clientY - held.y;
    held.moved += Math.hypot(dx, dy);
    held.x = event.clientX;
    held.y = event.clientY;
    if (held.moved < 4) return;
    look.turn += dx * 0.008;
    look.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, look.pitch + dy * 0.008));
    tell();
  });
  sheet.addEventListener('pointerup', event => {
    if (held && held.moved < 4) {
      const box = sheet.getBoundingClientRect();
      live.contentWindow?.postMessage(
        { temperPick: { x: event.clientX - box.left, y: event.clientY - box.top } },
        location.origin,
      );
    }
    held = null;
  });
  sheet.addEventListener('pointercancel', () => (held = null));
  addEventListener('message', event => {
    const picked = event.data?.temperPicked;
    if (event.origin !== location.origin || event.source !== live.contentWindow) return;
    if (!picked || !rows.has(picked.id)) return;
    if (picked.side !== side && picked.side in book) setSide(picked.side, false);
    choose(picked.id, false);
  });
  // The looks in the list are drawn to the width they have.
  addEventListener('resize', later);
  render();
})();
