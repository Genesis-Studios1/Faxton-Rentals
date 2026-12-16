// Calendar-based age check for the date-of-birth declaration.
export function isAtLeast18(value, today = new Date()) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const born = new Date(Date.UTC(year, month - 1, day));
  if (born.getUTCFullYear() !== year || born.getUTCMonth() !== month - 1 || born.getUTCDate() !== day) return false;
  // Compare date-only values in UTC after reading the user's local calendar date.
  // Mixing UTC midnight for DOB with local midnight for the cutoff rejects some birthdays in UTC+ zones.
  const now = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const cutoff = new Date(Date.UTC(now.getUTCFullYear() - 18, now.getUTCMonth(), now.getUTCDate()));
  return born <= cutoff;
}
