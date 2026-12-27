'use client';

// The rooms of government. Each opens over the planet, holds time still and
// closes back onto it.

import {
  STOCKS,
  market,
  marketPrice,
  setTax,
  storeLimit,
  type StockId,
  type World,
} from '@aurion/engine/genesis';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';

import { cn } from '../../lib/cn';
import { PAGES, useWorld, type PageId } from '../../lib/world/store';
import { useSfx } from '../Audio';
import { Council } from './Council';
import { PAGE_ICON, useTelling } from './Hud';
import { Act, Bar, CloseAct, Fact, RES_ICON, useModal, useNumbers } from './kit';
import { Powers } from './Powers';
import { Science } from './Science';
import { Sky } from './Sky';
import { Trend } from './Trend';
import css from '../ui/astrolabe.module.css';

export function PageOverlay({ world, page }: { world: World; page: PageId }) {
  const t = useTranslations('world');
  const set = useWorld((s) => s.set);
  const sfx = useSfx();
  const ref = useRef<HTMLDivElement | null>(null);
  const close = () => {
    sfx('sfx.panel-close');
    set({ page: null });
  };
  useModal(ref, close);
  const Mark = PAGE_ICON[page];
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={t(`page.${page}`)}
      tabIndex={-1}
      data-testid={`room-${page}`}
      className={cn(
        css.veil,
        css.fade,
        css.scroll,
        'pointer-events-auto absolute inset-0 z-30 overflow-y-auto outline-none',
      )}
    >
      <div className="mx-auto flex min-h-full w-full max-w-[1240px] flex-col px-4 pb-10 pt-4 sm:px-8 sm:pt-7">
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-4 sm:gap-5">
            <span
              aria-hidden
              className={cn(css.seal, css.sealOn, 'h-14 w-14 sm:h-[76px] sm:w-[76px]')}
            >
              <Mark className="h-7 w-7 sm:h-10 sm:w-10" strokeWidth={1.2} />
            </span>
            <h1 className={cn(css.display, 'text-[36px] leading-none sm:text-[54px]')}>
              {t(`page.${page}`)}
            </h1>
          </div>
          <div className="flex items-center gap-1">
            <nav
              aria-label={t('hud.pages')}
              className={cn(css.plate, 'mr-2 hidden items-center md:flex')}
            >
              {PAGES.map((id) => {
                const Icon = PAGE_ICON[id];
                return (
                  <button
                    key={id}
                    type="button"
                    className={cn(
                      css.icon,
                      '!h-[50px] !w-[52px] first:rounded-l-[9px] last:rounded-r-[9px]',
                    )}
                    aria-current={id === page ? 'page' : undefined}
                    aria-label={t(`page.${id}`)}
                    title={t(`page.${id}`)}
                    onClick={() => {
                      sfx('sfx.tab');
                      set({ page: id });
                    }}
                  >
                    <Icon aria-hidden className="h-6 w-6" />
                  </button>
                );
              })}
            </nav>
            <CloseAct label={t('hud.close')} onClick={close} />
          </div>
        </header>
        <p className="mt-4 max-w-2xl text-[18px] leading-relaxed text-[color:var(--paper-dim)]">
          {page === 'log' ? null : t(`${page}.lead`)}
        </p>
        <div className={cn(css.rule, 'my-5')} />
        <div key={page} className={cn(css.rise, 'flex-1')}>
          {page === 'science' ? (
            <Science world={world} />
          ) : page === 'council' ? (
            <Council world={world} />
          ) : page === 'powers' ? (
            <Powers world={world} />
          ) : page === 'treasury' ? (
            <Treasury world={world} />
          ) : page === 'sky' ? (
            <Sky world={world} />
          ) : (
            <Chronicle world={world} />
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Treasury
// ---------------------------------------------------------------------------

const LOT = 40;

function Treasury({ world }: { world: World }) {
  const t = useTranslations('world');
  const { whole, delta, short } = useNumbers();
  const act = useWorld((s) => s.act);
  const error = useWorld((s) => s.error);
  const sfx = useSfx();
  const n = world.nations[0]!;
  const f = n.flow;
  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <section className={cn(css.plate, 'h-fit p-5')}>
        <p className={css.caps}>{t('hud.coins')}</p>
        <p className={cn(css.display, 'mt-1 text-[44px] leading-none')}>{whole(n.coins)}</p>
        <div className={cn(css.rule, 'my-4')} />
        <Fact name={t('treasury.taxes')}>{delta(f.taxes)}</Fact>
        <Fact name={t('treasury.trade')}>{delta(f.trade)}</Fact>
        <Fact name={t('treasury.upkeep')}>{delta(-Math.abs(f.upkeep))}</Fact>
        <div className={cn(css.rule, 'my-1.5')} />
        <Fact name={<strong className="text-[color:var(--paper)]">{t('treasury.net')}</strong>}>
          <span style={{ color: f.coins < 0 ? 'var(--bad)' : 'var(--good)' }}>
            {delta(f.coins)}
          </span>
        </Fact>
        <label className="mt-5 block text-[16px] font-bold" htmlFor="tax">
          {t('treasury.rate')}
        </label>
        <input
          id="tax"
          type="range"
          min={2}
          max={10}
          step={0.5}
          value={n.tax * 100}
          onChange={(e) => act((w) => setTax(w, Number(e.target.value) / 100))}
          className="mt-2 w-full accent-[#e6bd72]"
          aria-describedby="tax-hint"
        />
        <div className="flex justify-between text-[14px] text-[color:var(--paper-dim)]">
          <span>{t('treasury.rateLow')}</span>
          <span>{t('treasury.rateHigh')}</span>
        </div>
        <p id="tax-hint" className="mt-2 text-[15px] leading-relaxed text-[color:var(--paper-dim)]">
          {t('treasury.rateHint')}
        </p>
      </section>
      <div className="min-w-0 space-y-6">
        <section>
          <h2 className={cn(css.display, 'mb-3 text-2xl')}>{t('treasury.market')}</h2>
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {STOCKS.map((id: StockId) => {
              const Icon = RES_ICON[id];
              const lot = id === 'food' ? LOT * 5 : LOT;
              const buy = Math.abs(marketPrice(world, id, lot));
              const sell = Math.abs(marketPrice(world, id, -lot));
              const limit = storeLimit(world, n, id);
              return (
                <li key={id} className={cn(css.card, 'p-3.5')}>
                  <div className="flex items-center gap-2">
                    <Icon aria-hidden className="h-4 w-4 text-[color:var(--brass)]" />
                    <span className="flex-1 font-bold">{t(`hud.${id}`)}</span>
                    <span className="font-mono text-[14px] text-[color:var(--paper-dim)]">
                      {short(n.stocks[id])}/{short(limit)}
                    </span>
                  </div>
                  <div className="my-2.5">
                    <Bar value={n.stocks[id] / limit} tone="brass" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Act
                      className="!flex-col !gap-0 !py-1.5"
                      disabled={n.coins < buy}
                      onClick={() => sfx(act((w) => market(w, id, lot)) ? 'sfx.coin' : 'sfx.error')}
                    >
                      <span>{t('treasury.buy', { n: lot })}</span>
                      <span className="font-mono text-[14px] font-normal text-[color:var(--paper-dim)]">
                        −{whole(buy)} {t('hud.coins').toLowerCase()}
                      </span>
                    </Act>
                    <Act
                      className="!flex-col !gap-0 !py-1.5"
                      disabled={n.stocks[id] < lot}
                      onClick={() =>
                        sfx(act((w) => market(w, id, -lot)) ? 'sfx.coin' : 'sfx.error')
                      }
                    >
                      <span>{t('treasury.sell', { n: lot })}</span>
                      <span className="font-mono text-[14px] font-normal text-[color:var(--paper-dim)]">
                        +{whole(sell)} {t('hud.coins').toLowerCase()}
                      </span>
                    </Act>
                  </div>
                </li>
              );
            })}
          </ul>
          {error ? (
            <p role="alert" className="mt-2 text-[16px] text-[color:var(--bad)]">
              {t(`error.${error.id}`)}
            </p>
          ) : null}
        </section>
        <section>
          <h2 className={cn(css.display, 'mb-3 text-2xl')}>{t('treasury.trend')}</h2>
          {world.history.length < 3 ? (
            <p className="text-[16px] text-[color:var(--paper-dim)]">{t('treasury.trendWait')}</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Trend
                title={t('treasury.trendPop')}
                points={world.history.map((h) => ({ tick: h.tick, value: h.pop }))}
              />
              <Trend
                title={t('treasury.trendLight')}
                points={world.history.map((h) => ({ tick: h.tick, value: h.light * 100 }))}
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Chronicle: everything that happened, and the seven voices
// ---------------------------------------------------------------------------

function Chronicle({ world }: { world: World }) {
  const t = useTranslations('world');
  const tell = useTelling();
  const fly = useWorld((s) => s.fly);
  const set = useWorld((s) => s.set);
  const open = world.ruins.filter((r) => r.stage === 'open').length;
  const entries = [...world.log].reverse().slice(0, 80);
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_400px]">
      <section>
        {entries.length === 0 ? (
          <p className="text-[color:var(--paper-dim)]">{t('hud.logEmpty')}</p>
        ) : (
          <ol className="border-l border-[color:var(--brass-dim)]">
            {entries.map((e, i) => (
              <li key={`${e.tick}-${i}`} className="relative py-1.5 pl-5">
                <span
                  aria-hidden
                  className="absolute -left-[4px] top-[15px] h-[7px] w-[7px] rotate-45 bg-[color:var(--brass)]"
                />
                <span className="mr-3 font-mono text-[14px] text-[color:var(--paper-faint)]">
                  {t('hud.year', { n: Math.floor(e.tick / 48) + 1 })}.{(e.tick % 48) + 1}
                </span>
                {e.cell !== undefined ? (
                  <button
                    type="button"
                    className="text-left text-[17px] hover:text-[color:var(--lamp)]"
                    onClick={() => {
                      set({ page: null });
                      fly(e.cell!, 40);
                    }}
                  >
                    {tell(world, e)}
                  </button>
                ) : (
                  <span className="text-[17px]">{tell(world, e)}</span>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className="space-y-3">
        {Array.from({ length: Math.min(open, 7) }, (_, i) => (
          <blockquote key={i} className={cn(css.plate, 'p-5')}>
            <p className={css.caps}>{t('ruin.fragment', { n: i + 1 })}</p>
            <p className={cn(css.display, 'mt-2 text-[19px] leading-relaxed')}>
              {t(`fragment.${i + 1}`)}
            </p>
          </blockquote>
        ))}
      </section>
    </div>
  );
}
