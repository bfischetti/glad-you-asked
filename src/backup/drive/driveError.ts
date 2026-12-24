/**
 * Why Google Drive didn't do something. `accessLost`: only signing in again helps. `full`: the
 * account has no room left. `offline`: no answer from Google. `failed`: anything else. After the
 * last two, trying again later may work.
 */
export type DriveProblem = 'accessLost' | 'full' | 'offline' | 'failed';

/** Its message never holds a token, a file or what Google answered. */
export class DriveError extends Error {
  constructor(
    readonly problem: DriveProblem,
    detail: string,
  ) {
    super(`Google Drive: ${detail}`);
    this.name = 'DriveError';
  }
}
