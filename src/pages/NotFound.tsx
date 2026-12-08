import { Link } from 'react-router-dom';
import { Compass, ArrowLeft } from 'lucide-react';

export function NotFoundPage() {
  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="max-w-md rounded-[8px] border border-ink-700 bg-ink-850 p-6 text-center">
        <Compass className="mx-auto h-7 w-7 text-muted" />
        <p className="mt-3 font-cond text-[32px] font-semibold leading-none text-paper">404 · Off the scorecard</p>
        <p className="mt-2 text-[11.5px] leading-relaxed text-muted">This route is not part of the studio. Jump back to the dashboard or open a theme.</p>
        <Link to="/" className="mt-4 inline-flex h-9 items-center gap-2 rounded-[6px] border border-accent bg-accent px-3.5 text-[12.5px] font-semibold text-white">
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Link>
      </div>
    </div>
  );
}
