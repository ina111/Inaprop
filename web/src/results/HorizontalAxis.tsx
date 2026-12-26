import { memo, useLayoutEffect, useRef, useState } from "react";
import { horizontalTicks } from "./axis";

export const HorizontalAxis = memo(function HorizontalAxis({
  lo,
  hi,
}: {
  lo: number;
  hi: number;
}) {
  const axis = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = axis.current!;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="horizontalAxis" ref={axis} aria-hidden="true">
      {horizontalTicks(lo, hi, width).map(({ left, label }) => (
        <div key={label} className="vgrid" style={{ left: left + "%" }}>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
});
