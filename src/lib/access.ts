/**
 * Until login exists (Supabase Auth, PRODUCT §5.9), a production build refuses anything that costs
 * money or stores business data, so a deployed page can't be abused by strangers.
 */
export function assertUnauthenticatedAllowed(what: string): void {
  if (process.env.NODE_ENV === "production" && process.env.SPLETKO_ALLOW_UNAUTHENTICATED_LIVE !== "1") {
    throw new Error(`${what} are disabled in production until login is implemented.`);
  }
}
