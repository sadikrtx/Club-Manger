import { Link } from 'react-router-dom';
import { ArrowLeft, CreditCard, LockKeyhole } from 'lucide-react';
import { useRoleView } from '../context/RoleViewContext';
import { getRouteAccessReason } from '../lib/rolePermissions';
import { ROLE_META } from '../lib/roles';

export function AccessDeniedPage({ pathname }: { pathname: string }) {
  const { effectiveRole, actualRole, isViewingAsAlternate, resetRoleView } = useRoleView();
  const roleLabel = ROLE_META[effectiveRole]?.label || 'সদস্য';
  const actualLabel = ROLE_META[actualRole]?.label || 'সদস্য';
  const reason = getRouteAccessReason(pathname);

  return (
    <section className="mx-auto flex min-h-[55vh] max-w-lg flex-col items-center justify-center rounded-[24px] border border-[#10231C]/10 bg-white px-6 py-10 text-center shadow-sm dark:border-emerald-200/15 dark:bg-[#0D221B]">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
        <LockKeyhole className="h-7 w-7" aria-hidden="true" />
      </div>

      <h2 className="mt-5 text-xl font-bold text-[#10231C] dark:text-white">
        এই পাতায় প্রবেশের অনুমতি নেই
      </h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#47635A] dark:text-emerald-100/75">
        {reason}
      </p>

      <p className="mt-4 text-xs font-medium text-[#47635A] dark:text-emerald-100/60">
        বর্তমান ভিউ: <strong className="text-[#10231C] dark:text-white">{roleLabel}</strong>
        {isViewingAsAlternate && ` · আসল পদ: ${actualLabel}`}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <Link
          to="/home"
          className="tap-scale inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#059669] px-4 text-sm font-semibold text-white hover:bg-[#065F46]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          ড্যাশবোর্ডে ফিরুন
        </Link>
        {isViewingAsAlternate ? (
          <button
            type="button"
            onClick={resetRoleView}
            className="tap-scale inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
          >
            {actualLabel} ভিউতে ফিরুন
          </button>
        ) : (
          <Link
            to="/card"
            className="tap-scale inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
          >
            <CreditCard className="h-4 w-4 text-[#059669]" aria-hidden="true" />
            আমার কার্ড
          </Link>
        )}
      </div>
    </section>
  );
}
