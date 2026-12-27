interface XadikFooterProps {
  className?: string;
  tone?: 'auto' | 'light' | 'dark';
}

/**
 * Quiet, single-line developer credit footer with flanking hairlines
 * and the code-rendered gradient-X XADIK wordmark.
 */
export function XadikFooter({ className = '', tone = 'auto' }: XadikFooterProps) {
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

  const wordmarkCls =
    tone === 'dark'
      ? 'text-emerald-200 hover:text-emerald-100'
      : tone === 'light'
        ? 'text-[#065F46] hover:text-[#047857]'
        : 'text-[#065F46] hover:text-[#047857] dark:text-emerald-300 dark:hover:text-emerald-200';

  return (
    <footer
      aria-label="Developer credit"
      className={`print:hidden w-full py-4 ${className}`}
    >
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
