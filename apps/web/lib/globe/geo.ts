// Geographic helpers for the satellite globe: scenario ↔ real-country
// mapping, capital anchors and point-in-country picking.

import { geoArea, geoCentroid } from 'd3-geo';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { chartWorld, type WorldAtlas } from '@aurion/engine';
import { cellCenter } from '@aurion/engine/genesis';

import {
  ASCESA_COUNTRY_BY_ISO,
  GF_COUNTRY_BY_ISO,
  MC_COUNTRY_BY_ISO,
  QUICK_START_COUNTRY_BY_ISO,
} from '../geo/scenario-mapping';
import type { CountryFeature, WorldCollection } from '../geo/world';

/** ISO numeric → in-game country id for the given scenario. */
export function isoMapForScenario(
  scenarioId: string | undefined,
): Readonly<Record<string, string>> {
  switch (scenarioId) {
    case 'mondo-contemporaneo':
      return MC_COUNTRY_BY_ISO;
    case 'guerra-fredda':
      return GF_COUNTRY_BY_ISO;
    case 'ascesa-aurion':
      return ASCESA_COUNTRY_BY_ISO;
    case 'quick-start':
      return QUICK_START_COUNTRY_BY_ISO;
    default:
      return {};
  }
}

export function isoOf(feature: CountryFeature): string {
  const raw = feature.id;
  if (raw === undefined || raw === null) return '';
  return String(raw).padStart(3, '0');
}

/** A country on the map, of the real Earth or of an invented one. */
export type Place = {
  /** ISO numeric code, or the land's id in the atlas. */
  iso: string;
  /** In-game country id, when the scenario features this country. */
  countryId: string | null;
  /** Label / capital anchor: centroid of the largest landmass. */
  anchor: { lon: number; lat: number };
  /** Used to choose between several lands of one nation. */
  area: number;
};

/** The lands of an invented world. */
export function placesOf(atlas: WorldAtlas): Place[] {
  const chart = chartWorld(atlas.seed, atlas.regions);
  return atlas.lands.map((land) => {
    const [x, y, z] = cellCenter(chart.planet.grid, chart.seats.get(land.id) ?? 0);
    return {
      iso: land.id,
      countryId: atlas.homes[land.id] ?? null,
      anchor: { lon: Math.atan2(-z, x) * (180 / Math.PI), lat: Math.asin(y) * (180 / Math.PI) },
      area: land.weight,
    };
  });
}

export type GeoCountry = Place & {
  feature: CountryFeature;
};

/** Centroid of a feature's largest polygon (ignores overseas territories). */
function mainlandCentroid(feature: CountryFeature): { lon: number; lat: number } {
  const geom = feature.geometry;
  let target: Feature<Polygon | MultiPolygon> | CountryFeature = feature;
  if (geom.type === 'MultiPolygon') {
    let best: Polygon | null = null;
    let bestArea = -1;
    for (const coords of geom.coordinates) {
      const poly: Polygon = { type: 'Polygon', coordinates: coords };
      const a = geoArea(poly);
      if (a > bestArea) {
        bestArea = a;
        best = poly;
      }
    }
    if (best) target = { type: 'Feature', properties: {}, geometry: best };
  }
  const [lon, lat] = geoCentroid(target as Feature);
  return { lon, lat };
}

export function buildGeoCountries(
  world: WorldCollection,
  scenarioId: string | undefined,
): GeoCountry[] {
  const map = isoMapForScenario(scenarioId);
  return world.features.map((feature) => {
    const iso = isoOf(feature);
    return {
      iso,
      feature,
      countryId: map[iso] ?? null,
      anchor: mainlandCentroid(feature),
      area: geoArea(feature),
    };
  });
}

/** Great-circle midpoint, for placing a label between two capitals. */
export function midpoint(
  a: { lon: number; lat: number },
  b: { lon: number; lat: number },
): { lon: number; lat: number } {
  const rad = Math.PI / 180;
  const toVec = (p: { lon: number; lat: number }) => [
    Math.cos(p.lat * rad) * Math.cos(p.lon * rad),
    Math.cos(p.lat * rad) * Math.sin(p.lon * rad),
    Math.sin(p.lat * rad),
  ];
  const va = toVec(a);
  const vb = toVec(b);
  const m = [va[0]! + vb[0]!, va[1]! + vb[1]!, va[2]! + vb[2]!];
  const len = Math.hypot(m[0]!, m[1]!, m[2]!) || 1;
  return {
    lon: Math.atan2(m[1]!, m[0]!) / rad,
    lat: Math.asin(m[2]! / len) / rad,
  };
}
