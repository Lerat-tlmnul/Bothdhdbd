import { Play, Square } from 'lucide-react';

export type AppTab = 'generator' | 'available' | 'favorites' | 'check';

interface TopBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  availableCount: number;
  favoritesCount: number;
  isRunning: boolean;
  onToggleRun: () => void;
}

const NAV_ITEMS: { id: AppTab; label: string }[] = [
  { id: 'generator', label: 'Générateur' },
  { id: 'available', label: 'Libres' },
  { id: 'favorites', label: 'Favoris' },
  { id: 'check', label: 'Vérifier' },
];

export function TopBar({
  activeTab,
  onSelectTab,
  availableCount,
  favoritesCount,
  isRunning,
  onToggleRun,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 h-[62px] md:h-[72px]">
      {/* Feathered optical glass blur melting scrolled content seamlessly */}
      <div aria-hidden="true" className="refract-header-veil" />

      <div className="relative z-10 mx-auto flex h-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('generator');
          }}
          className="liquid-pill inline-flex h-[44px] items-center rounded-2xl px-4 font-display text-[17px] font-bold tracking-tight text-[#111318] whitespace-nowrap shrink-0 transition-all active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1687FF]"
        >
          PseudoBot
        </a>

        <nav
          aria-label="Navigation principale"
          className="hidden md:flex items-center gap-1 rounded-full liquid-pill p-1 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            const count =
              item.id === 'available'
                ? availableCount
                : item.id === 'favorites'
                  ? favoritesCount
                  : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`rounded-full px-4 py-1.5 whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1687FF] ${
                  active
                    ? 'bg-[#111318] text-white'
                    : 'text-[#4B5563] hover:text-[#111318]'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {item.label}
                {count > 0 && (
                  <span
                    className={`ml-1.5 tabular-nums text-xs ${
                      active ? 'text-white/75' : 'text-[#6B7280]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onToggleRun}
          aria-label={isRunning ? 'Arrêter le bot' : 'Lancer le bot'}
          className={`liquid-pill inline-flex h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.96] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1687FF] ${
            isRunning ? 'bg-[#1A1D21]! text-white border-transparent!' : 'text-[#111318]'
          }`}
        >
          {isRunning ? (
            <>
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Arrêter</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-[#4CE000] text-[#4CE000]" aria-hidden="true" />
              <span>Lancer</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
