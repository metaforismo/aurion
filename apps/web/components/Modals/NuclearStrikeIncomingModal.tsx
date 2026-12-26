// "Nuclear strike inbound" notification — passive, irreversible bad news.
//
// Pops up automatically when the engine surfaces an inbound nuclear strike
// against the player (the store's `pendingNuclearStrikeIncoming` field is
// populated). The modal is *informational*: nothing the player can do at this
// point will change the outcome — the strike has already landed in the engine
// state. The single "Sigh" button dismisses the notification so the loop can
// resume. The framing is intentionally grave (no humour, no understatement).
//
// Mounted by `ModalRoot` and gated by store state. Non-dismissable via ESC /
// backdrop — the player must explicitly acknowledge the strike.

'use client';

import { useTranslations } from 'next-intl';
import { Skull } from '../icons';
import type { Country } from '@aurion/engine';

import { cn } from '../../lib/cn';
import {
  useGameStore,
  type GameStoreState,
  type PendingNuclearStrikeIncoming,
} from '../../lib/store';
import { ScenarioId } from '../../lib/scenarios';
import { tone } from '../../lib/theme';
import { useScenarioMessages } from '../Panels/shared/useScenarioMessages';

import { Modal } from './Modal';

export type NuclearStrikeIncomingModalProps = {
  /** The active strike notification — caller passes the store value through. */
  notification: PendingNuclearStrikeIncoming;
};

export function NuclearStrikeIncomingModal({ notification }: NuclearStrikeIncomingModalProps) {
  const t = useTranslations('modals.nuclearStrikeIncoming');
  const state = useGameStore((s: GameStoreState) => s.state);
  const scenario = useGameStore((s: GameStoreState) => s.scenario);
  const dismiss = useGameStore((s: GameStoreState) => s.dismissNuclearStrikeIncoming);

  const scenarioId = (scenario?.id ?? null) as ScenarioId | null;
  const { t: tScenario } = useScenarioMessages(scenarioId);

  // Resolve the attacker's display name. We tolerate missing scenario / state
  // (e.g. between save loads) by falling back to the raw country id so the
  // modal still mounts cleanly in tests. `useScenarioMessages.t` already
  // returns the raw key on miss, so the only extra fallback we need is when
  // the country itself isn't in state.
  const attacker: Country | undefined = state?.countries[notification.attacker];
  const attackerName = attacker ? tScenario(attacker.nameKey) : notification.attacker;

  const bodyKey = `body.${notification.kind}` as const;

  return (
    <>
      {/* Full-screen impact flash + shake. The flash overlay paints a danger
          wash that spikes and decays; the shake wrapper judders the viewport
          contents for half a second. Both keyframes collapse to no-ops under
          prefers-reduced-motion via the global override in globals.css. The
          fragment renders the flash OUTSIDE the modal so it covers the whole
          play surface, not just the dialog backdrop. */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-50 bg-danger"
        style={{ animation: 'nuke-flash 900ms ease-out both' }}
      />
      <div style={{ animation: 'nuke-shake 500ms linear both' }}>
        <Modal
          // Player MUST acknowledge — the strike is irreversible and the framing
          // demands a deliberate beat before the loop resumes.
          dismissable={false}
          size="md"
          className="border-danger"
          title={
            <span className="flex items-center gap-2">
              <Skull aria-hidden className={cn('h-4 w-4', tone('danger'))} />
              <span className={cn(tone('danger'))}>{t('title')}</span>
            </span>
          }
          footer={
            <button
              type="button"
              onClick={dismiss}
              className="rounded-lg border border-danger bg-transparent px-4 py-2.5 text-sm font-semibold text-danger transition hover:border-danger focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {t('dismiss')}
            </button>
          }
        >
          <div className="space-y-4">
            <p className={cn('font-semibold leading-relaxed', tone('danger'))}>
              {t(bodyKey, { attacker: attackerName })}
            </p>
            <ul className="ml-4 list-disc space-y-1 text-xs leading-relaxed text-fg-muted">
              <li>{t(`effects.${notification.kind}.population`)}</li>
              <li>{t(`effects.${notification.kind}.economy`)}</li>
              <li>{t(`effects.${notification.kind}.aftermath`)}</li>
            </ul>
            <p className="text-[13px] italic leading-relaxed text-fg-faint">{t('helper')}</p>
          </div>
        </Modal>
      </div>
    </>
  );
}

export default NuclearStrikeIncomingModal;
