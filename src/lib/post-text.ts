/**
 * The few marks people can use in posts: **bold**, ||spoilers||, lines that
 * start with > for quotes, and links. Posts become this tree, never HTML.
 */
export type Inline =
  | { type: "text"; text: string }
  | { type: "link"; href: string }
  | { type: "bold" | "spoiler"; children: Inline[] };

export type Block = { type: "text" | "quote"; children: Inline[] };

const MARKS = /\|\|([\s\S]+?)\|\||\*\*([\s\S]+?)\*\*|(https?:\/\/[^\s<>"|*]+)/g;

function parseInline(text: string): Inline[] {
  const nodes: Inline[] = [];
  let end = 0;
  const addText = (to: number) => {
    if (to > end) nodes.push({ type: "text", text: text.slice(end, to) });
  };
  for (const match of text.matchAll(MARKS)) {
    const [all, spoiler, bold, url] = match;
    addText(match.index);
    end = match.index + all.length;
    if (url) {
      // Punctuation after a link belongs to the sentence.
      const href = url.replace(/[.,;:!?'\])]+$/, "");
      end = match.index + href.length;
      if (URL.canParse(href)) nodes.push({ type: "link", href });
      else nodes.push({ type: "text", text: href });
    } else {
      nodes.push({
        type: spoiler ? "spoiler" : "bold",
        children: parseInline(spoiler ?? bold),
      });
    }
  }
  addText(text.length);
  return nodes;
}

export function parsePostText(body: string): Block[] {
  const groups: { type: Block["type"]; lines: string[] }[] = [];
  for (const line of body.split("\n")) {
    const type = line.startsWith(">") ? "quote" : "text";
    const text = type === "quote" ? line.replace(/^> ?/, "") : line;
    const last = groups.at(-1);
    if (last?.type === type) last.lines.push(text);
    else groups.push({ type, lines: [text] });
  }
  return groups
    .map(({ type, lines }) => ({ type, text: lines.join("\n").trim() }))
    .filter(({ text }) => text)
    .map(({ type, text }) => ({ type, children: parseInline(text) }));
}

const MAX_QUOTE = 400;

/** What the Quote button puts in a reply. Leaves out quotes in the original. */
export function quotePost(name: string, body: string): string {
  const own = body
    .split("\n")
    .filter((line) => !line.startsWith(">"))
    .join("\n")
    .trim();
  let text = [...own].slice(0, MAX_QUOTE).join("");
  if (text !== own) {
    text = `${text.replace(/\|$/, "")}…`;
    // Cutting a spoiler in half would show it.
    if (text.split("||").length % 2 === 0) text += "||";
  }
  const lines = [`**${name.replaceAll("*", "")}** wrote:`, ...text.split("\n")];
  return `${lines.map((line) => `> ${line}`.trimEnd()).join("\n")}\n\n`;
}
