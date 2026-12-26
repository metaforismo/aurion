// A game on the living planet, by the id of its save.

'use client';

import { use } from 'react';

import { WorldGame } from '../../../../components/World/WorldGame';

export default function WorldPage({
  params,
}: {
  params: Promise<{ slot: string; locale: string }>;
}) {
  const { slot } = use(params);
  return <WorldGame slot={slot} />;
}
