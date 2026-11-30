# Vocal Cords

Downloadable source and assets for the Temper tennis-string experience, saved version 28.

## Run locally

Requires Python 3 and a modern browser with WebGL and Web Audio support.

1. Unzip this folder.
2. Open Terminal in this folder.
3. Run `python3 start.py` (on Windows, `py start.py`).
4. The browser opens at http://localhost:8000. Click or press a mapped key to enable audio.
5. Press Ctrl+C in Terminal to stop the server.

If port 8000 is already in use, run `python3 -m http.server 8001 --bind 127.0.0.1` from this folder and open http://localhost:8001.

Use a local web server rather than double-clicking index.html: browsers restrict loading audio under file:// URLs.

## Controls

The switch above the panel has two buttons, Play and Stencil. Pressing one brings its panel up; pressing the one that is lit puts the panel away, so either one panel is up or none is. Stencil is for drawing on the strings. In stencil mode a drag on the strings paints and the stencil tools take the place of the sound panels; nothing else changes, so the keys and the space bar still play and the racket still follows the pointer. Tension adjusts pitch and string movement. The voice is chosen in the settings sheet, under Sound: Electric guitar, Acoustic guitar, Ah, Oh, Ensemble, Tennis groans, or Opera quartet. The guitars are not recordings: each note is a plucked string synthesised as it is played, an octave above the sung voices. The electric one plays each key as a power chord through an overdriven amplifier with a slapback echo; Guitar drive in the settings sets how hard the amplifier is pushed.

By default the racket plays a melody: every hit, on any string or key, is the next note of the tune, so there are no wrong notes. Where the ball lands decides how true the note is. In the sweet spot at the middle of the bed it is clean; toward the frame it comes out flat, weaker and, on the electric guitar, with the chord out of tune with itself. The space bar is a hit dead on the sweet spot. Left alone for five seconds, the tune starts again from the top. The tunes are When the Saints Go Marching In, the Ode to Joy, In the Hall of the Mountain King, and a twelve-bar boogie; pick one, or switch the melody off, under Sound in the settings.

With the melody off, the nine sections are nine notes, ascending left to right and then top to bottom, at the default 24 kg tension:

| Keys | Notes |
| --- | --- |
| Q W E | C2 D2 E2 |
| A S D | F2 G2 A2 |
| Y X C | B2 C3 D3 |

Z also works instead of Y. Clicks and touch use the same 3 by 3 map. Groans are expressive recordings rather than precisely tuned musical notes.

Stencil mode includes ink colour, brush size, eraser, undo, clear, and five preset graphics. Drawings last for the current page session and are not saved after reloading.

The wheel, or a pinch on a trackpad, scrubs the racket's entrance backwards: in step with the wheel it turns, pitches and rolls the way the intro does and draws back until the whole racket is in view, so a little scrolling moves it a little. Scrolling the other way turns it the other way round. The panels clear out of the way while it does. A moment after the wheel stops the racket drifts back to its home pose and the panels come back in. The three charts and the control bar sit together at the foot of the screen. P slides them away and brings them back, as does the switch above them.

## Settings

G, or the button at the top right, opens the settings sheet. It holds the intro (how long, how far the racket turns on the way in, and where it starts: how far back, and how far off the screen, which by default is just below it), the end pose the intro lands on (zoom, shift, turn, pitch, roll), how much the racket tilts and moves with the mouse, the lighting and how much of its studio the racket reflects, the racket's finish (black lacquer with pinstripes, or white paint covered in hazard tape, lettering and signs), what the wordmark says and in what colour and size, where it is painted (on the hoop or down a leg of the throat, how far round or down, how far across the beam, mirrored on the other side or not, and which way up), the camera's finish (focus, glow, grain, vignette), the feel of a hit, and the sound. "Use current view" takes wherever the wheel has put the camera as the end pose.

Values are kept in the browser's local storage, so they survive a reload on the same machine and nowhere else. A name in bold white has been moved off its default; double-click it to put it back. "Copy settings" puts every value on the clipboard as JSON, which is the way to hand a look over so it can be written into settings.js as the new defaults. The JSON is also shown in the sheet with all of it selected, so where the browser will not let the page reach the clipboard it is one keystroke from being copied by hand.

## Files and editing

- index.html: controls and page structure
- style.css: layout and visual styling
- app.js: WebGL rendering, balls, interaction, audio, and stencil tools
- settings.js: the table of adjustable values, their defaults, and the settings sheet
- cockpit.js: the dial, lamp and placard of the instrument-panel layout. The page does not use that layout at present, so this draws nothing; it is kept so the layout can be brought back
- graphs.js: reference curves and interactive graphs
- audio/: all voice samples and attribution details
- textures/: supplied tennis-ball texture

This is buildless HTML/CSS/JavaScript. No npm installation, API keys, account login, or backend is required. Local asset paths have been made relative so the export can also run under a hosting subdirectory. The archive excludes credentials, Git history, and the original hosting identity.

## Hosting and offline use

Upload the web files and audio/textures folders to a static web host, keeping their relative paths intact. Python is only a convenient local launcher and is not required on a static host.

Core graphics and audio assets are included. Google Fonts is the only optional external styling dependency; without internet the interface uses system fallback fonts.

## Credits and reference data

Retain audio/CREDITS.txt for the audio licenses and source attribution. The ball texture is the supplied project asset; no additional license for that image is granted by this export.

The Spin card at the right of the dock is a Smith chart, the kind a network analyser draws. Along its axis is the ball's forward spin (topspin, or backspin for a slice) and across it the sidespin: no spin is the left end, 2,000 rpm of pure forward spin the centre. Each hit draws a trace: steady on the way in, a loop while the strings hold the ball, then falling away in the air. Move the pointer over the chart, or use the left and right arrow keys with it focused, to read any point of the trace; the lines of equal forward spin and equal sidespin through that point light up. The chart is also a control: press on the disc and drag, and the spin is set to that point, with the two lit lines following the pointer. Every ball then leaves with that spin (all of it for a clean hit of ordinary strength, less for a weak one or one off the sweet spot). Click TOP or SLICE in the corner to choose between topspin and a slice, and the line under the disc to release it. Left alone, the spin is simulated from the hit: harder hits and hits nearer the sweet spot spin more, and the drawn ball turns in proportion, though far slower than the figure so that it can be seen to turn.

The Wear card beside it is a map of the string bed as a rectangle of pixels, one for every place a main crosses a cross. At rest a pixel is small and faint. It grows and fills in as the ball lands near it: more for a harder hit and for a tighter bed. Beside a torn string, where the bed has gone slack, the pixels dim again. The line under the heading gives the slackest and tightest it now is. When a crossing wears through, a string tears there with a snap: the main first, then the cross if the same place wears through again. The torn string stays in the racket, broken: parted where it tore, its two ends sprung apart, slack along the rest of its length and gone pale. It can no longer be played. A torn string shows on the map as a bar through its pixels, and where both strings have gone a hit makes no sound. The tension bar is on this card too, since it is where the racket is strung. Point at the map to read one crossing; Restring fits new strings, as does reloading the page. String wear in the settings, under Feel, sets how fast this happens: at 1 about sixty ordinary hits on one spot tear a string, and at 0 the strings never wear.

The Vibration card, the fourth chart in the row, is the bed ringing after a hit, as a scope shows it, slowed twenty-five times so it can be watched: a sweep draws the burst across the plot and it dies away. Frequency and decay are simulated from the tension.

The charts use manufacturer reference values with approximate curves and simulated hit values. They are not measurements from the experience. The sound and string motion are expressive approximations, not a calibrated racket simulation.

Source revision: 089a49dbd0b09152412358436f03b42903109b26
