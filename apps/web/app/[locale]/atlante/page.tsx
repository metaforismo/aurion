// Atlas: the geopolitical game with its own title screen. All of it
// is client-side: saves live in IndexedDB.

'use client';

import { TitleScreen } from '../../../components/Menu/home/TitleScreen';
import { MenuFrame, MenuTopBar } from '../../../components/Menu/MenuFrame';

export default function AtlasPage() {
  return (
    <MenuFrame variant="hero" view="atlas">
      <MenuTopBar />
      <TitleScreen />
    </MenuFrame>
  );
}
