import { CheckCircle2, Heart, Search, SlidersHorizontal } from 'lucide-react';
import type { AppTab } from './TopBar';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  availableCount: number;
  favoritesCount: number;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  availableCount,
  favoritesCount,
}: BottomNavProps) {
  const tabs: {
    id: AppTab;
    label: string;
    icon: typeof SlidersHorizontal;
    count?: number;
  }[] = [
    { id: 'generator', label: 'Bot', icon: SlidersHorizontal },
    { id: 'available', label: 'Libres', icon: CheckCircle2, count: availableCount },
    { id: 'favorites', label: 'Favoris', icon: Heart, count: favoritesCount },
    { id: 'check', label: 'Vérifier', icon: Search },
  ];

  return (
    <>
      <div aria-hidden="true" className="refract-footer-veil md:hidden" />
      <div className="pointer-events-none fixed bottom-3 left-0 right-0 z-40 px-4 md:hidden">
        <nav
          aria-label="Navigation mobile"
          className="pointer-events-auto liquid-pill mx-auto grid h-[58px] max-w-md grid-cols-4 items-center rounded-full p-1"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-full transition-all duration-150 active:scale-[0.95] cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1687FF] ${
                  active
                    ? 'bg-[#111318] text-white'
                    : 'text-[#4B5563] hover:text-[#111318]'
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <Icon
                    className="h-[19px] w-[19px]"
                    strokeWidth={active ? 2.25 : 1.85}
                    aria-hidden="true"
                  />
                  {typeof tab.count === 'number' && tab.count > 0 && (
                    <span
                      className={`absolute -top-1.5 -right-3.5 min-w-[14px] text-center text-[10px] font-bold leading-none tabular-nums ${
                        active ? 'text-[#73FF1A]' : 'text-[#4B5563]'
                      }`}
                    >
                      {tab.count > 99 ? '99+' : tab.count}
                    </span>
                  )}
                </span>
                <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </>
  );
}
