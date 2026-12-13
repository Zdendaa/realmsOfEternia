/**
 * A mission: declarative data, no scripts, so the simulation runs it the same way on
 * every machine. Deliberately only as large as what the maps need today; the campaign
 * will grow it (more conditions, actions and objective kinds).
 */
export interface MissionDefinition {
  /**
   * How a player wins, besides being the last side with a Town Hall: by getting every one
   * of these done. None (or absent): there is no victory this way.
   */
  objectives?: readonly ObjectiveDefinition[];
  /** Each fires once, on the first tick its condition holds. */
  triggers?: readonly TriggerDefinition[];
}

/**
 * `clearMonsters`: every trigger that sends monsters has fired and no monster (camps,
 * waves) is left. Never done on a map without camps or such triggers.
 */
export interface ObjectiveDefinition {
  type: 'clearMonsters';
}

export interface TriggerDefinition {
  /** Unique within the mission: the match state remembers a fired trigger by it. */
  id: string;
  when: TriggerCondition;
  /** What happens when it fires, in order. */
  actions: readonly TriggerAction[];
  /** What players are told about it; absent: it fires unannounced. */
  announce?: TriggerAnnouncement;
}

/** `time`: `at` seconds into the match. */
export interface TriggerCondition {
  type: 'time';
  at: number;
}

/**
 * `wave`: monsters appear and attack-move to a Town Hall. Unit kinds are game-data ids;
 * unknown ones are skipped, like camps'. Either they appear around (x, z) and go for the
 * player Town Hall nearest to that point, or (`perStart`) one such wave appears at **every**
 * player's Town Hall still standing, `distance` from it toward the middle of the map, and
 * goes for that hall: every player present is attacked alike, an empty start slot gets no wave.
 */
export type TriggerAction = {
  type: 'wave';
  units: readonly { unit: string; count: number }[];
} & (
  | { x: number; z: number; perStart?: never }
  | { perStart: { distance: number }; x?: never; z?: never }
);

export interface TriggerAnnouncement {
  /** Shown with the time left before it fires. */
  countdown: string;
  /** Shown for a moment once it has fired. */
  fired: string;
}
