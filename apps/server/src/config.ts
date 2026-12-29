export const config = {
  port: Number(process.env.PORT ?? 2567),
  /** Websites whose pages may connect (`ALLOWED_ORIGINS`, comma separated); none: any. */
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean),
  /** Rooms the server holds at once, and how many of them one address may have opened. */
  maxRooms: Number(process.env.MAX_ROOMS ?? 50),
  maxRoomsPerAddress: Number(process.env.MAX_ROOMS_PER_ADDRESS ?? 3),
} as const;
