export type EndpointKind = 'direct' | 'local' | 'relay';

export interface EndpointState {
  url: string;
  kind: EndpointKind;
  cooldownUntil: number;
}

export const DISCORD_DIRECT_URL =
  'https://discord.com/api/v9/unique-username/username-attempt-unauthed';

export function parseRelayUrls(raw: string): string[] {
  const tokens = raw
    .split(/[\n,;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);

  const unique = new Set<string>();
  for (const token of tokens) {
    try {
      const parsed = new URL(token);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        continue;
      }
      if (
        parsed.protocol === 'http:' &&
        parsed.hostname !== 'localhost' &&
        parsed.hostname !== '127.0.0.1'
      ) {
        continue;
      }
      unique.add(parsed.toString().replace(/\/$/, ''));
    } catch {
      // Ignore malformed entries.
    }
  }

  return Array.from(unique);
}

export function buildEndpointPool(customRelaysRaw: string): EndpointState[] {
  const custom = parseRelayUrls(customRelaysRaw);
  return [
    // Direct browser -> Discord uses the visitor's own mobile/Wi-Fi IP (CORS enabled by Discord).
    { url: DISCORD_DIRECT_URL, kind: 'direct', cooldownUntil: 0 },
    // Local server -> Discord uses a distinct server IP as parallel backup.
    { url: '/api/check', kind: 'local', cooldownUntil: 0 },
    ...custom.map((url): EndpointState => ({ url, kind: 'relay', cooldownUntil: 0 })),
  ];
}

export function getAvailableEndpoints(
  states: EndpointState[],
  now = Date.now()
): EndpointState[] {
  return states.filter((entry) => entry.cooldownUntil <= now);
}

export function getSoonestCooldownSeconds(
  states: EndpointState[],
  now = Date.now()
): number {
  if (states.length === 0) return 0;
  let minUntil = Infinity;
  for (const entry of states) {
    if (entry.cooldownUntil < minUntil) {
      minUntil = entry.cooldownUntil;
    }
  }
  if (!Number.isFinite(minUntil) || minUntil <= now) return 0;
  return Math.max(1, Math.ceil((minUntil - now) / 1000));
}
