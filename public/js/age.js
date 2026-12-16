// Calendar-based age check for the date-of-birth declaration.
export function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

export function isAtLeast18(value, today = new Date()) {
  if (!isValidDate(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const born = Date.UTC(year, month - 1, day);
  const current = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const cutoff = Date.UTC(current.getUTCFullYear() - 18, current.getUTCMonth(), current.getUTCDate());
  return born <= cutoff;
}
