/** A wall-clock hour as the device's locale writes it: "09:00", "9:00 AM". */
export function formatHour(hour: number): string {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(
    // Any date without a DST change at these hours.
    new Date(2026, 0, 1, hour),
  );
}
