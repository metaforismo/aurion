// The dock at the foot of the play screen — one key per game system, with the
// builder's medallion in the middle — and the drawer that opens beside the
// planet with the chosen system's panel. Research gets the whole stage.
//
//   - A dot on a key says that the panel wants something: danger, warning or
//     info, always with a sentence for screen readers.
//   - 1..8 open the panels in the order of the keys, B the builder's tray;
//     ignored while the player types.

'use client';

import { useTranslations } from 'next-intl';
import { X } from '../icons';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { PANEL_ART, scene } from '../../lib/art';
import { cn } from '../../lib/cn';
import {
  PANEL_IDS,
  selectPlayerCountry,
  useGameStore,
  type GameStoreState,
  type PanelId,
} from '../../lib/store';

import { BuildTray } from '../Build/BuildTray';
import { useWideStage } from '../Globe/useStageInsets';
import css from '../ui/deck.module.css';
import { Emblem } from '../ui/Emblem';

import { CosmosPanel } from './CosmosPanel';
import { DiplomacyPanel } from './DiplomacyPanel';
import { EconomyPanel } from './EconomyPanel';
import { MilitaryPanel } from './MilitaryPanel';
import { PoliticsPanel } from './PoliticsPanel';
import { ResearchPanel } from './ResearchPanel';
import { SpiesPanel } from './SpiesPanel';
import { UNPanel } from './UNPanel';

const PANEL_COMPONENTS: Record<
  PanelId,
  React.ComponentType<{ onErrors?: (errors: string[]) => void }>
> = {
  economy: EconomyPanel,
  research: ResearchPanel,
  military: MilitaryPanel,
  spies: SpiesPanel,
  diplomacy: DiplomacyPanel,
  politics: PoliticsPanel,
  un: UNPanel,
  cosmos: CosmosPanel,
};

// Badge tone → CSS variable. Kept here so all colour decisions for the rail
// live in one table; if we ever introduce a fourth tone we update once.
type BadgeTone = 'danger' | 'warning' | 'info';
const BADGE_COLOR: Record<BadgeTone, string> = {
  danger: 'var(--color-danger)',
  warning: 'var(--color-warning)',
  info: 'var(--color-info)',
};

type PanelBadge = {
  tone: BadgeTone;
  /** Pre-translated SR label. Falsy = no badge. */
  ariaLabel: string;
};

type ErrorProps = {
  /** Where a panel's validation errors (sentences) go; inline when absent. */
  onErrors?: (errors: string[]) => void;
};

export function Dock({ onErrors }: ErrorProps) {
  const t = useTranslations('panels');
  const tShort = useTranslations('panelsShort');
  const tRail = useTranslations('panelRail');
  const tBuild = useTranslations('build');
  const panelOpen = useGameStore((s) => s.panelOpen);
  const setPanelOpen = useGameStore((s) => s.setPanelOpen);
  const buildOpen = useGameStore((s) => s.buildOpen);
  const setBuildOpen = useGameStore((s) => s.setBuildOpen);
  const selectedPanel = useGameStore((s) => s.selectedPanel);
  const setSelectedPanel = useGameStore((s) => s.setSelectedPanel);

  // Whole objects rather than derived booleans: selectors must return stable
  // references, and the derivation below is cheap.
  const state = useGameStore((s) => s.state);
  const player = useGameStore(selectPlayerCountry);
  const scenario = useGameStore((s) => s.scenario);
  const badges = useMemo<Partial<Record<PanelId, PanelBadge>>>(
    () => computeBadges({ state, player, scenario, tRail }),
    [state, player, scenario, tRail],
  );
  const [errors, report] = useErrors(onErrors);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // A modifier makes it the browser's (cmd+1 switches tabs).
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        setBuildOpen(!useGameStore.getState().buildOpen);
        return;
      }
      // `e.key` rather than `e.code`: number row and numpad both count.
      const id = PANEL_IDS[Number(e.key) - 1];
      if (!id) return;
      e.preventDefault();
      setSelectedPanel(id);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [setBuildOpen, setSelectedPanel]);

  const half = PANEL_IDS.length / 2;
  return (
    <div className={cn(css.below, 'relative z-20 flex shrink-0 flex-col gap-2')}>
      {buildOpen ? <BuildTray onErrors={report} /> : null}
      {errors.length > 0 ? <ErrorList errors={errors} className="mx-auto" /> : null}
      <nav
        aria-label={tRail('label')}
        className="pointer-events-auto relative mx-auto flex max-w-full items-end gap-1 lg:gap-0"
      >
        <button
          type="button"
          data-testid="build-open"
          aria-expanded={buildOpen}
          aria-keyshortcuts="b"
          title={`${tBuild('title')} · ${tRail('shortcutHint', { key: 'B' })}`}
          onClick={() => setBuildOpen(!buildOpen)}
          className={cn(
            css.medallion,
            'z-10 shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:absolute lg:bottom-1 lg:left-1/2 lg:-ml-[41px]',
          )}
        >
          <Emblem name="crane" className="h-11 w-11 lg:h-[62px] lg:w-[62px]" />
          <span className="sr-only">{tBuild('title')}</span>
        </button>
        <div
          role="tablist"
          aria-orientation="horizontal"
          aria-label={tRail('tablistLabel')}
          className="flex min-w-0 overflow-x-auto pt-2 [scrollbar-width:none] lg:overflow-visible"
        >
          {PANEL_IDS.map((id, index) => {
            const active = id === selectedPanel && panelOpen;
            const shortcut = index + 1;
            const badge = badges[id];
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`panel-${id}`}
                aria-keyshortcuts={`${shortcut}`}
                id={`tab-${id}`}
                data-on={active}
                onClick={() => {
                  if (active) setPanelOpen(false);
                  else setSelectedPanel(id);
                }}
                title={
                  badge
                    ? `${t(id)} · ${badge.ariaLabel}`
                    : `${t(id)} · ${tRail('shortcutHint', { key: shortcut })}`
                }
                className={cn(
                  css.key,
                  'rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
                  index === half && 'lg:ml-[104px]',
                )}
              >
                <span className="relative">
                  <Emblem name={PANEL_ART[id].emblem} className="h-9 w-9 lg:h-12 lg:w-12" />
                  {badge ? (
                    <span
                      aria-hidden
                      className="absolute -right-1 top-0 h-3 w-3 rounded-full border-2 border-[#0b1122] motion-safe:animate-pulse"
                      style={{
                        backgroundColor: BADGE_COLOR[badge.tone],
                        boxShadow: `0 0 10px ${BADGE_COLOR[badge.tone]}`,
                      }}
                    />
                  ) : null}
                </span>
                <span aria-hidden className="max-w-full truncate px-0.5">
                  {tShort(id)}
                </span>
                <span className="sr-only">{t(id)}</span>
                {/* The dot is decorative; the reason is read after the name. */}
                {badge ? <span className="sr-only"> — {badge.ariaLabel}</span> : null}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export function PanelDrawer({ onErrors }: ErrorProps) {
  const t = useTranslations('panels');
  const tIntro = useTranslations('panelIntro');
  const tGlobe = useTranslations('globe');
  const panelOpen = useGameStore((s) => s.panelOpen);
  const setPanelOpen = useGameStore((s) => s.setPanelOpen);
  const id = useGameStore((s) => s.selectedPanel);
  const wide = useWideStage();
  const [errors, report] = useErrors(onErrors);

  // On a phone the drawer would cover the planet, so it starts closed there.
  useEffect(() => {
    if (window.matchMedia('(max-width: 1023px)').matches) setPanelOpen(false);
  }, [setPanelOpen]);

  if (!panelOpen) return null;
  const board = wide && id === 'research';
  const ActivePanel = PANEL_COMPONENTS[id];

  return (
    <aside
      className={cn(
        'glass-panel pointer-events-auto flex max-h-full min-h-0 w-full flex-col overflow-hidden rounded-2xl',
        board ? 'absolute inset-x-3 inset-y-0 z-10 !w-auto' : 'lg:w-[25.5rem]',
      )}
      aria-label={t(id)}
      // The board covers the stage: there is nothing to centre beside it.
      data-stage-inset={board ? undefined : 'left'}
      style={{ animation: 'drawer-in 220ms cubic-bezier(0.2, 0.8, 0.2, 1) both' }}
    >
      {board ? null : (
        <header
          className={cn(
            css.banner,
            'flex h-[104px] shrink-0 items-end gap-3 px-4 pb-3 lg:h-[132px]',
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={id} src={scene(PANEL_ART[id].scene)} alt="" />
          <Emblem
            name={PANEL_ART[id].emblem}
            className="h-14 w-14 shrink-0 lg:h-[68px] lg:w-[68px]"
          />
          <div className="min-w-0 flex-1 [text-shadow:0_2px_8px_rgba(0,0,0,0.9)]">
            <h2 className="font-display text-[29px] font-normal leading-none text-fg [font-size-adjust:none]">
              {t(id)}
            </h2>
            {/* One line that answers "what is this for?". */}
            <p className="mt-1.5 text-[14px] leading-[1.2] text-[#e4dccb]">{tIntro(id)}</p>
          </div>
          <button
            type="button"
            onClick={() => setPanelOpen(false)}
            aria-label={tGlobe('dock.close')}
            title={tGlobe('dock.close')}
            className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-[rgba(8,12,24,0.7)] text-fg transition-colors hover:bg-accent hover:text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </header>
      )}

      <div
        role="tabpanel"
        id={`panel-${id}`}
        aria-labelledby={`tab-${id}`}
        className={cn('min-h-0 flex-1', board ? 'flex flex-col' : 'thin-scroll overflow-y-auto')}
      >
        {errors.length > 0 ? <ErrorList errors={errors} className="m-3" /> : null}
        {/* Keyed wrapper restarts the fade each time the tab changes. */}
        <div
          key={id}
          className={board ? 'flex min-h-0 flex-1 flex-col' : undefined}
          style={{ animation: 'tab-fade 160ms cubic-bezier(0, 0, 0.2, 1) both' }}
        >
          {board ? <ResearchPanel board onErrors={report} /> : <ActivePanel onErrors={report} />}
        </div>
      </div>
    </aside>
  );
}

/** Errors go to the caller when it wants them, else into a list that fades. */
function useErrors(
  onErrors: ErrorProps['onErrors'],
): [errors: string[], report: (errors: string[]) => void] {
  const [errors, setErrors] = useState<string[]>([]);
  const report = useCallback(
    (list: string[]) => {
      if (onErrors) return onErrors(list);
      setErrors(list);
      window.setTimeout(() => setErrors([]), 3500);
    },
    [onErrors],
  );
  return [errors, report];
}

function ErrorList({ errors, className }: { errors: string[]; className?: string }) {
  return (
    <ul
      role="alert"
      className={cn(
        'flex flex-col gap-1 rounded-md border-l-2 border-danger bg-[rgba(52,16,14,0.92)] px-3 py-2 text-[14px] text-[#ffc9be]',
        className,
      )}
    >
      {errors.map((err, i) => (
        <li key={`${err}-${i}`}>{err}</li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Badge derivation. Pure function over the slices we subscribe to above so
// the computation stays predictable and easy to test (no hooks inside).
// ---------------------------------------------------------------------------

function computeBadges(args: {
  state: GameStoreState['state'];
  player: ReturnType<typeof selectPlayerCountry>;
  scenario: GameStoreState['scenario'];
  tRail: ReturnType<typeof useTranslations<'panelRail'>>;
}): Partial<Record<PanelId, PanelBadge>> {
  const { state, player, scenario, tRail } = args;
  const out: Partial<Record<PanelId, PanelBadge>> = {};
  if (!state || !player) return out;

  // — ONU: red dot when the player has at least one resolution awaiting their
  // vote. Voting status + the player's vote slot empty (engine writes the
  // player's id into `votes` once they cast).
  const resolutions = state.unResolutions ?? [];
  const unvoted = resolutions.filter(
    (r) => r.status === 'voting' && r.votes[player.id] === undefined,
  );
  if (unvoted.length > 0) {
    out.un = {
      tone: 'danger',
      ariaLabel: tRail('badge.unvotedResolution'),
    };
  }

  // — Ricerca: amber dot when the player has NO active research AND the tech
  // tree has at least one tech that is available (prereqs met and not yet
  // completed). We compute "available" defensively against an empty tree.
  const activeResearch = player.science.activeResearch;
  const completedSet = new Set(player.science.completedTechs);
  const techs = scenario?.techTree ?? [];
  const hasAvailable = techs.some(
    (tech) => !completedSet.has(tech.id) && tech.prereqs.every((p) => completedSet.has(p)),
  );
  if (activeResearch === null && hasAvailable) {
    out.research = {
      tone: 'warning',
      ariaLabel: tRail('badge.researchIdle'),
    };
  }

  // — Militare: amber dot when at least one war is active AND the player has
  // zero deployed units. We derive `wars` from relations rather than reading a
  // dedicated `state.wars` array (which the engine doesn't expose).
  const me = player.id;
  let atWarCount = 0;
  for (const c of Object.values(state.countries)) {
    if (c.id === me) continue;
    const a = me < c.id ? me : c.id;
    const b = me < c.id ? c.id : me;
    const rel = state.relations[`${a}::${b}`];
    if (rel?.atWar) atWarCount += 1;
  }
  const deployedCount = player.military.deployedUnits.length;
  if (atWarCount > 0 && deployedCount === 0) {
    out.military = {
      tone: 'warning',
      ariaLabel: tRail('badge.warNoDeployment'),
    };
  }

  // — Politica interna: amber dot when popularity < 30 (player risks losing
  // power soon — the engine flips the loss streak once popularity stays below
  // 10 for 12 weeks; 30 gives us a comfortable early-warning band).
  if (player.politics.popularity < 30) {
    out.politics = {
      tone: 'warning',
      ariaLabel: tRail('badge.lowPopularity'),
    };
  }

  // OPEN: Diplomazia "unhandled diplomatic request" badge — the engine does
  // not expose a per-event "kind === diplomacy / unhandled" flag we can
  // filter on without false positives. Skipped intentionally.

  // OPEN: Intelligence "new intel that hasn't been seen" badge — the engine's
  // `intelligence.knownIntel` does not carry a per-target `seen` boolean.
  // Skipped intentionally.

  return out;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Mirrors the helper in Hud.tsx — returns true when the keyboard event was
 * dispatched on an editable surface (form widgets / contenteditable). We
 * suppress the panel shortcuts in that case so typing digits in a numeric
 * input doesn't flip the active panel under the user.
 */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}
