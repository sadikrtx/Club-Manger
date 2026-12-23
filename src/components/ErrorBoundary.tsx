import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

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
              অ্যাপটি এই মুহূর্তে সঠিকভাবে লোড হয়নি। অনুগ্রহ করে পেজটি আবার লোড করুন।
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="tap-scale mt-5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#059669] px-5 py-3 text-base font-semibold text-white hover:bg-[#065F46]"
            >
              <RotateCcw className="h-5 w-5" />
              <span>আবার লোড করুন</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
