import { ImageResponse } from '@vercel/og';
import { fetchGameMeta, getDemoMeta } from './_gameMeta.js';

export const config = {
  runtime: 'edge',
};

function el(type, style, children) {
  return {
    type,
    props: {
      style,
      children,
    },
  };
}

export default async function handler(req) {
  const { searchParams } = new URL(req.url);
  const eventId = searchParams.get('event') || '999000';
  const meta = (await fetchGameMeta(eventId)) || getDemoMeta();

  const isLive = meta.phase === 'in';
  const isPost = meta.phase === 'post';
  const isDemo = meta.phase === 'demo';
  const isPre = meta.phase === 'pre';

  const statusBg = isLive
    ? '#dc2626'
    : isDemo
      ? '#0e7490'
      : isPost
        ? '#1e293b'
        : '#312e81';
  const statusBorder = isLive
    ? '#fca5a5'
    : isDemo
      ? '#38bdf8'
      : isPost
        ? '#64748b'
        : '#818cf8';
  const statusText = isLive
    ? `LIVE  •  ${meta.statusDetail.toUpperCase()}`
    : isDemo
      ? '8-BIT CLASSIC DEMO #999000'
      : isPost
        ? 'FINAL  •  8-BIT REPLAY'
        : `PREGAME  •  ${meta.statusDetail.toUpperCase()}`;

  const cacheControl = isPost
    ? 'public, s-maxage=3600, stale-while-revalidate=86400'
    : isLive
      ? 'public, s-maxage=15, stale-while-revalidate=30'
      : 'public, s-maxage=60, stale-while-revalidate=300';

  const tree = el(
    'div',
    {
      width: '1200px',
      height: '630px',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      backgroundColor: '#0b0e18',
      color: '#f8fafc',
      fontFamily: 'sans-serif',
      position: 'relative',
      overflow: 'hidden',
    },
    [
      // Top team-color split bar
      el('div', { display: 'flex', width: '1200px', height: '14px' }, [
        el('div', { display: 'flex', flex: 1, backgroundColor: meta.away.color }, null),
        el('div', { display: 'flex', flex: 1, backgroundColor: meta.home.color }, null),
      ]),

      // Header row: Brand + Live/Status pill
      el(
        'div',
        {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '28px 54px 0 54px',
        },
        [
          el('div', { display: 'flex', alignItems: 'center', gap: '16px' }, [
            el(
              'div',
              {
                width: '30px',
                height: '30px',
                backgroundColor: '#ea580c',
                border: '4px solid #fdba74',
                borderRadius: '4px',
                display: 'flex',
              },
              null
            ),
            el(
              'div',
              {
                fontSize: '34px',
                fontWeight: 900,
                color: '#facc15',
                letterSpacing: '3px',
                display: 'flex',
              },
              'HOOPBIT.TV'
            ),
          ]),

          el(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              backgroundColor: statusBg,
              border: `3px solid ${statusBorder}`,
              borderRadius: '8px',
              padding: '10px 22px',
              fontSize: '24px',
              fontWeight: 800,
              color: '#ffffff',
              letterSpacing: '1px',
            },
            [
              ...(isLive
                ? [
                    el(
                      'div',
                      {
                        width: '16px',
                        height: '16px',
                        borderRadius: '999px',
                        backgroundColor: '#ffffff',
                        display: 'flex',
                      },
                      null
                    ),
                  ]
                : []),
              el('span', { display: 'flex' }, statusText),
            ]
          ),
        ]
      ),

      // Main 8-bit Broadcast Scoreboard Centerpiece
      el(
        'div',
        {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 54px',
          gap: '24px',
        },
        [
          // AWAY CARD
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              flex: 1,
              backgroundColor: '#12182b',
              border: `4px solid ${meta.away.color}`,
              borderRadius: '14px',
              padding: '32px 24px',
            },
            [
              el(
                'div',
                {
                  fontSize: '22px',
                  fontWeight: 700,
                  color: '#94a3b8',
                  letterSpacing: '2px',
                  display: 'flex',
                },
                meta.away.record ? `AWAY • ${meta.away.record}` : 'AWAY'
              ),
              el(
                'div',
                {
                  fontSize: '84px',
                  fontWeight: 900,
                  color: '#ffffff',
                  marginTop: '6px',
                  lineHeight: 1,
                  display: 'flex',
                },
                meta.away.abbr
              ),
              el(
                'div',
                {
                  fontSize: '28px',
                  fontWeight: 700,
                  color: '#cbd5e1',
                  marginTop: '8px',
                  display: 'flex',
                },
                meta.away.shortName
              ),
              ...(!isPre
                ? [
                    el(
                      'div',
                      {
                        fontSize: '88px',
                        fontWeight: 900,
                        color: '#facc15',
                        marginTop: '14px',
                        lineHeight: 1,
                        display: 'flex',
                      },
                      meta.away.score
                    ),
                  ]
                : []),
            ]
          ),

          // CENTER VS / AT DIVIDER
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100px',
            },
            [
              el(
                'div',
                {
                  fontSize: '42px',
                  fontWeight: 900,
                  color: '#38bdf8',
                  display: 'flex',
                },
                '@'
              ),
            ]
          ),

          // HOME CARD
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              flex: 1,
              backgroundColor: '#12182b',
              border: `4px solid ${meta.home.color}`,
              borderRadius: '14px',
              padding: '32px 24px',
            },
            [
              el(
                'div',
                {
                  fontSize: '22px',
                  fontWeight: 700,
                  color: '#94a3b8',
                  letterSpacing: '2px',
                  display: 'flex',
                },
                meta.home.record ? `HOME • ${meta.home.record}` : 'HOME'
              ),
              el(
                'div',
                {
                  fontSize: '84px',
                  fontWeight: 900,
                  color: '#ffffff',
                  marginTop: '6px',
                  lineHeight: 1,
                  display: 'flex',
                },
                meta.home.abbr
              ),
              el(
                'div',
                {
                  fontSize: '28px',
                  fontWeight: 700,
                  color: '#cbd5e1',
                  marginTop: '8px',
                  display: 'flex',
                },
                meta.home.shortName
              ),
              ...(!isPre
                ? [
                    el(
                      'div',
                      {
                        fontSize: '88px',
                        fontWeight: 900,
                        color: '#facc15',
                        marginTop: '14px',
                        lineHeight: 1,
                        display: 'flex',
                      },
                      meta.home.score
                    ),
                  ]
                : []),
            ]
          ),
        ]
      ),

      // Bottom retro hardwood floor strip + arena footer
      el('div', { display: 'flex', flexDirection: 'column', width: '1200px' }, [
        el('div', { display: 'flex', width: '1200px', height: '8px', backgroundColor: '#d99b52' }, null),
        el(
          'div',
          {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#070b14',
            padding: '18px 54px',
            fontSize: '22px',
            fontWeight: 700,
            color: '#94a3b8',
          },
          [
            el('span', { display: 'flex' }, meta.venue),
            el(
              'span',
              { color: '#38bdf8', display: 'flex' },
              '8-BIT LIVE PLAY-BY-PLAY • HOOPBIT.KENNOH.XYZ'
            ),
          ]
        ),
      ]),
    ]
  );

  return new ImageResponse(tree, {
    width: 1200,
    height: 630,
    headers: {
      'Cache-Control': cacheControl,
    },
  });
}
