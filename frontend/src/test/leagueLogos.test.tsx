import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { getLeagueMeta, getLeagueLogoUrl, getLeagueFallbackEmoji } from '../lib/leagueLogos';
import { getLeagueMeta as getExplorerLeagueMeta } from '../pages/MatchExplorerPage';
import { LeagueLogo } from '../components/common/LeagueLogo';

describe('Competition & League Logos Registry', () => {
  it('resolves authentic FotMob CDN URLs for all 10 major competitions', () => {
    // 1. Premier League
    expect(getLeagueLogoUrl('EPL')).toBe('https://images.fotmob.com/image_resources/logo/leaguelogo/47.png');
    // 2. La Liga
    expect(getLeagueLogoUrl('LA_LIGA')).toBe('https://images.fotmob.com/image_resources/logo/leaguelogo/87.png');
    // 3. Serie A
    expect(getLeagueLogoUrl('SERIE_A')).toBe('https://images.fotmob.com/image_resources/logo/leaguelogo/55.png');
    // 4. Bundesliga
    expect(getLeagueLogoUrl('BUNDESLIGA')).toBe('https://images.fotmob.com/image_resources/logo/leaguelogo/54.png');
    // 5. Ligue 1
    expect(getLeagueLogoUrl('LIGUE_1')).toBe('https://images.fotmob.com/image_resources/logo/leaguelogo/53.png');
    // 6. UCL
    expect(getLeagueLogoUrl('UCL')).toBe('https://images.fotmob.com/image_resources/logo/leaguelogo/42.png');
    // 7. MLS
    expect(getLeagueLogoUrl('MLS')).toBe('https://images.fotmob.com/image_resources/logo/leaguelogo/130.png');
    // 8. Brazil Serie A
    expect(getLeagueLogoUrl('BRA_SERIE_A')).toBe('https://images.fotmob.com/image_resources/logo/leaguelogo/268.png');
    // 9. Argentina Liga Profesional
    expect(getLeagueLogoUrl('LIGA_ARG')).toBe('https://images.fotmob.com/image_resources/logo/leaguelogo/112.png');
    // 10. Indian Super League (ISL)
    expect(getLeagueLogoUrl('ISL')).toBe('https://images.fotmob.com/image_resources/logo/leaguelogo/9478.png');
    // 11. Saudi Pro League, ACL Elite, ACL Two & Japanese J.League
    expect(getLeagueLogoUrl('SAUDI_PRO')).toBe('https://a.espncdn.com/i/leaguelogos/soccer/500/2488.png');
    expect(getLeagueLogoUrl('ACL_ELITE')).toBe('https://a.espncdn.com/i/leaguelogos/soccer/500/2200.png');
    expect(getLeagueLogoUrl('ACL_TWO')).toBe('https://a.espncdn.com/i/leaguelogos/soccer/500/2243.png');
    expect(getLeagueLogoUrl('J_LEAGUE')).toBe('https://a.espncdn.com/i/leaguelogos/soccer/500/2199.png');
  });

  it('resolves natural language league aliases and variations', () => {
    expect(getLeagueLogoUrl('Premier League')).toContain('47.png');
    expect(getLeagueLogoUrl('Spanish La Liga')).toContain('87.png');
    expect(getLeagueLogoUrl('Indian Super League')).toContain('9478.png');
    expect(getLeagueLogoUrl('Major League Soccer')).toContain('130.png');
    expect(getLeagueLogoUrl('Brasileirão Série A')).toContain('268.png');
    expect(getLeagueLogoUrl('Liga Profesional')).toContain('112.png');
    expect(getLeagueLogoUrl('Saudi Pro League')).toContain('2488.png');
    expect(getLeagueLogoUrl('AFC Champions League Elite')).toContain('2200.png');
    expect(getLeagueLogoUrl('AFC Champions League Two')).toContain('2243.png');
    expect(getLeagueLogoUrl('Japanese J.League')).toContain('2199.png');
  });

  it('renders LeagueLogo component with image for registered competition', () => {
    render(<LeagueLogo league="EPL" size="lg" />);
    const img = screen.getByRole('img');
    expect(img).toBeInTheDocument();
    expect(img.getAttribute('src')).toBe('https://images.fotmob.com/image_resources/logo/leaguelogo/47.png');
  });

  it('gracefully renders fallback emoji when competition is unmapped or unknown', () => {
    render(<LeagueLogo league="Unknown League" size="md" />);
    const span = screen.getByRole('img');
    expect(span).toHaveTextContent('⚽');
  });

  it('classifies ACL Elite, ACL Two, Saudi Pro, J.League, and Brasileirao accurately without UCL/Serie A collisions', () => {
    expect(getExplorerLeagueMeta('AFC Champions League Elite').name).toBe('AFC Champions League Elite');
    expect(getExplorerLeagueMeta('AFC Champions League Two').name).toBe('AFC Champions League Two');
    expect(getExplorerLeagueMeta('ACL_TWO').country).toBe('Asia');
    expect(getExplorerLeagueMeta('BRA_SERIE_A').name).toBe('Brasileirão Série A');
    expect(getExplorerLeagueMeta('SAUDI_PRO').name).toBe('Saudi Pro League');
    expect(getExplorerLeagueMeta('J_LEAGUE').name).toBe('Japanese J.League');
  });
});
