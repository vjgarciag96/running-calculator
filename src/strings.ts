// Every user-visible string by locale, except each page's own title, heading and description: only
// the build needs those, so they are in scripts/copy.ts and don't ship. `en` defines the keys, so
// tsc rejects a locale that misses one. The templates refer to keys with data-t, and the build
// fills them in per locale.
const en = {
  calculator: 'Calculator',
  pace: 'Pace',
  distance: 'Distance',
  '5k': '5K',
  '10k': '10K',
  half: 'Half',
  marathon: 'Marathon',
  perKm: '/km',
  timeField: 'Finish time',
  paceField: 'Pace per km',
  yourGoal: 'Your goal',
  calculated: 'Calculated',
  'out-of-range': 'Minutes and seconds go up to 59, and the time must be above 0.',
  records: 'World records',
  men: 'Men',
  women: 'Women',
  splits: 'Splits',
  evenPace: 'Even pace',
  km: 'km',
  split: 'Split',
  total: 'Total',
  availableField: 'Time available',
  // A no-break space, so "m." never wraps onto a line of its own.
  roundedDown: 'Even pace. Rounded down to the nearest 10\u00a0m.',
  session: 'Session',
  time: 'Time',
  // {n} is the segment's number, counting from 1.
  segment: 'Segment {n}',
  addSegment: 'Add segment',
  removeSegment: 'Remove segment {n}',
  sessionHelp: 'Estimate at an even pace in each segment.',
};

export type Messages = Record<keyof typeof en, string>;

const es: Messages = {
  calculator: 'Calculadora',
  pace: 'Ritmo',
  distance: 'Distancia',
  '5k': '5K',
  '10k': '10K',
  half: 'Media maratón',
  marathon: 'Maratón',
  perKm: '/km',
  timeField: 'Tiempo final',
  paceField: 'Ritmo por km',
  yourGoal: 'Tu objetivo',
  calculated: 'Calculado',
  'out-of-range':
    'Los minutos y los segundos llegan hasta 59, y el tiempo tiene que ser mayor que 0.',
  records: 'Récords mundiales',
  men: 'Hombres',
  women: 'Mujeres',
  splits: 'Parciales',
  evenPace: 'Ritmo constante',
  km: 'km',
  split: 'Parcial',
  total: 'Total',
  availableField: 'Tiempo disponible',
  roundedDown: 'Ritmo constante. Redondeado a la baja a los 10\u00a0m más cercanos.',
  session: 'Sesión',
  time: 'Tiempo',
  segment: 'Tramo {n}',
  addSegment: 'Añadir tramo',
  removeSegment: 'Quitar tramo {n}',
  sessionHelp: 'Estimación a ritmo constante en cada tramo.',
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
