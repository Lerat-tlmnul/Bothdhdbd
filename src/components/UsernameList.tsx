import { useState } from 'react';
import { Check, Copy, Download, Heart, Trash2 } from 'lucide-react';
import type { SavedUsername } from '../lib/username';

interface UsernameListProps {
  title: string;
  emptyTitle: string;
  items: SavedUsername[];
  isFavorite: (username: string) => boolean;
  onToggleFavorite: (username: string) => void;
  onRemove?: (username: string) => void;
  onClearAll?: () => void;
  onNotify: (message: string) => void;
}

export function UsernameList({
  title,
  emptyTitle,
  items,
  isFavorite,
  onToggleFavorite,
  onRemove,
  onClearAll,
  onNotify,
}: UsernameListProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopyOne = async (username: string) => {
    try {
      await navigator.clipboard.writeText(username);
      setCopiedKey(username);
      setTimeout(() => setCopiedKey((prev) => (prev === username ? null : prev)), 1500);
    } catch {
      onNotify('Copie impossible.');
    }
  };

  const handleCopyAll = async () => {
    if (items.length === 0) return;
    try {
      await navigator.clipboard.writeText(items.map((item) => item.username).join('\n'));
      onNotify(items.length === 1 ? '1 copié' : `${items.length} copiés`);
    } catch {
      onNotify('Copie impossible.');
    }
  };

  const handleDownload = () => {
    if (items.length === 0) return;
    const blob = new Blob([items.map((item) => item.username).join('\n') + '\n'], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'pseudos-discord.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onNotify('Exporté');
  };

  return (
    <section
      aria-label={title}
      className="glass-panel rounded-[28px] overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#0F141E]/[0.06] px-5 py-4 sm:px-6">
        <div className="flex items-baseline gap-2">
          <h2 className="font-display text-lg font-bold tracking-tight text-[#0F141E]">
            {title}
          </h2>
          <span className="text-sm font-medium text-[#70798C] tabular-nums">
            {items.length}
          </span>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={handleCopyAll}
              aria-label="Tout copier"
              className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#4E5668] transition-colors hover:bg-white/75 hover:text-[#0F141E] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#4E5CF6]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copier</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              aria-label="Exporter"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#4E5668] transition-colors hover:bg-white/75 hover:text-[#0F141E] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#4E5CF6]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
            </button>
            {onClearAll && (
              <button
                type="button"
                onClick={onClearAll}
                aria-label="Tout effacer"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#70798C] transition-colors hover:bg-[#FEF2F2]/85 hover:text-[#DC2626] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#4E5CF6]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-medium text-[#70798C]">{emptyTitle}</p>
        </div>
      ) : (
        <ul className="divide-y divide-[#0F141E]/[0.055]">
          {items.map((item) => {
            const fav = isFavorite(item.username);
            const isCopied = copiedKey === item.username;
            return (
              <li
                key={item.username}
                className="flex min-h-[58px] items-center justify-between gap-3 px-5 py-2 transition-colors hover:bg-white/45 sm:px-6"
              >
                <p className="min-w-0 font-mono text-[17px] font-semibold tracking-wide text-[#0F141E] truncate">
                  {item.username}
                </p>

                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => handleCopyOne(item.username)}
                    aria-label={`Copier ${item.username}`}
                    className={`flex h-11 w-11 items-center justify-center rounded-full transition-all duration-150 active:scale-[0.92] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#4E5CF6] ${
                      isCopied
                        ? 'bg-[#ECFDF5] text-[#059669]'
                        : 'text-[#5A6478] hover:bg-white/80 hover:text-[#0F141E]'
                    }`}
                  >
                    {isCopied ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(item.username)}
                    aria-label={
                      fav
                        ? `Retirer ${item.username} des favoris`
                        : `Ajouter ${item.username} aux favoris`
                    }
                    className="flex h-11 w-11 items-center justify-center rounded-full text-[#5A6478] transition-all duration-150 hover:bg-white/80 active:scale-[0.92] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#4E5CF6]"
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        fav ? 'fill-[#4E5CF6] text-[#4E5CF6]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {onRemove && (
                    <button
                      type="button"
                      onClick={() => onRemove(item.username)}
                      aria-label={`Supprimer ${item.username}`}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-[#70798C] transition-all duration-150 hover:bg-[#FEF2F2]/85 hover:text-[#DC2626] active:scale-[0.92] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#4E5CF6]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
