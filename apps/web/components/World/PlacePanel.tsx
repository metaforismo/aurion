'use client';

// What a touched place is and what can be done with it: land asks for a
// vocation, a district shows how it fares, a ruin waits for diggers.

import {
  DIG,
  DISTRICT_KINDS,
  ashOn,
  biomeAt,
  connect,
  dig,
  dismantle,
  enlarge,
  enlargeCost,
  enlargeIssue,
  found,
  isLand,
  isOpen,
  ownerOf,
  planFoundation,
  planLink,
  player,
  siteRisk,
  siteValue,
  type District,
  type DistrictKind,
  type LinkKind,
  type Planet,
  type World,
} from '@aurion/engine/genesis';
import { ArrowUpRight, Clock, Coins, Package, Route, Ship, Train, Trash2 } from '../icons';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';

import { cn } from '../../lib/cn';
import { NATION_COLORS } from '../../lib/world/settle';
import { useWorld } from '../../lib/world/store';
import { thumbnails } from '../../lib/world/thumbs';
import { useSfx } from '../Audio';
import { Act, Bar, CloseAct, Fact, KIND_ICON, Lamps, YIELDS, useNumbers } from './kit';
import css from '../ui/astrolabe.module.css';

export function useThumbs(): Record<string, string> {
  const [set, setSet] = useState<Record<string, string>>({});
  useEffect(() => {
    let on = true;
    // After the planet has had its first moments on screen.
    const timer = setTimeout(() => void thumbnails().then((x) => on && setSet(x)), 250);
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, []);
  return set;
}

function Picture({
  kind,
  src,
  className,
}: {
  kind: DistrictKind;
  src?: string;
  className?: string;
}) {
  const Icon = KIND_ICON[kind];
  return (
    <span
      aria-hidden
      className={cn(css.thumb, 'grid shrink-0 place-items-center overflow-hidden', className)}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- drawn on the spot, nothing to optimise
        <img src={src} alt="" className="h-full w-full object-contain" />
      ) : (
        <Icon className="h-7 w-7 text-[color:var(--brass)]" strokeWidth={1.4} />
      )}
    </span>
  );
}

function Price({
  coins,
  materials,
  weeks,
  short,
}: {
  coins: number;
  materials: number;
  weeks?: number;
  short?: { coins?: boolean; materials?: boolean };
}) {
  const t = useTranslations('world');
  const { whole } = useNumbers();
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[14px] tabular-nums text-[color:var(--paper-dim)]">
      <span
        className="inline-flex items-center gap-1"
        style={short?.coins ? { color: 'var(--bad)' } : undefined}
      >
        <Coins aria-label={t('hud.coins')} className="h-3 w-3" />
        {whole(coins)}
      </span>
      <span
        className="inline-flex items-center gap-1"
        style={short?.materials ? { color: 'var(--bad)' } : undefined}
      >
        <Package aria-label={t('hud.materials')} className="h-3 w-3" />
        {whole(materials)}
      </span>
      {weeks !== undefined ? (
        <span className="inline-flex items-center gap-1">
          <Clock aria-hidden className="h-3 w-3" />
          {t('land.arrive', { n: weeks })}
        </span>
      ) : null}
    </span>
  );
}

export function PlacePanel({
  world,
  planet,
  cell,
}: {
  world: World;
  planet: Planet;
  cell: number;
}) {
  const t = useTranslations('world');
  const select = useWorld((s) => s.select);
  const error = useWorld((s) => s.error);
  const thumbs = useThumbs();
  const district = world.districts.find((d) => d.cell === cell);
  const ruin = world.ruins.find((r) => r.cell === cell && r.stage !== 'hidden');
  const owner = district ? district.nation : ownerOf(world, planet, cell);
  const land = isLand(planet, cell);
  const healed = (world.healed[cell] ?? 0) > 0.6;
  const biome =
    ashOn(world, planet, cell) > 0.3 ? 'ash' : healed ? 'healed' : biomeAt(planet, cell);
  const title = district?.name ?? (ruin ? t('ruin.name') : t(`biome.${biome}`));
  const sub = district
    ? `${t(`kind.${district.kind}`)} · ${district.cell === world.nations[district.nation]?.capital ? t('district.capital') : t('district.level', { n: district.level })}`
    : owner < 0
      ? t('land.wild')
      : owner === 0
        ? t('land.ours')
        : t('land.foreign', { name: t(`nation.${world.nations[owner]!.key}`) });

  return (
    <aside
      key={cell}
      aria-label={title}
      data-testid="place-panel"
      className={cn(
        css.plate,
        css.slide,
        'pointer-events-auto flex max-h-[52dvh] w-full flex-col sm:max-h-[calc(100dvh-210px)] sm:w-[372px]',
      )}
    >
      <header className="flex items-start gap-3 px-4 pb-3 pt-3.5">
        {district ? (
          <Picture kind={district.kind} src={thumbs[district.kind]} className="h-14 w-[74px]" />
        ) : null}
        <div className="min-w-0 flex-1">
          <h2
            className={cn(css.display, 'truncate text-[23px] leading-tight')}
            data-testid="place-title"
          >
            {title}
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-[15px] text-[color:var(--paper-dim)]">
            {owner >= 0 ? (
              <span
                aria-hidden
                className="h-2 w-2 rotate-45"
                style={{ background: NATION_COLORS[owner] }}
              />
            ) : null}
            {sub}
          </p>
        </div>
        <CloseAct label={t('hud.close')} onClick={() => select(null)} />
      </header>
      <div className={css.rule} />
      <div className={cn(css.scroll, 'min-h-0 flex-1 overflow-y-auto px-4 py-3')}>
        {ruin ? (
          <Ruin world={world} stage={ruin.stage} weeks={ruin.weeks} cell={cell} />
        ) : district ? (
          <Fares world={world} planet={planet} d={district} thumbs={thumbs} />
        ) : land ? (
          <Prospect world={world} planet={planet} cell={cell} owner={owner} thumbs={thumbs} />
        ) : (
          <p className="text-[16px] leading-relaxed text-[color:var(--paper-dim)]">
            {t('land.sea')}
          </p>
        )}
      </div>
      <div aria-live="assertive">
        {error ? (
          <p
            key={error.at}
            role="alert"
            className={cn(
              css.rise,
              'border-t border-[rgba(255,141,120,.4)] bg-[rgba(255,141,120,.12)] px-4 py-2 text-[15px] text-[#ffc7bb]',
            )}
          >
            {t(`error.${error.id}`)}
          </p>
        ) : null}
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// Empty land
// ---------------------------------------------------------------------------

function Prospect({
  world,
  planet,
  cell,
  owner,
  thumbs,
}: {
  world: World;
  planet: Planet;
  cell: number;
  owner: number;
  thumbs: Record<string, string>;
}) {
  const t = useTranslations('world');
  const draft = useWorld((s) => s.draft);
  const set = useWorld((s) => s.set);
  const act = useWorld((s) => s.act);
  const sfx = useSfx();
  const [all, setAll] = useState(false);
  const n = player(world);
  // Routes only change when something is built, not every week.
  const shape = `${world.districts.length}:${world.districts.filter(isOpen).length}:${n.tech.length}`;
  const plans = useMemo(
    () =>
      DISTRICT_KINDS.map((kind) => ({
        kind,
        value: siteValue(world, planet, cell, kind),
        plan: planFoundation(world, planet, n, cell, kind),
      })).sort(
        (a, b) =>
          Number(typeof a.plan === 'string') - Number(typeof b.plan === 'string') ||
          b.value - a.value,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cell, planet, shape],
  );
  const possible = plans.filter((p) => typeof p.plan !== 'string');
  const water = planet.flow[cell]! > 0 ? 1 : planet.coast[cell] ? 0.8 : planet.rain[cell]! * 0.75;
  const facts = (
    <dl className="grid grid-cols-3 gap-x-4 gap-y-2.5">
      {(
        [
          ['fertile', planet.fertile[cell]! * (1 - ashOn(world, planet, cell))],
          ['water', water],
          ['ore', planet.ore[cell]!],
          ['wind', planet.wind[cell]!],
          ['sun', planet.sun[cell]!],
          ['risk', siteRisk(planet, cell)],
        ] as const
      ).map(([id, v]) => (
        <div key={id}>
          <dt className="mb-1 text-[14px] text-[color:var(--paper-dim)]">{t(`land.${id}`)}</dt>
          <dd>
            <Bar
              value={v}
              label={t(`land.${id}`)}
              tone={id === 'risk' ? (v > 0.5 ? 'bad' : v > 0.25 ? 'warn' : 'good') : 'brass'}
            />
          </dd>
        </div>
      ))}
    </dl>
  );
  if (possible.length === 0) {
    const why =
      plans.map((p) => p.plan as string).find((x) => x !== 'tech' && x !== 'coast') ?? 'far';
    return (
      <>
        {facts}
        <p className="mt-4 text-[16px] text-[color:var(--warn)]" data-testid="land-issue">
          {t(`error.${why}`)}
        </p>
        {owner > 0 ? (
          <Act className="mt-3 w-full" onClick={() => set({ page: 'powers' })}>
            {t('page.powers')}
          </Act>
        ) : null}
      </>
    );
  }
  const shown = all ? possible : possible.slice(0, 5);
  return (
    <>
      {facts}
      <h3 className={cn(css.caps, 'mb-2 mt-4')}>{t('land.choose')}</h3>
      <ul className="space-y-1.5">
        {shown.map(({ kind, value, plan }) => {
          if (typeof plan === 'string') return null;
          const on = draft === kind;
          const lack = {
            coins: n.coins < plan.coins,
            materials: n.stocks.materials < plan.materials,
          };
          return (
            <li key={kind} className={cn(css.card, on && css.cardOn)}>
              <button
                type="button"
                aria-expanded={on}
                data-testid={`vocation-${kind}`}
                onClick={() => {
                  sfx('sfx.click');
                  set({ draft: on ? null : kind });
                }}
                className="flex w-full items-center gap-3 p-1.5 pr-3 text-left"
              >
                <Picture kind={kind} src={thumbs[kind]} className="h-[58px] w-[84px]" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-[17px] font-bold">{t(`kind.${kind}`)}</span>
                    <Lamps value={value} label={t('land.site')} />
                  </span>
                  <span className="mt-1 block">
                    <Price {...plan} short={lack} />
                  </span>
                </span>
              </button>
              {on ? (
                <div className="px-3 pb-3">
                  <p className="text-[15px] leading-relaxed text-[color:var(--paper-dim)]">
                    {t(`kindWhat.${kind}`)}
                  </p>
                  <Act
                    tone="primary"
                    className="mt-2.5 w-full"
                    disabled={lack.coins || lack.materials}
                    data-testid="found-confirm"
                    onClick={() => {
                      if (act((w, p) => found(w, p, cell, kind))) {
                        sfx('sfx.deploy');
                        set({ draft: null });
                      } else sfx('sfx.error');
                    }}
                  >
                    {plan.by === 'sea' ? (
                      <Ship aria-hidden className="h-4 w-4" />
                    ) : (
                      <Route aria-hidden className="h-4 w-4" />
                    )}
                    {lack.coins
                      ? t('error.coins')
                      : lack.materials
                        ? t('error.materials')
                        : t('land.confirm')}
                  </Act>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {possible.length > 5 ? (
        <button
          type="button"
          className="mt-2 w-full py-2 text-[15px] text-[color:var(--paper-dim)] hover:text-[color:var(--paper)]"
          aria-expanded={all}
          onClick={() => setAll((v) => !v)}
        >
          {all ? t('hud.back') : `${t('land.other')} (${possible.length - 5})`}
        </button>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// A district
// ---------------------------------------------------------------------------

const WAY_ICON = { road: Route, rail: Train, sea: Ship } as const;

function Fares({
  world,
  planet,
  d,
}: {
  world: World;
  planet: Planet;
  d: District;
  thumbs: Record<string, string>;
}) {
  const t = useTranslations('world');
  const { short, percent } = useNumbers();
  const act = useWorld((s) => s.act);
  const set = useWorld((s) => s.set);
  const linking = useWorld((s) => s.linking);
  const linkTo = useWorld((s) => s.linkTo);
  const select = useWorld((s) => s.select);
  const sfx = useSfx();
  const [sure, setSure] = useState(false);
  const mine = d.nation === 0;
  const n = player(world);
  const unit = YIELDS[d.kind];

  if (!isOpen(d)) {
    return (
      <div className="space-y-3">
        <p className="text-[16px] text-[color:var(--paper-dim)]">{t(`kindWhat.${d.kind}`)}</p>
        <div className="flex items-baseline justify-between text-[16px]">
          <span>{d.travel > 0 ? t('district.travelling') : t('district.building')}</span>
          <span className="font-mono text-[14px]">
            {d.travel > 0 ? t('district.weeksLeft', { n: Math.ceil(d.travel) }) : percent(d.built)}
          </span>
        </div>
        <Bar value={d.built} tone="brass" label={t('district.building')} />
      </div>
    );
  }
  const issue = enlargeIssue(world, d);
  const cost = d.level < 3 ? enlargeCost(world, d) : null;
  const target = linkTo !== null ? world.districts.find((x) => x.cell === linkTo) : null;
  const plan = linking && linkTo !== null ? planLink(world, planet, d.cell, linkTo, linking) : null;
  return (
    <div>
      {d.restless > 8 ? (
        <p className="mb-3 text-[16px] text-[color:var(--bad)]">{t('district.restless')}</p>
      ) : null}
      <Fact name={t('district.residents')}>{t('hud.thousand', { n: Math.round(d.pop) })}</Fact>
      {unit && unit !== 'homes' ? (
        <Fact name={t('district.output')}>
          {short(d.output)} {t(`district.units.${unit}`)}
        </Fact>
      ) : null}
      <dl className="mt-2 grid grid-cols-2 gap-x-5 gap-y-2.5">
        {(
          [
            ['morale', d.morale],
            ['growth', d.growth],
            ['power', d.power],
            ['water', d.water],
            ['supply', d.supply],
            ['staff', d.staff],
            ['condition', d.condition],
          ] as const
        )
          .filter(([id]) => !(id === 'staff' && d.kind === 'city'))
          .map(([id, v]) => (
            <div key={id}>
              <dt className="mb-1 flex justify-between text-[14px] text-[color:var(--paper-dim)]">
                <span>{t(`district.${id}`)}</span>
                <span className="font-mono">{percent(v)}</span>
              </dt>
              <dd>
                <Bar value={v} label={t(`district.${id}`)} />
              </dd>
            </div>
          ))}
      </dl>
      {mine ? (
        <div className="mt-4 space-y-2">
          {d.upgrade > 0 ? (
            <p className="text-[16px] text-[color:var(--lamp)]">
              {t('district.upgrading')} · {t('district.weeksLeft', { n: Math.ceil(d.upgrade) })}
            </p>
          ) : cost ? (
            <div className={cn(css.card, 'p-3')}>
              <div className="space-y-1">
                <span className="block text-[16px] font-bold">
                  {t('district.enlarge', { n: d.level + 1 })}
                </span>
                <Price
                  {...cost}
                  short={{
                    coins: n.coins < cost.coins,
                    materials: n.stocks.materials < cost.materials,
                  }}
                />
              </div>
              <Act
                className="mt-2.5 w-full"
                tone={issue ? undefined : 'primary'}
                disabled={issue !== null}
                data-testid="enlarge"
                onClick={() => sfx(act((w) => enlarge(w, d.cell)) ? 'sfx.confirm' : 'sfx.error')}
              >
                <ArrowUpRight aria-hidden className="h-4 w-4" />
                {issue ? t(`error.${issue}`) : t('district.enlarge', { n: d.level + 1 })}
              </Act>
            </div>
          ) : null}
          <div className={cn(css.card, 'p-3')}>
            <span className="text-[16px] font-bold">{t('district.connect')}</span>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {(['road', 'rail', 'sea'] as const).map((k: LinkKind) => {
                const Icon = WAY_ICON[k];
                const locked =
                  (k === 'rail' && !n.tech.includes('rails')) ||
                  (k === 'sea' && !planet.coast[d.cell]);
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={linking === k}
                    disabled={locked}
                    title={locked ? t(k === 'sea' ? 'error.coast' : 'error.tech') : undefined}
                    onClick={() => set({ linking: linking === k ? null : k, linkTo: null })}
                    className={cn(
                      css.card,
                      linking === k && css.cardOn,
                      'flex flex-col items-center gap-1 px-1 py-2 text-[14px] disabled:opacity-40',
                    )}
                  >
                    <Icon aria-hidden className="h-4 w-4" />
                    {t(`district.${k}`)}
                  </button>
                );
              })}
            </div>
            {linking ? (
              <div className="mt-2.5 text-[15px]">
                {!target ? (
                  <p className="text-[color:var(--lamp)]">{t('district.connectHow')}</p>
                ) : typeof plan === 'string' ? (
                  <p className="text-[color:var(--warn)]">
                    {target.name}: {t(`error.${plan}`)}
                  </p>
                ) : plan ? (
                  <>
                    <p className="mb-1">
                      {d.name} → {target.name}
                    </p>
                    <Price {...plan} />
                    <Act
                      tone="primary"
                      className="mt-2 w-full"
                      onClick={() => {
                        if (act((w, p) => connect(w, p, d.cell, target.cell, linking))) {
                          sfx('sfx.confirm');
                          set({ linking: null, linkTo: null });
                        } else sfx('sfx.error');
                      }}
                    >
                      {t('district.lay')}
                    </Act>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
          {d.cell !== n.capital ? (
            sure ? (
              <div className="flex items-center gap-2">
                <span className="flex-1 text-[15px]">
                  {t('district.dismantleSure', { name: d.name })}
                </span>
                <Act className="!min-h-9 !px-3" onClick={() => setSure(false)}>
                  {t('district.cancel')}
                </Act>
                <Act
                  tone="danger"
                  className="!min-h-9 !px-3"
                  onClick={() => {
                    if (act((w) => dismantle(w, d.cell))) {
                      sfx('sfx.panel-close');
                      select(null);
                    }
                  }}
                >
                  {t('district.sure')}
                </Act>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSure(true)}
                className="flex items-center gap-1.5 py-1.5 text-[15px] text-[color:var(--paper-dim)] hover:text-[color:var(--bad)]"
              >
                <Trash2 aria-hidden className="h-3.5 w-3.5" />
                {t('district.dismantle')}
              </button>
            )
          ) : null}
        </div>
      ) : (
        <Act className="mt-4 w-full" onClick={() => set({ page: 'powers' })}>
          {t(`nation.${world.nations[d.nation]!.key}`)}
        </Act>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// A station of the old Ring
// ---------------------------------------------------------------------------

function Ruin({
  world,
  stage,
  weeks,
  cell,
}: {
  world: World;
  stage: string;
  weeks: number;
  cell: number;
}) {
  const t = useTranslations('world');
  const act = useWorld((s) => s.act);
  const sfx = useSfx();
  const n = player(world);
  const lack = { coins: n.coins < DIG.coins, materials: n.stocks.materials < DIG.materials };
  if (stage === 'open')
    return (
      <p className="text-[16px] leading-relaxed text-[color:var(--paper-dim)]">{t('ruin.open')}</p>
    );
  if (stage === 'digging') {
    return (
      <div className="space-y-3">
        <p className="flex justify-between text-[16px]">
          <span>{t('ruin.digging')}</span>
          <span className="font-mono text-[14px]">{t('district.weeksLeft', { n: weeks })}</span>
        </p>
        <Bar value={1 - weeks / DIG.weeks} tone="brass" label={t('ruin.digging')} />
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <p className={cn(css.display, 'text-[19px] leading-relaxed')}>{t('ruin.found')}</p>
      <Price coins={DIG.coins} materials={DIG.materials} weeks={DIG.weeks} short={lack} />
      <Act
        tone="primary"
        className="w-full"
        disabled={lack.coins || lack.materials}
        onClick={() => sfx(act((w, p) => dig(w, p, cell)) ? 'sfx.deploy' : 'sfx.error')}
      >
        {t('ruin.dig')}
      </Act>
    </div>
  );
}
