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
    <header className="sticky top-0 z-30 h-[52px] md:h-[68px]">
      <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('generator');
          }}
          className="font-display text-[19px] font-bold tracking-tight text-[#0F141E] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4E5CF6]"
        >
          PseudoBot
        </a>

        <nav
          aria-label="Navigation principale"
          className="hidden md:flex items-center gap-1 rounded-full glass-bar p-1 text-sm font-medium"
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
                className={`rounded-full px-4 py-1.5 whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#4E5CF6] ${
                  active
                    ? 'glass-pill-active text-[#0F141E]'
                    : 'text-[#5A6478] hover:text-[#0F141E]'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {item.label}
                {count > 0 && (
                  <span className="ml-1.5 tabular-nums text-xs text-[#70798C]">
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
          className={`inline-flex h-10 min-w-[44px] items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.96] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4E5CF6] ${
            isRunning ? 'glass-btn-dark' : 'glass-btn-primary'
          }`}
        >
          {isRunning ? (
            <>
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>Arrêter</span>
            </>
          ) : (
            <>
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>Lancer</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
