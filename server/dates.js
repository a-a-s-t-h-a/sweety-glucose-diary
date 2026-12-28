export function dateToday(timeZone = 'UTC', now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone, year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(now).map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function validDate(str) {
  if (typeof str !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(str) || str < '0001-01-01') return false;
  const date = new Date(str + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0,10) === str;
}
export function reportRanges(date) {
  const currentStart = date.slice(0,7) + '-01';
  const previousEnd = new Date(currentStart + 'T00:00:00Z');
  previousEnd.setUTCDate(0);
  const prevEnd = previousEnd.toISOString().slice(0,10);
  return {daily: [date,date], mtd: [currentStart,date], previous: [prevEnd.slice(0,7)+'-01',prevEnd]};
}
