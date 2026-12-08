const ESPN_BASE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';

function normalizeHex(raw, fallback) {
  if (!raw) return fallback;
  const c = String(raw).trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(c)) return `#${c.toLowerCase()}`;
  return fallback;
}

export function getDemoMeta() {
  return {
    id: '999000',
    phase: 'demo',
    statusDetail: 'CARTRIDGE #999000',
    venue: 'TD Garden (8-Bit Edition)',
    away: {
      abbr: 'LAL',
      name: 'Los Angeles Lakers',
      shortName: 'Lakers',
      score: '114',
      color: '#7c3aed',
      record: '48-22',
    },
    home: {
      abbr: 'BOS',
      name: 'Boston Celtics',
      shortName: 'Celtics',
      score: '116',
      color: '#16a34a',
      record: '52-18',
    },
  };
}

export async function fetchGameMeta(eventId) {
  const cleanId = String(eventId || '').trim();
  if (cleanId === '999000' || cleanId === 'demo') {
    return getDemoMeta();
  }
  if (!/^\d{6,14}$/.test(cleanId)) {
    return null;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`${ESPN_BASE}/summary?event=${cleanId}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    const data = await res.json();
    const comp = data?.header?.competitions?.[0];
    const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
    const homeRaw = competitors.find((c) => c.homeAway === 'home') || competitors[0];
    const awayRaw = competitors.find((c) => c.homeAway === 'away') || competitors[1];
    if (!homeRaw || !awayRaw) return null;

    const parseSide = (raw, fallbackColor) => {
      const t = raw?.team || {};
      const rec =
        (Array.isArray(raw?.records) && raw.records[0]?.summary) ||
        (Array.isArray(raw?.record) && raw.record[0]?.summary) ||
        '';
      return {
        abbr: String(t.abbreviation || 'NBA'),
        name: String(t.displayName || t.name || 'NBA Team'),
        shortName: String(t.shortDisplayName || t.name || 'Team'),
        score: String(raw?.score ?? '0'),
        color: normalizeHex(t.color, fallbackColor),
        record: String(rec),
      };
    };

    const away = parseSide(awayRaw, '#e11d48');
    const home = parseSide(homeRaw, '#2563eb');

    // Enrich team colors from boxscore if header lacked them
    const boxPlayers = Array.isArray(data?.boxscore?.players) ? data.boxscore.players : [];
    for (const bp of boxPlayers) {
      const abbr = bp?.team?.abbreviation;
      if (abbr === away.abbr && bp?.team?.color) away.color = normalizeHex(bp.team.color, away.color);
      if (abbr === home.abbr && bp?.team?.color) home.color = normalizeHex(bp.team.color, home.color);
    }

    const status = comp?.status?.type || {};
    const phase = status.state === 'in' ? 'in' : status.state === 'post' ? 'post' : 'pre';
    const statusDetail = String(status.shortDetail || status.detail || status.description || '');
    const venue = String(data?.gameInfo?.venue?.fullName || 'NBA Arena');

    return {
      id: cleanId,
      phase,
      statusDetail,
      venue,
      away,
      home,
    };
  } catch {
    return null;
  }
}

export function buildOgCopy(meta) {
  if (!meta) {
    return {
      title: 'HOOPBIT.TV — 8-Bit Live NBA Broadcast',
      description:
        'Watch live NBA games & replays in 8-bit arcade style with shot coordinates, live stats, and Quad-Box RedZone.',
    };
  }

  const { away, home, phase, statusDetail } = meta;

  if (phase === 'in') {
    return {
      title: `🔴 LIVE: ${away.abbr} ${away.score} @ ${home.abbr} ${home.score} (${statusDetail}) — HOOPBIT.TV`,
      description: `Watch ${away.name} at ${home.name} live in 8-bit arcade style with real-time shot arcs & stats on HOOPBIT.TV!`,
    };
  }
  if (phase === 'post') {
    return {
      title: `FINAL: ${away.abbr} ${away.score} @ ${home.abbr} ${home.score} — 8-Bit Replay | HOOPBIT.TV`,
      description: `Replay ${away.name} at ${home.name} play-by-play in 8-bit pixel art on HOOPBIT.TV.`,
    };
  }
  if (phase === 'demo') {
    return {
      title: `${away.abbr} @ ${home.abbr} — 8-Bit Classic Demo #999000 | HOOPBIT.TV`,
      description: `Watch ${away.shortName} @ ${home.shortName} crunch-time classic in 8-bit arcade style on HOOPBIT.TV.`,
    };
  }
  return {
    title: `${away.abbr} @ ${home.abbr} (${statusDetail || 'Upcoming'}) — HOOPBIT.TV`,
    description: `Watch ${away.name} at ${home.name} in 8-bit live NBA broadcast style on HOOPBIT.TV.`,
  };
}
