import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { BotControls, type BotPhase } from './components/BotControls';
import { ManualChecker } from './components/ManualChecker';
import { type AppTab, TopBar } from './components/TopBar';
import { UsernameList } from './components/UsernameList';
import { usePersistentState } from './hooks/usePersistentState';
import {
  DEFAULT_LENGTH,
  type DiscordCheckResult,
  type GeneratorConfig,
  type SavedUsername,
  computeBackoffSeconds,
  generateCandidateUsername,
} from './lib/username';

const DEFAULT_CONFIG: GeneratorConfig = {
  length: DEFAULT_LENGTH,
  charset: {
    letters: true,
    digits: true,
    underscore: false,
    dot: false,
  },
  pronounceable: false,
  prefix: '',
  suffix: '',
};

const REQUEST_INTERVAL_MS = 1300;
const MAX_CONSECUTIVE_ERRORS = 2;

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('generator');
  const [config, setConfig] = usePersistentState<GeneratorConfig>(
    'pseudobot:config',
    DEFAULT_CONFIG
  );
  const [available, setAvailable] = usePersistentState<SavedUsername[]>(
    'pseudobot:available',
    []
  );
  const [favorites, setFavorites] = usePersistentState<SavedUsername[]>(
    'pseudobot:favorites',
    []
  );

  const [phase, setPhase] = useState<BotPhase>('idle');
  const [currentCandidate, setCurrentCandidate] = useState('');
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [checkedCount, setCheckedCount] = useState(0);
  const [takenCount, setTakenCount] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const runningRef = useRef(false);
  const configRef = useRef(config);
  const seenRef = useRef<Set<string>>(new Set());
  const abortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    for (const item of available) {
      seenRef.current.add(item.username);
    }
    for (const item of favorites) {
      seenRef.current.add(item.username);
    }
  }, [available, favorites]);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  const checkUsernameApi = useCallback(
    async (username: string, signal?: AbortSignal): Promise<DiscordCheckResult> => {
      try {
        const res = await fetch('/api/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username }),
          signal,
        });

        let data: Partial<DiscordCheckResult> | null = null;
        try {
          data = (await res.json()) as Partial<DiscordCheckResult>;
        } catch {
          data = null;
        }

        if (data && typeof data.status === 'string') {
          return {
            username: data.username || username,
            status: data.status,
            retryAfter: data.retryAfter,
            message: data.message,
            cached: data.cached,
            checkedAt: data.checkedAt || new Date().toISOString(),
          };
        }

        if (res.status === 429) {
          const retryAfter = computeBackoffSeconds(res.headers.get('retry-after'));
          return {
            username,
            status: 'rate_limited',
            retryAfter,
            message: `Limite de requêtes Discord atteinte. Pause automatique de ${retryAfter}s.`,
            checkedAt: new Date().toISOString(),
          };
        }

        return {
          username,
          status: 'error',
          message: `Réponse invalide du serveur (HTTP ${res.status}).`,
          checkedAt: new Date().toISOString(),
        };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          throw err;
        }
        return {
          username,
          status: 'error',
          message: 'Impossible de contacter le serveur de vérification.',
          checkedAt: new Date().toISOString(),
        };
      }
    },
    []
  );

  const addAvailable = useCallback(
    (username: string, source: 'bot' | 'manual') => {
      const checkedAt = new Date().toISOString();
      setAvailable((prev) => {
        if (prev.some((item) => item.username === username)) return prev;
        return [
          { username, length: username.length, checkedAt, source },
          ...prev,
        ].slice(0, 200);
      });
    },
    [setAvailable]
  );

  const sleepWhileRunning = useCallback(async (ms: number) => {
    const step = 150;
    let remaining = ms;
    while (remaining > 0 && runningRef.current) {
      await new Promise((resolve) => window.setTimeout(resolve, Math.min(step, remaining)));
      remaining -= step;
    }
  }, []);

  const stopBot = useCallback(() => {
    runningRef.current = false;
    abortRef.current?.abort();
    abortRef.current = null;
    setRateLimitSeconds(0);
    setCurrentCandidate('');
    setPhase((prev) => (prev === 'error' ? prev : 'idle'));
  }, []);

  const runBotLoop = useCallback(async () => {
    let consecutiveErrors = 0;

    while (runningRef.current) {
      const candidate = generateCandidateUsername(configRef.current, seenRef.current);
      if (!candidate) {
        setPhase('error');
        setStatusMessage(
          'Impossible de générer un nouveau pseudo avec ces options (vérifiez la taille et le préfixe).'
        );
        runningRef.current = false;
        return;
      }

      seenRef.current.add(candidate);
      setPhase('running');
      setCurrentCandidate(candidate);
      setStatusMessage('Vérification en direct via l’API Discord...');

      const controller = new AbortController();
      abortRef.current = controller;

      let result: DiscordCheckResult;
      try {
        result = await checkUsernameApi(candidate, controller.signal);
      } catch {
        break;
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }

      if (!runningRef.current) break;

      if (result.status === 'available') {
        consecutiveErrors = 0;
        setCheckedCount((c) => c + 1);
        addAvailable(result.username, 'bot');
        setStatusMessage(`Trouvé : ${result.username} est disponible !`);
        notify(`${result.username} ajouté aux disponibles`);
        await sleepWhileRunning(REQUEST_INTERVAL_MS);
      } else if (result.status === 'taken') {
        consecutiveErrors = 0;
        setCheckedCount((c) => c + 1);
        setTakenCount((t) => t + 1);
        setStatusMessage(`${result.username} déjà pris, ignoré.`);
        await sleepWhileRunning(REQUEST_INTERVAL_MS);
      } else if (result.status === 'invalid') {
        consecutiveErrors = 0;
        setCheckedCount((c) => c + 1);
        setTakenCount((t) => t + 1);
        setStatusMessage(`${result.username} refusé par Discord, ignoré.`);
        await sleepWhileRunning(REQUEST_INTERVAL_MS);
      } else if (result.status === 'rate_limited') {
        consecutiveErrors = 0;
        // Re-queue candidate so it can be checked after the pause.
        seenRef.current.delete(candidate);
        const waitSeconds = computeBackoffSeconds(result.retryAfter);
        setPhase('rate_limited');
        setStatusMessage('Discord demande une pause avant de continuer.');
        for (let s = waitSeconds; s > 0 && runningRef.current; s--) {
          setRateLimitSeconds(s);
          await sleepWhileRunning(1000);
        }
        setRateLimitSeconds(0);
      } else {
        consecutiveErrors += 1;
        seenRef.current.delete(candidate);
        if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
          runningRef.current = false;
          setPhase('error');
          setCurrentCandidate('');
          setStatusMessage(
            result.message || 'Erreur répétée de l’API Discord. Le bot a été mis en pause.'
          );
          return;
        }
        setStatusMessage(result.message || 'Nouvelle tentative en cours...');
        await sleepWhileRunning(2000);
      }
    }
  }, [addAvailable, checkUsernameApi, notify, sleepWhileRunning]);

  const toggleRun = useCallback(() => {
    if (runningRef.current) {
      stopBot();
      return;
    }
    runningRef.current = true;
    setPhase('running');
    setStatusMessage('Démarrage...');
    void runBotLoop();
  }, [runBotLoop, stopBot]);

  const handleSelectTab = useCallback((tab: AppTab) => {
    setActiveTab(tab);
    if (tab === 'check' && typeof window !== 'undefined' && window.innerWidth >= 768) {
      window.setTimeout(() => {
        const input = document.getElementById('manual-username-input');
        input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        input?.focus();
      }, 60);
    }
  }, []);

  useEffect(() => {
    return () => {
      runningRef.current = false;
      abortRef.current?.abort();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const isFavorite = useCallback(
    (username: string) => favorites.some((item) => item.username === username),
    [favorites]
  );

  const toggleFavorite = useCallback(
    (username: string) => {
      setFavorites((prev) => {
        if (prev.some((item) => item.username === username)) {
          notify(`${username} retiré des favoris`);
          return prev.filter((item) => item.username !== username);
        }
        notify(`${username} ajouté aux favoris`);
        return [
          {
            username,
            length: username.length,
            checkedAt: new Date().toISOString(),
            source: 'manual',
          },
          ...prev,
        ];
      });
    },
    [notify, setFavorites]
  );

  const removeAvailable = useCallback(
    (username: string) => {
      setAvailable((prev) => prev.filter((item) => item.username !== username));
    },
    [setAvailable]
  );

  const removeFavorite = useCallback(
    (username: string) => {
      setFavorites((prev) => prev.filter((item) => item.username !== username));
    },
    [setFavorites]
  );

  const clearAvailable = useCallback(() => {
    setAvailable([]);
    notify('Liste des disponibles vidée.');
  }, [notify, setAvailable]);

  const clearFavorites = useCallback(() => {
    setFavorites([]);
    notify('Favoris vidés.');
  }, [notify, setFavorites]);

  const isRunning = phase === 'running' || phase === 'rate_limited';
  const showFavoritesList = activeTab === 'favorites';

  return (
    <div id="top" className="min-h-dvh text-[#0F141E]">
      <TopBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        availableCount={available.length}
        favoritesCount={favorites.length}
        isRunning={isRunning}
        onToggleRun={toggleRun}
      />

      <main className="mx-auto max-w-5xl px-4 pb-24 pt-3 sm:px-6 md:pb-12 md:pt-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-5 md:items-start">
          {/* Left column: Bot controls */}
          <div
            className={`${
              activeTab === 'generator' ? 'block' : 'hidden'
            } md:block md:col-span-5`}
          >
            <BotControls
              config={config}
              onChangeConfig={setConfig}
              phase={phase}
              currentCandidate={currentCandidate}
              rateLimitSeconds={rateLimitSeconds}
              statusMessage={statusMessage}
              checkedCount={checkedCount}
              takenCount={takenCount}
              foundCount={available.length}
              onToggleRun={toggleRun}
            />
          </div>

          {/* Right column: Available/Favorites lists + Manual checker */}
          <div className="space-y-4 md:col-span-7 md:space-y-5">
            <div
              className={`${
                activeTab === 'available' ||
                activeTab === 'favorites' ||
                (activeTab === 'generator' && available.length > 0)
                  ? 'block'
                  : 'hidden'
              } md:block space-y-3`}
            >
              <div
                role="tablist"
                aria-label="Listes"
                className="glass-well hidden md:inline-flex rounded-full p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!showFavoritesList}
                  onClick={() => setActiveTab('available')}
                  className={`min-h-[36px] rounded-full px-4 text-sm font-medium transition-all duration-150 cursor-pointer ${
                    !showFavoritesList
                      ? 'glass-pill-active text-[#0F141E]'
                      : 'text-[#5A6478] hover:text-[#0F141E]'
                  }`}
                >
                  Libres ({available.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={showFavoritesList}
                  onClick={() => setActiveTab('favorites')}
                  className={`min-h-[36px] rounded-full px-4 text-sm font-medium transition-all duration-150 cursor-pointer ${
                    showFavoritesList
                      ? 'glass-pill-active text-[#0F141E]'
                      : 'text-[#5A6478] hover:text-[#0F141E]'
                  }`}
                >
                  Favoris ({favorites.length})
                </button>
              </div>

              {showFavoritesList ? (
                <UsernameList
                  title="Favoris"
                  emptyTitle="Aucun favori"
                  items={favorites}
                  isFavorite={isFavorite}
                  onToggleFavorite={toggleFavorite}
                  onRemove={removeFavorite}
                  onClearAll={clearFavorites}
                  onNotify={notify}
                />
              ) : (
                <UsernameList
                  title="Disponibles"
                  emptyTitle="Aucun pseudo trouvé"
                  items={available}
                  isFavorite={isFavorite}
                  onToggleFavorite={toggleFavorite}
                  onRemove={removeAvailable}
                  onClearAll={clearAvailable}
                  onNotify={notify}
                />
              )}
            </div>

            <div
              className={`${
                activeTab === 'check' ? 'block' : 'hidden'
              } md:block`}
            >
              <ManualChecker
                isFavorite={isFavorite}
                onToggleFavorite={toggleFavorite}
                onCheckUsername={(u) => checkUsernameApi(u)}
                onFoundAvailable={(u) => addAvailable(u, 'manual')}
              />
            </div>
          </div>
        </div>
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        availableCount={available.length}
        favoritesCount={favorites.length}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="glass-btn-dark fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full px-5 py-2.5 text-sm font-semibold whitespace-nowrap md:bottom-6"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
