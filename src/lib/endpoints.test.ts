import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISCORD_DIRECT_URL,
  buildEndpointPool,
  getAvailableEndpoints,
  getSoonestCooldownSeconds,
  parseRelayUrls,
} from './endpoints';

test('parseRelayUrls keeps valid https/localhost URLs and rejects invalid or insecure hosts', () => {
  const result = parseRelayUrls(
    'https://relay1.example.com/api/check,\nhttps://relay1.example.com/api/check/;\nhttp://insecure.example.com/api/check\njavascript:alert(1)\nhttp://localhost:3001/api/check\nnot-a-url'
  );
  assert.deepEqual(result, [
    'https://relay1.example.com/api/check',
    'http://localhost:3001/api/check',
  ]);
});

test('buildEndpointPool includes direct browser Discord IP, local /api/check, and custom relays', () => {
  const pool = buildEndpointPool('https://r1.vercel.app/api/check');
  assert.deepEqual(
    pool.map((p) => ({ url: p.url, kind: p.kind })),
    [
      { url: DISCORD_DIRECT_URL, kind: 'direct' },
      { url: '/api/check', kind: 'local' },
      { url: 'https://r1.vercel.app/api/check', kind: 'relay' },
    ]
  );
});

test('getAvailableEndpoints and getSoonestCooldownSeconds isolate cooled-down servers', () => {
  const now = 10_000;
  const states = [
    { url: DISCORD_DIRECT_URL, kind: 'direct' as const, cooldownUntil: 15_000 },
    { url: '/api/check', kind: 'local' as const, cooldownUntil: 9_000 },
  ];
  assert.equal(getAvailableEndpoints(states, now).length, 1);
  assert.equal(getAvailableEndpoints(states, now)[0].url, '/api/check');

  const allBlocked = [
    { url: DISCORD_DIRECT_URL, kind: 'direct' as const, cooldownUntil: 18_000 },
    { url: '/api/check', kind: 'local' as const, cooldownUntil: 13_200 },
  ];
  assert.equal(getSoonestCooldownSeconds(allBlocked, now), 4);
});
