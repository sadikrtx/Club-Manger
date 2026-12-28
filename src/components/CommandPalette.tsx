import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import {
  GlobalSearchResults,
  type GlobalSearchHit,
  type PopularPageChip,
} from './GlobalSearchResults';
import {
  clearRecentSearches,
  loadRecentSearches,
  saveRecentSearch,
} from '../lib/search';

export function CommandPalette({
  open,
  onClose,
  buildHits,
  popularPages,
}: {
  open: boolean;
  onClose: () => void;
  buildHits: (query: string) => GlobalSearchHit[];
  popularPages: PopularPageChip[];
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setRecentSearches(loadRecentSearches());
      const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const hits = useMemo<GlobalSearchHit[]>(() => buildHits(query), [buildHits, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const openHit = (hit: GlobalSearchHit) => {
    if (query.trim()) {
      setRecentSearches(saveRecentSearch(query));
    }
    navigate(hit.to);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (hits.length === 0 ? 0 : (prev + 1) % hits.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          hits.length === 0 ? 0 : (prev - 1 + hits.length) % hits.length,
        );
      } else if (e.key === 'Enter' && hits[activeIndex]) {
        e.preventDefault();
        openHit(hits[activeIndex]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, hits, activeIndex, query]);

  if (!open) return null;

  return (
    <div
      className="backdrop-enter fixed inset-0 z-[90] flex items-start justify-center bg-[#071410]/45 backdrop-blur-[3px] sm:px-4 sm:pt-[9vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="খুঁজুন"
    >
      <div className="sheet-enter flex h-dvh w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-auto sm:max-h-[76dvh] sm:max-w-xl sm:rounded-[22px] sm:border sm:border-[#10231C]/12 dark:bg-[#0D221B]">
        <div className="flex shrink-0 items-center gap-2.5 border-b border-[#10231C]/10 px-4 py-3">
          <Search className="h-4.5 w-4.5 shrink-0 text-[#059669]" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="সদস্য, পেজ, পোস্ট, নোটিশ, জিনিসপত্র…"
            className="h-10 flex-1 bg-transparent text-base font-medium text-[#10231C] placeholder:text-[#47635A]/65 focus:outline-none sm:h-9 sm:text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="খোঁজ মুছুন"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#47635A] hover:bg-[#F3F6F5]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="rounded-lg border border-[#10231C]/12 bg-[#F4F7F6] px-2.5 py-1 text-xs font-bold text-[#47635A] hover:bg-[#E7ECEA]"
          >
            Esc
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain sm:max-h-[58vh]">
          <GlobalSearchResults
            query={query}
            hits={hits}
            activeIndex={activeIndex}
            onHoverIndex={setActiveIndex}
            onSelectHit={openHit}
            onClearQuery={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            recentSearches={recentSearches}
            onPickRecent={(term) => {
              setQuery(term);
              inputRef.current?.focus();
            }}
            onClearRecent={() => {
              clearRecentSearches();
              setRecentSearches([]);
            }}
            popularPages={popularPages}
            onPickPopular={(page) => {
              navigate(page.to);
              onClose();
            }}
            mobile={typeof window !== 'undefined' && window.innerWidth < 640}
          />
        </div>
      </div>
    </div>
  );
}
