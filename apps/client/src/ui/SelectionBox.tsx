import { useEffect, useRef } from 'react';
import { dragBox } from './dragBox';

/** Overlay for box selection; positioned by the selection input through `dragBox`. */
export function SelectionBox() {
  const box = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    dragBox.attach(box.current);
    dragBox.attachRing(ring.current);
    return () => {
      dragBox.attach(null);
      dragBox.attachRing(null);
    };
  }, []);
  return (
    <>
      <div ref={box} className="drag-box" aria-hidden="true" />
      <div ref={ring} className="touch-ring" aria-hidden="true" />
    </>
  );
}
