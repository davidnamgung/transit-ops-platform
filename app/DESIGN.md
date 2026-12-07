# Design

**Concept.** A service diary with a control-room feel. The Overview leads with one number (the share of ordinary line-days), then shows the year twice: as a 3D "city" of blocks (height is long gaps, color is the kind of day, holes are missing days) and as a flat barcode, one row per line and one cell per day, which is the accessible equivalent. The story follows as seven stops on a rail in the line colors. The calendar (one square per day, Monday at the top) stays the signature chart on the line and explore pages. Every chart answers one question, stated as its title.

**Type.** One family, Archivo Variable. Headlines use the condensed end of its width axis (about 66 to 86 percent) at heavy weights, like station signage. Body is normal width at 16px with a 1.6 line height. Numbers use tabular figures.

**Color.** Night is a control-room board (ground #0a0f17, panels #111824, raised #172131); day is cool paper (#eef1f4, white panels). The default follows the system setting until a choice is saved. Each line keeps its signage color. Kinds of day use colors that are never line colors, validated for color-vision deficiency per theme: planned closure violet (#6b4fd8 day, #9a7cff night), disruption pink (#d6336c / #f2578f), schedule gap teal (#0b9fb0 / #22a9c4). Normal days are the line's color, faded. Missing days are hatched, never drawn as zero. One sequential ramp (cool to hot) is used for every "how bad" measure. The pipeline board uses signal yellow on near-black in both themes.

**Layout.** A translucent sticky top bar, then a wide left-aligned column. Grouping containers (figures, cards, panels, key figures) are glass: a translucent panel with background blur, a hairline border and a thin inner highlight, floating over a slow aurora of blurred line-color light behind the page. The Overview stacks: hero with stat card, city, barcode, four key-figure tiles, the story rail (two full stops with figures, five compact stops), and the pipeline board. Long documents use a sticky contents list.

**Motion.** Motion explains arrival and place; it never delays input.
- First visit only: a short intro (the Headway mark draws in, the wordmark resolves, a thin line fills while the data loads; 1.2 to 2.4 s), then the overlay lifts and the hero plays. Skipped by any click or key, never on the print page, never with reduced motion. Key `headway.intro.seen.v1`.
- Overview entrances: headline words rise in one by one; the stat counts up; blocks fade and lift as they scroll into view; the city rises in a wave; barcode rows sweep left to right; the closure line draws itself. Each plays once.
- Ambient: the aurora drifts (transform only), the live dot breathes, cards tilt toward the pointer with a moving light, the city's view angle follows the pointer with easing, the story rail fills with scroll and each station glows in its line color as it passes mid-screen.
- Navigation: page changes use a view transition (old page fades out, new one rises in, about 300 ms); the nav highlight pill slides between tabs; the theme switch reveals the new colors in a circle from the toggle; jumps to a story stop scroll smoothly and the stop pulses once. Browsers without view transitions change instantly.
- Everything a person triggers answers fast: presses scale to 0.97, tooltips follow the pointer and appear instantly after the first. Keyboard actions (search, arrows, filters) never animate.
- Reduced motion turns all of this off: content is fully visible and settled at once, color changes stay.

**Words.** Plain, sentence case, active. Claims are computed from the data or from recorded pipeline numbers, never typed in by hand. Where evidence is thin the page says so.

**Accessibility floor.** Visible focus rings, keyboard access to every control, text equivalents for the charts (the barcode rows carry counts as labels; the day table and episode table on their pages), the 3D city is labeled and duplicated by the flat chart, color never the only signal for a kind of day, 44px touch targets on phones. The intro is aria-hidden and never takes focus.

**Tokens.** All in `src/styles.css`, top of file. Motion, glass, intro and Overview rules sit at the end of that file.
