'use client';

// Game screen. The world fills the viewport; the HUD (top), the system dock
// and drawer (left) and the briefing (right) float over it as glass.

import { use, useEffect } from 'react';
import type { SaveId } from '@aurion/engine';

import { AchievementToast } from '../../../../components/Achievements';
import { AudioProvider } from '../../../../components/Audio';
import { Briefing } from '../../../../components/Briefing/Briefing';
import MapStage from '../../../../components/Globe/MapStage';
import Hud from '../../../../components/Hud';
import ModalRoot from '../../../../components/Modals';
import { ActionToastStack, VictoryToast } from '../../../../components/Notifications';
import { Dock, PanelDrawer } from '../../../../components/Panels';
import { LoadingScreen } from '../../../../components/Play/LoadingScreen';
import { MilestoneOverlay } from '../../../../components/Play/MilestoneOverlay';
import { PlayAudio } from '../../../../components/Play/PlayAudio';
import TutorialOverlay from '../../../../components/Tutorial';
import { cn } from '../../../../lib/cn';
import { useGameStore } from '../../../../lib/store';
import { useTicker } from '../../../../lib/ticker';

export default function PlayPage({
  params,
}: {
  params: Promise<{ saveId: string; locale: string }>;
}) {
  const { saveId } = use(params);

  const state = useGameStore((s) => s.state);
  const storeSaveId = useGameStore((s) => s.saveId);
  const isLoading = useGameStore((s) => s.isLoading);
  const loadGame = useGameStore((s) => s.loadGame);
  const panelOpen = useGameStore((s) => s.panelOpen);

  // Hydrate the store from IndexedDB when the player lands here directly
  // (refresh, deep link).
  useEffect(() => {
    if (storeSaveId === saveId && state) return;
    void loadGame(saveId as SaveId).catch(() => {
      // Errors surface via store.lastErrors and the in-app toasts.
    });
  }, [saveId, storeSaveId, state, loadGame]);

  // Drives the tick loop for the whole session.
  useTicker();

  if (isLoading || !state) {
    return <LoadingScreen />;
  }

  return (
    <AudioProvider>
      {/* Music and sound cues that follow the game state. No DOM. */}
      <PlayAudio />
      <main className="relative h-[100dvh] overflow-hidden bg-[#040710] text-fg">
        <MapStage />
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col gap-1.5 p-2">
          <Hud />
          <div className="relative flex min-h-0 flex-1 flex-col justify-end gap-2 lg:flex-row lg:items-start lg:justify-between lg:px-1 lg:pt-1">
            <PanelDrawer />
            {/* Desktop: a rail on the right. Phone: a pill above the dock that
                opens as a sheet over the lower half of the planet. */}
            <div
              className={cn(
                'ml-auto max-h-[60%] min-h-0 items-end lg:flex lg:max-h-full lg:items-start',
                panelOpen ? 'hidden' : 'flex',
              )}
            >
              <Briefing />
            </div>
          </div>
          <Dock />
        </div>
        <MilestoneOverlay />
        <ModalRoot />
        {/* Self-managed toasts: achievements, Odyssey milestones, action
            confirmations. Each reads its own slice of the store. */}
        <AchievementToast />
        <VictoryToast />
        <ActionToastStack />
        {/* First-run tour; renders nothing once seen or skipped. */}
        <TutorialOverlay />
      </main>
    </AudioProvider>
  );
}
