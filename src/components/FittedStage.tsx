import { useLayoutEffect, useRef, useState } from 'react';
import type { Graphic } from '@/domain/types';
import { GraphicStage } from '@/renderer/GraphicsRenderer';

export function FittedStage({
  graphic,
  data,
  playing,
  loop,
  time,
  onTime,
  onComplete,
  playKey,
  className,
  mode = 'preview',
  reducedMotion,
}: {
  graphic: Graphic;
  data: unknown;
  playing: boolean;
  loop?: boolean;
  time: number;
  onTime?: (time: number) => void;
  onComplete?: () => void;
  playKey?: number;
  className?: string;
  mode?: 'preview' | 'output';
  reducedMotion?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      setScale(Math.min(rect.width / graphic.width, rect.height / graphic.height));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [graphic.width, graphic.height]);

  return (
    <div ref={ref} className={className} style={{ position: 'relative', overflow: 'hidden', width: '100%', height: '100%' }}>
      <div
        style={{
          width: graphic.width,
          height: graphic.height,
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: `translate(-50%, -50%) scale(${scale})`,
          transformOrigin: 'center center',
        }}
      >
        <GraphicStage
          graphic={graphic}
          data={data}
          playing={playing}
          loop={loop}
          time={time}
          onTime={onTime}
          onComplete={onComplete}
          playKey={playKey}
          mode={mode}
          reducedMotion={reducedMotion}
        />
      </div>
    </div>
  );
}
