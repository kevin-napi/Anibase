/** Long enough for any screen; what doesn't fit is cut off. */
const ZONE_LENGTH = 60;

/** Text as in the machine-readable zone of a passport: only A to Z, 0 to 9 and <. */
function zone(...parts: string[]): string {
  return parts
    .map((part) =>
      part
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "<")
        .replace(/^<|<$/g, ""),
    )
    .join("<<")
    .padEnd(ZONE_LENGTH, "<")
    .slice(0, ZONE_LENGTH);
}

const month = (date: Date, style: "short" | "long") =>
  date.toLocaleDateString("en-US", {
    month: style,
    year: "numeric",
    timeZone: "UTC",
  });

/** The two lines at the bottom of a passport's first page. */
export function machineLines(
  { name, handle }: { name: string; handle: string },
  joinedAt: Date,
): [string, string] {
  // Real passports spell names in Latin letters, which usernames have.
  const latin = /[a-z0-9]/i.test(name.normalize("NFKD")) ? name : handle;
  return [
    `P<${zone("Anistub", latin)}`.slice(0, ZONE_LENGTH),
    zone(`On board since ${month(joinedAt, "short")}`),
  ];
}

export const joinedOn = (joinedAt: Date) =>
  `On board since ${month(joinedAt, "long")}`;
