export const config = {
  port: Number(process.env.PORT ?? 2567),
  /** Websites whose pages may connect (`ALLOWED_ORIGINS`, comma separated); none: any. */
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean),
} as const;
