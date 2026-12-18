import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { BotControls, type BotPhase } from './components/BotControls';
import { LiquidGlassDefs } from './components/LiquidGlassDefs';
import { ManualChecker } from './components/ManualChecker';
import { type AppTab, TopBar } from './components/TopBar';
import { UsernameList } from './components/UsernameList';
import { usePersistentState } from './hooks/usePersistentState';
import {
  type EndpointState,
  buildEndpointPool,
  getAvailableEndpoints,
  getSoonestCooldownSeconds,
} from './lib/endpoints';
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

const PACE_DELAY_MS = 350;
const MAX_CONSECUTIVE_ERRORS = 4;

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('generator');
  const [config, setConfig] = usePersistentState<GeneratorConfig>(
    'pseudobot:config',
    DEFAULT_CONFIG
  );
  const [relayUrlsRaw, setRelayUrlsRaw] = usePersistentState<string>(
    'pseudobot:relays',
    ''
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
  const runIdRef = useRef(0);
  const configRef = useRef(config);
  const relayUrlsRef = useRef(relayUrlsRaw);
  const seenRef = useRef<Set<string>>(new Set());
  const abortControllersRef = useRef<Set<AbortController>>(new Set());
  const activeTimersRef = useRef<Set<number>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    relayUrlsRef.current = relayUrlsRaw;
  }, [relayUrlsRaw]);

  useEffect(() => {
    for (const item of available) {
      seenRef.current.add(item.username);
    }
    for (const item of favorites) {
      seenRef.current.add(item.username);
    }
  }, [available, favorites]);

  const clearActiveTimers = useCallback(() => {
    for (const timerId of activeTimersRef.current) {
      window.clearTimeout(timerId);
    }
    activeTimersRef.current.clear();
  }, []);

  const abortAllRequests = useCallback(() => {
    for (const controller of abortControllersRef.current) {
      controller.abort();
    }
    abortControllersRef.current.clear();
  }, []);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  const sleep = useCallback(
    (ms: number, myRunId: number) =>
      new Promise<void>((resolve) => {
        if (!runningRef.current || runIdRef.current !== myRunId) {
          resolve();
          return;
        }
        const id = window.setTimeout(() => {
          activeTimersRef.current.delete(id);
          resolve();
        }, ms);
        activeTimersRef.current.add(id);
      }),
    []
  );

  const checkDirectDiscord = useCallback(
    async (username: string, signal?: AbortSignal): Promise<DiscordCheckResult> => {
      try {
        const res = await fetch(
          'https://discord.com/api/v9/unique-username/username-attempt-unauthed',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username }),
            signal,
          }
        );

        let body: unknown = null;
        try {
          body = await res.json();
        } catch {
          body = null;
        }

        if (res.status === 429) {
          const retryRaw =
            body && typeof body === 'object' && 'retry_after' in body
              ? (body as { retry_after?: unknown }).retry_after
              : res.headers.get('retry-after');
          const retryAfter = computeBackoffSeconds(retryRaw);
          return {
            username,
            status: 'rate_limited',
            retryAfter,
            message: `Limite Discord (${retryAfter}s)`,
            checkedAt: new Date().toISOString(),
          };
        }

        if (res.status === 200 && body && typeof body === 'object' && 'taken' in body) {
          const taken = (body as { taken?: unknown }).taken;
          return {
            username,
            status: taken === false ? 'available' : 'taken',
            message: taken === false ? 'Disponible sur Discord' : 'Déjà pris sur Discord',
            checkedAt: new Date().toISOString(),
          };
        }

        if (res.status === 400) {
          return {
            username,
            status: 'invalid',
            message: 'Pseudo refusé par les règles de Discord.',
            checkedAt: new Date().toISOString(),
          };
        }

        return {
          username,
          status: 'error',
          message: `HTTP ${res.status}`,
          checkedAt: new Date().toISOString(),
        };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          throw err;
        }
        return {
          username,
          status: 'error',
          message: 'Connexion directe bloquée.',
          checkedAt: new Date().toISOString(),
        };
      }
    },
    []
  );

  const checkSingleAtEndpoint = useCallback(
    async (
      endpoint: EndpointState,
      username: string,
      signal?: AbortSignal
    ): Promise<DiscordCheckResult> => {
      if (endpoint.kind === 'direct') {
        return checkDirectDiscord(username, signal);
      }

      try {
        const res = await fetch(endpoint.url, {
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
            message: `Limite Discord (${retryAfter}s)`,
            checkedAt: new Date().toISOString(),
          };
        }

        return {
          username,
          status: 'error',
          message: `HTTP ${res.status}`,
          checkedAt: new Date().toISOString(),
        };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          throw err;
        }
        return {
          username,
          status: 'error',
          message: 'Serveur injoignable.',
          checkedAt: new Date().toISOString(),
        };
      }
    },
    [checkDirectDiscord]
  );

  // Manual check tries visitor's own IP directly first, then falls back to /api/check automatically.
  const checkUsernameApi = useCallback(
    async (username: string, signal?: AbortSignal): Promise<DiscordCheckResult> => {
      const directRes = await checkDirectDiscord(username, signal);
      if (directRes.status !== 'rate_limited' && directRes.status !== 'error') {
        return directRes;
      }
      const serverRes = await checkSingleAtEndpoint(
        { url: '/api/check', kind: 'local', cooldownUntil: 0 },
        username,
        signal
      );
      return serverRes.status === 'error' ? directRes : serverRes;
    },
    [checkDirectDiscord, checkSingleAtEndpoint]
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

  // Instant, airtight stop: cancels timers, aborts all requests, resets countdown immediately.
  const stopBot = useCallback(() => {
    runningRef.current = false;
    runIdRef.current += 1;
    clearActiveTimers();
    abortAllRequests();
    setRateLimitSeconds(0);
    setCurrentCandidate('');
    setStatusMessage('');
    setPhase('idle');
  }, [abortAllRequests, clearActiveTimers]);

  const handleResult = useCallback(
    (result: DiscordCheckResult): 'ok' | 'rate_limited' | 'error' => {
      if (result.status === 'available') {
        setCheckedCount((c) => c + 1);
        addAvailable(result.username, 'bot');
        notify(`${result.username} disponible`);
        return 'ok';
      }
      if (result.status === 'taken' || result.status === 'invalid') {
        setCheckedCount((c) => c + 1);
        setTakenCount((t) => t + 1);
        return 'ok';
      }
      if (result.status === 'rate_limited') {
        seenRef.current.delete(result.username);
        return 'rate_limited';
      }
      seenRef.current.delete(result.username);
      return 'error';
    },
    [addAvailable, notify]
  );

  const runBotLoop = useCallback(
    async (myRunId: number) => {
      const endpointStates = buildEndpointPool(relayUrlsRef.current);
      let consecutiveErrors = 0;

      const isActive = () => runningRef.current && runIdRef.current === myRunId;

      while (isActive()) {
        const ready = getAvailableEndpoints(endpointStates, Date.now());

        if (ready.length === 0) {
          const waitSeconds = getSoonestCooldownSeconds(endpointStates, Date.now());
          if (!isActive()) break;
          setPhase('rate_limited');
          setCurrentCandidate('');
          for (let s = Math.max(1, waitSeconds); s > 0 && isActive(); s--) {
            setRateLimitSeconds(s);
            await sleep(1000, myRunId);
          }
          if (!isActive()) break;
          setRateLimitSeconds(0);
          continue;
        }

        // Send 1 check per independent IP concurrently (direct phone/Wi-Fi IP + server IP + custom relays).
        const controller = new AbortController();
        abortControllersRef.current.add(controller);

        try {
          const tasks: Promise<void>[] = [];
          let lastCandidate = '';

          for (const endpoint of ready) {
            if (!isActive()) break;
            const candidate = generateCandidateUsername(configRef.current, seenRef.current);
            if (!candidate) continue;
            seenRef.current.add(candidate);
            lastCandidate = candidate;

            tasks.push(
              checkSingleAtEndpoint(endpoint, candidate, controller.signal).then((res) => {
                if (!isActive()) return;
                const outcome = handleResult(res);
                if (outcome === 'ok') {
                  consecutiveErrors = 0;
                } else if (outcome === 'rate_limited') {
                  const wait = computeBackoffSeconds(res.retryAfter);
                  endpoint.cooldownUntil = Date.now() + wait * 1000;
                  consecutiveErrors = 0;
                } else {
                  // Temporarily cool down a failing relay/direct route so other IPs keep running uninterrupted.
                  endpoint.cooldownUntil = Date.now() + 25_000;
                  consecutiveErrors += 1;
                  if (res.message) setStatusMessage(res.message);
                }
              })
            );
          }

          if (tasks.length === 0) {
            if (!isActive()) break;
            runningRef.current = false;
            setPhase('error');
            setCurrentCandidate('');
            setStatusMessage('Options invalides.');
            return;
          }

          if (!isActive()) break;
          setPhase('running');
          setCurrentCandidate(lastCandidate);
          setRateLimitSeconds(0);

          await Promise.all(tasks);
        } catch {
          if (!isActive()) break;
        } finally {
          abortControllersRef.current.delete(controller);
        }

        if (!isActive()) break;

        if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS && getAvailableEndpoints(endpointStates, Date.now()).length === 0) {
          runningRef.current = false;
          setPhase('error');
          setCurrentCandidate('');
          setRateLimitSeconds(0);
          setStatusMessage((prev) => prev || 'API Discord indisponible.');
          return;
        }

        await sleep(PACE_DELAY_MS, myRunId);
      }
    },
    [checkSingleAtEndpoint, handleResult, sleep]
  );

  const toggleRun = useCallback(() => {
    if (runningRef.current) {
      stopBot();
      return;
    }
    clearActiveTimers();
    abortAllRequests();
    const myRunId = runIdRef.current + 1;
    runIdRef.current = myRunId;
    runningRef.current = true;
    setRateLimitSeconds(0);
    setStatusMessage('');
    setPhase('running');
    void runBotLoop(myRunId);
  }, [abortAllRequests, clearActiveTimers, runBotLoop, stopBot]);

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
      runIdRef.current += 1;
      clearActiveTimers();
      abortAllRequests();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [abortAllRequests, clearActiveTimers]);

  const isFavorite = useCallback(
    (username: string) => favorites.some((item) => item.username === username),
    [favorites]
  );

  const toggleFavorite = useCallback(
    (username: string) => {
      setFavorites((prev) => {
        if (prev.some((item) => item.username === username)) {
          notify(`${username} retiré`);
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
    notify('Liste vidée');
  }, [notify, setAvailable]);

  const clearFavorites = useCallback(() => {
    setFavorites([]);
    notify('Favoris vidés');
  }, [notify, setFavorites]);

  const isRunning = phase === 'running' || phase === 'rate_limited';
  const showFavoritesList = activeTab === 'favorites';

  return (
    <div id="top" className="relative min-h-dvh bg-white text-[#111318]">
      <LiquidGlassDefs />

      <TopBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        availableCount={available.length}
        favoritesCount={favorites.length}
        isRunning={isRunning}
        onToggleRun={toggleRun}
      />

      <main className="relative z-10 mx-auto max-w-5xl px-4 pb-28 pt-4 sm:px-6 md:pb-12 md:pt-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-6 md:items-start">
          {/* Left column: Bot controls */}
          <div
            className={`${
              activeTab === 'generator' ? 'block' : 'hidden'
            } md:block md:col-span-5`}
          >
            <BotControls
              config={config}
              onChangeConfig={setConfig}
              relayUrlsRaw={relayUrlsRaw}
              onChangeRelayUrlsRaw={setRelayUrlsRaw}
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
                className="surface-well hidden md:inline-flex rounded-full p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!showFavoritesList}
                  onClick={() => setActiveTab('available')}
                  className={`min-h-[36px] rounded-full px-4 text-sm font-medium transition-all duration-150 cursor-pointer ${
                    !showFavoritesList
                      ? 'bg-white text-[#111318] shadow-xs'
                      : 'text-[#6B7280] hover:text-[#111318]'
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
                      ? 'bg-white text-[#111318] shadow-xs'
                      : 'text-[#6B7280] hover:text-[#111318]'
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
          className="glass-toast fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full px-5 py-2.5 text-sm font-semibold whitespace-nowrap md:bottom-6"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
