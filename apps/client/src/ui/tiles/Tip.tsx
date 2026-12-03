import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Free space between the tooltip, what it explains and the window's edge (pixels). */
const GAP = 8;

interface Anchor {
  /** What the tooltip explains, and the panel it is in. */
  tile: DOMRect;
  panel: DOMRect;
}

function anchorOf(element: Element): Anchor {
  const tile = element.getBoundingClientRect();
  return { tile, panel: element.closest('.hud-panel')?.getBoundingClientRect() ?? tile };
}

interface TipProps {
  /** Where it opens: above the panel (the bottom menu), or left of it (the side panel). */
  side: 'top' | 'left';
  content: ReactNode;
  children: ReactNode;
}

/** The open tooltip, kept inside the window. */
function TipBox({ anchor, side, content }: { anchor: Anchor } & Omit<TipProps, 'children'>) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const { width, height } = box.getBoundingClientRect();
    const { tile, panel } = anchor;
    const left = side === 'top' ? tile.left + (tile.width - width) / 2 : panel.left - width - GAP;
    const top = side === 'top' ? panel.top - height - GAP : tile.top;
    const inside = (value: number, size: number, limit: number) =>
      Math.max(GAP, Math.min(value, limit - size - GAP));
    box.style.left = `${inside(left, width, window.innerWidth)}px`;
    box.style.top = `${inside(top, height, window.innerHeight)}px`;
  });
  return (
    <div ref={ref} className="tip" role="tooltip">
      {content}
    </div>
  );
}

/**
 * Shows `content` while the pointer is over `children`, or while the keyboard focus is on
 * them. Drawn outside the panels, which would clip it.
 */
export function Tip({ side, content, children }: TipProps) {
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  return (
    <span
      className="tip-anchor"
      onPointerEnter={(event) => setAnchor(anchorOf(event.currentTarget))}
      onPointerLeave={() => setAnchor(null)}
      onFocus={(event) => {
        // Not after a click: the tooltip would stay when the pointer leaves.
        if (event.target.matches(':focus-visible')) {
          setAnchor(anchorOf(event.currentTarget));
        }
      }}
      onBlur={() => setAnchor(null)}
    >
      {children}
      {anchor &&
        createPortal(<TipBox anchor={anchor} side={side} content={content} />, document.body)}
    </span>
  );
}
