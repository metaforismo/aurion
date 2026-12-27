// The front door: a living planet and the ways into it. All client-side,
// because worlds live in IndexedDB and the planet is drawn on the spot.

'use client';

import { WorldTitle } from '../../components/World/WorldTitle';

export default function HomePage() {
  return <WorldTitle />;
}
