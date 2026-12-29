/** Lower-case text without diacritics, for forgiving searches ("Frutál" matches "FRUTAL"). */
export function normalizeForSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}
