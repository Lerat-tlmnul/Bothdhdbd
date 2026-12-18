import { useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Clock,
  Minus,
  Play,
  Plus,
  Square,
} from 'lucide-react';
import {
  type CharsetOptions,
  type GeneratorConfig,
  MAX_LENGTH,
  MIN_LENGTH,
  QUICK_LENGTHS,
  clampLength,
  sanitizeAffix,
} from '../lib/username';

export type BotPhase = 'idle' | 'running' | 'rate_limited' | 'error';

interface BotControlsProps {
  config: GeneratorConfig;
  onChangeConfig: (next: GeneratorConfig) => void;
  phase: BotPhase;
  currentCandidate: string;
  rateLimitSeconds: number;
  statusMessage: string;
  checkedCount: number;
  takenCount: number;
  foundCount: number;
  onToggleRun: () => void;
}

export function BotControls({
  config,
  onChangeConfig,
  phase,
  currentCandidate,
  rateLimitSeconds,
  statusMessage,
  checkedCount,
  takenCount,
  foundCount,
  onToggleRun,
}: BotControlsProps) {
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(config.prefix || config.suffix || config.pronounceable)
  );

  const isRunning = phase === 'running' || phase === 'rate_limited';
  const affixOverflow = config.prefix.length + config.suffix.length > config.length;

  const updateLength = (nextLength: number) => {
    onChangeConfig({ ...config, length: clampLength(nextLength) });
  };

  const toggleCharset = (key: keyof CharsetOptions) => {
    const next: CharsetOptions = {
      ...config.charset,
      [key]: !config.charset[key],
    };
    if (!next.letters && !next.digits && !next.underscore && !next.dot) {
      return;
    }
    onChangeConfig({
      ...config,
      charset: next,
      pronounceable: key === 'letters' && !next.letters ? false : config.pronounceable,
    });
  };

  const charsetItems: { key: keyof CharsetOptions; label: string }[] = [
    { key: 'letters', label: 'Lettres' },
    { key: 'digits', label: 'Chiffres' },
    { key: 'underscore', label: '_' },
    { key: 'dot', label: '.' },
  ];

  const sliderProgress = ((Math.min(16, config.length) - MIN_LENGTH) / (16 - MIN_LENGTH)) * 100;

  return (
    <section
      aria-labelledby="generator-heading"
      className="glass-panel rounded-[28px] p-5 sm:p-6"
    >
      <h1
        id="generator-heading"
        className="font-display text-[26px] font-bold tracking-tight text-[#0F141E]"
      >
        Générateur
      </h1>

      {/* Length selector */}
      <div className="mt-5">
        <div className="flex items-center justify-between gap-3">
          <label
            htmlFor="username-length-value"
            className="text-sm font-medium text-[#4E5668]"
          >
            Caractères
          </label>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => updateLength(config.length - 1)}
              disabled={config.length <= MIN_LENGTH}
              aria-label="Réduire le nombre de caractères"
              className="glass-control flex h-11 w-11 items-center justify-center rounded-full text-[#0F141E] transition-all duration-150 active:scale-[0.94] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#4E5CF6]"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <output
              id="username-length-value"
              data-testid="selected-length"
              className="min-w-[40px] text-center font-mono text-[26px] font-bold leading-none text-[#0F141E] tabular-nums"
            >
              {config.length}
            </output>
            <button
              type="button"
              onClick={() => updateLength(config.length + 1)}
              disabled={config.length >= MAX_LENGTH}
              aria-label="Augmenter le nombre de caractères"
              className="glass-control flex h-11 w-11 items-center justify-center rounded-full text-[#0F141E] transition-all duration-150 active:scale-[0.94] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#4E5CF6]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          role="group"
          aria-label="Tailles rapides"
          className="glass-well mt-4 grid grid-cols-5 gap-1 rounded-full p-1"
        >
          {QUICK_LENGTHS.map((len) => {
            const active = config.length === len;
            return (
              <button
                key={len}
                type="button"
                onClick={() => updateLength(len)}
                aria-pressed={active}
                className={`flex min-h-[40px] items-center justify-center rounded-full font-mono text-sm font-semibold tabular-nums transition-all duration-150 active:scale-[0.96] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#4E5CF6] ${
                  active
                    ? 'glass-pill-active text-[#0F141E]'
                    : 'text-[#5A6478] hover:text-[#0F141E]'
                }`}
              >
                {len}
              </button>
            );
          })}
        </div>

        <div className="mt-4 px-0.5">
          <input
            type="range"
            min={MIN_LENGTH}
            max={16}
            value={Math.min(16, config.length)}
            onChange={(e) => updateLength(Number(e.target.value))}
            aria-label="Curseur du nombre de caractères"
            className="glass-slider w-full cursor-pointer"
            style={{
              background: `linear-gradient(to right, #4E5CF6 ${sliderProgress}%, rgba(15, 20, 30, 0.1) ${sliderProgress}%)`,
            }}
          />
        </div>
      </div>

      {/* Character set toggles */}
      <div className="mt-6">
        <span className="block text-sm font-medium text-[#4E5668]">
          Caractères inclus
        </span>
        <div className="mt-2.5 grid grid-cols-4 gap-2">
          {charsetItems.map((item) => {
            const active = config.charset[item.key];
            const isSymbol = item.key === 'underscore' || item.key === 'dot';
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleCharset(item.key)}
                aria-pressed={active}
                className={`flex min-h-[44px] items-center justify-center rounded-full px-2 font-medium transition-all duration-150 active:scale-[0.95] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#4E5CF6] ${
                  isSymbol ? 'font-mono text-base font-bold' : 'text-[13px]'
                } ${
                  active
                    ? 'glass-pill-active text-[#4E5CF6] ring-1 ring-[#4E5CF6]/25'
                    : 'glass-well text-[#5A6478] hover:text-[#0F141E]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Options */}
      <div className="mt-4">
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          aria-expanded={showAdvanced}
          className="flex min-h-[44px] w-full items-center justify-between text-sm font-medium text-[#5A6478] transition-colors hover:text-[#0F141E] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#4E5CF6]"
        >
          <span>Options</span>
          {showAdvanced ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {showAdvanced && (
          <div className="mt-2 space-y-3 pb-1">
            <button
              type="button"
              onClick={() =>
                onChangeConfig({
                  ...config,
                  pronounceable: !config.pronounceable,
                  charset: !config.pronounceable
                    ? { ...config.charset, letters: true }
                    : config.charset,
                })
              }
              aria-pressed={config.pronounceable}
              className={`flex min-h-[46px] w-full items-center justify-between rounded-2xl px-4 transition-all duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#4E5CF6] ${
                config.pronounceable
                  ? 'glass-pill-active ring-1 ring-[#4E5CF6]/25'
                  : 'glass-well'
              }`}
            >
              <span className="text-sm font-medium text-[#0F141E]">
                Prononçable
              </span>
              <span
                className={`text-xs font-semibold ${
                  config.pronounceable ? 'text-[#4E5CF6]' : 'text-[#70798C]'
                }`}
              >
                {config.pronounceable ? 'Oui' : 'Non'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="prefix-input"
                  className="mb-1 block text-xs font-medium text-[#5A6478]"
                >
                  Début
                </label>
                <input
                  id="prefix-input"
                  type="text"
                  value={config.prefix}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      prefix: sanitizeAffix(e.target.value),
                    })
                  }
                  placeholder="ex. x"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={12}
                  className="glass-well h-11 w-full rounded-2xl border border-white/60 px-3.5 font-mono text-sm text-[#0F141E] placeholder:text-[#70798C]/70 focus:bg-white/90 focus:ring-2 focus:ring-[#4E5CF6]/35 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="suffix-input"
                  className="mb-1 block text-xs font-medium text-[#5A6478]"
                >
                  Fin
                </label>
                <input
                  id="suffix-input"
                  type="text"
                  value={config.suffix}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      suffix: sanitizeAffix(e.target.value),
                    })
                  }
                  placeholder="ex. 9"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={12}
                  className="glass-well h-11 w-full rounded-2xl border border-white/60 px-3.5 font-mono text-sm text-[#0F141E] placeholder:text-[#70798C]/70 focus:bg-white/90 focus:ring-2 focus:ring-[#4E5CF6]/35 focus:outline-none"
                />
              </div>
            </div>

            {affixOverflow && (
              <p role="alert" className="text-xs font-medium text-[#DC2626]">
                Trop long pour {config.length} caractères.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Primary CTA */}
      <div className="mt-4">
        <button
          type="button"
          onClick={onToggleRun}
          disabled={!isRunning && affixOverflow}
          aria-label={isRunning ? 'Arrêter le bot' : `Lancer le bot (${config.length} caractères)`}
          className={`flex h-[52px] w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold transition-all duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4E5CF6] ${
            isRunning ? 'glass-btn-dark' : 'glass-btn-primary'
          }`}
        >
          {isRunning ? (
            <>
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Arrêter</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Lancer</span>
            </>
          )}
        </button>
      </div>

      {/* Live status feedback */}
      {phase !== 'idle' && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-4 rounded-2xl px-4 py-3 text-sm ${
            phase === 'rate_limited'
              ? 'bg-[#FFFBEB]/85 text-[#92400E] ring-1 ring-[#FDE68A]'
              : phase === 'error'
                ? 'bg-[#FEF2F2]/85 text-[#991B1B] ring-1 ring-[#FECACA]'
                : 'glass-well text-[#0F141E]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {phase === 'rate_limited' ? (
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : phase === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : null}
            <p className="min-w-0 flex-1 truncate font-medium">
              {phase === 'running' && currentCandidate
                ? currentCandidate
                : phase === 'rate_limited'
                  ? `Pause ${rateLimitSeconds}s`
                  : statusMessage}
            </p>
          </div>
        </div>
      )}

      {/* Minimal tabular counters */}
      <div className="mt-5 grid grid-cols-3 border-t border-[#0F141E]/[0.07] pt-4 text-center">
        <div>
          <p className="font-mono text-xl font-bold text-[#0F141E] tabular-nums" data-testid="checked-count">
            {checkedCount}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-[#70798C]">Testés</p>
        </div>
        <div className="border-x border-[#0F141E]/[0.07]">
          <p className="font-mono text-xl font-bold text-[#4E5668] tabular-nums" data-testid="taken-count">
            {takenCount}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-[#70798C]">Ignorés</p>
        </div>
        <div>
          <p className="font-mono text-xl font-bold text-[#059669] tabular-nums" data-testid="found-count">
            {foundCount}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-[#70798C]">Libres</p>
        </div>
      </div>
    </section>
  );
}
