import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[cricket-motion-studio]', error, info);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex h-screen items-center justify-center bg-ink-950 p-6 text-paper">
        <div className="max-w-md rounded-[8px] border border-ink-700 bg-ink-850 p-6">
          <TriangleAlert className="h-6 w-6 text-accent" />
          <p className="mt-3 text-[15px] font-semibold">The studio hit an unexpected error</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">{this.state.error.message}</p>
          <button onClick={() => window.location.reload()} className="mt-4 inline-flex h-9 items-center gap-2 rounded-[6px] border border-accent bg-accent px-3.5 text-[12px] font-semibold text-white">
            <RefreshCw className="h-4 w-4" /> Reload studio
          </button>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
