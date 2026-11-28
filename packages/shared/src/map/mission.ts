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
 * `wave`: monsters appear around (x, z) and attack-move to the nearest player's Town
 * Hall. Unit kinds are game-data ids; unknown ones are skipped, like camps'.
 */
export interface TriggerAction {
  type: 'wave';
  x: number;
  z: number;
  units: readonly { unit: string; count: number }[];
}

export interface TriggerAnnouncement {
  /** Shown with the time left before it fires. */
  countdown: string;
  /** Shown for a moment once it has fired. */
  fired: string;
}
