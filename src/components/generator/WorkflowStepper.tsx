import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export const GENERATOR_STEPS = [
  { id: 1, label: 'Upload', detail: 'Reference images' },
  { id: 2, label: 'Analyze', detail: 'Vision + pixels' },
  { id: 3, label: 'Review', detail: 'Layers + palette' },
  { id: 4, label: 'Theme', detail: '19 graphics' },
  { id: 5, label: 'Motion', detail: 'Editable tracks' },
  { id: 6, label: 'Validate', detail: 'Package archive' },
  { id: 7, label: 'Studio', detail: 'Open and edit' },
  { id: 8, label: 'Export', detail: 'ZIP + renderer' },
] as const;

export type GeneratorStep = (typeof GENERATOR_STEPS)[number]['id'];

export function WorkflowStepper({ step, maxStep, onStep }: { step: GeneratorStep; maxStep: number; onStep: (step: GeneratorStep) => void }) {
  return (
    <div className="overflow-x-auto">
      <ol className="flex min-w-[820px] items-stretch gap-0 border border-ink-700 bg-ink-850">
        {GENERATOR_STEPS.map((entry, index) => {
          const done = maxStep > entry.id;
          const active = step === entry.id;
          const enabled = entry.id <= maxStep;
          return (
            <li key={entry.id} className="relative flex min-w-0 flex-1 items-center">
              <button
                type="button"
                disabled={!enabled}
                onClick={() => onStep(entry.id)}
                className={cn(
                  'group flex h-[58px] w-full items-center gap-2 px-2.5 text-left transition-colors',
                  active ? 'bg-accent/8' : enabled ? 'hover:bg-ink-800' : 'cursor-not-allowed',
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold tabular-nums',
                    done ? 'border-ok/50 bg-ok/10 text-ok' : active ? 'border-accent bg-accent text-white' : enabled ? 'border-ink-600 text-paper' : 'border-ink-700 text-muted/60',
                  )}
                >
                  {done ? <Check className="h-3 w-3" /> : entry.id}
                </span>
                <span className="min-w-0">
                  <span className={cn('block truncate text-[11px] font-semibold uppercase tracking-[0.07em]', active ? 'text-paper' : enabled ? 'text-paper/80' : 'text-muted/55')}>{entry.label}</span>
                  <span className="block truncate text-[9px] text-muted">{entry.detail}</span>
                </span>
              </button>
              {index < GENERATOR_STEPS.length - 1 && <span className={cn('absolute right-0 top-1/2 h-3 w-px -translate-y-1/2', done ? 'bg-ok/40' : 'bg-ink-700')} />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
