// Hotel check-in/check-out times (API 069-071: check_in_time/check_out_time).
//
// The collection types both fields as plain strings with no format or
// example, and live records have come back as bare numbers (1, 11) instead
// of "HH:mm". That is the Odoo float-time shape (14.5 means 14:30) leaking
// through, so every read and write goes through this normalizer:
//   1 -> "01:00"   11 -> "11:00"   14.5 -> "14:30"
//   "9:05" -> "09:05"   "14:00:00" -> "14:00"   "2:30 PM" -> "14:30"
// Anything unparseable (false, "", null, out of range) becomes "" so the UI
// shows "—" instead of inventing a time or crashing on .trim().

export function normalizeHotelTime(value) {
  if (value === false || value === null || value === undefined) return '';

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value >= 24) return '';
    const hours = Math.floor(value);
    const minutes = Math.round((value - hours) * 60);
    if (minutes === 60) {
      return hours + 1 >= 24 ? '' : `${pad(hours + 1)}:00`;
    }
    return `${pad(hours)}:${pad(minutes)}`;
  }

  const text = String(value).trim();
  if (!text) return '';

  // Bare numeric string from the server ("1", "11", "14.5").
  if (/^\d+(\.\d+)?$/.test(text)) return normalizeHotelTime(Number(text));

  const match = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i);
  if (!match) return '';
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toLowerCase();
  if (minutes > 59) return '';
  if (meridiem) {
    if (hours < 1 || hours > 12) return '';
    if (meridiem === 'pm' && hours !== 12) hours += 12;
    if (meridiem === 'am' && hours === 12) hours = 0;
  } else if (hours > 23) {
    return '';
  }
  return `${pad(hours)}:${pad(minutes)}`;
}

function pad(n) {
  return String(n).padStart(2, '0');
}
