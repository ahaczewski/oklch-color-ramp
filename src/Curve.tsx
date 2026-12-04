import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { clamp } from './color';

type Handle = {
  /** Which of the curve's four points it moves. */
  point: number;
  label: string;
  /** The point only moves up and down. */
  vertical?: boolean;
};
type CurveProps = {
  label: string;
  className: string;
  /** Four x, y pairs from 0 to 1: first end, two handles, last end. */
  values: number[];
  straight?: boolean;
  handles: Handle[];
  /** Describes a height to screen readers. */
  describe: (y: number) => string;
  onChange: (values: number[]) => void;
  /** Drawn behind the curve and on top of it, on a 100 by 100 area. */
  back: ReactNode;
  dots?: ReactNode;
};

const steps: Record<string, [number, number]> = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] };

/** A bezier curve with draggable handles. */
export function Curve({ label, className, values, straight, handles, describe, onChange, back, dots }: CurveProps) {
  const [a, b, c, d, e, f, g, h] = values.map((v, i) => (i % 2 ? 100 - v * 100 : v * 100));
  const move = ({ point, vertical }: Handle, x: number, y: number) =>
    onChange(values.with(point * 2, vertical ? values[point * 2] : clamp(x)).with(point * 2 + 1, clamp(y)));
  const drag = (handle: Handle, event: PointerEvent<SVGCircleElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const at = (offset: number, size: number) => ((offset / size) * 116 - 8) / 100;
    move(handle, at(event.clientX - box.left, box.width), 1 - at(event.clientY - box.top, box.height));
  };
  const nudge = (handle: Handle, event: KeyboardEvent) => {
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    move(handle, values[handle.point * 2] + step[0], values[handle.point * 2 + 1] + step[1]);
  };
  return (
    <svg className={className} viewBox="-8 -8 116 116" role="group" aria-label={label}>
      {back}
      <g className="curve">
        <path className="line" d={straight ? `M${a} ${b}L${g} ${h}` : `M${a} ${b}C${c} ${d} ${e} ${f} ${g} ${h}`} />
        {dots}
        {handles.length > 0 && <path className="arm" d={`M${a} ${b}L${c} ${d}M${g} ${h}L${e} ${f}`} />}
        {handles.map(handle => {
          const [x, y] = values.slice(handle.point * 2, handle.point * 2 + 2);
          return (
            <circle className="handle" key={handle.point} r="4.5" cx={x * 100} cy={100 - y * 100}
              tabIndex={0} role="slider" aria-label={`${handle.label}, arrow keys move it`}
              aria-valuemin={0} aria-valuemax={1} aria-valuenow={+y.toFixed(2)} aria-valuetext={`x ${x.toFixed(2)}, ${describe(y)}`}
              onPointerDown={event => event.currentTarget.setPointerCapture(event.pointerId)}
              onPointerMove={event => drag(handle, event)}
              onKeyDown={event => nudge(handle, event)} />
          );
        })}
      </g>
    </svg>
  );
}
