/** Router `state` of the login redirect: where to go back after logging in. */
export interface LoginRedirectState {
  readonly from: string;
}

/**
 * The in-app path saved by the route guard, or `/` when missing. Only local absolute paths are
 * accepted so a crafted state can never send the user to another site.
 */
export function returnPath(state: unknown): string {
  const from = (state as Partial<LoginRedirectState> | null)?.from;
  if (typeof from !== "string" || !from.startsWith("/") || from.startsWith("//")) return "/";
  return from.startsWith("/login") ? "/" : from;
}
