import { Fragment } from 'react';
import { tokenizeSearchQuery } from '../lib/search';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Pure React XSS-safe highlighter that marks every matched search token in the text.
 */
export function SearchHighlightText({
  text,
  query,
  className,
}: {
  text: string;
  query?: string | null;
  className?: string;
}) {
  const tokens = tokenizeSearchQuery(query).filter((t) => t.length >= 1);
  if (!text || tokens.length === 0) {
    return <span className={className}>{text}</span>;
  }

  const pattern = tokens
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|');
  if (!pattern) return <span className={className}>{text}</span>;

  let regex: RegExp;
  try {
    regex = new RegExp(`(${pattern})`, 'gi');
  } catch {
    return <span className={className}>{text}</span>;
  }

  const lowerTokens = new Set(tokens.map((t) => t.toLowerCase()));
  const parts = text.split(regex);

  return (
    <span className={className}>
      {parts.map((part, idx) =>
        lowerTokens.has(part.toLowerCase()) ? (
          <mark
            key={idx}
            className="rounded-[3px] bg-emerald-100 px-0.5 font-bold text-[#065F46] dark:bg-emerald-500/30 dark:text-emerald-100"
          >
            {part}
          </mark>
        ) : (
          <Fragment key={idx}>{part}</Fragment>
        ),
      )}
    </span>
  );
}
