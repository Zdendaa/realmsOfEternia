/** How builders supply and build their construction sites. */
export const CONSTRUCTION_RULES = {
  /**
   * Units of one material a builder carries from storage per trip, never more than the
   * site still lacks. Builders walked most of the time with one unit per trip; the
   * material is paid for at placement, so this changes no income (gatherers carry
   * `GATHER_RULES.carryCapacity`).
   */
  carryPerTrip: 3,
  /**
   * Work counts in tenths of what one serf does in a tick: a site needs `buildTime` ×
   * tick rate × this much work, so the speed table below stays in whole numbers.
   */
  workPerSerfTick: 10,
  /**
   * Work a site gains per tick by the number of builders working on it (the index):
   * 1×, 1.8×, 2.5×, 3.1×, 3.6×, 4.0×, 4.3× the speed of one serf. Each extra builder still
   * helps, less than the one before; builders beyond the table add nothing more.
   */
  workByBuilders: [0, 10, 18, 25, 31, 36, 40, 43],
} as const;
