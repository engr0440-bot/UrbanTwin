# UrbanTwin intro: the lines build the city

18 December 2026. The owner sent a sketch: the logo with lines fanning out of it, the lines becoming line-drawn buildings, and a final card with the wordmark, buildings, trees, clouds, wind and smoke. Their words: keep the beginning; somewhere in the middle the lines start turning into buildings; minimal; then trees, smog and weather appear, things the app has; a professional animation; "do it as you like". They went to sleep, so every call below is the executor's.

## Intent

The intro should tell the product in three seconds: the brand (the logo), the idea (a digital twin built from lines), and what the app measures (heat, air, greenery, transit, weather). It must feel designed: one line style, deliberate timing, no clutter.

## What stays

- The logo's halves lock together at the centre (0–520 ms), on the compositor.
- At 420 ms all 18 lines leave the logo's 8 outer corners in the same frame, as curved snakes with a round head and a tapering tail, drawn by a worker on a canvas, with the page as fallback. No randomness: every path follows from the screen size and the line's number.
- Click or key skips; reduced motion shows a still logo; everything is removed at the end.

## What changes

The lines no longer all leave the screen. By role:

| Lines | Role |
|---|---|
| 8 (4 per side; 6 on phones narrower than about 150 px per side) | fly in an arc and land on a rooftop; the outline of an isometric tower pours down both sides from that point |
| 2 | swoop down to the ground level and run out to the screen edges, leaving the ground line |
| 2 | do the same one step lower, leaving the street line |
| the rest (6, or 8 on phones) | fly out past the screen edges as before: up behind the city, and down |

Composition: the logo stays where it was and becomes the central building of a small skyline that stands on a ground line through the logo's base. Towers echo the logo's isometric 30° geometry: vertical walls, a rhombus roof and one front edge. One tower carries an antenna, one has a setback top, one is a low works building with two chimneys. Left towers are cyan (drawn by the U's lines), right towers green (the T's).

Then the city comes alive, each element in the colour of the app layer it stands for:

| Element | Layer | Colour |
|---|---|---|
| trees in front of the towers, cut out of the lines behind them | Greenery | #2C7A4B |
| a sun with slowly turning rays | Heat | warm orange |
| smoke rising from the works' chimneys | Air (PM2.5) | brown-grey |
| clouds and wind curls | Weather | ink grey |
| stops on the street line, and a small bus that drives in and pulls up at the first | Transit | #2B57A3 |

Then the wordmark "UrbanTwin" rises in under the street. While the city still loads, the scene keeps living (clouds float, smoke rises, wind curls, the sun turns) and the loading line shows under the wordmark. When the app is ready, the logo flies to the top bar's logo, the wordmark to the top bar's wordmark (fades on phones, where the top bar has none), the drawing dissolves with a slight zoom and the 3D buildings rise.

## Approaches considered

1. **Trace from the ground up.** Each line dives to the foot of a tower and draws it upward. It needs a sharp U-turn at the ground, and ten such turns read as chaos. Rejected.
2. **Land on the roof and pour (chosen).** Each line lands on its tower's apex like a thrown ribbon. Its tail drains into that point while the outline flows down both sides at once, then the roof's front edges and the front corner draw in. It reads clearly as "the line became the building". Nested arcs (the farther tower gets the higher arc) keep the paths from crossing.
3. **Morph curves into rectangles.** Morphing reads as mushy, and it loses the line-drawing quality. Rejected.

For the composition, I also considered moving the logo down to the city's root, as in the sketch's left half. Keeping it in place leaves the beginning untouched and gives one continuous picture. The existing hand-off (the logo flies to the top bar) then still works.

## Timing (ms from the start)

- 0–520: the logo's halves lock.
- 420: all lines start.
- ~1100–1450: rooftop landings, inner towers first.
- +560 per tower: the outline pours down and the inner edges draw in.
- ~1900–2300: the ground and street lines leave the screen; the outer rays are gone by 2300.
- ~1700–2700: the details, rippling outward from the centre.
- ~2300–2900: the wordmark rises in.
- 3000: the scene is complete. After a 400-ms hold, the hand-off starts at the earliest at 3400 (`__utIntro.end`), or when the app is ready.
- Reduced motion: no motion, and the intro holds at most until the app is ready (`end` 1200).

Easing: the lines keep `cubic-bezier(.3,0,.5,.85)` for leaving. Landings decelerate softly into the apex. The pours ease out. Trees grow with a small overshoot on the canopy. Everything is a function of time, so any frame can be drawn on demand (the tests and frame reviews use this).

## Layout rules

- Ground line at the logo's base. Towers fill the space beside the logo up to a cap of about 3.2 logo widths per side, with a margin from the screen edge. Tower heights are capped by the space above the ground.
- Sky elements sit above the lowest towers. They shrink, or one cloud is dropped, when the sky is short (a landscape phone).
- Wordmark under the street line, then the loading line. Nothing overlaps the logo, the towers or each other, and everything stays on screen at 1920×1080, 1366×768, 768×1024, 390×844, 360×800 and 844×390.

## Constraints kept

- The page's own animations stay `transform` and `opacity`. The canvas is drawn by a worker, so the main thread stays free while the app compiles and the city decodes.
- No new dependency. No network request.
- The worker stops drawing when the intro ends or is skipped.

## Tests

The existing intro tests stay where they still apply: the start, curved lines, off-main-thread drawing, skip, reduced motion, the page fallback, and transform/opacity only. Where the old rule "all lines leave the screen" was, new tests check:

- building lines end on their rooftops, and the outlines are drawn;
- the details appear after the towers and are drawn;
- the wordmark comes after the city;
- the scene fits and nothing overlaps on six screens;
- the lines move for 2–3 s and the scene takes under 4 s;
- the scene keeps drawing while the city loads;
- reduced motion does not hold the page.
