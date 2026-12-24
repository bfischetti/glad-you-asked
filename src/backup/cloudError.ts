/**
 * Why the owner's cloud didn't do something. `accessLost`: only signing in again helps. `full`: the
 * account has no room left. `offline`: no answer. `failed`: anything else. After the last two,
 * trying again later may work.
 */
export type CloudProblem = 'accessLost' | 'full' | 'offline' | 'failed';

/** Its message never holds a token, a file or what the cloud answered. */
export class CloudError extends Error {
  constructor(
    readonly problem: CloudProblem,
    detail: string,
  ) {
    super(`Cloud backup: ${detail}`);
    this.name = 'CloudError';
  }
}
