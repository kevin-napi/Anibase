/** What to replace in the text, and what to select in it afterwards. */
export type Edit = {
  from: number;
  to: number;
  insert: string;
  selection: [start: number, end: number];
};

export type LineStyle = "quote" | "bullets" | "numbers" | "heading";

/** What a line starts with that isn't part of its words. */
const LINE_START =
  /^((?:> ?)*(?:(?:[-•*]|\d{1,3}[.)]|#{1,3}) +)?\s*)(.*?)(\s*)$/;

const repeats = (text: string, mark: string) => {
  let stars = 0;
  while (text[stars] === mark[0]) stars++;
  return stars;
};

/** Whether text that starts like this has the mark: *** is ** and * at once. */
const startsWith = (text: string, mark: string) => {
  const stars = repeats(text, mark);
  return mark === "*" ? stars === 1 || stars === 3 : stars >= mark.length;
};

const reverse = (text: string) => [...text].reverse().join("");

const endsWith = (text: string, mark: string) =>
  startsWith(reverse(text.slice(-3)), mark);

const isMarked = (text: string, mark: string) =>
  text.length > 2 * mark.length &&
  startsWith(text, mark) &&
  endsWith(text, mark);

/** Takes every one of these marks out of the text. */
const unmark = (text: string, mark: string) =>
  text
    .split(/(\*+|_+|~+|\|+)/)
    .map((part) => (startsWith(part, mark) ? part.slice(mark.length) : part))
    .join("");

/** Marks words from start to end. Marks at one end only are part of it. */
const remark = (text: string, mark: string) =>
  mark +
  (startsWith(text, mark) || endsWith(text, mark) ? unmark(text, mark) : text) +
  mark;

/** Puts marks like ** around the selected words, or takes them off again. */
export function toggleMark(
  text: string,
  start: number,
  end: number,
  mark: string,
): Edit {
  // Double-clicking a word often selects the space after it too.
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  const size = mark.length;
  const words = text.slice(start, end);

  if (
    endsWith(text.slice(Math.max(0, start - 3), start), mark) &&
    startsWith(text.slice(end, end + 3), mark)
  ) {
    return {
      from: start - size,
      to: end + size,
      insert: words,
      selection: [start - size, end - size],
    };
  }
  const isLineStart = start === 0 || text[start - 1] === "\n";
  if (words.includes("\n") && mark !== "||") {
    // Styles end with their list item or paragraph, so each line has its own.
    const lines = words.split("\n").map((line, index) => {
      if (index === 0 && !isLineStart) return ["", line, ""];
      return LINE_START.exec(line)!.slice(1);
    });
    const isOn = lines.every(([, rest]) => !rest || isMarked(rest, mark));
    const insert = lines
      .map(([prefix, rest, space]) => {
        if (!rest || (!isOn && isMarked(rest, mark))) {
          return prefix + rest + space;
        }
        const next = isOn ? unmark(rest, mark) : remark(rest, mark);
        return prefix + next + space;
      })
      .join("\n");
    return {
      from: start,
      to: end,
      insert,
      selection: [start, start + insert.length],
    };
  }
  // Keeps "- " and the like outside when a whole line is selected.
  const prefix =
    isLineStart && words && mark !== "||" ? LINE_START.exec(words)![1] : "";
  const from = prefix.length < words.length ? start + prefix.length : start;
  const inner = text.slice(from, end);
  const isPair =
    isMarked(inner, mark) &&
    unmark(inner, mark).length === inner.length - 2 * size;
  if (isPair) {
    const insert = unmark(inner, mark);
    return {
      from,
      to: end,
      insert,
      selection: [from, from + insert.length],
    };
  }
  const insert = remark(inner, mark);
  return {
    from,
    to: end,
    insert,
    selection: [from + size, from + insert.length - size],
  };
}

const PREFIXES: Record<LineStyle, RegExp> = {
  quote: /^> ?/,
  bullets: /^[-•*] +/,
  numbers: /^\d{1,3}[.)] +/,
  heading: /^#{1,3} +/,
};

function prefix(style: LineStyle, number: number): string {
  switch (style) {
    case "quote":
      return "> ";
    case "bullets":
      return "- ";
    case "numbers":
      return `${number}. `;
    case "heading":
      return "## ";
  }
}

/** Makes the selected lines a list, a quote or a heading, or stops that. */
export function toggleLines(
  text: string,
  start: number,
  end: number,
  style: LineStyle,
): Edit {
  const from = start === 0 ? 0 : text.lastIndexOf("\n", start - 1) + 1;
  // A selection that ends right after a line break doesn't mean the next line.
  const last = end > start && text[end - 1] === "\n" ? end - 1 : end;
  const next = text.indexOf("\n", last);
  const to = next === -1 ? text.length : next;
  const pattern = PREFIXES[style];
  // Lists and headings in a quote stay quoted.
  const lines = text
    .slice(from, to)
    .split("\n")
    .map((line) =>
      style === "quote" ? ["", line] : /^((?:> ?)*)(.*)$/.exec(line)!.slice(1),
    );
  const isOn =
    lines.some(([, line]) => line) &&
    lines.every(([, line]) => !line || pattern.test(line));

  let number = 1;
  const insert = lines
    .map(([quote, line]) => {
      if (isOn) return quote + line.replace(pattern, "");
      if (!line && lines.length > 1) return quote;
      // One kind of list or heading makes way for another; quotes hold both.
      const words =
        style === "quote"
          ? line
          : line.replace(/^(?:[-•*]|\d{1,3}[.)]|#{1,3}) +/, "");
      return quote + prefix(style, number++) + words;
    })
    .join("\n");
  const stop = from + insert.length;
  return {
    from,
    to,
    insert,
    selection: start === end ? [stop, stop] : [from, stop],
  };
}

/** Turns the selected words into a link, ready for its address. */
export function insertLink(text: string, start: number, end: number): Edit {
  const words = text
    .slice(start, end)
    .trim()
    .replace(/[[\]\n|]/g, " ");
  const isAddress = /^https?:\/\/\S+$/.test(words);
  const label = isAddress ? "link" : words || "link";
  const address = isAddress ? words : "https://";
  const insert = `[${label}](${address})`;
  const at = isAddress ? start + 1 : start + label.length + 3;
  return {
    from: start,
    to: end,
    insert,
    selection: [at, at + (isAddress ? label : address).length],
  };
}

export function insertText(start: number, end: number, insert: string): Edit {
  const stop = start + insert.length;
  return { from: start, to: end, insert, selection: [stop, stop] };
}
