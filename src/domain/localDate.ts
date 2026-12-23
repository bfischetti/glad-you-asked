/** A calendar date with no time or timezone, as stored: `YYYY-MM-DD`. Sorts as text. */
export type LocalDate = string;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** The calendar date of an instant, on the phone's wall clock. */
export function toLocalDate(instant: Date): LocalDate {
  const year = String(instant.getFullYear()).padStart(4, '0');
  const month = String(instant.getMonth() + 1).padStart(2, '0');
  const day = String(instant.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Calendar days from one date to another; negative when `to` is earlier. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return (utcMidnight(to) - utcMidnight(from)) / MS_PER_DAY;
}

/** Midnight in UTC, where every day is 24 h, so DST never skews a day count. */
function utcMidnight(date: LocalDate): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (match) {
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const midnight = new Date(Date.UTC(year, month - 1, day));
    // Date.UTC rolls 30 Feb over to March; only accept dates that exist.
    if (midnight.getUTCMonth() === month - 1 && midnight.getUTCDate() === day) {
      return midnight.getTime();
    }
  }
  throw new Error(`Not a YYYY-MM-DD date: "${date}"`);
}
