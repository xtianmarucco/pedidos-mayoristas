const dateTime = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const dateOnly = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** `"2026-12-29T13:05:00.000Z"` -> `"29/12/2026, 10:05"` in the viewer's time zone. */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

/** `"2026-12-29T13:05:00.000Z"` -> `"29/12/2026"` in the viewer's time zone. */
export function formatDate(iso: string): string {
  return dateOnly.format(new Date(iso));
}
