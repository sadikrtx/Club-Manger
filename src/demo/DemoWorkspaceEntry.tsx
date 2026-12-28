import { useCallback, useState } from 'react';
import { DemoModeProvider, useDemoMode } from '../context/DemoModeContext';
import { DemoProviders } from './DemoProviders';
import { ClubWorkspaceRoutes } from '../components/ClubWorkspaceRoutes';
import { type ToastMessage } from '../components/Toast';

function DemoWorkspaceShell() {
  const { demoEnabled, triggerReadOnly, exitDemo } = useDemoMode();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showDemoToast = useCallback(
    (_type: 'success' | 'error', _text: string) => {
      triggerReadOnly();
    },
    [triggerReadOnly],
  );

  if (!demoEnabled) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F4F7F6] p-4">
        <div className="w-full max-w-md rounded-2xl border border-[#10231C]/10 bg-white p-6 text-center shadow-sm">
          <h1 className="text-xl font-bold text-[#10231C]">ডেমো এখন বন্ধ আছে</h1>
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => exitDemo('/create-club')}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#064E3B] px-5 text-sm font-bold text-white hover:bg-[#053D2E]"
            >
              নিজের ক্লাব খুলুন
            </button>
            <button
              type="button"
              onClick={() => exitDemo('/')}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#10231C]/15 bg-white px-5 text-sm font-bold text-[#10231C] hover:bg-[#F3F6F5]"
            >
              হোম পেজে ফিরুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <DemoProviders>
      <ClubWorkspaceRoutes
        showToast={showDemoToast}
        toast={toast}
        onDismissToast={() => setToast(null)}
      />
    </DemoProviders>
  );
}

export function DemoWorkspaceEntry() {
  return (
    <DemoModeProvider>
      <DemoWorkspaceShell />
    </DemoModeProvider>
  );
}
