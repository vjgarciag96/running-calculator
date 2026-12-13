// The strings the scripts show, by locale. `en` defines the keys, so tsc rejects a locale that
// misses one. The templates may refer to them with data-t too, and the build fills them in per
// locale. Text only the build needs is in scripts/copy.ts, so it doesn't ship.
const en = {
  perKm: '/km',
  yourGoal: 'Your goal',
  calculated: 'Calculated',
  'out-of-range': 'Minutes and seconds go up to 59, and the time must be above 0.',
  doesntFit: "The result doesn't fit in its box.",
  km: 'km',
  // {n} is the segment's number, counting from 1.
  segment: 'Segment {n}',
  removeSegment: 'Remove segment {n}',
};

export type Messages = Record<keyof typeof en, string>;

const es: Messages = {
  perKm: '/km',
  yourGoal: 'Tu objetivo',
  calculated: 'Calculado',
  'out-of-range':
    'Los minutos y los segundos llegan hasta 59, y el tiempo tiene que ser mayor que 0.',
  doesntFit: 'El resultado no cabe en su casilla.',
  km: 'km',
  segment: 'Tramo {n}',
  removeSegment: 'Quitar tramo {n}',
};

export const STRINGS = { en, es } satisfies Record<string, Messages>;
export type Locale = keyof typeof STRINGS;

/** First browser language whose primary subtag we support ('es-MX' → 'es'), else 'en'. */
export function pickLocale(languages: readonly string[]): Locale {
  for (const language of languages) {
    const primary = language.split('-')[0].toLowerCase();
    if (Object.hasOwn(STRINGS, primary)) {
      return primary as Locale;
    }
  }
  return 'en';
}
