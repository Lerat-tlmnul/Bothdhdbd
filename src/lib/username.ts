export interface CharsetOptions {
  letters: boolean;
  digits: boolean;
  underscore: boolean;
  dot: boolean;
}

export interface GeneratorConfig {
  length: number;
  charset: CharsetOptions;
  pronounceable: boolean;
  prefix: string;
  suffix: string;
}

export type DiscordCheckStatus =
  | 'available'
  | 'taken'
  | 'rate_limited'
  | 'invalid'
  | 'error';

export interface DiscordCheckResult {
  username: string;
  status: DiscordCheckStatus;
  retryAfter?: number;
  message?: string;
  cached?: boolean;
  checkedAt: string;
}

export interface SavedUsername {
  username: string;
  length: number;
  checkedAt: string;
  source: 'bot' | 'manual';
}

export const MIN_LENGTH = 2;
export const MAX_LENGTH = 32;
export const DEFAULT_LENGTH = 4;
export const QUICK_LENGTHS = [2, 3, 4, 5, 6] as const;

export const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
export const DIGITS = '0123456789';
export const CONSONANTS = 'bcdfghjklmnpqrstvwxz';
export const VOWELS = 'aeiouy';

const DISCORD_USERNAME_REGEX = /^[a-z0-9._]{2,32}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateDiscordUsername(raw: unknown): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  if (typeof raw !== 'string') {
    return {
      valid: false,
      normalized: '',
      error: 'Veuillez saisir un pseudo valide.',
    };
  }

  const normalized = normalizeUsername(raw);

  if (normalized.length < MIN_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `Le pseudo doit contenir au moins ${MIN_LENGTH} caractères.`,
    };
  }

  if (normalized.length > MAX_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `Le pseudo ne peut pas dépasser ${MAX_LENGTH} caractères.`,
    };
  }

  if (!DISCORD_USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Caractères autorisés : lettres minuscules, chiffres, point (.) et tiret bas (_).',
    };
  }

  if (normalized.includes('..')) {
    return {
      valid: false,
      normalized,
      error: 'Deux points consécutifs (..) sont interdits par Discord.',
    };
  }

  return { valid: true, normalized };
}

export function sanitizeAffix(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '')
    .replace(/\.{2,}/g, '.')
    .slice(0, 12);
}

export function clampLength(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_LENGTH;
  return Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, Math.round(value)));
}

export function buildCharset(options: CharsetOptions): string {
  let chars = '';
  if (options.letters) chars += LETTERS;
  if (options.digits) chars += DIGITS;
  if (options.underscore) chars += '_';
  if (options.dot) chars += '.';
  return chars;
}

export function hasActiveCharset(options: CharsetOptions): boolean {
  return options.letters || options.digits || options.underscore || options.dot;
}

export function estimateKeyspace(config: GeneratorConfig): number {
  const length = clampLength(config.length);
  const prefix = sanitizeAffix(config.prefix);
  const suffix = sanitizeAffix(config.suffix);
  const remaining = Math.max(0, length - prefix.length - suffix.length);
  if (remaining === 0) return prefix.length + suffix.length === length ? 1 : 0;

  if (config.pronounceable && config.charset.letters) {
    let total = 1;
    for (let i = 0; i < remaining; i++) {
      total *= i % 2 === 0 ? CONSONANTS.length : VOWELS.length;
    }
    return total;
  }

  const pool = buildCharset(config.charset);
  if (!pool) return 0;
  return Math.pow(pool.length, remaining);
}

export function formatNumberFr(value: number): string {
  if (!Number.isFinite(value) || value > 1e15) {
    return '10¹⁵+';
  }
  return new Intl.NumberFormat('fr-FR').format(Math.round(value));
}

function pickChar(pool: string, rng: () => number): string {
  const index = Math.floor(rng() * pool.length) % pool.length;
  return pool.charAt(index);
}

export function generateCandidateUsername(
  config: GeneratorConfig,
  exclude?: ReadonlySet<string>,
  rng: () => number = Math.random,
  maxAttempts = 80
): string | null {
  const length = clampLength(config.length);
  const prefix = sanitizeAffix(config.prefix);
  const suffix = sanitizeAffix(config.suffix);
  const remaining = length - prefix.length - suffix.length;

  if (remaining < 0) {
    return null;
  }

  if (remaining === 0) {
    const fixed = prefix + suffix;
    const check = validateDiscordUsername(fixed);
    if (!check.valid || (exclude && exclude.has(check.normalized))) {
      return null;
    }
    return check.normalized;
  }

  const pool = buildCharset(config.charset);
  const usePronounceable = config.pronounceable && config.charset.letters;

  if (!usePronounceable && pool.length === 0) {
    return null;
  }

  const nonDotPool = pool.replace(/\./g, '');

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    let middle = '';

    for (let i = 0; i < remaining; i++) {
      const prevChar = i === 0 ? prefix.slice(-1) : middle.slice(-1);
      const nextChar = i === remaining - 1 ? suffix.slice(0, 1) : '';

      if (usePronounceable) {
        const useConsonant = i % 2 === 0;
        middle += pickChar(useConsonant ? CONSONANTS : VOWELS, rng);
      } else {
        const forbidDot = prevChar === '.' || nextChar === '.';
        const activePool = forbidDot && nonDotPool.length > 0 ? nonDotPool : pool;
        middle += pickChar(activePool, rng);
      }
    }

    const candidate = `${prefix}${middle}${suffix}`;
    const validation = validateDiscordUsername(candidate);
    if (!validation.valid) continue;
    if (exclude && exclude.has(validation.normalized)) continue;

    return validation.normalized;
  }

  return null;
}

export function computeBackoffSeconds(retryAfter: unknown): number {
  const numeric = typeof retryAfter === 'number'
    ? retryAfter
    : typeof retryAfter === 'string'
      ? Number.parseFloat(retryAfter)
      : NaN;

  if (!Number.isFinite(numeric) || numeric <= 0) {
    return 5;
  }

  return Math.min(120, Math.max(1, Math.ceil(numeric)));
}

export function parseDiscordAttemptResponse(
  httpStatus: number,
  body: unknown,
  username: string,
  checkedAt = new Date().toISOString()
): DiscordCheckResult {
  if (httpStatus === 429) {
    const retryAfterRaw =
      body && typeof body === 'object' && 'retry_after' in body
        ? (body as { retry_after?: unknown }).retry_after
        : undefined;
    const retryAfter = computeBackoffSeconds(retryAfterRaw);
    return {
      username,
      status: 'rate_limited',
      retryAfter,
      message: `Limite de requêtes Discord atteinte. Pause automatique de ${retryAfter}s.`,
      checkedAt,
    };
  }

  if (httpStatus === 200 && body && typeof body === 'object' && 'taken' in body) {
    const taken = (body as { taken?: unknown }).taken;
    if (taken === false) {
      return {
        username,
        status: 'available',
        message: 'Disponible sur Discord',
        checkedAt,
      };
    }
    if (taken === true) {
      return {
        username,
        status: 'taken',
        message: 'Déjà pris sur Discord',
        checkedAt,
      };
    }
  }

  if (httpStatus === 400) {
    return {
      username,
      status: 'invalid',
      message: 'Pseudo refusé par les règles de Discord.',
      checkedAt,
    };
  }

  if (httpStatus === 403) {
    return {
      username,
      status: 'error',
      message: 'Discord a bloqué temporairement cette IP serveur (erreur 403). Réessayez plus tard.',
      checkedAt,
    };
  }

  return {
    username,
    status: 'error',
    message: `Réponse inattendue de Discord (HTTP ${httpStatus}).`,
    checkedAt,
  };
}

export function buildConfigSummary(config: GeneratorConfig): string {
  const parts: string[] = [];
  parts.push(`${clampLength(config.length)} caractères`);

  if (config.pronounceable && config.charset.letters) {
    parts.push('Prononçable');
  } else {
    const active: string[] = [];
    if (config.charset.letters) active.push('lettres');
    if (config.charset.digits) active.push('chiffres');
    if (config.charset.underscore) active.push('_');
    if (config.charset.dot) active.push('.');
    parts.push(active.length > 0 ? active.join(' + ') : 'aucun');
  }

  if (config.prefix) parts.push(`début « ${config.prefix} »`);
  if (config.suffix) parts.push(`fin « ${config.suffix} »`);

  return parts.join(' · ');
}
