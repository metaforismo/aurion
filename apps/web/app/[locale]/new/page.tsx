// New game: mode → world → nation → (victory, Campaign only) → difficulty →
// launch. The flow itself lives in components/Menu/wizard.

'use client';

import { MenuFrame, MenuTopBar } from '../../../components/Menu/MenuFrame';
import { Wizard } from '../../../components/Menu/wizard/Wizard';

export default function NewGamePage() {
  return (
    <MenuFrame view="capital">
      <MenuTopBar backHref="/atlante" />
      <Wizard />
    </MenuFrame>
  );
}
