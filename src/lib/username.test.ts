import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LENGTH,
  buildCharset,
  computeBackoffSeconds,
  estimateKeyspace,
  generateCandidateUsername,
  parseDiscordAttemptResponse,
  sanitizeAffix,
  validateDiscordUsername,
} from './username';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('default length is 4 characters', () => {
  assert.equal(DEFAULT_LENGTH, 4);
});

test('validateDiscordUsername accepts valid usernames and normalizes casing/whitespace', () => {
  const res = validateDiscordUsername('  Ab_9.x  ');
  assert.equal(res.valid, true);
  assert.equal(res.normalized, 'ab_9.x');
});

test('validateDiscordUsername rejects too short, too long, invalid chars, and double dots', () => {
  assert.equal(validateDiscordUsername('a').valid, false);
  assert.equal(validateDiscordUsername('a'.repeat(33)).valid, false);
  assert.equal(validateDiscordUsername('ab..cd').valid, false);
  assert.equal(validateDiscordUsername('ab-cd').valid, false);
  assert.equal(validateDiscordUsername('ab cd').valid, false);
});

test('generateCandidateUsername respects default 4-char length and charset', () => {
  const rng = createSeededRng(42);
  const config = {
    length: 4,
    charset: { letters: true, digits: true, underscore: false, dot: false },
    pronounceable: false,
    prefix: '',
    suffix: '',
  };

  for (let i = 0; i < 30; i++) {
    const candidate = generateCandidateUsername(config, undefined, rng);
    assert.ok(candidate, 'expected a candidate');
    assert.equal(candidate.length, 4);
    assert.match(candidate, /^[a-z0-9]{4}$/);
  }
});

test('generateCandidateUsername never emits consecutive dots even with dot enabled', () => {
  const rng = createSeededRng(1234);
  const config = {
    length: 4,
    charset: { letters: false, digits: false, underscore: true, dot: true },
    pronounceable: false,
    prefix: '.',
    suffix: '.',
  };

  for (let i = 0; i < 20; i++) {
    const candidate = generateCandidateUsername(config, undefined, rng);
    assert.ok(candidate);
    assert.equal(candidate.length, 4);
    assert.equal(candidate.includes('..'), false);
    assert.equal(validateDiscordUsername(candidate).valid, true);
  }
});

test('generateCandidateUsername supports prefix, suffix, and exclusion set', () => {
  const rng = createSeededRng(7);
  const config = {
    length: 5,
    charset: { letters: true, digits: false, underscore: false, dot: false },
    pronounceable: false,
    prefix: 'kx',
    suffix: '9',
  };
  const seen = new Set<string>();
  const first = generateCandidateUsername(config, seen, rng);
  assert.ok(first);
  assert.ok(first.startsWith('kx'));
  assert.ok(first.endsWith('9'));
  assert.equal(first.length, 5);
  seen.add(first);

  const second = generateCandidateUsername(config, seen, rng);
  assert.ok(second);
  assert.notEqual(second, first);
});

test('generateCandidateUsername returns null when no charset is enabled or prefix+suffix exceeds length', () => {
  assert.equal(
    generateCandidateUsername({
      length: 4,
      charset: { letters: false, digits: false, underscore: false, dot: false },
      pronounceable: false,
      prefix: '',
      suffix: '',
    }),
    null
  );

  assert.equal(
    generateCandidateUsername({
      length: 3,
      charset: { letters: true, digits: false, underscore: false, dot: false },
      pronounceable: false,
      prefix: 'ab',
      suffix: 'cd',
    }),
    null
  );
});

test('generateCandidateUsername supports pronounceable CVCV pattern', () => {
  const rng = createSeededRng(99);
  const candidate = generateCandidateUsername(
    {
      length: 4,
      charset: { letters: true, digits: false, underscore: false, dot: false },
      pronounceable: true,
      prefix: '',
      suffix: '',
    },
    undefined,
    rng
  );
  assert.ok(candidate);
  assert.equal(candidate.length, 4);
  assert.match(candidate, /^[bcdfghjklmnpqrstvwxz][aeiouy][bcdfghjklmnpqrstvwxz][aeiouy]$/);
});

test('sanitizeAffix strips unsupported characters and collapses double dots', () => {
  assert.equal(sanitizeAffix('AB..1-2!_'), 'ab.12_');
});

test('buildCharset and estimateKeyspace compute expected counts', () => {
  assert.equal(
    buildCharset({ letters: true, digits: true, underscore: false, dot: false }).length,
    36
  );
  const count = estimateKeyspace({
    length: 4,
    charset: { letters: true, digits: false, underscore: false, dot: false },
    pronounceable: false,
    prefix: '',
    suffix: '',
  });
  assert.equal(count, 26 ** 4);
});

test('parseDiscordAttemptResponse handles available, taken, rate_limited, 403, and bad responses', () => {
  const available = parseDiscordAttemptResponse(200, { taken: false }, 'zxqp', '2026-01-01T00:00:00.000Z');
  assert.equal(available.status, 'available');

  const taken = parseDiscordAttemptResponse(200, { taken: true }, 'discord', '2026-01-01T00:00:00.000Z');
  assert.equal(taken.status, 'taken');

  const limited = parseDiscordAttemptResponse(429, { retry_after: 4.2 }, 'zxqp', '2026-01-01T00:00:00.000Z');
  assert.equal(limited.status, 'rate_limited');
  assert.equal(limited.retryAfter, 5);

  const blocked = parseDiscordAttemptResponse(403, {}, 'zxqp', '2026-01-01T00:00:00.000Z');
  assert.equal(blocked.status, 'error');

  const unknown = parseDiscordAttemptResponse(502, null, 'zxqp', '2026-01-01T00:00:00.000Z');
  assert.equal(unknown.status, 'error');
});

test('computeBackoffSeconds clamps values safely', () => {
  assert.equal(computeBackoffSeconds(undefined), 5);
  assert.equal(computeBackoffSeconds(0.2), 1);
  assert.equal(computeBackoffSeconds(300), 120);
  assert.equal(computeBackoffSeconds('3.1'), 4);
});
