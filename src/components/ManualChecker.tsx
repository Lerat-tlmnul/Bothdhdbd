import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Heart,
  Loader2,
  Search,
  XCircle,
} from 'lucide-react';
import {
  type DiscordCheckResult,
  normalizeUsername,
  validateDiscordUsername,
} from '../lib/username';

interface ManualCheckerProps {
  isFavorite: (username: string) => boolean;
  onToggleFavorite: (username: string) => void;
  onCheckUsername: (username: string) => Promise<DiscordCheckResult>;
  onFoundAvailable: (username: string) => void;
}

export function ManualChecker({
  isFavorite,
  onToggleFavorite,
  onCheckUsername,
  onFoundAvailable,
}: ManualCheckerProps) {
  const [input, setInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DiscordCheckResult | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateDiscordUsername(input);
    if (!check.valid) {
      setValidationError(check.error ?? 'Pseudo invalide.');
      setResult(null);
      return;
    }

    setValidationError(null);
    setLoading(true);
    try {
      const response = await onCheckUsername(check.normalized);
      setResult(response);
      if (response.status === 'available') {
        onFoundAvailable(response.username);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (username: string) => {
    try {
      await navigator.clipboard.writeText(username);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable.
    }
  };

  return (
    <section
      aria-labelledby="manual-check-heading"
      className="glass-panel rounded-[28px] p-5 sm:p-6"
    >
      <h2
        id="manual-check-heading"
        className="font-display text-lg font-bold tracking-tight text-[#0F141E]"
      >
        Vérifier un pseudo
      </h2>

      <form onSubmit={handleSubmit} className="mt-3.5" noValidate>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <input
            id="manual-username-input"
            type="text"
            aria-label="Pseudo Discord"
            value={input}
            onChange={(e) => {
              setInput(normalizeUsername(e.target.value));
              if (validationError) setValidationError(null);
            }}
            placeholder="ex. k9z2"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={32}
            className="glass-well h-12 flex-1 rounded-full border border-white/60 px-5 font-mono text-base text-[#0F141E] placeholder:text-[#70798C]/75 focus:bg-white/90 focus:ring-2 focus:ring-[#4E5CF6]/35 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="glass-btn-dark inline-flex h-12 min-w-[126px] items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-all duration-150 active:scale-[0.96] disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4E5CF6]"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{loading ? 'Test...' : 'Vérifier'}</span>
          </button>
        </div>

        {validationError && (
          <p role="alert" className="mt-2.5 px-2 text-xs font-medium text-[#DC2626]">
            {validationError}
          </p>
        )}
      </form>

      {result && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-3.5 rounded-2xl px-4 py-3.5 ${
            result.status === 'available'
              ? 'bg-[#ECFDF5]/85 text-[#065F46] ring-1 ring-[#A7F3D0]/80'
              : result.status === 'taken'
                ? 'bg-[#FEF2F2]/85 text-[#991B1B] ring-1 ring-[#FECACA]/80'
                : result.status === 'rate_limited'
                  ? 'bg-[#FFFBEB]/85 text-[#92400E] ring-1 ring-[#FDE68A]/80'
                  : 'glass-well text-[#0F141E]'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              {result.status === 'available' ? (
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              ) : result.status === 'taken' ? (
                <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
              ) : result.status === 'rate_limited' ? (
                <Clock className="h-5 w-5 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="font-mono text-base font-bold break-all">
                  {result.username}
                </p>
                <p className="text-xs font-medium opacity-85">
                  {result.message}
                </p>
              </div>
            </div>

            {result.status === 'available' && (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleCopy(result.username)}
                  aria-label={`Copier ${result.username}`}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/75 text-[#065F46] transition-all hover:bg-white active:scale-[0.94] cursor-pointer"
                >
                  {copied ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(result.username)}
                  aria-label={
                    isFavorite(result.username)
                      ? `Retirer ${result.username} des favoris`
                      : `Ajouter ${result.username} aux favoris`
                  }
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/75 text-[#065F46] transition-all hover:bg-white active:scale-[0.94] cursor-pointer"
                >
                  <Heart
                    className={`h-4 w-4 ${
                      isFavorite(result.username) ? 'fill-[#4E5CF6] text-[#4E5CF6]' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
