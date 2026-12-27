# Aurion — interface design

The game is played on a full-screen planet. Everything else is chrome that
floats over it, so the chrome has one job: be legible at a glance and get out
of the way.

## Language: ink and brass

One hand draws everything: the planet, the menus, the colonies on the Moon and
Mars and the capital seen from its own streets. Pale stone, one colour of roof
per nation, brass on the edges that catch the light, warm windows after dark.

| Role | Token / class | Use |
| --- | --- | --- |
| Surface | `.glass-panel` (or `<Glass>`) | Anything that floats over the planet |
| Inset card | `<Card tone>` | Groups inside a surface — never nest glass in glass |
| Player / primary action | `accent` (gold) | One primary button per view, the player's country |
| Space, intel, "in progress" | `info` (cyan `#5cc8ff`) | Megaprojects, covert ops, construction |
| Good / caution / bad | `success` / `warning` / `danger` | State only, never decoration |
| Text | `text-fg`, `text-fg-muted`, `text-fg-faint` | Three levels, no more |
| Numbers | `numeric-tabular font-mono` | Every number that changes (`font-mono` is Alegreya Sans with even figures) |
| Pictures | `scene()` / `emblem()` in `lib/art.ts` | Photographs of the game's own 3D views; small modelled objects |

Radii: 12px cards (`rounded-xl`), 16px surfaces (`rounded-2xl`), pills for
chips and segmented controls. Spacing steps: 4 / 8 / 12 / 16 / 24.

## Components

Build screens from `apps/web/components/ui`:

`Button` (one `primary` per view) · `IconButton` · `Glass` · `Card` ·
`SectionTitle` · `Stat` · `Meter` · `Chip` · `Row` · `Segmented` · `Slider` ·
`TextInput` · `EmptyState` · `Kbd`.

Number formatting lives in `apps/web/lib/format.ts` (`money`, `signed`,
`compactNumber`, `percent`). Do not hand-format numbers.

## Rules

1. **One big number first.** Each panel opens with the single figure the
   player cares about, then its trend, then the levers.
2. **Every action states its price and its payoff** before the click, and its
   reason when disabled. No bare disabled buttons.
3. **Say it like a person.** Short sentences, the player's vocabulary, no
   system names. Italian and English are both first-class.
4. **Nothing moves unless it means something.** Motion marks a change of
   state; honour `prefers-reduced-motion`.
5. **Keyboard and screen reader complete.** Real buttons, visible focus,
   labelled controls, `aria-live` for results.
6. **Sound confirms, never nags.** `useSfx()` on commit, not on hover.

## Screen map

- **Home** — the planet turning, the save you were playing, and five ways in.
- **New game** — pick a mode first (what am I trying to do?), then world,
  nation, difficulty.
- **Play** — gauges either side of the hanging clock (top), the views under it,
  the dock of panels (bottom), its drawer (left), briefing (right), stage
  (Earth / Moon / Mars / System), overlays and zoom (bottom right), the
  selected-country card above the dock. `B` opens the building tray: national
  works and megaprojects as cards on shelves.

## The living world: "astrolabe"

The front door and the Story / Open world / Creative modes (`components/World`,
`lib/world`, engine in `packages/engine/src/genesis`) speak a second dialect of
the same language, with more lamplight.

- **The planet is the picture.** Title, chapters and play share one renderer
  (`WorldRenderer`). Nothing opaque covers it unless the player opened it.
- **Type:** Marcellus for names, titles and prose that is told; Alegreya
  Sans for anything operated and for figures.
- **Plates** (`css.plate`) carry a brass hairline, a second one inside and four
  engraved corners. One filled brass button per view: the thing to do next.
- **The dial** is the clock: season ring, week hand, light of the nation, play.
  Time is held whenever a room, a chapter, a choice or the menu is open.
- **Places first:** touching land lists vocations by how well they would do
  there; touching a district shows how it fares and what it can become. Every
  refusal says why, from the engine's own error ids (`world.error.*`).
- **Rooms** (`Pages.tsx`): science is a star chart, the council a chamber with
  its seats, orbit five circles being drawn. Rooms keep focus and close on Esc.
- **Lenses** colour the land itself, never a second map.
- **Without a graphics card** the title shows a still portrait
  (`public/worlds/title-*.webp`) and play starts in light detail. To redraw the
  portraits open `/it?quality=high`, wait for the planet and capture it.

## Close-up views

`lib/base` draws the places one can walk about in.

- **The capital** (`city.ts` plan, `capital.ts` architecture, `masonry.ts` the
  one material and the builder). Windows, tiles and stone courses belong to the
  shader; whatever has depth is modelled. The town is a single mesh.
- **Colonies** (`outpost.ts` architecture, `colony-scene.ts` plan, roads and
  crews, `off-world.ts` sky and land).
- **Skies** are painted by shaders (`earth-sky.ts`, `off-world.ts`); haze takes
  the colour of the sky's edge so the land has no end.
- Shade, glow and grading (`lib/world/post.ts`) are the same everywhere, and are
  left out on machines without a graphics card.

Screens: `/` title, `/world/[slot]` play, `/atlante` the Atlas (the geopolitical game
described above, with its own title screen).
