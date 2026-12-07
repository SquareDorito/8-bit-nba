import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  classifyPlayKind,
  clearFeedCache,
  fetchGameSnapshot,
  getAttackingSide,
  isValidHalfCourtCoord,
  mapHalfCourtToFullCourt,
  normalizeEspnSummary,
  resolveTeamColors,
} from '../espnProvider';
import type { TeamMeta } from '../types';

describe('espnProvider', () => {
  it('filters ESPN sentinel coordinates and accepts real court coords', () => {
    expect(isValidHalfCourtCoord({ x: -214748340, y: -214748365 })).toBe(false);
    expect(isValidHalfCourtCoord(null)).toBe(false);
    expect(isValidHalfCourtCoord({ x: 25, y: 0 })).toBe(true);
    expect(isValidHalfCourtCoord({ x: 48, y: 2 })).toBe(true);
  });

  it('maps half-court coords onto left and right baskets consistently', () => {
    // Rim dunk at (25, 0)
    const leftDunk = mapHalfCourtToFullCourt({ x: 25, y: 0 }, 'left');
    expect(leftDunk.x).toBeCloseTo(5.25, 2);
    expect(leftDunk.y).toBeCloseTo(25, 2);

    const rightDunk = mapHalfCourtToFullCourt({ x: 25, y: 0 }, 'right');
    expect(rightDunk.x).toBeCloseTo(88.75, 2);
    expect(rightDunk.y).toBeCloseTo(25, 2);

    // Corner 3 at (48, 2)
    const rightCorner = mapHalfCourtToFullCourt({ x: 48, y: 2 }, 'right');
    expect(rightCorner.x).toBeCloseTo(86.75, 2);
    expect(rightCorner.y).toBeCloseTo(48, 2);
  });

  it('switches attacking sides at halftime', () => {
    expect(getAttackingSide(true, 1)).toBe('left');
    expect(getAttackingSide(false, 1)).toBe('right');
    expect(getAttackingSide(true, 3)).toBe('right');
    expect(getAttackingSide(false, 3)).toBe('left');
  });

  it('classifies rich NBA play types accurately', () => {
    expect(
      classifyPlayKind({
        typeText: 'Running Alley Oop Dunk Shot',
        text: 'Ryan Dunn makes 1-foot dunk (Devin Booker assists)',
        shootingPlay: true,
        scoringPlay: true,
        scoreValue: 2,
      })
    ).toBe('alley_oop');

    expect(
      classifyPlayKind({
        typeText: 'Driving Layup Shot',
        text: "Ryan Dunn blocks Alperen Sengun's 2-foot driving layup",
        shootingPlay: true,
        scoringPlay: false,
        scoreValue: 0,
      })
    ).toBe('block');

    expect(
      classifyPlayKind({
        typeText: 'Bad Pass\nTurnover',
        text: 'Devin Booker bad pass turnover (Reed Sheppard steals)',
        shootingPlay: false,
        scoringPlay: false,
        scoreValue: 0,
      })
    ).toBe('steal');

    expect(
      classifyPlayKind({
        typeText: 'Pullup Jump Shot',
        text: 'Miles Bridges makes 24-foot three pointer',
        shootingPlay: true,
        scoringPlay: true,
        scoreValue: 3,
      })
    ).toBe('shot_3');

    expect(
      classifyPlayKind({
        typeText: 'Substitution',
        text: 'Tari Eason enters the game for Jabari Smith Jr.',
        shootingPlay: false,
        scoringPlay: false,
        scoreValue: 0,
      })
    ).toBe('substitution');
  });

  it('resolves clashing jersey colors to maintain 8-bit contrast', () => {
    const base: TeamMeta = {
      id: '1',
      abbr: 'A',
      name: 'A',
      shortName: 'A',
      color: '#cc0000',
      altColor: '#ffffff',
      isHome: false,
      score: 0,
      linescores: [],
    };
    const res = resolveTeamColors(base, { ...base, id: '2', isHome: true, color: '#ce0e2d' });
    expect(res.awayColor).not.toBe(res.homeColor);
  });

  it('normalizes an ESPN summary fixture with plays, rosters, and win probability', () => {
    const snap = normalizeEspnSummary('test-1', {
      header: {
        competitions: [
          {
            status: { type: { state: 'post', description: 'Final', shortDetail: 'Final' }, period: 4 },
            competitors: [
              { id: '10', homeAway: 'home', score: '102', team: { abbreviation: 'HOU', displayName: 'Houston Rockets', color: 'ce0e2d', alternateColor: '000000' } },
              { id: '21', homeAway: 'away', score: '98', team: { abbreviation: 'PHX', displayName: 'Phoenix Suns', color: '29127a', alternateColor: 'e56020' } },
            ],
          },
        ],
      },
      boxscore: {
        players: [
          {
            team: { id: '10', color: 'ce0e2d', alternateColor: 'ffffff' },
            statistics: [
              {
                labels: ['MIN', 'PTS', 'REB', 'AST', 'FG', '3PT'],
                athletes: [
                  { starter: true, active: true, athlete: { id: 'p1', shortName: 'A. Sengun', jersey: '28', position: { abbreviation: 'C' } }, stats: ['34', '22', '10', '5', '9-15', '1-2'] },
                ],
              },
            ],
          },
        ],
      },
      plays: [
        {
          id: 'pl1',
          period: { number: 1 },
          clock: { displayValue: '11:44' },
          type: { text: 'Jump Shot' },
          text: 'Alperen Sengun makes 17-foot jumper',
          team: { id: '10' },
          scoringPlay: true,
          shootingPlay: true,
          scoreValue: 2,
          awayScore: 0,
          homeScore: 2,
          coordinate: { x: 20, y: 16 },
          participants: [{ athlete: { id: 'p1' } }],
        },
        {
          id: 'pl2',
          period: { number: 1 },
          clock: { displayValue: '11:20' },
          type: { text: 'Free Throw - 1 of 2' },
          text: 'Alperen Sengun makes free throw 1 of 2',
          team: { id: '10' },
          scoringPlay: true,
          shootingPlay: true,
          scoreValue: 1,
          awayScore: 0,
          homeScore: 3,
          coordinate: { x: -214748340, y: -214748365 },
          participants: [{ athlete: { id: 'p1' } }],
        },
      ],
      winprobability: [{ playId: 'pl1', homeWinPercentage: 0.62 }],
    });

    expect(snap.home.abbr).toBe('HOU');
    expect(snap.away.abbr).toBe('PHX');
    expect(snap.plays).toHaveLength(2);
    expect(snap.plays[0].fullCourtCoord?.x).toBeCloseTo(21.25, 2);
    // Free throw sentinel replaced with synthesized FT line coordinate (left hoop -> x=19)
    expect(snap.plays[1].fullCourtCoord).toEqual({ x: 19, y: 25 });
    expect(snap.winProbability[0].homeWinPct).toBe(0.62);
  });

  afterEach(() => {
    clearFeedCache();
    vi.restoreAllMocks();
  });

  it('caches completed game snapshots and deduplicates concurrent fetches', async () => {
    clearFeedCache();
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        header: {
          competitions: [
            {
              status: { type: { state: 'post', description: 'Final', shortDetail: 'Final' }, period: 4 },
              competitors: [
                { id: '1', homeAway: 'home', score: '100', team: { abbreviation: 'BOS', displayName: 'Boston Celtics' } },
                { id: '2', homeAway: 'away', score: '95', team: { abbreviation: 'LAL', displayName: 'LA Lakers' } },
              ],
            },
          ],
        },
        plays: [],
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    // Concurrent calls should deduplicate into a single fetch
    const [a, b] = await Promise.all([
      fetchGameSnapshot('cache-test-1'),
      fetchGameSnapshot('cache-test-1'),
    ]);
    expect(a.home.abbr).toBe('BOS');
    expect(b.away.abbr).toBe('LAL');
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Subsequent call for completed game hits cache immediately (0 additional fetches)
    const c = await fetchGameSnapshot('cache-test-1');
    expect(c.id).toBe('cache-test-1');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
