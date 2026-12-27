'use client';

// Research panel. Leads with the one thing the labs are doing (or the one
// thing they should do next), then lets the player walk the tree one branch
// at a time. The engine researches a single technology at a time and keeps
// no queue, so the panel says so and always names a sensible next pick.

import { ArrowRight, FlaskConical, Sparkles, Trophy, X } from '../icons';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { policyModifiers, type TechBranch, type TechId } from '@aurion/engine';

import { BRANCH_ART, scene, techEmblem } from '../../lib/art';
import { cn } from '../../lib/cn';
import type { ScenarioId } from '../../lib/scenarios';
import { selectPlayerCountry, useGameStore } from '../../lib/store';
import { Button, Card, Chip, EmptyState, Meter, SectionTitle, Segmented } from '../ui';
import css from '../ui/deck.module.css';
import { Emblem } from '../ui/Emblem';

import { useEngineAction } from './economy/useEngineAction';
import { SpaceBrief } from './research/SpaceBrief';
import { TechRow } from './research/TechRow';
import {
  BRANCHES,
  buildTree,
  recommendNext,
  spaceGates,
  weeksFor,
  type TechNode,
} from './research/model';
import { useScenarioMessages } from './shared/useScenarioMessages';

export function ResearchPanel({
  onErrors,
  board = false,
}: {
  onErrors?: (errors: string[]) => void;
  /** The whole stage: every branch side by side instead of one at a time. */
  board?: boolean;
}) {
  const t = useTranslations('panelResearch');
  const fmt = useFormatter();
  const state = useGameStore((s) => s.state);
  const scenario = useGameStore((s) => s.scenario);
  const player = useGameStore(selectPlayerCountry);
  const setSelectedPanel = useGameStore((s) => s.setSelectedPanel);
  const setPanelOpen = useGameStore((s) => s.setPanelOpen);
  const { t: tScenario } = useScenarioMessages((scenario?.id as ScenarioId | undefined) ?? null);
  const run = useEngineAction('panelResearch', onErrors);

  const techTree = useMemo(() => scenario?.techTree ?? [], [scenario]);
  const completed = player?.science.completedTechs;
  const activeId = player?.science.activeResearch ?? null;
  const nodes = useMemo(
    () => buildTree(techTree, completed ?? [], activeId),
    [techTree, completed, activeId],
  );
  const recommended = useMemo(() => recommendNext(nodes), [nodes]);

  const [pickedBranch, setPickedBranch] = useState<TechBranch | null>(null);
  // `undefined` = follow the default (the tech in progress or the suggestion).
  const [pickedTech, setPickedTech] = useState<TechId | null | undefined>(undefined);
  const [starting, setStarting] = useState<TechId | null>(null);
  const [announcement, setAnnouncement] = useState('');

  if (!state || !player || !scenario) return null;

  const active = activeId ? (nodes.get(activeId) ?? null) : null;
  const focus = active ?? recommended;
  const branch = pickedBranch ?? focus?.tech.branch ?? 'civil';
  const openTech = pickedTech === undefined ? (focus?.tech.id ?? null) : pickedTech;

  // Research grants and the like add points on top of the base output.
  const output =
    player.science.researchOutput * (1 + (state.policies ? policyModifiers(state).researchMul : 0));
  const accumulated = state.techTreeProgress[player.id]?.accumulatedPoints ?? 0;
  const activeWeeks = active ? weeksFor(active.tech.cost - accumulated, output) : null;
  const doneCount = player.science.completedTechs.length;

  const nameOf = (id: TechId) => {
    const tech = nodes.get(id)?.tech;
    return tech ? tScenario(tech.nameKey) : id;
  };
  const countryName = (id: string) => {
    const country = state.countries[id];
    return country ? tScenario(country.nameKey) : id;
  };

  const jumpTo = (id: TechId) => {
    const node = nodes.get(id);
    if (!node) return;
    setPickedBranch(node.tech.branch);
    setPickedTech(id);
    // The row may be in a branch that is not rendered yet: wait for it.
    requestAnimationFrame(() =>
      document.getElementById(`tech-${id}`)?.scrollIntoView({ block: 'nearest' }),
    );
  };

  const start = async (node: TechNode) => {
    setStarting(node.tech.id);
    const ok = await run({ type: 'startResearch', techId: node.tech.id }, 'sfx.research-start');
    setStarting(null);
    if (ok) {
      setAnnouncement(t('started', { name: tScenario(node.tech.nameKey) }));
      setPickedTech(undefined);
      setPickedBranch(node.tech.branch);
    }
  };

  const inBranch = [...nodes.values()].filter((n) => n.tech.branch === branch);
  const branchDone = inBranch.filter((n) => n.status === 'done').length;
  const tiers = [...new Set(inBranch.map((n) => n.tier))].sort((a, b) => a - b);

  const spaceNodes = [...nodes.values()].filter((n) => n.tech.branch === 'space');
  const spaceDone = spaceNodes.filter((n) => n.status === 'done').length;
  const milestoneTechs = state.spaceMilestones
    ? techTree.filter(
        (tech) => tech.prestigeFirst !== undefined || tech.prestigeFollow !== undefined,
      )
    : [];
  const isMilestone = (id: TechId) => milestoneTechs.some((tech) => tech.id === id);

  const reasonFor = (node: TechNode): string => {
    const weeks = weeksFor(node.tech.cost, output);
    const opens = node.unlocks.filter((id) => nodes.get(id)?.status !== 'done').length;
    if (weeks === null) return t('recommended.reasonNoOutput', { opens });
    return t('recommended.reason', { weeks, opens });
  };

  const row = (node: TechNode) => (
    <TechRow
      key={node.tech.id}
      emblem={techEmblem(node.tech.id, node.tech.branch)}
      node={node}
      name={tScenario(node.tech.nameKey)}
      description={tScenario(node.tech.descriptionKey)}
      open={openTech === node.tech.id}
      onToggle={() => setPickedTech(openTech === node.tech.id ? null : node.tech.id)}
      recommended={recommended?.tech.id === node.tech.id}
      output={output}
      accumulated={node.status === 'researching' ? accumulated : 0}
      busyWith={
        active && active.tech.id !== node.tech.id
          ? { name: tScenario(active.tech.nameKey), weeksLeft: activeWeeks }
          : null
      }
      nameOf={nameOf}
      isDone={(id) => nodes.get(id)?.status === 'done'}
      onJump={jumpTo}
      onStart={() => void start(node)}
      starting={starting === node.tech.id}
      milestone={
        isMilestone(node.tech.id)
          ? {
              entry: state.spaceMilestones?.[node.tech.id],
              playerId: player.id,
              countryName,
            }
          : null
      }
    />
  );
  const spaceBrief =
    spaceNodes.length > 0 ? (
      <SpaceBrief
        done={spaceDone}
        total={spaceNodes.length}
        gates={state.cosmos ? spaceGates(spaceNodes.length, spaceDone) : []}
        milestoneTechs={milestoneTechs}
        milestones={state.spaceMilestones}
        playerId={player.id}
        nameOf={nameOf}
        countryName={countryName}
        onJump={jumpTo}
        onOpenCosmos={() => setSelectedPanel('cosmos')}
      />
    ) : null;

  if (board) {
    const focusNode = active ?? recommended;
    return (
      <div className="flex min-h-0 flex-1 flex-col" data-testid="research-panel">
        <p role="status" aria-live="polite" className="sr-only">
          {announcement}
        </p>
        {/* ---- What the labs are doing, over a view of the campus -------- */}
        <header className={cn(css.banner, 'flex shrink-0 items-center gap-6 px-6 py-4')}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={scene('campus')} alt="" />
          <span
            aria-hidden
            className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(8,12,26,0.92),rgba(8,12,26,0.62)_55%,rgba(8,12,26,0.35))]"
          />
          <div className="flex items-center gap-3">
            <Emblem name="flask" className="h-[84px] w-[84px]" />
            <div>
              <h2 className="font-display text-[40px] font-normal leading-none text-fg [font-size-adjust:none]">
                {t('board.title')}
              </h2>
              <p className="numeric-tabular mt-2 text-[16px] font-bold text-info">
                <span data-testid="research-output">
                  {t('stats.outputValue', {
                    n: fmt.number(output, { maximumFractionDigits: 1 }),
                  })}
                </span>
                <span className="font-medium text-fg-muted">
                  {' · '}
                  {t('board.count', { done: doneCount, total: techTree.length })}
                </span>
              </p>
            </div>
          </div>

          {focusNode ? (
            <section
              aria-label={t(active ? 'hero.active' : 'hero.idle')}
              data-testid={active ? 'research-active' : 'research-idle'}
              className="ml-auto flex w-[min(40rem,56%)] items-center gap-4 rounded-lg border border-accent/45 bg-[rgba(9,14,30,0.8)] p-3 pr-5"
            >
              <span className={cn(css.stage, 'h-[88px] w-[96px] shrink-0 rounded-md')}>
                <Emblem
                  name={techEmblem(focusNode.tech.id, focusNode.tech.branch)}
                  className="h-20 w-20"
                />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-bold text-accent">
                  {active
                    ? `${t('hero.active')} · ${t(`branch.${active.tech.branch}`)}`
                    : `${t('hero.idle')} · ${t('recommended.label')}`}
                </p>
                <p className="line-clamp-2 font-display text-[21px] leading-[1.1] text-fg [font-size-adjust:none]">
                  {tScenario(focusNode.tech.nameKey)}
                </p>
                {active ? (
                  <Meter
                    className="mt-1"
                    thick
                    tone="info"
                    value={active.tech.cost > 0 ? accumulated / active.tech.cost : 0}
                    label={
                      activeWeeks === null
                        ? t('hero.neverUnit')
                        : `${activeWeeks} ${t('hero.weeksUnit', { weeks: activeWeeks })}`
                    }
                    valueLabel={t('points', {
                      done: Math.floor(accumulated),
                      total: active.tech.cost,
                    })}
                  />
                ) : (
                  <p className="text-[14px] leading-snug text-fg-muted">{reasonFor(focusNode)}</p>
                )}
              </div>
              {active ? null : (
                <Button
                  variant="primary"
                  icon={FlaskConical}
                  loading={starting === focusNode.tech.id}
                  onClick={() => void start(focusNode)}
                  data-testid="research-start-recommended"
                >
                  {t('startNamed', { points: focusNode.tech.cost })}
                </Button>
              )}
            </section>
          ) : (
            <p
              data-testid="research-complete"
              className="ml-auto flex items-center gap-3 text-[17px] text-success"
            >
              <Trophy aria-hidden className="h-6 w-6" />
              {t('hero.allDone')}
            </p>
          )}
          <button
            type="button"
            onClick={() => setPanelOpen(false)}
            aria-label={t('board.close')}
            title={t('board.close')}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[rgba(8,12,24,0.75)] text-fg transition-colors hover:bg-accent hover:text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
          >
            <X aria-hidden className="h-5 w-5" />
          </button>
        </header>

        {/* ---- The four branches ----------------------------------------- */}
        <div className="grid min-h-0 flex-1 grid-cols-4 gap-2.5 px-3 pb-3 pt-1 xl:gap-3">
          {BRANCHES.map((b) => {
            const list = [...nodes.values()]
              .filter((n) => n.tech.branch === b)
              .sort((x, y) => x.tier - y.tier);
            const done = list.filter((n) => n.status === 'done').length;
            return (
              <section key={b} aria-label={t(`branch.${b}`)} className={css.column}>
                <header
                  className={cn(css.banner, 'flex h-[96px] shrink-0 items-end gap-2 px-3 pb-2.5')}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={scene(BRANCH_ART[b].scene)} alt="" />
                  <Emblem name={BRANCH_ART[b].emblem} className="h-12 w-12 shrink-0" />
                  <div className="min-w-0 flex-1 [text-shadow:0_2px_6px_rgba(0,0,0,0.9)]">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="truncate font-display text-[21px] font-normal leading-none text-fg [font-size-adjust:none]">
                        {t(`branch.${b}`)}
                      </h3>
                      <span className="numeric-tabular text-[15px] font-bold text-accent-strong">
                        {done}/{list.length}
                      </span>
                    </div>
                    <span className="mt-2 block h-[4px] overflow-hidden rounded-full bg-white/20">
                      <span
                        className="block h-full bg-accent shadow-[0_0_8px_var(--color-accent)]"
                        style={{ width: `${(done / Math.max(1, list.length)) * 100}%` }}
                      />
                    </span>
                  </div>
                </header>
                <div className="thin-scroll flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
                  {b === 'space' ? spaceBrief : null}
                  {list.length === 0 ? (
                    <EmptyState icon={FlaskConical}>{t('tree.empty')}</EmptyState>
                  ) : (
                    <ul className="flex flex-col gap-1.5">{list.map(row)}</ul>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-4" data-testid="research-panel">
      {/* ---- What the labs are doing ------------------------------------- */}
      {active ? (
        <section
          aria-label={t('hero.active')}
          data-testid="research-active"
          className="rounded-xl border border-info/30 bg-gradient-to-br from-info/[0.10] via-transparent to-transparent p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-semibold text-fg-muted">{t('hero.active')}</h3>
            <Chip tone="info">{t(`branch.${active.tech.branch}`)}</Chip>
          </div>
          <p className="mt-2 text-lg font-semibold leading-tight text-fg">
            {tScenario(active.tech.nameKey)}
          </p>
          <div className="mt-2 flex items-end gap-2">
            <span className="numeric-tabular font-mono text-4xl font-semibold leading-none text-fg">
              {activeWeeks ?? '∞'}
            </span>
            <span className="pb-0.5 text-[13px] text-fg-muted">
              {activeWeeks === null
                ? t('hero.neverUnit')
                : t('hero.weeksUnit', { weeks: activeWeeks })}
            </span>
          </div>
          <Meter
            className="mt-3"
            thick
            tone="info"
            value={active.tech.cost > 0 ? accumulated / active.tech.cost : 0}
            label={t('detail.progress')}
            valueLabel={t('points', { done: Math.floor(accumulated), total: active.tech.cost })}
          />
          {recommended ? (
            <button
              type="button"
              onClick={() => jumpTo(recommended.tech.id)}
              className="mt-3 flex w-full items-center gap-1.5 rounded-lg border border-accent/20 px-2.5 py-1.5 text-left text-[13px] text-fg-muted transition-colors hover:border-accent/60 hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            >
              <ArrowRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-fg-faint" />
              <span className="min-w-0 flex-1 truncate">
                {t('hero.thenTry', { name: tScenario(recommended.tech.nameKey) })}
              </span>
            </button>
          ) : null}
        </section>
      ) : recommended ? (
        <section
          aria-label={t('hero.idle')}
          data-testid="research-idle"
          className="rounded-xl border border-accent/30 bg-gradient-to-br from-accent/[0.10] via-transparent to-transparent p-4"
        >
          <h3 className="text-[14px] font-semibold text-fg-muted">{t('hero.idle')}</h3>
          <p className="mt-1 text-[13px] leading-snug text-fg-muted">{t('hero.idleHint')}</p>
          <div className="mt-3 flex items-start gap-2">
            <Sparkles aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <div className="min-w-0">
              <p className="text-[14px] font-medium text-fg-muted">
                {t('recommended.label')} · {t(`branch.${recommended.tech.branch}`)}
              </p>
              <p className="text-lg font-semibold leading-tight text-fg">
                {tScenario(recommended.tech.nameKey)}
              </p>
              <p className="mt-0.5 text-[13px] leading-snug text-fg-muted">
                {reasonFor(recommended)}
              </p>
            </div>
          </div>
          <Button
            className="mt-3"
            variant="primary"
            block
            icon={FlaskConical}
            loading={starting === recommended.tech.id}
            onClick={() => void start(recommended)}
            data-testid="research-start-recommended"
          >
            {t('startNamed', { points: recommended.tech.cost })}
          </Button>
        </section>
      ) : (
        <Card tone="success" className="flex items-start gap-2.5" data-testid="research-complete">
          <Trophy aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-success" />
          <div>
            <p className="text-sm font-medium text-fg">{t('hero.allDone')}</p>
            <p className="text-xs leading-relaxed text-fg-muted">{t('hero.allDoneHint')}</p>
          </div>
        </Card>
      )}

      <dl className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-lg bg-white/[0.05] px-2 py-1.5">
          <dt className="text-[14px] text-fg-muted">{t('stats.output')}</dt>
          <dd className="numeric-tabular font-mono text-sm text-fg" data-testid="research-output">
            {t('stats.outputValue', { n: fmt.number(output, { maximumFractionDigits: 1 }) })}
          </dd>
        </div>
        <div className="rounded-lg bg-white/[0.05] px-2 py-1.5">
          <dt className="text-[14px] text-fg-muted">{t('stats.done')}</dt>
          <dd className="numeric-tabular font-mono text-sm text-fg">
            {doneCount}/{techTree.length}
          </dd>
        </div>
      </dl>
      <p className="-mt-2 text-[13px] leading-snug text-fg-faint">
        {output > 0 ? t('rules') : t('rulesNoOutput')}
      </p>
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {/* ---- The tree, one branch at a time ------------------------------ */}
      <section aria-label={t('tree.title')} className="flex flex-col gap-3">
        <SectionTitle aside={t('tree.count', { done: branchDone, total: inBranch.length })}>
          {t('tree.title')}
        </SectionTitle>
        <Segmented<TechBranch>
          label={t('tree.branchLabel')}
          size="sm"
          className="flex w-full"
          value={branch}
          onChange={(value) => {
            setPickedBranch(value);
            setPickedTech(null);
          }}
          options={BRANCHES.map((b) => ({ value: b, label: t(`branch.${b}`) }))}
        />
        <p className="-mt-1 text-[13px] leading-snug text-fg-faint">{t(`branchHint.${branch}`)}</p>

        {branch === 'space' ? spaceBrief : null}

        {inBranch.length === 0 ? (
          <EmptyState icon={FlaskConical}>{t('tree.empty')}</EmptyState>
        ) : (
          tiers.map((tier) => (
            <div key={tier} className="flex flex-col gap-1.5">
              <p className="flex items-center gap-2 text-[14px] font-medium text-fg-muted">
                {t('tree.tier', { n: tier })}
                <span aria-hidden className="h-px flex-1 bg-white/10" />
              </p>
              <ul className="flex flex-col gap-1.5">
                {inBranch.filter((n) => n.tier === tier).map(row)}
              </ul>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

export default ResearchPanel;
