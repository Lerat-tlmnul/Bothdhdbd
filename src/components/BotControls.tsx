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
import { parseRelayUrls } from '../lib/endpoints';

export type BotPhase = 'idle' | 'running' | 'rate_limited' | 'error';

interface BotControlsProps {
  config: GeneratorConfig;
  onChangeConfig: (next: GeneratorConfig) => void;
  relayUrlsRaw: string;
  onChangeRelayUrlsRaw: (next: string) => void;
  phase: BotPhase;
  currentCandidate: string;
  rateLimitSeconds: number;
  statusMessage: string;
  checkedCount: number;
  takenCount: number;
  foundCount: number;
  onToggleRun: () => void;
  onClearList?: () => void;
}

export function BotControls({
  config,
  onChangeConfig,
  relayUrlsRaw,
  onChangeRelayUrlsRaw,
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
    Boolean(config.prefix || config.suffix || config.pronounceable || relayUrlsRaw.trim())
  );

  const isRunning = phase === 'running' || phase === 'rate_limited';
  const affixOverflow = config.prefix.length + config.suffix.length > config.length;
  const activeRelayCount = parseRelayUrls(relayUrlsRaw).length + 2;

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

  const sliderProgress =
    ((Math.min(16, config.length) - MIN_LENGTH) / (16 - MIN_LENGTH)) * 100;

  return (
    <section
      aria-labelledby="generator-heading"
      className="surface-card rounded-[28px] p-5 sm:p-6"
    >
      <h1
        id="generator-heading"
        className="font-display text-[28px] font-bold tracking-tight text-[#111318]"
      >
        Générateur
      </h1>

      {/* Length selector */}
      <div className="mt-5">
        <div className="flex items-center justify-between gap-3">
          <label
            htmlFor="username-length-value"
            className="text-sm font-medium text-[#4B5563]"
          >
            Caractères
          </label>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => updateLength(config.length - 1)}
              disabled={config.length <= MIN_LENGTH}
              aria-label="Réduire le nombre de caractères"
              className="liquid-pill flex h-11 w-11 items-center justify-center rounded-full text-[#111318] transition-all duration-150 active:scale-[0.94] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1687FF]"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <output
              id="username-length-value"
              data-testid="selected-length"
              className="min-w-[40px] text-center font-mono text-[26px] font-bold leading-none text-[#111318] tabular-nums"
            >
              {config.length}
            </output>
            <button
              type="button"
              onClick={() => updateLength(config.length + 1)}
              disabled={config.length >= MAX_LENGTH}
              aria-label="Augmenter le nombre de caractères"
              className="liquid-pill flex h-11 w-11 items-center justify-center rounded-full text-[#111318] transition-all duration-150 active:scale-[0.94] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1687FF]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          role="group"
          aria-label="Tailles rapides"
          className="surface-well mt-4 grid grid-cols-5 gap-1 rounded-full p-1"
        >
          {QUICK_LENGTHS.map((len) => {
            const active = config.length === len;
            return (
              <button
                key={len}
                type="button"
                onClick={() => updateLength(len)}
                aria-pressed={active}
                className={`flex min-h-[40px] items-center justify-center rounded-full font-mono text-sm font-semibold tabular-nums transition-all duration-150 active:scale-[0.96] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1687FF] ${
                  active
                    ? 'bg-white text-[#111318] shadow-xs'
                    : 'text-[#6B7280] hover:text-[#111318]'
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
            className="clean-slider w-full cursor-pointer"
            style={{
              background: `linear-gradient(to right, #1687FF ${sliderProgress}%, rgba(17, 19, 24, 0.1) ${sliderProgress}%)`,
            }}
          />
        </div>
      </div>

      {/* Character set toggles */}
      <div className="mt-6">
        <span className="block text-sm font-medium text-[#4B5563]">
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
                className={`flex min-h-[44px] items-center justify-center rounded-full px-2 font-medium transition-all duration-150 active:scale-[0.95] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1687FF] ${
                  isSymbol ? 'font-mono text-base font-bold' : 'text-[13px]'
                } ${
                  active
                    ? 'bg-[#111318] text-white'
                    : 'surface-well text-[#4B5563] hover:text-[#111318]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Action Strip with luminous refraction zone matching reference */}
      <div className="action-prism-backdrop mt-6 p-2.5">
        <button
          type="button"
          onClick={onToggleRun}
          disabled={!isRunning && affixOverflow}
          aria-label={
            isRunning
              ? 'Arrêter le bot'
              : `Lancer le bot (${config.length} caractères)`
          }
          className="btn-dark-pill flex h-[54px] w-full items-center justify-center gap-3 rounded-full px-5 text-[15px] font-semibold transition-all duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1687FF]"
        >
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-full ${
              isRunning ? 'bg-[#EF4444]' : 'bg-[#58E800]'
            }`}
          >
            {isRunning ? (
              <Square className="h-3.5 w-3.5 fill-white text-white" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5 translate-x-[1px] fill-[#111318] text-[#111318]" aria-hidden="true" />
            )}
          </span>
          <span>{isRunning ? 'Arrêter' : 'Lancer'}</span>
        </button>
      </div>

      {/* Live status feedback */}
      {phase !== 'idle' && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-3.5 rounded-2xl px-4 py-3 text-sm ${
            phase === 'rate_limited'
              ? 'bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]'
              : phase === 'error'
                ? 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]'
                : 'surface-well text-[#111318]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {phase === 'rate_limited' ? (
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : phase === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : null}
            <p className="min-w-0 flex-1 truncate font-medium tabular-nums">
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
      <div className="mt-5 grid grid-cols-3 border-t border-black/[0.06] pt-4 text-center">
        <div>
          <p className="font-mono text-xl font-bold text-[#111318] tabular-nums" data-testid="checked-count">
            {checkedCount}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-[#6B7280]">Testés</p>
        </div>
        <div className="border-x border-black/[0.06]">
          <p className="font-mono text-xl font-bold text-[#4B5563] tabular-nums" data-testid="taken-count">
            {takenCount}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-[#6B7280]">Ignorés</p>
        </div>
        <div>
          <p className="font-mono text-xl font-bold text-[#059669] tabular-nums" data-testid="found-count">
            {foundCount}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-[#6B7280]">Libres</p>
        </div>
      </div>

      {/* Collapsible Options + Multi-server relay URLs */}
      <div className="mt-3 border-t border-black/[0.06] pt-2">
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          aria-expanded={showAdvanced}
          className="flex min-h-[44px] w-full items-center justify-between text-sm font-medium text-[#4B5563] transition-colors hover:text-[#111318] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1687FF]"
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
              className={`flex min-h-[46px] w-full items-center justify-between rounded-2xl px-4 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1687FF] ${
                config.pronounceable
                  ? 'bg-[#111318] text-white'
                  : 'surface-well text-[#111318]'
              }`}
            >
              <span className="text-sm font-medium">Prononçable</span>
              <span className="text-xs font-semibold opacity-80">
                {config.pronounceable ? 'Oui' : 'Non'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="prefix-input"
                  className="mb-1 block text-xs font-medium text-[#6B7280]"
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
                  className="surface-well h-11 w-full rounded-2xl px-3.5 font-mono text-sm text-[#111318] placeholder:text-[#6B7280]/70 focus:bg-white focus:ring-2 focus:ring-[#1687FF]/40 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="suffix-input"
                  className="mb-1 block text-xs font-medium text-[#6B7280]"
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
                  className="surface-well h-11 w-full rounded-2xl px-3.5 font-mono text-sm text-[#111318] placeholder:text-[#6B7280]/70 focus:bg-white focus:ring-2 focus:ring-[#1687FF]/40 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="relays-input"
                className="mb-1 flex items-center justify-between text-xs font-medium text-[#6B7280]"
              >
                <span>Relais API</span>
                <span className="tabular-nums">{activeRelayCount}</span>
              </label>
              <textarea
                id="relays-input"
                rows={2}
                value={relayUrlsRaw}
                onChange={(e) => onChangeRelayUrlsRaw(e.target.value)}
                placeholder="https://relais-2.vercel.app/api/check"
                spellCheck={false}
                className="surface-well w-full resize-none rounded-2xl px-3.5 py-2.5 font-mono text-xs text-[#111318] placeholder:text-[#6B7280]/65 focus:bg-white focus:ring-2 focus:ring-[#1687FF]/40 focus:outline-none"
              />
            </div>

            {affixOverflow && (
              <p role="alert" className="text-xs font-medium text-[#DC2626]">
                Trop long pour {config.length} caractères.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
