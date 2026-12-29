import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { createLongPress } from './longPress';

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
function TipBox(props: { anchor: Anchor; held: boolean } & Omit<TipProps, 'children'>) {
  const { anchor, side, content, held } = props;
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const { width, height } = box.getBoundingClientRect();
    const { tile, panel } = anchor;
    // Held by a finger: above it, or below where there is no room above.
    const centred = tile.left + (tile.width - width) / 2;
    const above = tile.top - height - GAP;
    const left = held || side === 'top' ? centred : panel.left - width - GAP;
    const top = held
      ? above >= GAP
        ? above
        : tile.bottom + GAP
      : side === 'top'
        ? panel.top - height - GAP
        : tile.top;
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
 * Shows `content` while the mouse is over `children`, while the keyboard focus is on
 * them, or after a long press of a finger (until the next touch). Drawn outside the
 * panels, which would clip it.
 */
export function Tip({ side, content, children }: TipProps) {
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [held, setHeld] = useState(false);
  const [press] = useState(() =>
    createLongPress((element) => {
      setHeld(true);
      setAnchor(anchorOf(element));
    }),
  );
  useEffect(() => press.cancel, [press]);
  useEffect(() => {
    if (!held) return;
    const close = () => {
      setHeld(false);
      setAnchor(null);
    };
    window.addEventListener('pointerdown', close, true);
    return () => window.removeEventListener('pointerdown', close, true);
  }, [held]);
  return (
    <span
      className="tip-anchor"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setAnchor(anchorOf(event.currentTarget));
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') setAnchor(null);
      }}
      onPointerDown={press.onPointerDown}
      onPointerMove={press.onPointerMove}
      onPointerUp={press.onPointerUp}
      onPointerCancel={press.onPointerCancel}
      onClickCapture={press.onClickCapture}
      onContextMenu={(event) => event.preventDefault()}
      onFocus={(event) => {
        // Not after a click: the tooltip would stay when the pointer leaves.
        if (event.target.matches(':focus-visible')) {
          setAnchor(anchorOf(event.currentTarget));
        }
      }}
      onBlur={() => {
        if (!held) setAnchor(null);
      }}
    >
      {children}
      {anchor &&
        createPortal(
          <TipBox anchor={anchor} held={held} side={side} content={content} />,
          document.body,
        )}
    </span>
  );
}
