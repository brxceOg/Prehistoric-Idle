export const TICKS_PER_SECOND = 60;
export const TICKS_PER_HOUR = 2500;
export const TICKS_PER_DAY = TICKS_PER_HOUR * 24;
export const START_TIME_TICKS = 6 * TICKS_PER_HOUR;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(value) {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

export function getClockParts(ticks = START_TIME_TICKS) {
  const safeTicks = Math.max(0, Number.isFinite(Number(ticks)) ? Number(ticks) : START_TIME_TICKS);
  const dayIndex = Math.floor(safeTicks / TICKS_PER_DAY);
  const ticksToday = safeTicks % TICKS_PER_DAY;
  const totalMinutes = Math.floor(ticksToday / TICKS_PER_HOUR * 60);
  return {
    day: dayIndex + 1,
    hour: Math.floor(totalMinutes / 60),
    minute: totalMinutes % 60,
    minuteOfDay: totalMinutes
  };
}

export function formatGameClock(ticks = START_TIME_TICKS) {
  const { hour, minute } = getClockParts(ticks);
  const displayHour = hour % 12 || 12;
  const period = hour < 12 ? "AM" : "PM";
  return displayHour + ":" + String(minute).padStart(2, "0") + " " + period;
}

export function getDaylightLevel(ticks = START_TIME_TICKS) {
  const { minuteOfDay } = getClockParts(ticks);
  const hour = minuteOfDay / 60;
  // Dawn begins at 05:00, full daylight arrives at 07:00,
  // dusk begins at 18:00, and night settles by 20:00.
  const sunrise = smoothstep((hour - 5) / 2);
  const sunset = smoothstep((20 - hour) / 2);
  const daylight = sunrise * sunset;
  const dawnGlow = clamp01(1 - Math.abs(hour - 6) / 2);
  const duskGlow = clamp01(1 - Math.abs(hour - 19) / 2);
  return { daylight, twilight: Math.max(dawnGlow, duskGlow) };
}
