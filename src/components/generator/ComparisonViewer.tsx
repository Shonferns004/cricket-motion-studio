import { Columns2, Image as ImageIcon, Layers, ScanLine, Sparkles } from 'lucide-react';
import type { Graphic, ReferenceImageRecord } from '@/domain/types';
import { designView } from '@/domain/preview';
import { ScaledStage } from '@/renderer/GraphicsRenderer';
import { cn } from '@/lib/utils';
import { kindLabel } from '@/domain/reconstructionClient';

export type ComparisonMode = 'original' | 'reconstruction' | 'side' | 'overlay' | 'difference';

const MODES: Array<{ id: ComparisonMode; label: string; icon: typeof ImageIcon }> = [
  { id: 'original', label: 'Original', icon: ImageIcon },
  { id: 'reconstruction', label: 'Reconstructed', icon: Sparkles },
  { id: 'side', label: 'Side by side', icon: Columns2 },
  { id: 'overlay', label: 'Overlay', icon: Layers },
  { id: 'difference', label: 'Difference', icon: ScanLine },
];

export function ComparisonViewer({
  reference,
  graphic,
  view,
  mode,
  onMode,
  background,
  className,
}: {
  reference?: ReferenceImageRecord;
  graphic?: Graphic;
  view: Record<string, unknown>;
  mode: ComparisonMode;
  onMode: (mode: ComparisonMode) => void;
  background: string;
  className?: string;
}) {
  const data = graphic ? designView(graphic.key, view) : view;
  const renderStage = () =>
    graphic ? (
      <ScaledStage
        graphic={graphic}
        data={data}
        playing={false}
        loop={false}
        mode="preview"
        time={Math.max(0, graphic.duration - 0.4)}
        className="absolute inset-0"
      />
    ) : null;

  return (
    <div className={cn('overflow-hidden rounded-[7px] border border-ink-700 bg-ink-900', className)}>
      <div className="flex flex-wrap items-center gap-1 border-b border-ink-700 bg-ink-850 px-2 py-1.5">
        <span className="mr-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">Visual comparison</span>
        <div className="ml-auto flex flex-wrap items-center gap-0.5">
          {MODES.map((entry) => (
            <button
              key={entry.id}
              onClick={() => onMode(entry.id)}
              className={cn(
                'inline-flex h-6 items-center gap-1 rounded-[4px] border px-1.5 text-[9.5px] font-medium transition-colors',
                mode === entry.id ? 'border-select/40 bg-select/10 text-select' : 'border-transparent text-muted hover:bg-ink-800 hover:text-paper',
              )}
            >
              <entry.icon className="h-3 w-3" />
              {entry.label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'side' ? (
        <div className="grid grid-cols-2 gap-px bg-ink-700">
          <div>
            <MonitorLabel>Reference</MonitorLabel>
            <div className="relative aspect-video overflow-hidden bg-[#05070b]">
              {reference ? <img src={reference.dataUrl} alt={reference.name} className="absolute inset-0 h-full w-full object-contain" /> : <Empty />}
              <span className="absolute bottom-2 left-2 rounded-[2px] bg-black/60 px-1.5 py-0.5 text-[8px] uppercase tracking-[0.08em] text-white/70">{reference ? kindLabel(reference.kind) : 'No image'}</span>
            </div>
          </div>
          <div>
            <MonitorLabel>Reconstruction</MonitorLabel>
            <div className="relative aspect-video overflow-hidden" style={{ background }}>
              {renderStage()}
              <span className="absolute bottom-2 left-2 rounded-[2px] bg-black/60 px-1.5 py-0.5 text-[8px] uppercase tracking-[0.08em] text-white/70">{graphic ? graphic.name : 'No graphic'}</span>
            </div>
          </div>
        </div>
      ) : (
        <div>
          <MonitorLabel>
            {mode === 'original' ? 'Reference' : mode === 'reconstruction' ? 'Reconstructed graphic' : mode === 'overlay' ? 'Overlay alignment' : 'Difference blend'}
          </MonitorLabel>
          <div className="relative aspect-video overflow-hidden bg-[#05070b]">
            <div className="absolute inset-0 opacity-35" style={{ background: 'radial-gradient(70% 70% at 50% 40%, rgba(255,255,255,.12), transparent 70%)' }} />
            {mode === 'original' && reference && <img src={reference.dataUrl} alt={reference.name} className="absolute inset-0 h-full w-full object-contain" />}
            {mode === 'original' && !reference && <Empty />}
            {mode === 'reconstruction' && <div className="absolute inset-0" style={{ background }}>{renderStage()}</div>}
            {mode === 'overlay' && (
              <>
                {reference && <img src={reference.dataUrl} alt={reference.name} className="absolute inset-0 h-full w-full object-contain" />}
                <div className="absolute inset-0" style={{ background: 'transparent', opacity: 0.78 }}>{renderStage()}</div>
                <div className="pointer-events-none absolute inset-0 border border-dashed border-select/60" />
              </>
            )}
            {mode === 'difference' && (
              <>
                {reference && <img src={reference.dataUrl} alt={reference.name} className="absolute inset-0 h-full w-full object-contain" style={{ filter: 'grayscale(1) contrast(1.4)' }} />}
                <div className="absolute inset-0" style={{ mixBlendMode: 'difference', opacity: 0.95 }}>{renderStage()}</div>
                <div className="pointer-events-none absolute inset-0 bg-white/5" />
              </>
            )}
            <span className="absolute right-2 top-2 rounded-[2px] bg-black/65 px-1.5 py-0.5 text-[8px] uppercase tracking-[0.08em] text-white/75">
              {reference ? `${reference.width} × ${reference.height}` : 'No reference'}
            </span>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between border-t border-ink-700 bg-ink-850 px-2 py-1 text-[8.5px] text-muted">
        <span>{mode === 'difference' ? 'Blend difference is a visual alignment check, not a pixel score.' : 'Graphics render from editable layers — the source image is never used as the final graphic.'}</span>
        <span className="font-mono text-muted/80">{graphic ? `${graphic.width}×${graphic.height}` : '—'}</span>
      </div>
    </div>
  );
}

function MonitorLabel({ children }: { children: React.ReactNode }) {
  return <div className="border-b border-ink-700 bg-ink-900/70 px-2 py-1 text-[8px] font-semibold uppercase tracking-[0.1em] text-muted">{children}</div>;
}

function Empty() {
  return <div className="absolute inset-0 flex items-center justify-center text-[10px] text-white/35">No reference image</div>;
}
