import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCw } from 'lucide-react';

/** A page file could not be downloaded: weak internet, or the website was updated while this tab was open. */
const isMissingFile = (e: unknown) => /dynamically imported module|importing a module script|Unable to preload|ChunkLoadError|valid JavaScript MIME type/i.test(String((e as Error)?.message ?? e));
const KEY = 'lw.reloaded';

/** Loads the page again once by itself; a second failure within a minute shows the message instead (never an endless loop). */
function reloadOnce() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch { return false; } // no storage: we could not tell a second failure from the first
  window.location.reload();
  return true;
}

/** Shows a short message with a way on, instead of an empty page, when part of the website cannot be shown. */
export class ErrorBoundary extends Component<{ children: ReactNode; full?: boolean; /** the address: opening another page clears the message */ at?: string }, { failed: '' | 'file' | 'error'; reloading: boolean }> {
  state = { failed: '' as '' | 'file' | 'error', reloading: false };
  static getDerivedStateFromError(e: unknown) { return { failed: isMissingFile(e) ? 'file' as const : 'error' as const }; }
  componentDidCatch(e: Error, info: ErrorInfo) {
    console.error(e, info.componentStack);
    if (isMissingFile(e) && navigator.onLine !== false && reloadOnce()) this.setState({ reloading: true });
  }
  componentDidUpdate(before: { at?: string }) { if (this.state.failed && before.at !== this.props.at) this.setState({ failed: '', reloading: false }); }
  render() {
    const { failed, reloading } = this.state;
    if (!failed) return this.props.children;
    if (reloading) return <div className="min-h-[60vh]" role="status" aria-label="Loading" />;
    return (
      <div role="alert" className={`flex flex-col items-center justify-center gap-3 px-6 py-16 text-center ${this.props.full ? 'min-h-screen bg-white' : 'min-h-[60vh]'}`}>
        <h1 className="text-3xl text-ink">This page did not load</h1>
        <p className="max-w-md text-base text-ink-soft">{failed === 'file' ? 'Check your internet connection and load the page again.' : 'Something went wrong on this page. Loading it again usually helps.'}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => window.location.reload()} className="btn btn-md btn-gold"><RotateCw size={15} />Load again</button>
          {/* a normal link, so the browser fetches the home page fresh */}
          <a href="/" className="btn btn-md btn-outline">Go to the home page</a>
        </div>
      </div>
    );
  }
}
