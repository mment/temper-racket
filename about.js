// The words about the string. The page opens on them, in the middle of the
// screen with the racket low behind, and About at the top right brings them
// back. Only their first button sends them away: not Escape, and not a click
// off them. While they are up the racket behind them is out of reach.
(() => {
  const card = document.getElementById('about'),
    opener = document.getElementById('about-open');
  function open() {
    if (card.open) return;
    card.showModal();
    document.getElementById('about-start').focus({ preventScroll: true });
    // They are drawn once where they start from, so there is a change to ease.
    requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add('in')));
  }
  /** On their way out: up and off the screen a piece at a time, which is the
   *  stylesheet's doing. The page says when they have gone. */
  function leave() {
    card.classList.add('out');
  }
  /** Gone, with nothing of their own to play. */
  function close() {
    if (card.open) card.close();
    card.classList.remove('in', 'out');
  }
  /** The first button. How they go is the page's to say; where there is no
   *  page to say it, they just go. */
  function start() {
    if (!card.open || card.classList.contains('out')) return;
    if (typeof greet === 'function') dispatchEvent(new Event('about:leave'));
    else close();
  }
  // On the instrument's page About goes back to how the page opened, racket
  // low and panels away; anywhere else it only shows the words.
  opener.onclick = () => (typeof greet === 'function' ? greet() : open());
  document.getElementById('about-start').onclick = start;
  // Escape would close a dialog. It does not close this one.
  card.addEventListener('cancel', e => e.preventDefault());
  // The keys that play the racket and work the page are the page's own, heard
  // at the window. They stay unheard while the card is up; what a key does to
  // the card itself (Escape, Tab, Enter on a button) is not theirs to stop.
  addEventListener(
    'keydown',
    e => {
      if (card.open) e.stopImmediatePropagation();
    },
    true,
  );
  // The mark is drawn in lines, like strings, and they answer like strings: a
  // pointer or a finger drawn across one sets it trembling, and it sounds its
  // note if the instrument's sound has been started, which a press on the mark
  // does. From the top line down they are two and a half octaves of E minor.
  const logo = document.getElementById('about-logo');
  if (logo) {
    const lines = [...logo.querySelectorAll('.line')].map(el => ({
        el,
        y: +el.dataset.y,
        rang: 0,
      })),
      notes = [76, 74, 72, 71, 69, 67, 66, 64, 62, 60, 59, 57, 55, 54, 52, 50, 48, 47],
      still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last = null;
    /** Where on the mark's own drawing the pointer is, down the page. */
    const down = e => {
      const box = logo.getBoundingClientRect(),
        view = logo.viewBox.baseVal;
      return view.y + ((e.clientY - box.top) / box.height) * view.height;
    };
    function pluck(line, way, strength) {
      const now = performance.now();
      if (now - line.rang < 70) return;
      line.rang = now;
      if (!still) {
        // Pushed the way the pointer was going, then swinging back and forth
        // through where it lies, less each time.
        const far = way * (1.4 + 2.4 * strength);
        for (const old of line.el.getAnimations()) old.cancel();
        line.el.animate(
          [0, 1, -0.62, 0.38, -0.22, 0.12, -0.05, 0].map(k => ({
            transform: `translateY(${(far * k).toFixed(2)}px)`,
          })),
          { duration: 760, easing: 'ease-out' },
        );
      }
      // The instrument's own plucked string, where this is the instrument's page.
      try {
        if (typeof pluckString === 'function' && audio && audio.state === 'running' && !muted)
          pluckString(
            notes[lines.indexOf(line) % notes.length],
            strength,
            0.16 + 0.14 * strength,
            false,
          );
      } catch (e) {}
    }
    logo.addEventListener('pointerenter', e => (last = down(e)));
    logo.addEventListener('pointerleave', () => (last = null));
    logo.addEventListener('pointermove', e => {
      const y = down(e);
      if (last !== null && y !== last) {
        const strength = Math.min(1, 0.3 + Math.abs(y - last) / 14);
        for (const line of lines)
          if ((last - line.y) * (y - line.y) < 0) pluck(line, Math.sign(y - last), strength);
      }
      last = y;
    });
    // A press plucks the line under it, and is what lets the sound start.
    logo.addEventListener('pointerdown', e => {
      const y = down(e),
        line = lines.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a)),
        go = () => pluck(line, 1, 0.7);
      last = y;
      if (typeof initAudio === 'function') Promise.resolve(initAudio()).then(go, go);
      else go();
    });
  }
  window.about = { open, close, leave };
  // The page opens on these words.
  if (typeof hero !== 'undefined' && hero) open();
})();
