// Locale-scoped root layout. This is the actual <html>/<body> root because
// every visible route lives under /[locale]. The non-localised /app/layout.tsx
// is intentionally absent so Next.js uses this one.

import type { Metadata, Viewport } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import localFont from 'next/font/local';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { routing } from '../../i18n/routing';
import '../globals.css';

// Fonts are bundled with the app (variable woff2, latin subset) rather than
// fetched from Google at build time: the build works offline and the game
// never calls a font CDN.
//
// Space Grotesk: geometric sans for the UI. JetBrains Mono: every number that
// changes in real time (tabular by default in globals.css).
const spaceGrotesk = localFont({
  src: '../fonts/space-grotesk-latin.woff2',
  weight: '300 700',
  display: 'swap',
  variable: '--font-space-grotesk',
});

const jetBrainsMono = localFont({
  src: '../fonts/jetbrains-mono-latin.woff2',
  weight: '100 800',
  display: 'swap',
  variable: '--font-jetbrains-mono',
});

// Marcellus: the inscriptional face of titles, place names and chapters.
const marcellus = localFont({
  src: '../fonts/marcellus-latin.woff2',
  weight: '400',
  display: 'swap',
  variable: '--font-marcellus',
});

// Alegreya Sans: what is read and operated in the living world. A calligrapher's
// sans, so it sits beside Marcellus as handwriting beside an inscription.
const alegreyaSans = localFont({
  src: [
    { path: '../fonts/alegreya-sans-latin-400-normal.woff2', weight: '400' },
    { path: '../fonts/alegreya-sans-latin-500-normal.woff2', weight: '500' },
    { path: '../fonts/alegreya-sans-latin-700-normal.woff2', weight: '700' },
    { path: '../fonts/alegreya-sans-latin-800-normal.woff2', weight: '800' },
  ],
  display: 'swap',
  variable: '--font-alegreya-sans',
});

export const metadata: Metadata = {
  title: {
    default: 'Aurion',
    template: '%s — Aurion',
  },
  description: 'Rekindle a dark planet: a living-world strategy game',
  applicationName: 'Aurion',
};

export const viewport: Viewport = {
  // sRGB equivalent of --color-bg (oklch 0.11 0.012 250) so mobile browser
  // chrome / PWA title bars blend with the page instead of flashing white.
  themeColor: '#020508',
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  // Enable static rendering for messages in this segment.
  setRequestLocale(locale);

  const messages = await getMessages();

  return (
    <html
      lang={locale}
      data-scroll-behavior="smooth"
      className={`${spaceGrotesk.variable} ${jetBrainsMono.variable} ${marcellus.variable} ${alegreyaSans.variable} h-full`}
    >
      <body className="min-h-full bg-bg font-sans text-fg antialiased">
        <NextIntlClientProvider locale={locale} messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
