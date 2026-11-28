import { rounded } from './rounded';

/** A stat as "12 +2": the base number, and what research adds (nothing: just the base). */
export function Upgraded({ base, value }: { base: number; value: number }) {
  const bonus = rounded(value - base);
  return (
    <>
      {rounded(base)}
      {bonus !== 0 && (
        <span className="stat-bonus" title="From research">
          {' '}
          {bonus > 0 ? '+' : '−'}
          {Math.abs(bonus)}
        </span>
      )}
    </>
  );
}
