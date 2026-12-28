import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App ErrorBoundary:', error, info);
  }

  private handleReload = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  private handleResetAndReload = async () => {
    try {
      window.localStorage.removeItem('cm_sidebar_collapsed_v2');
      window.localStorage.removeItem('cm_sidebar_pins');
      window.localStorage.removeItem('bgsc_active_club_id');
      window.sessionStorage.removeItem('cm_app_reloaded_build');
    } catch {
      /* ignore storage errors */
    }
    try {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
    } catch {
      /* ignore cache errors */
    }
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update()));
      }
    } catch {
      /* ignore SW errors */
    }
    this.setState({ hasError: false });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center p-5">
          <div className="glass-surface w-full max-w-md rounded-[22px] p-6 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 text-rose-700">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <h1 className="text-xl font-bold text-[#10231C]">
              একটি অপ্রত্যাশিত সমস্যা হয়েছে
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#47635A]">
              অ্যাপটি এই মুহূর্তে সঠিকভাবে লোড হয়নি। অনুগ্রহ করে পেজটি আবার লোড করুন। সমস্যা থাকলে নিচের রিসেট বাটনে চাপ দিন।
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={this.handleReload}
                className="tap-scale inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 py-3 text-base font-semibold text-white hover:bg-[#065F46]"
              >
                <RotateCcw className="h-5 w-5" />
                <span>আবার লোড করুন</span>
              </button>
              <button
                type="button"
                onClick={() => void this.handleResetAndReload()}
                className="tap-scale inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-[#065F46]/20 bg-white px-5 py-2.5 text-sm font-semibold text-[#065F46] hover:bg-emerald-50"
              >
                <Trash2 className="h-4 w-4" />
                <span>ক্যাশ রিসেট করে আবার খুলুন</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
