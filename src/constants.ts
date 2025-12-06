export const typePalette: Record<string, string> = {
  room: "#f08a5d",
  hall: "#1c7ed6",
  corridor: "#94a3b8",
  stairway: "#0ea5e9",
  lift: "#f97316",
  enter_exit: "#f43f5e",
  other: "#a855f7",
};

export const typeLabelMap: Record<string, string> = {
  room: "Room",
  hall: "Lecture hall",
  corridor: "Corridor",
  stairway: "Stairs",
  lift: "Elevator",
  enter_exit: "Entrance/Exit",
  other: "Support",
};

export const COLOR_PALETTE = [
  "#f97316",
  "#0ea5e9",
  "#a855f7",
  "#34d399",
  "#f43f5e",
  "#6366f1",
  "#14b8a6",
  "#facc15",
];

export const getColorForKey = (value: string) => {
  const hash = Array.from(value).reduce(
    (acc, char) => acc + char.charCodeAt(0),
    0,
  );
  return COLOR_PALETTE[hash % COLOR_PALETTE.length];
};
