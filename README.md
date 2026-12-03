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

The switch above the panel has two buttons, Play and Stencil. Pressing one brings its panel up; pressing the one that is lit puts the panel away, so either one panel is up or none is. Stencil is for drawing on the strings. In stencil mode a drag on the strings paints and two cards of one width, at the right under the switch, take the place of the sound panels: the brush, as four circles one inside the other, the size in use drawn solid and the others dotted; and the ink, as nine colours, each a ring in its own colour, the one in use solid and filled. Black is the eraser: it takes ink off, which on black strings is what painting them black comes to. There are no stencils to stamp and no Eraser, Undo or Clear buttons; Ctrl or Cmd with Z still takes back the last stroke. Click a circle to choose it, or move between them with the arrow keys; nothing else changes, so the keys and the space bar still play and the racket still follows the pointer. Tension adjusts pitch and string movement. The voice is chosen in the settings sheet, under Sound: Electric guitar, Acoustic guitar, Ah, Oh, Ensemble, Tennis groans, or Opera quartet. The guitars are not recordings: each note is a plucked string synthesised as it is played, an octave above the sung voices. The electric one plays each key as a power chord through an overdriven amplifier with a slapback echo; Guitar drive in the settings sets how hard the amplifier is pushed.

By default the racket plays a melody: every hit, on any string or key, is the next note of the tune, so there are no wrong notes. Where the ball lands decides how true the note is. In the sweet spot at the middle of the bed it is clean; toward the frame it comes out flat, weaker and, on the electric guitar, with the chord out of tune with itself. The space bar is a hit dead on the sweet spot. Left alone for five seconds, the tune starts again from the top. The tunes are When the Saints Go Marching In, the Ode to Joy, In the Hall of the Mountain King, and a twelve-bar boogie; pick one, or switch the melody off, under Sound in the settings.

A press anywhere in the bed is a hit, on a string or between them: the ball lands where the press is, and between strings it sets off the two mains and the two crosses round it. A drag still has to cross a string to play it. A press on the frame itself, the beam of the hoop or one of the legs, is a mishit: the ball comes in and knocks off the frame with a dry, hollow knock and no note; down a leg, toward the handle, it is duller. The racket is turned by it and not just pushed back: the side that was hit goes away and the other side comes forward, so a hit on the left swings it about its upright with the left side back, and one at the top makes it nod, top back. It swings over by about fifteen degrees for a hit right at the edge, comes back past true and settles, and judders a little as it goes. The strings beside the hit shiver, everything on the page shakes with it, and a phone that can buzzes. Only a press does this, not a drag, so a strum that runs off the bed shakes nothing. A frame hit wears no string and leaves the spin and tension charts alone. **Frame hit shake**, under Feel in the settings, sets how hard the racket and the page shake; at 0 they do not, and the ball and its clack remain. With reduced motion asked for, nothing shakes.

With the melody off, the nine sections are nine notes, ascending left to right and then top to bottom, at the default 24 kg tension:

| Keys  | Notes    |
| ----- | -------- |
| Q W E | C2 D2 E2 |
| A S D | F2 G2 A2 |
| Y X C | B2 C3 D3 |

Z also works instead of Y. Clicks and touch use the same 3 by 3 map. Groans are expressive recordings rather than precisely tuned musical notes.

Stencil mode includes nine ink colours, of which black erases, and four brush sizes. Drawings last for the current page session and are not saved after reloading.

The wheel, or a pinch on a trackpad, scrubs the racket's entrance backwards: in step with the wheel it turns, pitches and rolls the way the intro does and draws back until the whole racket is in view, so a little scrolling moves it a little. Scrolling the other way turns it the other way round. The panels clear out of the way while it does. A moment after the wheel stops the racket drifts back to its home pose and the panels come back in. The three charts and the control bar sit together at the foot of the screen. P slides them away and brings them back, as does the switch above them.

The page opens on the string the racket is strung with: its mark, the Vocal Cords logo, two sentences of the description set flush to both edges, and two buttons, in the middle of the page, with the facts between them as a small table, two to a row, set from the left and faintly ruled between the rows. The logo is drawn in lines and they can be plucked: a pointer or a finger drawn across them sets them trembling, and once the mark has been pressed, which is what lets the sound start, each sounds its note, two and a half octaves of E minor from the top line down. They come in one after another with a pause between: the logo, the description, the facts, then the buttons. The racket follows the buttons, coming up from below, and stops low, so that only the top of its head shows at the foot of the screen. There are no panels and no buttons at the top yet. The words are set the way the product page on temper.studio is, in the shop's typeface (TMSurt) and at its sizes. Only "String your racket" sends them away; Escape and a click off the words do nothing. The words then go up and off the top of the screen a piece at a time, without fading, the racket drops out of sight at the foot, a racket arrives with its intro, and the panels come in once it is home. Under the pointer "String your racket" turns yellow. "Shop the strings" opens the product page in a new tab. About, at the top right between the mute and the settings button, goes back to the opening: the panels leave and the racket sinks to where it began. While the words are up the keys do not play. "Open on the title" in the settings, under Intro, turns the opening off, which is read when the page loads.

On a phone (a screen under 700 wide) the racket is fitted to a narrow screen, so the home pose has a zoom of its own there: **Zoom on a phone** under End pose, 1.87 by default, used in place of **Zoom**. The ball is a fixed size on the racket, so it keeps its relation to the racket at any zoom. The strings stay as many pixels thick as on a desk. Settings keep only what has been moved off its default, so a changed default shows up on the next load, and they are put away while the title is up, since nothing behind it can be used. On a narrow screen the panel is one row of cards swiped sideways; it runs from one edge of the screen to the other, and the cards are narrow enough that the third shows when the page loads.

## Settings

G, or the button at the top right, opens the settings sheet. It holds the intro (how long, how far the racket turns on the way in, and where it starts: how far back, and how far off the screen, which by default is just below it), the end pose the intro lands on (zoom, shift, turn, pitch, roll), how much the racket tilts and moves with the mouse, the lighting and how much of its studio the racket reflects, the racket's finish (black lacquer with pinstripes, or white paint covered in hazard tape, lettering and signs), what the wordmark says and in what colour and size, where it is painted (on the hoop or down a leg of the throat, how far round or down, how far across the beam, mirrored on the other side or not, and which way up), the camera's finish (focus, glow, grain, vignette), the feel of a hit, and the sound. "Use current view" takes wherever the wheel has put the camera as the end pose.

Values are kept in the browser's local storage, so they survive a reload on the same machine and nowhere else. A name in bold white has been moved off its default; double-click it to put it back. "Copy settings" puts every value on the clipboard as JSON, which is the way to hand a look over so it can be written into settings.js as the new defaults. The JSON is also shown in the sheet with all of it selected, so where the browser will not let the page reach the clipboard it is one keystroke from being copied by hand.

## Designing the racket

design.html is a page of its own for what the white finish carries. It is reached from the settings sheet (Racket, Design the white finish) or by opening it directly.

On the left it shows the racket itself, as its own page draws it (index.html?show, which shows nothing but the racket): the head at first. Scrolling over it moves the view down the racket and back up, dragging across it turns it, and it repaints as the design changes. On the right is the list of the places that can carry something: 12 on the face of the hoop, 4 on its outside wall, 5 on its inside wall, and 2 on each leg of the throat. A place is a line with its number and a look at what it holds. Clicking a line chooses that place: the line opens to show its controls, and the racket turns to the place and stands close, from a slant for a wall. Clicking what a place holds on the racket chooses it too and leaves the view where it is. Clicking the open line again, or Escape, lets go of it. A line's number is a handle: dragged up or down the list, it takes what is on that place to another place on the same run, and the things in between move along by one. While it is dragged the list shows the order there would be: the look at the thing goes with the pointer and the others slide into the places they would have. With the keyboard, Alt and the up or down arrow on a line do the same. Each place is set to one of:

- None: the place is left empty.
- Text: lettering in one colour.
- Sticker: one thing by itself. Either words on a label (Label, or Pill with round ends), with a colour for the words and one for the label; or a picture: smiley, ball, star, heart, bolt, arrow, sight, dot, warning, eye or flower, with its colour (two where it has two) and, on a face, its size. On a wall a picture is repeated along the stretch. A sticker can be turned, a quarter turn at each press of Turned: half a turn sets one upright where the hoop would show it upside down, and a quarter turn points an arrow up or down the beam. A label turned on its side has to fit across the beam, so it is made smaller until it does.
- Pattern: something that runs for a length: wavy tape, striped tape, checkers, zigzag, wave, teeth, chevrons, diamonds, dots, dashes, crosses, bars or strings, with its colour (two for the tapes and the checkers), its size, which makes the pattern itself smaller or bigger from 40% to 130% of how it comes, and its length. On a face the length is how much room it takes in the run. On a wall the pattern starts where its stretch does and comes as long as the stretch; the length makes it shorter, and both halves of the wall, the front's and the back's, carry the same piece.

Two stickers are stuck on the racket itself and are no part of the design, so the design page does not list them: a fruit label (a blue oval, a player serving, the word Slice) over the edge at the top of the head, with the word on the face and the player round the corner on the outside wall, and a waiter (a hand holding up a tray, a ball under a lid, the word HUSO) on the left of the head, wider than the face, so it goes a little way down both walls. They are bigger than a place's sticker can be, and each sits in the nearest gap between the things on the face (`STUCK` in `skin.js`).

Every place has two faces, one on the front of the racket and one on the back, and the same thing is on both: the same sticker or lettering, the right way round on each side. Ticking Different on the back, in an open place, extends it with a second set of controls, for another thing on the back; it starts out as the one on the front. The line then shows a look at each. Unticking it gives the back's own thing up, and the back has the front's again. Front and Back, above the list, turn the racket to the side that is looked at, and setting one of a place's two things shows the side it is on. A place takes the room of the longer of its two faces, so what is on one side never runs into its neighbours on the other.

The artwork is laid on the frame at one scale everywhere, so that a circle is a circle wherever it is put: round the hoop by distance and not by angle, which would stretch it at the tip and the foot, where the hoop is furthest from its middle; across the beam at an even pace over each of its sides; and on the walls, which are deeper than the face is wide, squeezed to match.

Every part is set by itself, so nothing is said twice: the legs have places of their own and no longer carry on what is on the hoop. The frame shader reads two strips, one for the hoop and one the two legs share, each a card of two halves: the front of the racket, and the back laid the other way up.

On the face one thing follows another round the hoop from the foot, anticlockwise, all the way round and back to the foot, and the room left over is shared out between them, so an empty place closes up. The hoop is not left bare anywhere: with more on it there is less room between things, not less hoop. A leg works the same way: down the left one from the hoop, and up the right one from the grip. On the walls each place has a stretch of its own. If a face is given more than fits, the page says by how much.

The design is kept in the browser's local storage, like the settings, so it is on that machine only. A racket open in another tab repaints as the design changes. Above the list, Reset puts back the design the racket comes with, which is the list `STOCK` in skin.js. Copy design puts the whole design on the clipboard as text, which is how a design made here can be turned into the one the racket comes with.

## Files and editing

- index.html: controls and page structure
- style.css: layout and visual styling
- app.js: WebGL rendering, balls, interaction, audio, and stencil tools
- skin.js: the outline of the frame, and the white finish's artwork: the places, the design the racket comes with, and the drawing of it. The racket and the design page both load it
- design.html, design.css, design.js: the page for designing the white finish
- settings.js: the table of adjustable values, their defaults, and the settings sheet
- cockpit.js: the dial, lamp and placard of the instrument-panel layout. The page does not use that layout at present, so this draws nothing; it is kept so the layout can be brought back
- graphs.js: reference curves and interactive graphs
- about.js: the words the page opens on, and About at the top right, which brings them back
- overlay.html: the opening words by themselves, for looking at their layout without the instrument. It lifts them out of index.html when it loads, so there is one copy to edit
- audio/: all voice samples and attribution details
- textures/: supplied tennis-ball texture
- images/: the photograph of the reel from the product page on temper.studio, which the page does not show at present. The Vocal Cords logo is not a file: it is written into index.html, one path to a line, taken from the supplied Illustrator file
- fonts/: the brand's typefaces. They are licensed, so only the one web font the page loads (TMSurt Normal Regular) is kept in the repository; the rest of the folder is ignored by Git and is not published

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
