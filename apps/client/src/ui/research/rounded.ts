/** Numbers to one decimal at most (upgrades can leave fractions). */
export const rounded = (value: number) => Math.round(value * 10) / 10;
