// The picture behind a menu page: a wide view taken in the game itself, that
// drifts as slowly as a held breath. A photograph costs nothing to show, so
// menus look the same on every machine; the living 3D starts with the game.

import css from './vista.module.css';

export type VistaName = 'atlas' | 'capital' | 'capital-night' | 'moon' | 'mars';

export function Vista({ name }: { name: VistaName }) {
  const file = `/art/vistas/${name}`;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- two sizes, already compressed
    <img
      src={`${file}.webp`}
      srcSet={`${file}-960.webp 960w, ${file}.webp 1920w`}
      sizes="max(100vw, 178vh)"
      alt=""
      fetchPriority="high"
      draggable={false}
      className={css.vista}
    />
  );
}
