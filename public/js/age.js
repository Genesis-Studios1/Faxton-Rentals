// Calendar-based age check. The date input is a declaration; identity verification is separate.
export function isAtLeast18(value, today = new Date()) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const born = new Date(Date.UTC(year, month - 1, day));
  if (
    born.getUTCFullYear() !== year ||
    born.getUTCMonth() !== month - 1 ||
    born.getUTCDate() !== day
  ) return false;
  const now = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const cutoff = new Date(now.getFullYear() - 18, now.getMonth(), now.getDate());
  return born <= cutoff;
}
