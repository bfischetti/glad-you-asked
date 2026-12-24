/* global output -- set by Maestro runScript */
// Yesterday in the device's local time, for picking it in the native date picker.
const now = new Date();
const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
const months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
output.yesterday = {
  day: String(y.getDate()),
  month: months[y.getMonth()],
  previousMonth: String(y.getMonth() !== now.getMonth()),
};
