// Settings. Everything persists to IndexedDB through lib/persistence (or
// the AudioProvider for the mix), so it survives across saves and sessions.

'use client';

import { MenuFrame, MenuTopBar } from '../../../components/Menu/MenuFrame';
import { SettingsScreen } from '../../../components/Menu/settings/SettingsScreen';

export default function SettingsPage() {
  return (
    <MenuFrame view="capital-night">
      <MenuTopBar />
      <SettingsScreen />
    </MenuFrame>
  );
}
