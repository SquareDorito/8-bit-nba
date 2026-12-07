const ESPN_BASE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawDates = Array.isArray(req.query?.dates) ? req.query.dates[0] : req.query?.dates;
  let query = '';
  if (rawDates) {
    if (!/^\d{8}$/.test(String(rawDates))) {
      return res.status(400).json({ error: 'Invalid dates param (expected YYYYMMDD)' });
    }
    query = `?dates=${rawDates}`;
  }

  try {
    const upstream = await fetch(`${ESPN_BASE}/scoreboard${query}`, {
      headers: { Accept: 'application/json' },
    });

    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: `ESPN returned ${upstream.status}` });
    }

    const data = await upstream.json();
    const events = Array.isArray(data?.events) ? data.events : [];
    const allFinal =
      events.length > 0 &&
      events.every((ev) => ev?.competitions?.[0]?.status?.type?.state === 'post');

    const cacheControl = allFinal
      ? 'public, s-maxage=900, stale-while-revalidate=3600'
      : 'public, s-maxage=10, stale-while-revalidate=20';

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', cacheControl);
    res.setHeader('X-Hoopbit-Source', 'espn-edge-cache');
    return res.status(200).json(data);
  } catch (err) {
    return res.status(502).json({
      error: 'Failed to reach ESPN scoreboard',
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}
