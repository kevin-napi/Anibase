/** What each emote shows. Drawn in components/emote.tsx; names are in posts. */
export const EMOTES = {
  smile: "Smiling",
  laugh: "Laughing",
  starry: "Starry-eyed",
  love: "In love",
  blush: "Blushing",
  smug: "Smug",
  cool: "Cool",
  think: "Thinking",
  shock: "Shocked",
  sweat: "Nervous",
  cry: "Crying",
  rage: "Furious",
  sleepy: "Asleep",
  dead: "Done for",
  heart: "Heart",
  fire: "Fire",
  sparkles: "Sparkles",
  ticket: "Ticket",
} as const;
export type EmoteName = keyof typeof EMOTES;

export const EMOTE_NAMES = Object.keys(EMOTES) as EmoteName[];

export const isEmote = (name: string): name is EmoteName =>
  Object.hasOwn(EMOTES, name);
