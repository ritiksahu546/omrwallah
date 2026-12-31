import { Component, type ErrorInfo, type ReactNode } from 'react';
import { captureError } from '../../lib/sentry';
import { isChunkLoadError, recoverFromChunkLoadError } from '../../lib/chunkLoadRecovery';

type Props = { children: ReactNode };
type State = { hasError: boolean; recoveringChunk: boolean };

/**
 * Poori app ke liye error boundary.
 * Crash ho to safed screen ki jagah saaf message aata hai,
 * aur error Sentry ko report ho jata hai (production me DSN ho tab).
 */
export default class AppErrorBoundary extends Component<Props, State> {
  declare props: Props;
  declare state: State;
  declare setState: (partial: Partial<State>) => void;

  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, recoveringChunk: false };
  }

  static getDerivedStateFromError(error: Error): State {
    // Chunk-load fail par error screen ki jagah loading dikhao;
    // componentDidCatch ek auto-reload karega (guard ke saath).
    return { hasError: true, recoveringChunk: isChunkLoadError(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (isChunkLoadError(error)) {
      // Deploy ke baad purana chunk 404: ek baar reload, Sentry noise nahi.
      // Guard rok de (dusri baar fail) to normal error screen dikhegi.
      if (recoverFromChunkLoadError(error)) return;
      this.setState({ recoveringChunk: false });
      return;
    }
    captureError(error, info.componentStack ?? undefined);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    if (this.state.recoveringChunk) {
      // Auto-reload ho raha hai — safed jhatke ki jagah loading hi rahe.
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#f5f7fb] px-4" role="status" aria-label="Page load ho raha hai">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-[#2463eb]" />
        </div>
      );
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5f7fb] px-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm">
          <h1 className="text-lg font-semibold text-[#17243e]">Kuch gadbad ho gayi</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Page load nahi ho paya. Refresh karke dobara try karo, problem hum tak pahunch gayi hai.
          </p>
          <div className="mt-5 flex gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] flex-1 rounded-xl bg-[#2463eb] px-4 text-sm font-semibold text-white active:scale-[0.98]"
            >
              Refresh karo
            </button>
            <a
              href="/"
              className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-[#17243e] active:scale-[0.98]"
            >
              Home
            </a>
          </div>
        </div>
      </div>
    );
  }
}
