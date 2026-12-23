import { createHmac, timingSafeEqual } from "node:crypto";

// Signed, so nobody can have us draw tickets for episodes that never aired.
const sign = (id: number, episode: number, secret: string) =>
  createHmac("sha256", secret)
    .update(`ticket ${id} ${episode}`)
    .digest("hex")
    .slice(0, 32);

/** Where the picture for an episode's announcement is. */
export const ticketPath = (id: number, episode: number, secret: string) =>
  `/discord/ticket/${id}/${episode}/${sign(id, episode, secret)}`;

export function isSigned(
  id: number,
  episode: number,
  signature: string,
  secret: string,
): boolean {
  const expected = Buffer.from(sign(id, episode, secret));
  const actual = Buffer.from(signature);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
