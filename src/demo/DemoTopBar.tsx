import { ArrowRight, Eye } from 'lucide-react';
import { useDemoMode } from '../context/DemoModeContext';
import { DEMO_ROLES } from '../data/demoData';

export function DemoTopBar() {
  const { isDemo, demoRole, setDemoRole, exitDemo } = useDemoMode();
  if (!isDemo) return null;

  return (
    <div
      role="region"
      aria-label="ডেমো মোড ও ভূমিকা পরিবর্তন"
      className="sticky top-0 z-40 border-b border-[#D4A843]/35 bg-[#064E3B] text-white print:hidden"
    >
      <div className="mx-auto flex h-10 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-4 lg:px-6 xl:px-8">
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto no-scrollbar">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#D4A843]/60 bg-[#D4A843]/15 px-2 py-0.5 text-[11px] font-bold text-[#FDE68A]">
            <Eye className="h-3 w-3" />
            ডেমো
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {DEMO_ROLES.map((item) => {
              const active = demoRole === item.role;
              return (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => setDemoRole(item.role)}
                  aria-pressed={active}
                  className={`shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-white text-[#064E3B] shadow-sm'
                      : 'text-emerald-100/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
        <button
          type="button"
          onClick={() => exitDemo('/create-club')}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-[#D4A843] px-2.5 py-1 text-[11px] font-bold text-[#10231C] transition-colors hover:bg-[#E2B854]"
        >
          <span>নিজের ক্লাব খুলুন</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
