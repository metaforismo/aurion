import { describe, expect, it } from 'vitest';

import { armsOf } from '../lib/crest';

describe('coats of arms', () => {
  it('gives a nation the same arms every time', () => {
    expect(armsOf('velmara', '#5aa9c7')).toEqual(armsOf('velmara', '#5aa9c7'));
  });

  it('tells most nations apart by shape alone', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `nation-${i}`);
    const shapes = new Set(
      ids.map((id) => {
        const { division, charge } = armsOf(id, '#884422');
        return `${division}/${charge}`;
      }),
    );
    expect(shapes.size).toBeGreaterThan(22);
  });

  it('puts dark ink on pale fields', () => {
    expect(armsOf('x', '#f4e27a').metal).toBe('#1a2342');
    expect(armsOf('x', '#401010').metal).toBe('#ffe9b0');
  });
});
