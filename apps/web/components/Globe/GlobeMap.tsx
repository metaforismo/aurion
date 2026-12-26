'use client';

// The playable Earth: the living globe with every nation on its own zones,
// its cities and works standing on them, and a "live map" of what is
// happening in the world right now.

import {
  AlertTriangle,
  Atom,
  Ban,
  Building2,
  Cpu,
  Eye,
  Globe2,
  Handshake,
  HeartHandshake,
  Landmark,
  LocateFixed,
  Minus,
  Plus,
  Rocket,
  ShoppingBag,
  ShieldAlert,
  Swords,
  Unlink,
  Zap,
  type Glyph,
} from '../icons';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { claimableTerritories, COSMOS_PROJECTS } from '@aurion/engine';
import type { Country, CountryId, GameState, IntelLevel } from '@aurion/engine';

import { buildGeoCountries, midpoint, placesOf, type Place } from '../../lib/globe/geo';
import type { EarthPicture } from '../../lib/globe/earth-renderer';
import type { ZonePaint } from '../../lib/globe/board';
import type { Seats } from '../../lib/globe/earth';
import { loadWorld, type WorldCollection } from '../../lib/geo/world';
import type { ScenarioId } from '../../lib/scenarios';
import { selectOpenEvent, useGameStore } from '../../lib/store';
import { useWorldNews, type WorldNewsKind } from '../../lib/world-news';
import { useScenarioMessages } from '../Panels/shared/useScenarioMessages';
import { IconButton } from '../ui';

import { CapitalMarker, NewsPill, type MarkerTone } from './markers';
import BaseView from './BaseView';
import TerritoryCard from './TerritoryCard';
import {
  BLOC_HEX,
  OverlaySwitch,
  computeIntelMask,
  type BlocColorKey,
  type OverlayMode,
} from './overlay';
import { useWideStage, type StageInsets } from './useStageInsets';
import PlanetView, { type PlanetMarker, type PlanetViewHandle } from './PlanetView';

const GOLD = '#E8B45A';

/** How long a diplomatic headline stays pinned to the globe, in weeks. */
/** The icon each Earth megaproject leaves on the map once built. */
const EARTH_STRUCTURE_ICON: Readonly<Record<string, Glyph>> = {
  earth_smart_grid: Zap,
  earth_quantum_net: Cpu,
  earth_arcologies: Building2,
  earth_fusion: Atom,
  earth_spaceport: Rocket,
  earth_planetary_grid: Globe2,
};

const NEWS_WEEKS = 20;
/** How long the outcome of a covert operation stays pinned on the globe. */
const SPY_NEWS_WEEKS = 8;
const NEWS_STYLE: Record<WorldNewsKind, { icon: Glyph; tone: MarkerTone }> = {
  warStart: { icon: Swords, tone: 'danger' },
  peace: { icon: HeartHandshake, tone: 'success' },
  alliance: { icon: Handshake, tone: 'success' },
  allianceBroken: { icon: Unlink, tone: 'warning' },
  sanctions: { icon: Ban, tone: 'warning' },
  trade: { icon: ShoppingBag, tone: 'neutral' },
};

function relKey(a: CountryId, b: CountryId): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function relationOf(state: GameState, a: CountryId, b: CountryId) {
  return state.relations[relKey(a, b) as keyof typeof state.relations];
}

/** How a nation's zones and border are painted for the active overlay. */
function paintFor(
  state: GameState,
  country: Country,
  overlay: OverlayMode,
  selectedId: CountryId | null,
  intel: Map<CountryId, string>,
): ZonePaint {
  const isPlayer = country.id === state.playerCountryId;
  const rel = isPlayer ? undefined : relationOf(state, state.playerCountryId, country.id);
  const paint: ZonePaint = {
    fill: country.color,
    fillAlpha: 0.3,
    line: country.color,
    lineAlpha: 0.95,
    weight: 0.3,
  };
  const wash = (color: string, alpha: number) => {
    paint.fill = color;
    paint.fillAlpha = alpha;
    paint.line = color;
  };

  if (overlay === 'alliances' || overlay === 'none') {
    if (rel?.atWar) {
      wash('#ff4a37', overlay === 'none' ? 0.42 : 0.6);
      paint.weight = 0.5;
      paint.bright = true;
    } else if (rel?.treaties.includes('alliance')) {
      wash('#5fe0a0', overlay === 'alliances' ? 0.55 : 0.32);
    } else if (rel?.treaties.includes('sanctions') && overlay === 'alliances') {
      wash('#ffab40', 0.5);
    } else if (overlay === 'alliances') {
      wash('#cfd4dc', 0.14);
    }
  }
  if (overlay === 'tension') {
    // Hostile → red, friendly → teal.
    const v = Math.max(-1, Math.min(1, (rel?.attitude ?? 0) / 100));
    if (v < 0) wash('#ff503c', 0.24 + -v * 0.5);
    else wash('#5ad2be', 0.18 + v * 0.45);
  }
  if (overlay === 'intel') {
    const level = isPlayer ? 'full' : (intel.get(country.id) ?? 'none');
    wash(
      '#5cc8ff',
      level === 'full' ? 0.7 : level === 'partial' ? 0.48 : level === 'rumors' ? 0.28 : 0.06,
    );
  }
  if (overlay === 'blocs') {
    const key: BlocColorKey = country.blocId ?? 'unaligned';
    wash(BLOC_HEX[key], 0.55);
  }
  if (isPlayer) {
    if (overlay === 'none' || overlay === 'alliances') paint.fill = GOLD;
    paint.fillAlpha = Math.max(0.3, overlay === 'none' ? 0.3 : paint.fillAlpha);
    paint.line = '#ffc861';
    paint.lineAlpha = 1;
    paint.weight = 0.62;
    paint.bright = true;
  }
  if (country.id === selectedId && !isPlayer) {
    paint.line = '#fffaf0';
    paint.lineAlpha = 1;
    paint.weight = 0.62;
    paint.bright = true;
  }
  return paint;
}

export default function GlobeMap({ insets }: { insets: StageInsets | undefined }) {
  const t = useTranslations('map');
  const tGlobe = useTranslations('globe');
  const tCosmos = useTranslations('cosmos');
  const state = useGameStore((s) => s.state);
  const scenario = useGameStore((s) => s.scenario);
  const speed = useGameStore((s) => s.speed);
  const selectedCountryId = useGameStore((s) => s.selectedCountryId);
  const selectCountry = useGameStore((s) => s.selectCountry);
  const setSelectedPanel = useGameStore((s) => s.setSelectedPanel);
  const openEvent = useGameStore(selectOpenEvent);
  const panelOpen = useGameStore((s) => s.panelOpen);
  const worldNews = useWorldNews((s) => s.items);
  const { t: tScenario } = useScenarioMessages((scenario?.id as ScenarioId | undefined) ?? null);

  const viewRef = useRef<PlanetViewHandle | null>(null);
  const [world, setWorld] = useState<WorldCollection | null>(null);
  const [ready, setReady] = useState(false);
  const [overlay, setOverlay] = useState<OverlayMode>('none');
  const [hover, setHover] = useState<{ id: CountryId; x: number; y: number } | null>(null);
  const [zoomDistance, setZoomDistance] = useState(2.6);

  const atlas = state?.atlas;
  useEffect(() => {
    if (atlas) return;
    let cancelled = false;
    void loadWorld()
      .then((w) => {
        if (!cancelled) setWorld(w);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [atlas]);

  // Labels and arcs stand where the capitals were really built.
  const [seats, setSeats] = useState<Seats | null>(null);
  const geo = useMemo<Place[]>(() => {
    if (!atlas && !world) return [];
    const list: Place[] = atlas ? placesOf(atlas) : buildGeoCountries(world!, scenario?.id);
    return seats ? list.map((g) => ({ ...g, anchor: seats.get(g.iso) ?? g.anchor })) : list;
  }, [atlas, world, scenario?.id, seats]);

  const byIso = useMemo(() => new Map(geo.map((g) => [g.iso, g])), [geo]);

  /** In-game country id → geographic entry (largest feature wins). */
  const geoById = useMemo(() => {
    const out = new Map<CountryId, Place>();
    for (const g of geo) {
      if (!g.countryId) continue;
      const prev = out.get(g.countryId);
      if (!prev || g.area > prev.area) out.set(g.countryId, g);
    }
    return out;
  }, [geo]);

  const playerId = state?.playerCountryId ?? null;
  const intelMask = useMemo(
    () => (state ? computeIntelMask(state) : new Map<CountryId, IntelLevel>()),
    [state],
  );

  // ---- Political overlay --------------------------------------------------
  const paints = useMemo(() => {
    if (!state) return new Map<CountryId, ZonePaint>();
    const out = new Map<CountryId, ZonePaint>();
    for (const c of Object.values(state.countries)) {
      out.set(c.id, paintFor(state, c, overlay, selectedCountryId, intelMask));
    }
    return out;
  }, [state, overlay, selectedCountryId, intelMask]);

  const wars = useMemo(() => {
    if (!state) return [] as { a: CountryId; b: CountryId }[];
    return Object.values(state.relations)
      .filter((r) => r.atWar)
      .map((r) => ({ a: r.countryA, b: r.countryB }));
  }, [state]);

  const alliances = useMemo(() => {
    if (!state || overlay !== 'alliances') return [] as { a: CountryId; b: CountryId }[];
    return Object.values(state.relations)
      .filter((r) => r.treaties.includes('alliance'))
      .map((r) => ({ a: r.countryA, b: r.countryB }));
  }, [state, overlay]);

  // Land beyond the scenario's nations: protectorates, the one being
  // integrated, and what the player could take next.
  const [selectedTerritory, setSelectedTerritory] = useState<string | null>(null);
  // Down in the capital, looking at the city itself.
  const inCapital = useGameStore((s) => s.capital.open);
  const setCapital = useGameStore((s) => s.setCapital);
  const land = useMemo(() => {
    if (!state || !scenario?.homeTerritories) return null;
    return {
      held: Object.entries(state.territories ?? {}).map(([id, h]) => [id, h.owner] as const),
      working: state.territoryWork?.id ?? null,
      claimable: claimableTerritories(state, scenario),
    };
  }, [state, scenario]);

  // Covert traffic the player knows about: their own agents in the field,
  // and foreign ones caught on their soil in the last few weeks.
  const spyArcs = useMemo(() => {
    if (!state) return [] as { a: CountryId; b: CountryId; hostile: boolean }[];
    const me = state.playerCountryId;
    const out: { a: CountryId; b: CountryId; hostile: boolean }[] = [];
    for (const op of state.spyOperations) {
      if (op.ownerCountryId === me && op.status === 'active') {
        out.push({ a: me, b: op.targetCountryId, hostile: false });
      } else if (
        op.targetCountryId === me &&
        op.status === 'detected' &&
        state.tick - (op.startedAtTick + op.durationTicks) <= SPY_NEWS_WEEKS
      ) {
        out.push({ a: op.ownerCountryId, b: me, hostile: true });
      }
    }
    return out;
  }, [state]);

  /** What the globe shows of the nations: their weight, colours and ties. */
  const picture = useMemo<EarthPicture | null>(() => {
    if (!state || geo.length === 0) return null;
    const isoOfCountry = (id: CountryId) => geoById.get(id)?.iso ?? '';
    const maxGdp = Math.max(...Object.values(state.countries).map((c) => c.economy.gdp), 1);
    const nations: EarthPicture['nations'] = geo.map((g) => {
      const c = g.countryId ? state.countries[g.countryId] : undefined;
      if (!c || geoById.get(c.id)?.iso !== g.iso) {
        return {
          iso: g.iso,
          weight: 0.02,
          sectors: { agriculture: 0.3, industry: 0.3, services: 0.35, tech: 0.05 },
          works: [],
        };
      }
      const mine = c.id === state.playerCountryId;
      return {
        iso: g.iso,
        // In steps, so the globe is not rebuilt for every coin earned.
        weight: Math.round(Math.max(mine ? 0.4 : 0.1, (c.economy.gdp / maxGdp) ** 0.42) * 25) / 25,
        sectors: {
          agriculture: Math.round(c.economy.sectors.agriculture * 10) / 10,
          industry: Math.round(c.economy.sectors.industry * 10) / 10,
          services: Math.round(c.economy.sectors.services * 10) / 10,
          tech: Math.round(c.economy.sectors.tech * 20) / 20,
        },
        works: mine ? (state.cosmos?.completed ?? []).filter((id) => id.startsWith('earth_')) : [],
      };
    });
    const zones = new Map<string, ZonePaint>();
    for (const g of geo) {
      const p = g.countryId ? paints.get(g.countryId) : undefined;
      if (p) zones.set(g.iso, p);
    }
    // Unaligned land: protectorates in their holder's colour, the one being
    // integrated and the ones within reach.
    if (land) {
      const free = new Set(geo.filter((g) => !g.countryId).map((g) => g.iso));
      for (const iso of land.claimable) {
        if (free.has(iso))
          zones.set(iso, {
            fill: '#a0dcff',
            fillAlpha: 0.1,
            line: '#a0dcff',
            lineAlpha: 0.75,
            weight: 0.24,
            dashed: true,
          });
      }
      for (const [iso, owner] of land.held) {
        const mine = owner === state.playerCountryId;
        const color = mine ? GOLD : (state.countries[owner]?.color ?? '#9aa7b5');
        if (free.has(iso))
          zones.set(iso, {
            fill: color,
            fillAlpha: 0.26,
            line: color,
            lineAlpha: 0.95,
            weight: mine ? 0.42 : 0.3,
          });
      }
      if (land.working && free.has(land.working))
        zones.set(land.working, {
          fill: GOLD,
          fillAlpha: 0.16,
          line: GOLD,
          lineAlpha: 1,
          weight: 0.5,
          dashed: true,
        });
    }
    if (selectedTerritory) {
      const was = zones.get(selectedTerritory);
      zones.set(selectedTerritory, {
        fill: was?.fill ?? '#fffaf0',
        fillAlpha: was?.fillAlpha ?? 0.12,
        line: '#fffaf0',
        lineAlpha: 1,
        weight: 0.6,
        bright: true,
      });
    }
    const arcs: EarthPicture['arcs'] = [
      ...alliances.map((x) => ({ ...x, color: '#82f0b9', kind: 'pact' as const })),
      ...wars.map((x) => ({ ...x, color: '#ff5a48', kind: 'war' as const })),
      ...spyArcs.map((x) => ({
        ...x,
        color: x.hostile ? '#ffa082' : '#96e1ff',
        kind: 'agent' as const,
      })),
    ].map((x) => ({
      from: isoOfCountry(x.a),
      to: isoOfCountry(x.b),
      color: x.color,
      kind: x.kind,
    }));
    return { nations, paints: zones, arcs, tick: Math.floor(state.tick / 4) * 4 };
  }, [state, geo, geoById, paints, land, selectedTerritory, alliances, wars, spyArcs]);

  // A signature of the picture, so the globe is touched only when it changes.
  const signature = useMemo(
    () =>
      picture
        ? JSON.stringify([picture.nations, [...picture.paints], picture.arcs, picture.tick])
        : '',
    [picture],
  );
  useEffect(() => {
    if (!ready || !picture) return;
    viewRef.current?.show(picture);
    setSeats((was) => {
      const now = viewRef.current?.seats() ?? null;
      return was?.size === now?.size ? was : now ? new Map(now) : null;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, signature]);

  // ---- Camera -------------------------------------------------------------
  const playerAnchor = playerId ? geoById.get(playerId)?.anchor : undefined;
  const didInitialFocus = useRef(false);
  useEffect(() => {
    if (!ready || !playerAnchor || didInitialFocus.current) return;
    didInitialFocus.current = true;
    // Open in daylight over the player's country.
    viewRef.current?.setSun(playerAnchor.lon + 28, 14);
    viewRef.current?.flyTo(playerAnchor.lon, Math.max(-55, Math.min(60, playerAnchor.lat)), 2.35);
  }, [ready, playerAnchor]);

  useEffect(() => {
    // The sun only travels while the world does.
    viewRef.current?.setSunSpeed(speed === 0 ? 0 : 0.35 + speed * 0.2);
  }, [speed, ready]);

  // Screen bands taken by the dock/drawer and the briefing on wide layouts.
  const wide = useWideStage();
  useEffect(() => {
    // Keep the planet centred in the free space between drawer and briefing.
    viewRef.current?.setOffsetX(wide && panelOpen ? 0.045 : 0);
  }, [panelOpen, ready, wide]);

  const goHome = useCallback(() => {
    if (playerAnchor) {
      viewRef.current?.flyTo(playerAnchor.lon, Math.max(-55, Math.min(60, playerAnchor.lat)), 2.35);
    }
  }, [playerAnchor]);

  const prevSelected = useRef<CountryId | null>(null);
  useEffect(() => {
    if (selectedCountryId && selectedCountryId !== prevSelected.current) {
      const g = geoById.get(selectedCountryId);
      if (g) viewRef.current?.flyTo(g.anchor.lon, Math.max(-60, Math.min(65, g.anchor.lat)));
    }
    prevSelected.current = selectedCountryId;
  }, [selectedCountryId, geoById]);

  // ---- Pointer ------------------------------------------------------------
  const handlePick = useCallback(
    (lon: number, lat: number) => {
      const hit = byIso.get(viewRef.current?.isoAt(lon, lat) ?? '');
      selectCountry(hit?.countryId ?? null);
      // An unaligned country opens its own card (where the scenario has map data).
      const unaligned =
        hit && !hit.countryId && scenario?.homeTerritories && hit.iso && hit.iso !== '010';
      setSelectedTerritory((current) =>
        unaligned ? (current === hit.iso ? null : hit.iso) : null,
      );
    },
    [byIso, selectCountry, scenario],
  );

  const lastHoverId = useRef<CountryId | null>(null);
  const handleHover = useCallback(
    (coords: { lon: number; lat: number } | null, x: number, y: number) => {
      const id = coords
        ? (byIso.get(viewRef.current?.isoAt(coords.lon, coords.lat) ?? '')?.countryId ?? null)
        : null;
      if (!id) {
        if (lastHoverId.current !== null) {
          lastHoverId.current = null;
          setHover(null);
        }
        return;
      }
      lastHoverId.current = id;
      setHover({ id, x, y });
    },
    [byIso],
  );

  // ---- Markers ------------------------------------------------------------
  const nameOf = useCallback(
    (id: CountryId): string => {
      const c = state?.countries[id];
      if (!c) return id;
      const s = tScenario(c.nameKey);
      return s === c.nameKey ? id : s;
    },
    [state, tScenario],
  );

  const tick = state?.tick ?? 0;
  const ageLabel = useCallback(
    (since: number) => {
      const weeks = Math.max(0, tick - since);
      if (weeks === 0) return tGlobe('age.now');
      if (weeks >= 52) return tGlobe('age.years', { n: Math.floor(weeks / 52) });
      return tGlobe('age.weeks', { n: weeks });
    },
    [tick, tGlobe],
  );

  const markers = useMemo<PlanetMarker[]>(() => {
    if (!state) return [];
    const out: PlanetMarker[] = [];
    const maxGdp = Math.max(...Object.values(state.countries).map((c) => c.economy.gdp), 1);

    for (const c of Object.values(state.countries)) {
      const g = geoById.get(c.id);
      if (!g) continue;
      const isPlayer = c.id === state.playerCountryId;
      const rel = isPlayer ? undefined : relationOf(state, state.playerCountryId, c.id);
      const tone: MarkerTone = isPlayer
        ? 'accent'
        : rel?.atWar
          ? 'danger'
          : rel?.treaties.includes('alliance')
            ? 'success'
            : 'neutral';
      const name = nameOf(c.id);
      out.push({
        id: `capital:${c.id}`,
        lon: g.anchor.lon,
        lat: g.anchor.lat,
        kind: 'label',
        priority:
          (isPlayer ? 1000 : 0) +
          (c.id === selectedCountryId ? 900 : 0) +
          (c.economy.gdp / maxGdp) * 100,
        width: name.length * 6.6 + (isPlayer ? 62 : 34),
        node: (
          <CapitalMarker
            name={name}
            tone={tone}
            badge={isPlayer ? t('nation.youMarker') : undefined}
            selected={c.id === selectedCountryId}
            testId={`map-country-${c.id}`}
            onClick={() => selectCountry(c.id === selectedCountryId ? null : c.id)}
          />
        ),
      });
    }

    const pill = (
      id: string,
      at: { lon: number; lat: number },
      priority: number,
      title: string,
      props: Omit<Parameters<typeof NewsPill>[0], 'title'>,
    ) => {
      out.push({
        id,
        lon: at.lon,
        lat: at.lat,
        kind: 'label',
        priority,
        width: title.length * 6.4 + 78,
        node: <NewsPill title={title} {...props} />,
      });
    };

    // Decision waiting on the player.
    const playerGeo = geoById.get(state.playerCountryId);
    if (openEvent && playerGeo) {
      const def = scenario?.eventPool.find((e) => e.id === openEvent.definitionId);
      const title = def ? tScenario(def.nameKey) : tGlobe('news.decision');
      pill('news:event', playerGeo.anchor, 5000, title, {
        icon: AlertTriangle,
        tone: 'warning',
        age: ageLabel(openEvent.firedAtTick),
      });
    }

    // Wars.
    for (const r of Object.values(state.relations)) {
      if (!r.atWar) continue;
      const ga = geoById.get(r.countryA);
      const gb = geoById.get(r.countryB);
      if (!ga || !gb) continue;
      const involvesPlayer =
        r.countryA === state.playerCountryId || r.countryB === state.playerCountryId;
      pill(
        `news:war:${r.countryA}:${r.countryB}`,
        midpoint(ga.anchor, gb.anchor),
        involvesPlayer ? 4000 : 2500,
        tGlobe('news.war', { a: nameOf(r.countryA), b: nameOf(r.countryB) }),
        {
          icon: Swords,
          tone: 'danger',
          onClick: () => {
            selectCountry(r.countryA === state.playerCountryId ? r.countryB : r.countryA);
            setSelectedPanel('military');
          },
        },
      );
    }

    // Covert operations: the player's own while they run and for a few
    // weeks after they end; foreign ones once they have hit or been caught.
    for (const op of state.spyOperations) {
      const mine = op.ownerCountryId === state.playerCountryId;
      const onMe = op.targetCountryId === state.playerCountryId;
      if (!mine && !onMe) continue;
      const openSpies = () => setSelectedPanel('spies');
      if (op.status === 'active') {
        if (!mine) continue;
        const g = geoById.get(op.targetCountryId);
        if (!g) continue;
        pill(`news:spy:${op.id}`, g.anchor, 3000, tGlobe(`news.spy.${op.type}`), {
          icon: Eye,
          tone: 'info',
          age: ageLabel(op.startedAtTick),
          onClick: openSpies,
        });
        continue;
      }
      const endedAt = op.startedAtTick + op.durationTicks;
      if (state.tick - endedAt > SPY_NEWS_WEEKS) continue;
      if (mine) {
        const g = geoById.get(op.targetCountryId);
        if (!g) continue;
        const outcome =
          op.status === 'completed' ? 'completed' : op.status === 'failed' ? 'failed' : 'detected';
        pill(`news:spy:${op.id}`, g.anchor, 3100, tGlobe(`news.spyDone.${outcome}`), {
          icon: outcome === 'detected' ? ShieldAlert : Eye,
          tone: outcome === 'completed' ? 'success' : outcome === 'failed' ? 'neutral' : 'danger',
          age: ageLabel(endedAt),
          onClick: openSpies,
        });
      } else if (op.status === 'detected') {
        const g = geoById.get(op.ownerCountryId);
        if (!g) continue;
        pill(
          `news:spy:${op.id}`,
          g.anchor,
          3600,
          tGlobe('news.spyCaught', { name: nameOf(op.ownerCountryId) }),
          {
            icon: ShieldAlert,
            tone: 'danger',
            age: ageLabel(endedAt),
            onClick: openSpies,
          },
        );
      } else if (op.result?.success && playerGeo) {
        // It worked and nobody was caught: the damage shows, the hand does not.
        pill(`news:spy:${op.id}`, playerGeo.anchor, 3600, tGlobe(`news.spyHit.${op.type}`), {
          icon: ShieldAlert,
          tone: 'warning',
          age: ageLabel(endedAt),
          onClick: openSpies,
        });
      }
    }

    // UN votes in progress that target a country.
    for (const res of state.unResolutions ?? []) {
      if (res.status !== 'voting' || !res.targetCountryId) continue;
      const g = geoById.get(res.targetCountryId);
      if (!g) continue;
      pill(`news:un:${res.id}`, g.anchor, 2800, tGlobe('news.unVote'), {
        icon: Landmark,
        tone: 'neutral',
        age: ageLabel(res.proposedAtTick),
        onClick: () => setSelectedPanel('un'),
      });
    }

    // Diplomatic headlines from every corner of the world. An ongoing war
    // already has its own pin, so the declaration is not repeated here.
    for (const item of worldNews) {
      if (item.kind === 'warStart' || state.tick - item.tick > NEWS_WEEKS) continue;
      const ga = geoById.get(item.a);
      const gb = geoById.get(item.b);
      if (!ga || !gb) continue;
      const mine = item.a === state.playerCountryId || item.b === state.playerCountryId;
      pill(
        `news:world:${item.id}`,
        midpoint(ga.anchor, gb.anchor),
        (mine ? 3200 : 1500) + item.tick / 1000,
        tGlobe(`news.${item.kind}`, { a: nameOf(item.a), b: nameOf(item.b) }),
        {
          ...NEWS_STYLE[item.kind],
          age: ageLabel(item.tick),
          onClick: () => {
            selectCountry(item.a === state.playerCountryId ? item.b : item.a);
            setSelectedPanel('diplomacy');
          },
        },
      );
    }

    // What the player has built on Earth stays on the map: one icon per
    // completed megaproject, in a ring around the capital.
    if (playerGeo) {
      const built = COSMOS_PROJECTS.filter(
        (p) => p.body === 'earth' && (state.cosmos?.completed ?? []).includes(p.id),
      );
      built.forEach((project, i) => {
        const Icon = EARTH_STRUCTURE_ICON[project.id] ?? Building2;
        // On the western arc, clear of the capital's label to the east.
        const angle = Math.PI / 3 + (i / Math.max(built.length - 1, 5)) * ((Math.PI * 4) / 3);
        const name = tCosmos(`projects.${project.id}.name`);
        out.push({
          id: `structure:${project.id}`,
          lon: playerGeo.anchor.lon + Math.cos(angle) * 3,
          lat: playerGeo.anchor.lat + Math.sin(angle) * 2.2,
          kind: 'dot',
          priority: 900,
          width: 0,
          node: (
            <button
              type="button"
              title={name}
              onClick={() => setSelectedPanel('cosmos')}
              className="-ml-3 grid h-6 w-6 place-items-center rounded-md border border-[#f5b450]/60 bg-black/70 text-[#f5b450] shadow-[0_0_10px_rgba(245,180,80,0.45)] transition-transform hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Icon aria-hidden className="h-3.5 w-3.5" />
              <span className="sr-only">{name}</span>
            </button>
          ),
        });
      });
    }

    // The space race: recent megaproject completions around the world.
    const recent = (state.cosmos?.log ?? []).filter((e) => state.tick - e.tick <= 26).slice(-6);
    for (const entry of recent) {
      const g = geoById.get(entry.countryId);
      if (!g) continue;
      pill(
        `news:cosmos:${entry.countryId}:${entry.projectId}`,
        g.anchor,
        entry.countryId === state.playerCountryId ? 3500 : 2000 + entry.tick / 1000,
        tCosmos(`projects.${entry.projectId}.name`),
        {
          icon: Rocket,
          tone: entry.countryId === state.playerCountryId ? 'accent' : 'info',
          age: ageLabel(entry.tick),
          onClick: () => setSelectedPanel('cosmos'),
        },
      );
    }
    return out;
  }, [
    state,
    scenario,
    geoById,
    selectedCountryId,
    openEvent,
    worldNews,
    nameOf,
    ageLabel,
    selectCountry,
    setSelectedPanel,
    t,
    tGlobe,
    tCosmos,
    tScenario,
  ]);

  // ---- Tooltip ------------------------------------------------------------
  const tooltipCountry = hover && state ? state.countries[hover.id] : undefined;
  const tooltipRel =
    tooltipCountry && state && tooltipCountry.id !== state.playerCountryId
      ? relationOf(state, state.playerCountryId, tooltipCountry.id)
      : undefined;

  const hasBlocs = Boolean(state?.blocs);
  const overlayLabels = useMemo(
    () => ({
      none: t('overlay.none'),
      tension: t('overlay.tension'),
      alliances: t('overlay.alliances'),
      intel: t('overlay.intel'),
      blocs: t('overlay.blocs'),
    }),
    [t],
  );

  if (!state) return null;

  if (inCapital) {
    return (
      <BaseView
        body="earth"
        onLeave={() => {
          // The globe mounts afresh: let it draw its overlay and refocus.
          setReady(false);
          didInitialFocus.current = false;
          setCapital(false);
        }}
      />
    );
  }

  return (
    <div
      className="absolute inset-0"
      role="region"
      data-testid="world-map"
      tabIndex={0}
      aria-label={t('label')}
      onKeyDown={(e) => {
        const step = 8 * Math.max(0.3, zoomDistance - 1);
        if (e.key === 'ArrowLeft') viewRef.current?.nudge(-step, 0);
        else if (e.key === 'ArrowRight') viewRef.current?.nudge(step, 0);
        else if (e.key === 'ArrowUp') viewRef.current?.nudge(0, step);
        else if (e.key === 'ArrowDown') viewRef.current?.nudge(0, -step);
        else if (e.key === '+' || e.key === '=') viewRef.current?.zoomBy(0.8);
        else if (e.key === '-') viewRef.current?.zoomBy(1.25);
        else if (e.key === 'Escape') selectCountry(null);
        else return;
        e.preventDefault();
      }}
    >
      <PlanetView
        ref={viewRef}
        body="earth"
        atlas={atlas}
        ariaLabel={t('label')}
        markers={markers}
        initialDistance={2.9}
        insets={insets}
        onPick={handlePick}
        onHover={handleHover}
        onZoom={setZoomDistance}
        onReady={() => setReady(true)}
      />

      <div
        className="pointer-events-none absolute bottom-3 z-10 -translate-x-1/2"
        style={{ left: 'var(--stage-center, 50%)' }}
      >
        <div className="pointer-events-auto">
          <OverlaySwitch
            mode={overlay}
            onChange={setOverlay}
            label={t('overlay.label')}
            labels={overlayLabels}
            blocsDisabledReason={hasBlocs ? undefined : t('overlay.blocsUnavailable')}
            blocLabels={{
              western: t('legend.bloc.western'),
              eastern: t('legend.bloc.eastern'),
              'non-aligned': t('legend.bloc.non-aligned'),
              unaligned: t('legend.bloc.unaligned'),
            }}
            blocGroupLabel={t('legend.blocGroup')}
          />
        </div>
      </div>

      <div
        className="glass-panel pointer-events-auto absolute bottom-[7.25rem] z-10 flex flex-col rounded-lg p-0.5 lg:bottom-3"
        style={{ right: wide && insets ? insets.right + 4 : 12 }}
      >
        <IconButton
          icon={Plus}
          label={tGlobe('zoomIn')}
          onClick={() => viewRef.current?.zoomBy(0.78)}
          disabled={zoomDistance <= 1.18}
        />
        <IconButton
          icon={Minus}
          label={tGlobe('zoomOut')}
          onClick={() => viewRef.current?.zoomBy(1.28)}
          disabled={zoomDistance >= 4.2}
        />
        <IconButton icon={LocateFixed} label={tGlobe('home')} onClick={goHome} />
        <IconButton
          icon={Building2}
          label={tGlobe('capital')}
          onClick={() => setCapital(true)}
          data-testid="capital-visit"
        />
      </div>

      {state && scenario && selectedTerritory ? (
        <div
          className="pointer-events-none absolute bottom-[6.75rem] z-10 -translate-x-1/2 lg:bottom-[4.75rem]"
          style={{ left: 'var(--stage-center, 50%)' }}
        >
          <TerritoryCard
            state={state}
            scenario={scenario}
            territoryId={selectedTerritory}
            nameOf={nameOf}
            onClose={() => setSelectedTerritory(null)}
          />
        </div>
      ) : null}

      {hover && tooltipCountry && tooltipCountry.id !== selectedCountryId ? (
        <div
          role="tooltip"
          className="glass-panel pointer-events-none absolute z-20 rounded-xl px-3 py-2 text-xs"
          style={{ left: Math.min(hover.x + 16, 9999), top: hover.y + 16 }}
        >
          <p className="font-semibold text-fg">{nameOf(tooltipCountry.id)}</p>
          <p className="mt-0.5 text-[13px] text-fg-faint">
            {tooltipCountry.id === state.playerCountryId
              ? t('tooltip.player')
              : tooltipRel?.atWar
                ? t('tooltip.atWar')
                : tooltipRel?.treaties.includes('alliance')
                  ? t('tooltip.alliance')
                  : `${t('tooltip.attitude')} ${tooltipRel ? Math.round(tooltipRel.attitude) : 0}`}
            {' · '}
            {t('tooltip.intel')}:{' '}
            {t(
              `intel.${tooltipCountry.id === state.playerCountryId ? 'full' : (intelMask.get(tooltipCountry.id) ?? 'none')}`,
            )}
          </p>
        </div>
      ) : null}
    </div>
  );
}
