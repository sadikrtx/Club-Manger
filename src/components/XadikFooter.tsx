import { Link } from 'react-router-dom';

interface XadikFooterProps {
  className?: string;
  tone?: 'auto' | 'light' | 'dark';
  hideLegalLinks?: boolean;
}

/**
 * Quiet, single-line developer credit footer with flanking hairlines,
 * optional legal links (/privacy, /data-deletion), and the code-rendered
 * gradient-X XADIK wordmark.
 */
export function XadikFooter({
  className = '',
  tone = 'auto',
  hideLegalLinks = false,
}: XadikFooterProps) {
  const lineCls =
    tone === 'dark'
      ? 'bg-white/12'
      : tone === 'light'
        ? 'bg-[#10231C]/12'
        : 'bg-[#10231C]/12 dark:bg-white/12';

  const textCls =
    tone === 'dark'
      ? 'text-slate-300/70'
      : tone === 'light'
        ? 'text-[#47635A]/80'
        : 'text-[#47635A]/80 dark:text-emerald-100/55';

  const linkCls =
    tone === 'dark'
      ? 'text-slate-300/70 hover:text-emerald-200'
      : tone === 'light'
        ? 'text-[#47635A]/80 hover:text-[#065F46]'
        : 'text-[#47635A]/80 hover:text-[#065F46] dark:text-emerald-100/60 dark:hover:text-emerald-300';

  const wordmarkCls =
    tone === 'dark'
      ? 'text-emerald-200 hover:text-emerald-100'
      : tone === 'light'
        ? 'text-[#065F46] hover:text-[#047857]'
        : 'text-[#065F46] hover:text-[#047857] dark:text-emerald-300 dark:hover:text-emerald-200';

  return (
    <footer
      aria-label="Footer"
      className={`print:hidden w-full py-4 ${className}`}
    >
      {!hideLegalLinks && (
        <nav
          aria-label="আইনি তথ্য"
          className={`mb-2.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] font-medium ${textCls}`}
        >
          <Link to="/privacy" className={`transition-colors hover:underline ${linkCls}`}>
            গোপনীয়তা নীতি
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/data-deletion" className={`transition-colors hover:underline ${linkCls}`}>
            ডেটা মুছে ফেলার নির্দেশনা
          </Link>
        </nav>
      )}
      <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-1">
        <span aria-hidden="true" className={`h-px flex-1 ${lineCls}`} />
        <p className={`shrink-0 whitespace-nowrap text-[11px] font-medium tracking-[0.02em] ${textCls}`}>
          Developed by{' '}
          <a
            href="https://xadik-bd.web.app"
            target="_blank"
            rel="noopener noreferrer"
            className={`font-bold tracking-[0.04em] transition-colors ${wordmarkCls}`}
          >
            <span className="bg-gradient-to-r from-[#059669] via-[#10B981] to-[#0D9488] bg-clip-text font-extrabold text-transparent">
              X
            </span>
            ADIK
          </a>
        </p>
        <span aria-hidden="true" className={`h-px flex-1 ${lineCls}`} />
      </div>
    </footer>
  );
}
