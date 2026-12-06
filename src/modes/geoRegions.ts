export type Continent =
  | 'Asia'
  | 'Europe'
  | 'North America'
  | 'South America'
  | 'Africa'
  | 'Oceania';

const CONTINENT_BY_COUNTRY: Record<string, Continent> = {
  // North America
  US: 'North America', CA: 'North America', MX: 'North America', CU: 'North America',
  DO: 'North America', JM: 'North America', PR: 'North America', BS: 'North America',
  BB: 'North America', TT: 'North America', CR: 'North America', PA: 'North America',
  GT: 'North America', HN: 'North America', SV: 'North America', NI: 'North America',
  BZ: 'North America', HT: 'North America', AW: 'North America', CW: 'North America',
  BM: 'North America', KY: 'North America', TC: 'North America', LC: 'North America',
  AG: 'North America', GD: 'North America', VC: 'North America', DM: 'North America',
  KN: 'North America', SX: 'North America', GP: 'North America', MQ: 'North America',
  GL: 'North America',
  // South America
  BR: 'South America', AR: 'South America', CL: 'South America', CO: 'South America',
  PE: 'South America', VE: 'South America', EC: 'South America', BO: 'South America',
  PY: 'South America', UY: 'South America', GY: 'South America', SR: 'South America',
  GF: 'South America',
  // Europe
  GB: 'Europe', FR: 'Europe', DE: 'Europe', IT: 'Europe', ES: 'Europe', PT: 'Europe',
  NL: 'Europe', BE: 'Europe', CH: 'Europe', AT: 'Europe', SE: 'Europe', NO: 'Europe',
  DK: 'Europe', FI: 'Europe', IE: 'Europe', PL: 'Europe', CZ: 'Europe', HU: 'Europe',
  GR: 'Europe', RO: 'Europe', BG: 'Europe', HR: 'Europe', RS: 'Europe', SK: 'Europe',
  SI: 'Europe', LT: 'Europe', LV: 'Europe', EE: 'Europe', IS: 'Europe', LU: 'Europe',
  MT: 'Europe', UA: 'Europe', BY: 'Europe', MD: 'Europe', AL: 'Europe', MK: 'Europe',
  ME: 'Europe', BA: 'Europe', RU: 'Europe', FO: 'Europe', GI: 'Europe', JE: 'Europe',
  GG: 'Europe', IM: 'Europe',
  // Asia
  IN: 'Asia', JP: 'Asia', CN: 'Asia', KR: 'Asia', SG: 'Asia', TH: 'Asia', MY: 'Asia',
  ID: 'Asia', PH: 'Asia', VN: 'Asia', PK: 'Asia', BD: 'Asia', LK: 'Asia', NP: 'Asia',
  MM: 'Asia', KH: 'Asia', LA: 'Asia', TW: 'Asia', HK: 'Asia', MO: 'Asia', MN: 'Asia',
  KZ: 'Asia', UZ: 'Asia', TM: 'Asia', KG: 'Asia', TJ: 'Asia', AF: 'Asia', IR: 'Asia',
  IQ: 'Asia', SA: 'Asia', AE: 'Asia', QA: 'Asia', KW: 'Asia', BH: 'Asia', OM: 'Asia',
  YE: 'Asia', JO: 'Asia', LB: 'Asia', SY: 'Asia', IL: 'Asia', PS: 'Asia', TR: 'Asia',
  CY: 'Asia', GE: 'Asia', AM: 'Asia', AZ: 'Asia', MV: 'Asia', BT: 'Asia', BN: 'Asia',
  TL: 'Asia', KP: 'Asia',
  // Africa
  ZA: 'Africa', EG: 'Africa', MA: 'Africa', NG: 'Africa', KE: 'Africa', ET: 'Africa',
  GH: 'Africa', TZ: 'Africa', UG: 'Africa', DZ: 'Africa', TN: 'Africa', LY: 'Africa',
  SD: 'Africa', SS: 'Africa', AO: 'Africa', MZ: 'Africa', ZW: 'Africa', ZM: 'Africa',
  BW: 'Africa', NA: 'Africa', SN: 'Africa', CI: 'Africa', CM: 'Africa', CD: 'Africa',
  CG: 'Africa', GA: 'Africa', RW: 'Africa', MG: 'Africa', MU: 'Africa', SC: 'Africa',
  RE: 'Africa', CV: 'Africa', ML: 'Africa', NE: 'Africa', BF: 'Africa', BJ: 'Africa',
  TG: 'Africa', GN: 'Africa', SL: 'Africa', LR: 'Africa', MR: 'Africa', GM: 'Africa',
  GW: 'Africa', ER: 'Africa', DJ: 'Africa', SO: 'Africa', MW: 'Africa',
  // Oceania
  AU: 'Oceania', NZ: 'Oceania', FJ: 'Oceania', PG: 'Oceania', NC: 'Oceania',
  PF: 'Oceania', WS: 'Oceania', TO: 'Oceania', VU: 'Oceania', SB: 'Oceania',
  GU: 'Oceania', MP: 'Oceania', AS: 'Oceania', FM: 'Oceania', PW: 'Oceania',
  MH: 'Oceania', KI: 'Oceania',
};

const regionNames =
  typeof Intl !== 'undefined' && Intl.DisplayNames
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

export function getContinentForCountry(isoCountry: string): Continent {
  return CONTINENT_BY_COUNTRY[isoCountry.toUpperCase()] ?? 'Asia';
}

export function getCountryName(isoCountry: string): string {
  const code = isoCountry.toUpperCase();
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
}

export const CONTINENTS: Continent[] = [
  'Asia',
  'Europe',
  'North America',
  'South America',
  'Africa',
  'Oceania',
];
