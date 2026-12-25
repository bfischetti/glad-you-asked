/* global output -- set by Maestro runScript */
// A birthday five days from now, in the device's local time.
const now = new Date();
const soon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 5);
output.soon = {
  month: String(soon.getMonth() + 1),
  day: String(soon.getDate()),
  // 28 years earlier is a leap year whenever this one is.
  year: String(soon.getFullYear() - 28),
};
