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
  | { type: "list"; numbers: number[] | null; items: Inline[][] }
  | { type: "quote"; blocks: Block[] };

/** Stand for the || around a spoiler. Posts can't hold these characters. */
const OPEN = "\ue000";
const CLOSE = "\ue001";

const MARKS =
  /\[([^[\]\n|\ue000\ue001]{1,200})\]\((https?:\/\/(?:[^\s<>"|()\ue000\ue001]|\([^\s<>"|()\ue000\ue001]*\)){1,500})\)|(https?:\/\/[^\s<>"|*\ue000\ue001]+)|:([a-z]{2,12}):|[\ue000\ue001]|\*+|_{2,}|~{2,}/g;

/**
 * Decides which || belong together, before anything else is read. Other ways
 * to pair them would uncover spoilers in posts that are already there.
 */
function pairSpoilers(
  text: string,
  /** What to make of text whose marks have no partner. */
  rest = (text: string) => text,
): string {
  let paired = "";
  let end = 0;
  for (const match of text.matchAll(/\|\|([\s\S]+?)\|\||\*\*([\s\S]+?)\*\*/g)) {
    const [all, spoiler, bold] = match;
    paired += rest(text.slice(end, match.index));
    paired +=
      spoiler === undefined
        ? `**${pairSpoilers(bold, rest)}**`
        : OPEN + pairSpoilers(spoiler, rest) + CLOSE;
    end = match.index + all.length;
  }
  return paired + rest(text.slice(end));
}

/** A post in runs of quoted and other lines. Spoilers end with their run. */
function splitQuotes(
  body: string,
  rest?: (text: string) => string,
): { isQuote: boolean; text: string }[] {
  const runs: { isQuote: boolean; lines: string[] }[] = [];
  for (const line of body.replace(/[\ue000\ue001]/g, "").split("\n")) {
    const isQuote = line.startsWith(">");
    const text = isQuote ? line.replace(/^> ?/, "") : line;
    const last = runs.at(-1);
    if (last?.isQuote === isQuote) last.lines.push(text);
    else runs.push({ isQuote, lines: [text] });
  }
  return runs.map(({ isQuote, lines }) => ({
    isQuote,
    text: pairSpoilers(lines.join("\n"), rest),
  }));
}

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

/** Drops marks and emotes that were typed right after an address, too. */
function trimMarks(url: string, isOpen: (type: Style) => boolean): string {
  for (;;) {
    const emote = /:([a-z]{2,12}):$/.exec(url.slice(-14));
    const isMark =
      (url.endsWith("__") && isOpen("underline")) ||
      (url.endsWith("~~") && isOpen("strike"));
    if (emote && isEmote(emote[1])) url = url.slice(0, -emote[0].length);
    else if (isMark) url = url.slice(0, -2);
    else {
      const trimmed = trimLink(url);
      if (trimmed === url) return url;
      url = trimmed;
    }
  }
}

/** Letters of languages that put spaces around every word. */
const isWordChar = (char: string) =>
  /[\p{L}\p{N}]/u.test(char) &&
  !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}ー]/u.test(
    char,
  );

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

  const marks = new RegExp(MARKS);
  let end = 0;
  for (let match; (match = marks.exec(text)); ) {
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
      const href = trimMarks(url, isOpen);
      if (URL.canParse(href)) top().push({ type: "link", href });
      else addText(href);
      marks.lastIndex = end = match.index + href.length;
      continue;
    }
    if (emote) {
      if (isEmote(emote)) top().push({ type: "emote", name: emote });
      else addText(all);
      continue;
    }
    if (all === OPEN) {
      open.push({ type: "spoiler", mark: "||", children: [] });
      continue;
    }
    if (all === CLOSE) {
      if (isOpen("spoiler")) close("spoiler");
      continue;
    }

    const before = text[match.index - 1] ?? " ";
    const after = text[end] ?? " ";
    const canStart = /\S/.test(after);
    const canEnd = /\S/.test(before);
    // In the middle of a word, these are more likely part of a name or a sum.
    const isWordStart = canStart && !isWordChar(before);
    const isWordEnd = canEnd && !isWordChar(after);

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
type Group = { type: LineType; numbers: number[]; lines: string[] };

const LINES: [Exclude<LineType, "text">, RegExp][] = [
  ["quote", /^>( ?)(.*)$/],
  ["heading", /^(#{1,3}) +(\S.*)$/],
  ["bullets", /^([-•]|\*(?= )) +(\S.*)$/],
  ["numbers", /^(\d{1,3})[.)] +(\S.*)$/],
];

/** Quotes in quotes in quotes are as deep as it goes. */
const MAX_DEPTH = 3;

export const parsePostText = (body: string): Block[] =>
  splitQuotes(body).flatMap(({ isQuote, text }): Block[] => {
    if (!isQuote) return parseLines(text, 0);
    return text.trim() ? [{ type: "quote", blocks: parseLines(text, 1) }] : [];
  });

function parseLines(text: string, depth: number): Block[] {
  let isInSpoiler = false;
  const groups: Group[] = [];

  for (const line of text.trim().split("\n")) {
    let type: LineType = "text";
    let words = line;
    let number = 0;
    for (const [kind, pattern] of LINES) {
      const match = pattern.exec(line);
      if (!match || (kind === "quote" && depth >= MAX_DEPTH)) continue;
      type = kind;
      words = match[2];
      number = Number(match[1]);
      break;
    }
    const last = groups.at(-1);
    if (isInSpoiler && last) {
      // Splitting a spoiler would uncover it, so its lines stay together.
      const isSameQuote = last.type === "quote" && type === "quote";
      last.lines[last.lines.length - 1] += `\n${isSameQuote ? words : line}`;
    } else if (last?.type === type && type !== "heading") {
      last.lines.push(words);
      last.numbers.push(number);
    } else {
      groups.push({ type, numbers: [number], lines: [words] });
    }
    const opened = line.lastIndexOf(OPEN);
    const closed = line.lastIndexOf(CLOSE);
    if (opened !== closed) isInSpoiler = opened > closed;
  }

  return groups.flatMap(({ type, numbers, lines }): Block[] => {
    if (type === "bullets" || type === "numbers") {
      return [
        {
          type: "list",
          numbers: type === "numbers" ? numbers : null,
          items: lines.map(parseInline),
        },
      ];
    }
    const content = lines.join("\n").trim();
    if (!content) return [];
    if (type === "quote") {
      return [{ type, blocks: parseLines(content, depth + 1) }];
    }
    return [{ type, children: parseInline(content) }];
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
export function quoteHeading(name: string): string {
  // A name isn't the place for marks.
  const plain = name
    .replaceAll("*", "")
    .replace(/([|_~])\1+/g, "$1")
    .replaceAll("[", "(")
    .replaceAll("]", ")")
    .trim();
  return `> **${plain || "Someone"}** wrote:`;
}

/** What the Quote button puts in a reply. Leaves out quotes in the original. */
export function quotePost(name: string, body: string): string {
  // Marks without a partner could find one in the quote, so they come apart.
  const own = splitQuotes(body, (rest) => rest.replace(/([|*])(?=\1)/g, "$1 "))
    .filter(({ isQuote }) => !isQuote)
    .map(({ text }) => text)
    .join("\n")
    .trim();
  let text = [...own].slice(0, MAX_QUOTE).join("");
  if (text !== own) {
    // Cutting a spoiler in half would show it.
    const cut = count(text, OPEN) - count(text, CLOSE);
    text = `${text.replace(/\|$/, "")}…${CLOSE.repeat(cut)}`;
  }
  text = text.replace(/[\ue000\ue001]/g, "||");
  const lines = text.split("\n").map((line) => `> ${line}`.trimEnd());
  return `${[quoteHeading(name), ...lines].join("\n")}\n\n`;
}
