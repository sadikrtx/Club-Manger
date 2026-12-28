import { ChevronRight, Clock, Search, Trash2, X, type LucideIcon } from 'lucide-react';
import { SearchHighlightText } from './SearchHighlightText';

export type SearchResultGroupKey =
  | 'member'
  | 'page'
  | 'post'
  | 'notice'
  | 'event'
  | 'sport'
  | 'inventory'
  | 'club';

export const SEARCH_GROUP_LABELS: Record<SearchResultGroupKey, string> = {
  member: 'সদস্য',
  page: 'পেজ',
  post: 'পোস্ট',
  notice: 'নোটিশ',
  event: 'অনুষ্ঠান',
  sport: 'খেলাধুলা',
  inventory: 'জিনিসপত্র',
  club: 'ক্লাব',
};

export interface GlobalSearchHit {
  id: string;
  group: SearchResultGroupKey;
  title: string;
  subtitle: string;
  to: string;
  icon: LucideIcon;
  photoUrl?: string | null;
}

export interface PopularPageChip {
  to: string;
  label: string;
  icon: LucideIcon;
}

/**
 * Shared grouped search results view for desktop dropdown, mobile full-screen sheet,
 * and Ctrl+K command palette. Real-developer look, zero extra helper text.
 */
export function GlobalSearchResults({
  query,
  hits,
  activeIndex,
  onHoverIndex,
  onSelectHit,
  onClearQuery,
  recentSearches,
  onPickRecent,
  onClearRecent,
  popularPages,
  onPickPopular,
  mobile = false,
}: {
  query: string;
  hits: GlobalSearchHit[];
  activeIndex: number;
  onHoverIndex?: (idx: number) => void;
  onSelectHit: (hit: GlobalSearchHit) => void;
  onClearQuery: () => void;
  recentSearches: string[];
  onPickRecent: (term: string) => void;
  onClearRecent: () => void;
  popularPages: PopularPageChip[];
  onPickPopular: (page: PopularPageChip) => void;
  mobile?: boolean;
}) {
  const hasQuery = query.trim().length > 0;

  if (!hasQuery) {
    return (
      <div className="space-y-4 p-3">
        {recentSearches.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-[11px] font-bold text-[#47635A]">সাম্প্রতিক খোঁজ</span>
              <button
                type="button"
                onClick={onClearRecent}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-[#47635A] hover:bg-[#F3F6F5] hover:text-rose-700"
              >
                <Trash2 className="h-3 w-3" />
                <span>মুছুন</span>
              </button>
            </div>
            <div className="space-y-0.5">
              {recentSearches.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => onPickRecent(term)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 text-left transition-colors hover:bg-[#F3F6F5] ${
                    mobile ? 'min-h-[46px]' : 'min-h-[38px]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-[#47635A]" />
                    <span className="truncate text-sm font-medium text-[#10231C]">{term}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]/60" />
                </button>
              ))}
            </div>
          </div>
        )}

        {popularPages.length > 0 && (
          <div>
            <p className="mb-2 px-1 text-[11px] font-bold text-[#47635A]">জনপ্রিয় পেজ</p>
            <div className="flex flex-wrap gap-1.5 px-0.5">
              {popularPages.map((p) => {
                const Icon = p.icon;
                return (
                  <button
                    key={p.to}
                    type="button"
                    onClick={() => onPickPopular(p)}
                    className={`tap-scale inline-flex items-center gap-1.5 rounded-xl border border-[#10231C]/10 bg-[#F4F7F6] font-semibold text-[#10231C] transition-colors hover:border-[#059669]/35 hover:bg-[#ECFDF5] hover:text-[#065F46] ${
                      mobile ? 'min-h-[40px] px-3 text-xs' : 'min-h-[34px] px-2.5 text-xs'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (hits.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-4 py-10 text-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#47635A]">
          <Search className="h-5 w-5" />
        </span>
        <p className="text-sm font-bold text-[#10231C]">কিছু পাওয়া যায়নি</p>
        <button
          type="button"
          onClick={onClearQuery}
          className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-4 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
        >
          <X className="h-3.5 w-3.5" />
          <span>খোঁজ মুছুন</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-0.5 p-2">
      {hits.map((hit, idx) => {
        const Icon = hit.icon;
        const active = idx === activeIndex;
        const prevGroup = idx > 0 ? hits[idx - 1].group : null;
        return (
          <div key={hit.id}>
            {hit.group !== prevGroup && (
              <p className="px-2.5 pb-1 pt-2.5 text-[11px] font-bold text-[#47635A] first:pt-1">
                {SEARCH_GROUP_LABELS[hit.group]}
              </p>
            )}
            <button
              type="button"
              onMouseEnter={() => onHoverIndex?.(idx)}
              onClick={() => onSelectHit(hit)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl px-2.5 text-left transition-colors ${
                mobile ? 'min-h-[56px] py-2.5' : 'py-2'
              } ${
                active
                  ? 'bg-[#ECFDF5] text-[#065F46]'
                  : 'text-[#10231C] hover:bg-[#F4F7F6]'
              }`}
            >
              <span className="flex min-w-0 items-center gap-3">
                {hit.photoUrl ? (
                  <img
                    src={hit.photoUrl}
                    alt={hit.title}
                    className={`shrink-0 rounded-xl border border-[#10231C]/10 object-cover ${
                      mobile ? 'h-10 w-10' : 'h-9 w-9'
                    }`}
                  />
                ) : (
                  <span
                    className={`flex shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#059669] ${
                      mobile ? 'h-10 w-10' : 'h-9 w-9'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold">
                    <SearchHighlightText text={hit.title} query={query} />
                  </span>
                  <span className="block truncate text-xs text-[#47635A]">
                    {hit.subtitle}
                  </span>
                </span>
              </span>
              <ChevronRight
                className={`h-4 w-4 shrink-0 ${
                  active ? 'text-[#059669]' : 'text-[#47635A]/55'
                }`}
              />
            </button>
          </div>
        );
      })}
    </div>
  );
}
