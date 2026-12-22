import { useRef, type PointerEvent } from 'react';
import type { PowerPointFrameBounds } from '../../services/resumeWordService';

const MIN_WIDTH = .06;
const MIN_HEIGHT = .02;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function constrainFrame(bounds: PowerPointFrameBounds): PowerPointFrameBounds {
  const width = clamp(bounds.width, MIN_WIDTH, 1);
  const height = clamp(bounds.height, MIN_HEIGHT, 1);
  return { x: clamp(bounds.x, 0, 1 - width), y: clamp(bounds.y, 0, 1 - height), width, height };
}

export function PowerPointFrameHandle({ bounds, label, selected, disabled, vi, onSelect, onChange }: {
  bounds: PowerPointFrameBounds;
  label: string;
  selected: boolean;
  disabled: boolean;
  vi: boolean;
  onSelect: () => void;
  onChange: (bounds: PowerPointFrameBounds) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; width: number; height: number; bounds: PowerPointFrameBounds; resize: boolean }>(undefined);
  const start = (event: PointerEvent<HTMLButtonElement>, resize: boolean) => {
    const slide = element.current?.parentElement?.getBoundingClientRect();
    if (!slide?.width || !slide.height || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.stopPropagation();
    onSelect();
    drag.current = { x: event.clientX, y: event.clientY, width: slide.width, height: slide.height, bounds, resize };
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const origin = drag.current;
    if (!origin || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const x = (event.clientX - origin.x) / origin.width;
    const y = (event.clientY - origin.y) / origin.height;
    if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) < 2) return;
    onChange(constrainFrame(origin.resize ? {
      ...origin.bounds,
      width: clamp(origin.bounds.width + x, MIN_WIDTH, 1 - origin.bounds.x),
      height: clamp(origin.bounds.height + y, MIN_HEIGHT, 1 - origin.bounds.y),
    } : { ...origin.bounds, x: origin.bounds.x + x, y: origin.bounds.y + y }));
  };
  const stop = () => { drag.current = undefined; };

  return <div ref={element} className={`absolute ${selected ? 'z-30' : 'z-20'}`} style={{
    left: `${bounds.x * 100}%`, top: `${bounds.y * 100}%`, width: `${bounds.width * 100}%`, height: `${bounds.height * 100}%`,
  }}>
    <button type="button" disabled={disabled} title={label} aria-label={label} aria-pressed={selected}
      className={`absolute inset-0 touch-none cursor-move truncate rounded-sm border px-1 text-left text-[10px] font-medium text-brand focus-visible:outline focus-visible:outline-brand ${selected ? 'border-brand bg-brand-50 ring-1 ring-brand' : 'border-brand/50 bg-brand-50/90 hover:border-brand'}`}
      onClick={onSelect} onPointerDown={(event) => start(event, false)} onPointerMove={move}
      onLostPointerCapture={stop}
      onKeyDown={(event) => {
        const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        const direction = arrows[event.key];
        if (!direction) return;
        event.preventDefault();
        const step = event.shiftKey ? .04 : .005;
        onSelect();
        onChange(constrainFrame({ ...bounds, x: bounds.x + step * direction[0], y: bounds.y + step * direction[1] }));
      }}>{label}</button>
    {selected && !disabled && <button type="button" aria-label={vi ? 'Đổi kích thước khung' : 'Resize frame'}
      title={vi ? 'Kéo để đổi kích thước' : 'Drag to resize'}
      className="absolute bottom-0 right-0 size-3 touch-none cursor-nwse-resize rounded-sm border border-white bg-brand"
      onPointerDown={(event) => start(event, true)} onPointerMove={move} onLostPointerCapture={stop}
      onKeyDown={(event) => {
        const increment = event.shiftKey ? .04 : .005;
        const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        const direction = directions[event.key];
        if (!direction) return;
        event.preventDefault();
        onChange(constrainFrame({
          ...bounds,
          width: clamp(bounds.width + direction[0] * increment, MIN_WIDTH, 1 - bounds.x),
          height: clamp(bounds.height + direction[1] * increment, MIN_HEIGHT, 1 - bounds.y),
        }));
      }} />}
  </div>;
}
