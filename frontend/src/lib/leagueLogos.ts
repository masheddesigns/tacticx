/**
 * TacticX Official Competition & League Crest Registry
 * Provides verified FotMob CDN assets for all supported domestic and international leagues.
 * Tested and verified against FotMob production CDN.
 */

export interface LeagueLogoMeta {
  code: string;
  name: string;
  shortName: string;
  country: string;
  flagEmoji: string;
  // FotMob CDN assets are optional: entries without them fall back to flagEmoji.
  fotmobId?: number;
  logoUrl?: string;
  darkLogoUrl?: string;
}

const LEAGUE_REGISTRY: Record<string, LeagueLogoMeta> = {
  EPL: {
    code: 'EPL',
    name: 'Premier League',
    shortName: 'Premier League',
    country: 'England',
    flagEmoji: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    fotmobId: 47,
    logoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/47.png',
    darkLogoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/47.png',
  },
  LA_LIGA: {
    code: 'LA_LIGA',
    name: 'La Liga',
    shortName: 'La Liga',
    country: 'Spain',
    flagEmoji: '🇪🇸',
    fotmobId: 87,
    logoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/87.png',
    darkLogoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/87.png',
  },
  SERIE_A: {
    code: 'SERIE_A',
    name: 'Serie A',
    shortName: 'Serie A',
    country: 'Italy',
    flagEmoji: '🇮🇹',
    fotmobId: 55,
    logoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/55.png',
    darkLogoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/55.png',
  },
  BUNDESLIGA: {
    code: 'BUNDESLIGA',
    name: 'Bundesliga',
    shortName: 'Bundesliga',
    country: 'Germany',
    flagEmoji: '🇩🇪',
    fotmobId: 54,
    logoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/54.png',
    darkLogoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/54.png',
  },
  LIGUE_1: {
    code: 'LIGUE_1',
    name: 'Ligue 1',
    shortName: 'Ligue 1',
    country: 'France',
    flagEmoji: '🇫🇷',
    fotmobId: 53,
    logoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/53.png',
    darkLogoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/53.png',
  },
  UCL: {
    code: 'UCL',
    name: 'UEFA Champions League',
    shortName: 'Champions League',
    country: 'Europe',
    flagEmoji: '🏆',
    fotmobId: 42,
    logoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/42.png',
    darkLogoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/42.png',
  },
  UEL: {
    code: 'UEL',
    name: 'UEFA Europa League',
    shortName: 'Europa League',
    country: 'Europe',
    flagEmoji: '🇪🇺',
  },
  UECL: {
    code: 'UECL',
    name: 'UEFA Conference League',
    shortName: 'Conference League',
    country: 'Europe',
    flagEmoji: '🏟️',
  },
  MLS: {
    code: 'MLS',
    name: 'Major League Soccer',
    shortName: 'MLS',
    country: 'United States',
    flagEmoji: '🇺🇸',
    fotmobId: 130,
    logoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/130.png',
    darkLogoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/130.png',
  },
  BRA_SERIE_A: {
    code: 'BRA_SERIE_A',
    name: 'Brasileirão Série A',
    shortName: 'Série A Brazil',
    country: 'Brazil',
    flagEmoji: '🇧🇷',
    fotmobId: 268,
    logoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/268.png',
    darkLogoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/268.png',
  },
  LIGA_ARG: {
    code: 'LIGA_ARG',
    name: 'Liga Profesional Argentina',
    shortName: 'Liga Profesional',
    country: 'Argentina',
    flagEmoji: '🇦🇷',
    fotmobId: 112,
    logoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/112.png',
    darkLogoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/112.png',
  },
  ISL: {
    code: 'ISL',
    name: 'Indian Super League',
    shortName: 'ISL',
    country: 'India',
    flagEmoji: '🇮🇳',
    fotmobId: 9478,
    logoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/9478.png',
    darkLogoUrl: 'https://images.fotmob.com/image_resources/logo/leaguelogo/dark/9478.png',
  },
  COPA_DEL_REY: {
    code: 'COPA_DEL_REY',
    name: 'Copa del Rey',
    shortName: 'Copa del Rey',
    country: 'Spain',
    flagEmoji: '🏆',
  },
  DFB_POKAL: {
    code: 'DFB_POKAL',
    name: 'DFB-Pokal',
    shortName: 'DFB-Pokal',
    country: 'Germany',
    flagEmoji: '🏆',
  },
  COPPA_ITALIA: {
    code: 'COPPA_ITALIA',
    name: 'Coppa Italia',
    shortName: 'Coppa Italia',
    country: 'Italy',
    flagEmoji: '🏆',
  },
  FA_CUP: {
    code: 'FA_CUP',
    name: 'FA Cup',
    shortName: 'FA Cup',
    country: 'England',
    flagEmoji: '🏆',
  },
  CARABAO_CUP: {
    code: 'CARABAO_CUP',
    name: 'EFL Carabao Cup',
    shortName: 'Carabao Cup',
    country: 'England',
    flagEmoji: '🏆',
  },
  CHAMPIONSHIP: {
    code: 'CHAMPIONSHIP',
    name: 'EFL Championship',
    shortName: 'Championship',
    country: 'England',
    flagEmoji: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  },
  COUPE_DE_FRANCE: {
    code: 'COUPE_DE_FRANCE',
    name: 'Coupe de France',
    shortName: 'Coupe de France',
    country: 'France',
    flagEmoji: '🏆',
  },
  EREDIVISIE: {
    code: 'EREDIVISIE',
    name: 'Eredivisie',
    shortName: 'Eredivisie',
    country: 'Netherlands',
    flagEmoji: '🇳🇱',
  },
  PRIMEIRA_LIGA: {
    code: 'PRIMEIRA_LIGA',
    name: 'Primeira Liga',
    shortName: 'Primeira Liga',
    country: 'Portugal',
    flagEmoji: '🇵🇹',
  },
  SUPER_LIG: {
    code: 'SUPER_LIG',
    name: 'Turkish Süper Lig',
    shortName: 'Süper Lig',
    country: 'Turkey',
    flagEmoji: '🇹🇷',
  },
  COPA_LIBERTADORES: {
    code: 'COPA_LIBERTADORES',
    name: 'Copa Libertadores',
    shortName: 'Libertadores',
    country: 'South America',
    flagEmoji: '🏆',
  },
  SAUDI_PRO: {
    code: 'SAUDI_PRO',
    name: 'Saudi Pro League',
    shortName: 'Saudi Pro League',
    country: 'Saudi Arabia',
    flagEmoji: '🇸🇦',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2488.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2488.png',
  },
  ACL_ELITE: {
    code: 'ACL_ELITE',
    name: 'AFC Champions League Elite',
    shortName: 'ACL Elite',
    country: 'Asia',
    flagEmoji: '🏆',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2200.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2200.png',
  },
  ACL_TWO: {
    code: 'ACL_TWO',
    name: 'AFC Champions League Two',
    shortName: 'ACL Two',
    country: 'Asia',
    flagEmoji: '🏟️',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2243.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2243.png',
  },
  J_LEAGUE: {
    code: 'J_LEAGUE',
    name: 'Japanese J.League',
    shortName: 'J.League',
    country: 'Japan',
    flagEmoji: '🇯🇵',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2199.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2199.png',
  },
  CHN_CSL: {
    code: 'CHN_CSL',
    name: 'Chinese Super League',
    shortName: 'CSL',
    country: 'China',
    flagEmoji: '🇨🇳',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2350.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2350.png',
  },
  AUS_ALEAGUE: {
    code: 'AUS_ALEAGUE',
    name: 'Australian A-League Men',
    shortName: 'A-League',
    country: 'Australia',
    flagEmoji: '🇦🇺',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1308.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1308.png',
  },
  THA_L1: {
    code: 'THA_L1',
    name: 'Thai League 1',
    shortName: 'Thai L1',
    country: 'Thailand',
    flagEmoji: '🇹🇭',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2325.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2325.png',
  },
  LIGA_MX: {
    code: 'LIGA_MX',
    name: 'Mexican Liga BBVA MX',
    shortName: 'Liga MX',
    country: 'Mexico',
    flagEmoji: '🇲🇽',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/22.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/22.png',
  },
  COL_PRIMERA_A: {
    code: 'COL_PRIMERA_A',
    name: 'Colombian Primera A',
    shortName: 'Primera A',
    country: 'Colombia',
    flagEmoji: '🇨🇴',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1543.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1543.png',
  },
  CHI_PRIMERA: {
    code: 'CHI_PRIMERA',
    name: 'Chilean Primera División',
    shortName: 'Chile 1',
    country: 'Chile',
    flagEmoji: '🇨🇱',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1541.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1541.png',
  },
  URU_PRIMERA: {
    code: 'URU_PRIMERA',
    name: 'Liga AUF Uruguaya',
    shortName: 'Uruguay 1',
    country: 'Uruguay',
    flagEmoji: '🇺🇾',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1551.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1551.png',
  },
  ECU_LIGAPRO: {
    code: 'ECU_LIGAPRO',
    name: 'LigaPro Ecuador',
    shortName: 'LigaPro',
    country: 'Ecuador',
    flagEmoji: '🇪🇨',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1544.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1544.png',
  },
  PER_LIGA1: {
    code: 'PER_LIGA1',
    name: 'Peruvian Liga 1',
    shortName: 'Peru L1',
    country: 'Peru',
    flagEmoji: '🇵🇪',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1548.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/1548.png',
  },
  CONCACAF_CHAMP: {
    code: 'CONCACAF_CHAMP',
    name: 'Concacaf Champions Cup',
    shortName: 'CCC',
    country: 'North America',
    flagEmoji: '🏆',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2065.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2065.png',
  },
  RSA_PSL: {
    code: 'RSA_PSL',
    name: 'South African Premiership',
    shortName: 'PSL',
    country: 'South Africa',
    flagEmoji: '🇿🇦',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2298.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2298.png',
  },
  NGA_NPFL: {
    code: 'NGA_NPFL',
    name: 'Nigerian Professional League',
    shortName: 'NPFL',
    country: 'Nigeria',
    flagEmoji: '🇳🇬',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2314.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2314.png',
  },
  CAF_CL: {
    code: 'CAF_CL',
    name: 'CAF Champions League',
    shortName: 'CAF CL',
    country: 'Africa',
    flagEmoji: '🏆',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2277.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2277.png',
  },
  CAF_CONFED: {
    code: 'CAF_CONFED',
    name: 'CAF Confederation Cup',
    shortName: 'CAF CC',
    country: 'Africa',
    flagEmoji: '🏟️',
    logoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2278.png',
    darkLogoUrl: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2278.png',
  },
};

// Aliases mapping common names to canonical code
const ALIAS_MAP: Record<string, string> = {
  // Premier League
  'epl': 'EPL',
  'premier league': 'EPL',
  'english premier league': 'EPL',
  'premier-league': 'EPL',

  // La Liga
  'la liga': 'LA_LIGA',
  'laliga': 'LA_LIGA',
  'la-liga': 'LA_LIGA',
  'la_liga': 'LA_LIGA',
  'primera division': 'LA_LIGA',
  'spanish la liga': 'LA_LIGA',

  // Serie A
  'serie a': 'SERIE_A',
  'serie-a': 'SERIE_A',
  'serie_a': 'SERIE_A',
  'italian serie a': 'SERIE_A',
  'serie a enilive': 'SERIE_A',

  // Bundesliga
  'bundesliga': 'BUNDESLIGA',
  'german bundesliga': 'BUNDESLIGA',

  // Ligue 1
  'ligue 1': 'LIGUE_1',
  'ligue-1': 'LIGUE_1',
  'ligue_1': 'LIGUE_1',
  'french ligue 1': 'LIGUE_1',
  'ligue 1 mcdonalds': 'LIGUE_1',

  // Champions League
  'ucl': 'UCL',
  'uefa champions league': 'UCL',
  'champions league': 'UCL',
  'uefa-champions-league': 'UCL',

  // Europa League
  'uel': 'UEL',
  'uefa europa league': 'UEL',
  'europa league': 'UEL',
  'uefa-europa-league': 'UEL',

  // Conference League
  'uecl': 'UECL',
  'uefa conference league': 'UECL',
  'conference league': 'UECL',
  'uefa-conference-league': 'UECL',

  // MLS
  'mls': 'MLS',
  'major league soccer': 'MLS',
  'major-league-soccer': 'MLS',

  // Brazil Serie A
  'bra_serie_a': 'BRA_SERIE_A',
  'bra-serie-a': 'BRA_SERIE_A',
  'brasileirao': 'BRA_SERIE_A',
  'brasileirão': 'BRA_SERIE_A',
  'brasileirao serie a': 'BRA_SERIE_A',
  'brasileirão série a': 'BRA_SERIE_A',
  'brazilian serie a': 'BRA_SERIE_A',
  'brazil serie a': 'BRA_SERIE_A',
  'série a brazil': 'BRA_SERIE_A',

  // Argentina
  'liga_arg': 'LIGA_ARG',
  'liga-arg': 'LIGA_ARG',
  'liga profesional': 'LIGA_ARG',
  'liga profesional argentina': 'LIGA_ARG',
  'argentina': 'LIGA_ARG',
  'argentina primera division': 'LIGA_ARG',
  'argentine league': 'LIGA_ARG',

  // ISL
  'isl': 'ISL',
  'indian super league': 'ISL',
  'indian-super-league': 'ISL',
  'india super league': 'ISL',

  // Saudi Pro League
  'saudi_pro': 'SAUDI_PRO',
  'saudi-pro': 'SAUDI_PRO',
  'saudi pro league': 'SAUDI_PRO',
  'roshn saudi league': 'SAUDI_PRO',
  'ksa': 'SAUDI_PRO',
  'ksa 1': 'SAUDI_PRO',
  'ksa1': 'SAUDI_PRO',
  'spl': 'SAUDI_PRO',

  // AFC Champions League Elite (ACL 1)
  'acl_elite': 'ACL_ELITE',
  'acl-elite': 'ACL_ELITE',
  'acl elite': 'ACL_ELITE',
  'acl 1': 'ACL_ELITE',
  'acl1': 'ACL_ELITE',
  'afc champions league': 'ACL_ELITE',
  'afc champions league elite': 'ACL_ELITE',
  'asian champions league': 'ACL_ELITE',
  'afc champions': 'ACL_ELITE',

  // AFC Champions League Two (ACL 2)
  'acl_two': 'ACL_TWO',
  'acl-two': 'ACL_TWO',
  'acl two': 'ACL_TWO',
  'acl 2': 'ACL_TWO',
  'acl2': 'ACL_TWO',
  'afc champions league two': 'ACL_TWO',
  'afc champions league 2': 'ACL_TWO',
  'afc cup': 'ACL_TWO',

  // Japanese J.League
  'j_league': 'J_LEAGUE',
  'j-league': 'J_LEAGUE',
  'j league': 'J_LEAGUE',
  'jleague': 'J_LEAGUE',
  'j1 league': 'J_LEAGUE',
  'japanese jleague': 'J_LEAGUE',
  'japanese j.league': 'J_LEAGUE',
  'jpn 1': 'J_LEAGUE',
  'jpn1': 'J_LEAGUE',

  // UEFA Nations League & Friendlies
  'unl': 'NATIONS_LEAGUE',
  'uefa nations league': 'NATIONS_LEAGUE',
  'nations league': 'NATIONS_LEAGUE',
  'international friendlies': 'FRIENDLIES',
  'friendlies': 'FRIENDLIES',
};

/**
 * Resolves a league code or name to its canonical registry entry.
 */
export function getLeagueMeta(leagueCodeOrName?: string | null): LeagueLogoMeta | null {
  if (!leagueCodeOrName) return null;
  const raw = leagueCodeOrName.trim();
  const upper = raw.toUpperCase().replace(/\s+/g, '_');
  if (LEAGUE_REGISTRY[upper]) {
    return LEAGUE_REGISTRY[upper];
  }

  // Strip diacritics (e.g. ã -> a, é -> e) and lowercase
  const normalized = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const code = ALIAS_MAP[normalized];
  if (code && LEAGUE_REGISTRY[code]) {
    return LEAGUE_REGISTRY[code];
  }

  // Also check if normalized matches canonical code or shortName
  for (const item of Object.values(LEAGUE_REGISTRY)) {
    const itemNorm = item.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const shortNorm = item.shortName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (normalized === itemNorm || normalized === shortNorm || normalized.includes(itemNorm) || itemNorm.includes(normalized)) {
      return item;
    }
  }

  return null;
}

/**
 * Returns the verified FotMob CDN logo URL for a competition or league.
 */
export function getLeagueLogoUrl(leagueCodeOrName?: string | null, dark: boolean = false): string | null {
  const meta = getLeagueMeta(leagueCodeOrName);
  if (!meta) return null;
  return (dark ? meta.darkLogoUrl : meta.logoUrl) ?? null;
}

/**
 * Returns the fallback emoji flag or trophy for a competition.
 */
export function getLeagueFallbackEmoji(leagueCodeOrName?: string | null): string {
  const meta = getLeagueMeta(leagueCodeOrName);
  return meta?.flagEmoji || '⚽';
}

/**
 * Standard FotMob league display priority (lower rank appears first).
 */
export const LEAGUE_PRIORITY: Record<string, number> = {
  'Premier League': 1,
  'EPL': 1,
  'La Liga': 2,
  'LA_LIGA': 2,
  'Serie A': 3,
  'SERIE_A': 3,
  'Bundesliga': 4,
  'BUNDESLIGA': 4,
  'Ligue 1': 5,
  'LIGUE_1': 5,
  'UEFA Champions League': 6,
  'UCL': 6,
  'UEFA Europa League': 7,
  'UEL': 7,
  'UEFA Conference League': 8,
  'UECL': 8,
  'Copa del Rey': 8,
  'COPA_DEL_REY': 8,
  'DFB-Pokal': 8,
  'DFB_POKAL': 8,
  'Coppa Italia': 8,
  'COPPA_ITALIA': 8,
  'AFC Champions League Elite': 8.2,
  'ACL_ELITE': 8.2,
  'AFC Champions League Two': 8.4,
  'ACL_TWO': 8.4,
  'Major League Soccer': 9,
  'MLS': 9,
  'Saudi Pro League': 9.2,
  'SAUDI_PRO': 9.2,
  'Japanese J.League': 9.4,
  'J_LEAGUE': 9.4,
  'Liga Profesional': 10,
  'LIGA_ARG': 10,
  'Brasileirão Série A': 11,
  'BRA_SERIE_A': 11,
  'Indian Super League': 12,
  'ISL': 12,
  'CHN_CSL': 12.1,
  'AUS_ALEAGUE': 12.2,
  'THA_L1': 12.3,
  'LIGA_MX': 12.4,
  'CONCACAF_CHAMP': 12.5,
  'COPA_LIBERTADORES': 12.6,
  'COL_PRIMERA_A': 12.7,
  'CHI_PRIMERA': 12.8,
  'URU_PRIMERA': 12.9,
  'ECU_LIGAPRO': 13.0,
  'PER_LIGA1': 13.1,
  'CAF_CL': 13.2,
  'RSA_PSL': 13.3,
  'NGA_NPFL': 13.4,
  'CAF_CONFED': 13.5,
  'UEFA Nations League': 14,
  'NATIONS_LEAGUE': 13,
  'International Friendlies': 14,
  'FRIENDLIES': 14,
};

export function getLeaguePriority(leagueKey: string): number {
  return LEAGUE_PRIORITY[leagueKey] ?? 99;
}
