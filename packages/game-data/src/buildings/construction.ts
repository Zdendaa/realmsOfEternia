/** How builders supply their construction sites. */
export const CONSTRUCTION_RULES = {
  /**
   * Units of one material a builder carries from storage per trip, never more than the
   * site still lacks. Builders walked most of the time with one unit per trip; the
   * material is paid for at placement, so this changes no income (gatherers carry
   * `GATHER_RULES.carryCapacity`).
   */
  carryPerTrip: 3,
} as const;
