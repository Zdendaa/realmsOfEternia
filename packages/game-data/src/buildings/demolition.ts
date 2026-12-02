/**
 * Tearing down your own buildings. Each refund is a share of the building type's cost,
 * every resource rounded down (a house, 4 wood and 2 stone, gives 3 and 1 back as a
 * site and 2 and 1 once finished). Queues a building
 * held (training, a tower upgrade, research at the last Library) are cancelled and
 * refunded in full, as their own cancel buttons do.
 */
export const DEMOLITION_RULES = {
  /**
   * Cancelling a construction site gives back this share of its cost, however far it got
   * (material builders were carrying to it is part of that cost). Most, not all, so
   * placing and cancelling isn't free.
   */
  siteRefund: 0.9,
  /** Demolishing a finished building gives back this share of its type's cost. */
  buildingRefund: 0.5,
} as const;
