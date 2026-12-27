'use client';

// Step 1 — "what do I want to do?". Five modes, each with the same six
// answers: what you do, how you win, how you lose, how long it takes, who
// it's for, and what it changes in the steps that follow.

import type { GameMode } from '@aurion/engine';
import {
  Clock,
  Compass,
  Info,
  ListChecks,
  Skull,
  Trophy,
  UserRound,
  type Glyph,
} from '../../icons';
import { useTranslations } from 'next-intl';

import { Card, Chip } from '../../ui';
import { Emblem } from '../../ui/Emblem';
import { MODE_EMBLEM } from '../../../lib/art';
import { cn } from '../../../lib/cn';
import { getScenarioMeta, listScenarios } from '../../../lib/scenarios';
import { MODES, RECOMMENDED_MODE, type ModeMeta } from '../modes';
import { worldFacts, worldHasEras } from './insight';
import { OptionCard, RadioCards } from './OptionCard';
import { DEFAULT_ERA_WORLD, type StepProps } from './plan';

const FIELDS: readonly {
  id: 'do' | 'win' | 'lose' | 'length' | 'forWho' | 'changes';
  icon: Glyph;
  tone: string;
}[] = [
  { id: 'do', icon: Compass, tone: 'text-fg-muted' },
  { id: 'win', icon: Trophy, tone: 'text-success' },
  { id: 'lose', icon: Skull, tone: 'text-danger' },
  { id: 'length', icon: Clock, tone: 'text-fg-muted' },
  { id: 'forWho', icon: UserRound, tone: 'text-fg-muted' },
  { id: 'changes', icon: ListChecks, tone: 'text-info' },
];

export function ModeStep({
  plan,
  resolved,
  worlds,
  onPick,
}: StepProps & { onPick: (mode: GameMode) => void }) {
  const t = useTranslations('setup');
  const tModes = useTranslations('modes');
  const tAll = useTranslations();

  // Mode-specific caveat that depends on the world: Chronicles only runs
  // where eras exist, Throne's second defeat only where blocs do.
  const noteFor = (mode: ModeMeta): string | null => {
    if (mode.needsEras) {
      const eraWorlds = listScenarios()
        .filter((m) => worldHasEras(m.id, worlds[m.id]))
        .map((m) => tAll(m.nameKey));
      const fallback = getScenarioMeta(DEFAULT_ERA_WORLD);
      return tModes('chronicles.note', {
        worlds: eraWorlds.join(', '),
        world: fallback ? tAll(fallback.nameKey) : DEFAULT_ERA_WORLD,
      });
    }
    if (mode.id === 'dethrone' && resolved.scenario) {
      return worldFacts(resolved.scenario).isolationDefeat
        ? tModes('throne.noteIsolation')
        : tModes('throne.noteNoIsolation');
    }
    return null;
  };

  const selected = resolved.mode;

  return (
    <div
      className="grid items-start gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"
      data-testid="game-mode-picker"
    >
      <RadioCards label={t('steps.mode.label')} className="flex flex-col gap-2">
        {MODES.map((mode) => {
          const checked = mode.id === plan.mode;
          return (
            <OptionCard
              key={mode.id}
              testId={`game-mode-option-${mode.id}`}
              checked={checked}
              onSelect={() => onPick(mode.id)}
              emblem={MODE_EMBLEM[mode.id]}
              title={tModes(`${mode.key}.name`)}
              description={tModes(`${mode.key}.pitch`)}
              badges={
                <>
                  {mode.id === RECOMMENDED_MODE ? (
                    <Chip tone="accent">{t('recommendedF')}</Chip>
                  ) : null}
                  <Chip icon={Clock}>{tModes(`${mode.key}.lengthShort`)}</Chip>
                  {mode.needsEras ? <Chip tone="info">{tModes('chronicles.badge')}</Chip> : null}
                </>
              }
            >
              {/* Narrow screens read the brief inside the chosen card. */}
              {checked ? (
                <span className="block w-full xl:hidden">
                  <ModeBrief mode={mode} note={noteFor(mode)} />
                </span>
              ) : null}
            </OptionCard>
          );
        })}
      </RadioCards>

      <Card
        className="hidden bg-[linear-gradient(180deg,rgba(24,33,60,0.86),rgba(10,15,30,0.9))] p-5 xl:block"
        aria-live="polite"
      >
        <div className="mb-4 flex items-center gap-3">
          <Emblem name={MODE_EMBLEM[selected.id]} className="-my-1 h-20 w-20 shrink-0" />
          <div>
            <h3 className="font-display font-normal [font-size-adjust:none] text-[27px] leading-tight text-fg">
              {tModes(`${selected.key}.name`)}
            </h3>
            <p className="text-xs text-fg-faint">{tModes(`${selected.key}.pitch`)}</p>
          </div>
        </div>
        <ModeBrief mode={selected} note={noteFor(selected)} />
      </Card>
    </div>
  );
}

/** The six answers for one mode. Uses spans so it can sit inside a button. */
export function ModeBrief({ mode, note }: { mode: ModeMeta; note?: string | null }) {
  const t = useTranslations('setup');
  const tModes = useTranslations('modes');
  return (
    <span className="flex flex-col gap-3">
      {FIELDS.map(({ id, icon: Icon, tone }) => (
        <span key={id} className="flex gap-3">
          <Icon aria-hidden className={cn('mt-0.5 h-4 w-4 shrink-0', tone)} />
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold text-fg-muted">
              {t(`modeField.${id}`)}
            </span>
            <span className="block text-pretty text-[13px] leading-relaxed text-fg">
              {tModes(`${mode.key}.${id}`)}
            </span>
          </span>
        </span>
      ))}
      {note ? (
        <span className="flex gap-3 rounded-lg border border-info/30 bg-info/[0.07] p-2.5">
          <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-info" />
          <span className="text-pretty text-xs leading-relaxed text-fg-muted">{note}</span>
        </span>
      ) : null}
    </span>
  );
}
