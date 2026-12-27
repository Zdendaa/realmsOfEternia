import { execSync } from 'node:child_process';

/**
 * Which code this is, so two players can tell they run the same: the commit (Vercel names
 * it; else git), or "local" outside a repository.
 */
export function buildId(): string {
  const fromHost = process.env.VERCEL_GIT_COMMIT_SHA;
  if (fromHost) return fromHost;
  try {
    return execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'local';
  }
}
