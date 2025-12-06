export const normalizeText = (input?: unknown) => {
  const raw =
    input === null || input === undefined ? "" : String(input).toLowerCase();
  return raw.replace(/[^0-9a-z\u0400-\u04FF]+/gi, " ").trim();
};

export const parseTimeValue = (timeString: string): number => {
  const [hours, minutes, seconds] = timeString
    .split(":")
    .map((part) => Number(part));
  if (Number.isNaN(hours) || Number.isNaN(minutes) || Number.isNaN(seconds)) {
    return 0;
  }
  return hours * 3600 + minutes * 60 + seconds;
};

export const parseFloorTag = (zoneName: string) => {
  const match = zoneName.match(/(\d+)\s*этаж/i);
  return match ? match[1] : undefined;
};

export const formatTime = (seconds: number) => {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const padded = (value: number) => String(value).padStart(2, "0");
  return `${padded(hours)}:${padded(minutes)}`;
};
