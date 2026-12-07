const ESPN_BASE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawEvent = Array.isArray(req.query?.event) ? req.query.event[0] : req.query?.event;
  if (!rawEvent || !/^\d{6,14}$/.test(String(rawEvent))) {
    return res.status(400).json({ error: 'Invalid event param (expected numeric ESPN event ID)' });
  }

  try {
    const upstream = await fetch(`${ESPN_BASE}/summary?event=${rawEvent}`, {
      headers: { Accept: 'application/json' },
    });

    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: `ESPN returned ${upstream.status}` });
    }

    const data = await upstream.json();
    const state = data?.header?.competitions?.[0]?.status?.type?.state;

    // Final games never change (24h edge cache); live games refresh every 5s across all viewers
    const cacheControl =
      state === 'post'
        ? 'public, s-maxage=86400, stale-while-revalidate=604800'
        : state === 'in'
          ? 'public, s-maxage=5, stale-while-revalidate=10'
          : 'public, s-maxage=20, stale-while-revalidate=40';

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', cacheControl);
    res.setHeader('X-Hoopbit-Source', 'espn-edge-cache');
    return res.status(200).json(data);
  } catch (err) {
    return res.status(502).json({
      error: 'Failed to reach ESPN game summary',
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}
