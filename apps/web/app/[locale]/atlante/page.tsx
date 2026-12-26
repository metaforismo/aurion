// Atlas: the geopolitical game on the real Earth, with its own title
// screen. All of it is client-side: saves live in IndexedDB and the
// backdrop is a WebGL planet.

'use client';

import { TitleScreen } from '../../../components/Menu/home/TitleScreen';
import { MenuFrame, MenuTopBar } from '../../../components/Menu/MenuFrame';

export default function AtlasPage() {
  return (
    <MenuFrame
      variant="hero"
      planet={{ body: 'earth', lon: 12, lat: 28, distance: 3.1, offsetX: 0.21 }}
    >
      <MenuTopBar />
      <TitleScreen />
    </MenuFrame>
  );
}
