import { isEmote, type EmoteName } from "./emotes.ts";

/**
 * The marks people can use in posts: **bold**, *italic*, __underline__,
 * ~~strikethrough~~, ||spoiler||, [links](https://a.example), :emotes:, and
 * lines that start with "> " for quotes, "- " or "1. " for lists and "## " for
 * headings. Posts become this tree, never HTML.
 */
export type Style = "bold" | "italic" | "underline" | "strike" | "spoiler";

export type Inline =
  | { type: "text"; text: string }
  /** With a label of its own, a link has to show where it goes as well. */
  | { type: "link"; href: string; label?: string }
  | { type: "emote"; name: EmoteName }
  | { type: Style; children: Inline[] };

export type Block =
  | { type: "text" | "heading"; children: Inline[] }
  | { type: "list"; start: number | null; items: Inline[][] }
  | { type: "quote"; blocks: Block[] };

const MARKS =
  /\[([^[\]\n|]{1,200})\]\((https?:\/\/(?:[^\s<>"|()]|\([^\s<>"|()]*\)){1,500})\)|(https?:\/\/[^\s<>"|*]+)|:([a-z]{2,12}):|\|\||\*+|_{2,}|~{2,}/g;

const count = (text: string, char: string) => text.split(char).length - 1;

/** Drops closing punctuation, but keeps a ")" that belongs to a "(". */
function trimLink(url: string): string {
  let unopened = count(url, ")") - count(url, "(");
  let end = url.length;
  while (end > 0 && ".,;:!?'])".includes(url[end - 1])) {
    if (url[end - 1] === ")" && unopened-- <= 0) break;
    end--;
  }
  return url.slice(0, end);
}

type Frame = { type: Style; mark: string; children: Inline[] };

/**
 * Goes through the text once, keeping the styles that are open. A mark without
 * a partner is just text.
 */
function parseInline(text: string): Inline[] {
  const root: Inline[] = [];
  const open: Frame[] = [];
  const top = () => open.at(-1)?.children ?? root;
  const isOpen = (type: Style) => open.some((frame) => frame.type === type);

  function addText(value: string) {
    if (!value) return;
    const last = top().at(-1);
    if (last?.type === "text") last.text += value;
    else top().push({ type: "text", text: value });
  }
  function add(nodes: Inline[]) {
    for (const node of nodes) {
      if (node.type === "text") addText(node.text);
      else top().push(node);
    }
  }
  /** Turns the innermost style back into the mark that was typed. */
  function undo() {
    const { mark, children } = open.pop()!;
    addText(mark);
    add(children);
  }
  function close(type: Style) {
    while (open.at(-1)!.type !== type) undo();
    const { mark, children } = open.pop()!;
    if (children.length > 0) top().push({ type, children });
    else addText(mark + mark);
  }
  /** Closing a style around a spoiler that's still open would uncover it. */
  const canClose = (type: Style) =>
    isOpen(type) &&
    !open
      .slice(open.findIndex((frame) => frame.type === type))
      .some((frame) => frame.type === "spoiler");

  const matches = [...text.matchAll(MARKS)];
  let spoilersLeft = matches.filter(([all]) => all === "||").length;
  let end = 0;
  for (const match of matches) {
    const [all, label, address, url, emote] = match;
    addText(text.slice(end, match.index));
    end = match.index + all.length;

    if (address) {
      if (URL.canParse(address)) {
        top().push({ type: "link", href: address, label });
      } else addText(all);
      continue;
    }
    if (url) {
      // Punctuation after a link belongs to the sentence.
      const href = trimLink(url);
      if (URL.canParse(href)) top().push({ type: "link", href });
      else addText(href);
      addText(url.slice(href.length));
      continue;
    }
    if (emote) {
      if (isEmote(emote)) top().push({ type: "emote", name: emote });
      else addText(all);
      continue;
    }
    if (all === "||") {
      spoilersLeft--;
      if (isOpen("spoiler")) close("spoiler");
      else if (spoilersLeft > 0) {
        open.push({ type: "spoiler", mark: all, children: [] });
      } else addText(all);
      continue;
    }

    const before = text[match.index - 1] ?? " ";
    const after = text[end] ?? " ";
    const canStart = /\S/.test(after);
    const canEnd = /\S/.test(before);
    // In the middle of a word, these are more likely part of a name or a sum.
    const isWordStart = canStart && !/[\p{L}\p{N}]/u.test(before);
    const isWordEnd = canEnd && !/[\p{L}\p{N}]/u.test(after);

    if (all[0] !== "*") {
      const type = all[0] === "_" ? "underline" : "strike";
      if (all.length > 2) addText(all);
      else if (isWordEnd && canClose(type)) close(type);
      else if (isWordStart && !isOpen(type)) {
        open.push({ type, mark: all, children: [] });
      } else addText(all);
      continue;
    }
    // One star is italic, two are bold and three are both.
    let stars = all.length;
    if (stars > 3) {
      addText(all);
      continue;
    }
    while (stars > 0) {
      if (
        stars !== 2 &&
        isWordEnd &&
        canClose("italic") &&
        (stars === 1 || open.at(-1)?.type === "italic")
      ) {
        close("italic");
        stars -= 1;
      } else if (stars >= 2 && canEnd && canClose("bold")) {
        close("bold");
        stars -= 2;
      } else if (stars >= 2 && canStart && !isOpen("bold")) {
        open.push({ type: "bold", mark: "**", children: [] });
        stars -= 2;
      } else if (stars === 1 && isWordStart && !isOpen("italic")) {
        open.push({ type: "italic", mark: "*", children: [] });
        stars -= 1;
      } else {
        addText("*".repeat(stars));
        stars = 0;
      }
    }
  }
  addText(text.slice(end));
  while (open.length > 0) undo();
  return root;
}

type LineType = "text" | "heading" | "bullets" | "numbers" | "quote";
type Group = { type: LineType; start: number | null; lines: string[] };

const LINES: [Exclude<LineType, "text">, RegExp][] = [
  ["quote", /^>( ?)(.*)$/],
  ["heading", /^(#{1,3}) +(.*\S.*)$/],
  ["bullets", /^([-•]|\*(?= )) +(.*\S.*)$/],
  ["numbers", /^(\d{1,3})[.)] +(.*\S.*)$/],
];

/** Quotes in quotes in quotes are as deep as it goes. */
const MAX_DEPTH = 3;

export function parsePostText(body: string, depth = 0): Block[] {
  const lines = body.split("\n");
  let spoilersLeft = count(body, "||");
  let isInSpoiler = false;
  const groups: Group[] = [];

  for (const line of lines) {
    let type: LineType = "text";
    let text = line;
    let start: number | null = null;
    for (const [kind, pattern] of LINES) {
      const match = pattern.exec(line);
      if (!match || (kind === "quote" && depth >= MAX_DEPTH)) continue;
      type = kind;
      text = match[2];
      start = kind === "numbers" ? Number(match[1]) : null;
      break;
    }
    const last = groups.at(-1);
    const marks = count(line, "||");
    spoilersLeft -= marks;
    if (isInSpoiler && last) {
      // Splitting a spoiler would uncover it, so its lines stay together.
      const isSameQuote = last.type === "quote" && type === "quote";
      last.lines[last.lines.length - 1] += `\n${isSameQuote ? text : line}`;
    } else if (last?.type === type && type !== "heading") {
      last.lines.push(text);
    } else {
      groups.push({ type, start, lines: [text] });
    }
    if (marks % 2 === 1) isInSpoiler = !isInSpoiler && spoilersLeft > 0;
  }

  return groups.flatMap(({ type, start, lines }): Block[] => {
    if (type === "bullets" || type === "numbers") {
      return [{ type: "list", start, items: lines.map(parseInline) }];
    }
    const text = lines.join("\n").trim();
    if (!text) return [];
    if (type === "quote") {
      return [{ type, blocks: parsePostText(text, depth + 1) }];
    }
    return [{ type, children: parseInline(text) }];
  });
}

/** A post without its marks, for search results. Spoilers stay covered. */
export function plainText(body: string): string {
  const inline = (nodes: Inline[]): string =>
    nodes
      .map((node) => {
        switch (node.type) {
          case "text":
            return node.text;
          case "link":
            return node.label ?? node.href;
          case "emote":
            return "";
          case "spoiler":
            return "[spoiler]";
          default:
            return inline(node.children);
        }
      })
      .join("");
  const blocks = (list: Block[]): string =>
    list
      .map((block) => {
        if (block.type === "quote") return blocks(block.blocks);
        if (block.type === "list") return block.items.map(inline).join(" ");
        return inline(block.children);
      })
      .join(" ");
  return blocks(parsePostText(body)).replace(/\s+/g, " ").trim();
}

const MAX_QUOTE = 400;

/** The first line of a quote, which says whose words follow. */
export const quoteHeading = (name: string) =>
  `> **${name.replaceAll("*", "")}** wrote:`;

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
  const lines = text.split("\n").map((line) => `> ${line}`.trimEnd());
  return `${[quoteHeading(name), ...lines].join("\n")}\n\n`;
}
