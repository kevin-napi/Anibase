/** What to replace in the text, and what to select in it afterwards. */
export type Edit = {
  from: number;
  to: number;
  insert: string;
  selection: [start: number, end: number];
};

export type LineStyle = "quote" | "bullets" | "numbers" | "heading";

/** What a line starts with that isn't part of its words. */
const LINE_START = /^((?:> ?)*(?:(?:[-•*]|\d{1,3}[.)]|#{1,3}) +)?)(.*?)(\s*)$/;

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
  const before = reverse(text.slice(Math.max(0, start - 3), start));

  if (startsWith(before, mark) && startsWith(text.slice(end, end + 3), mark)) {
    return {
      from: start - size,
      to: end + size,
      insert: words,
      selection: [start - size, end - size],
    };
  }
  if (
    words.length > 2 * size &&
    startsWith(words, mark) &&
    startsWith(reverse(words), mark)
  ) {
    const insert = words.slice(size, -size);
    return {
      from: start,
      to: end,
      insert,
      selection: [start, start + insert.length],
    };
  }
  if (!words.includes("\n") || mark === "||") {
    // Keeps "- " and the like outside when a whole line is selected.
    const isLineStart = start === 0 || text[start - 1] === "\n";
    const skip =
      isLineStart && words && mark !== "||"
        ? LINE_START.exec(words.split("\n")[0])![1].length
        : 0;
    const from = skip < words.length ? start + skip : start;
    return {
      from,
      to: end,
      insert: mark + text.slice(from, end) + mark,
      selection: [from + size, end + size],
    };
  }
  // Styles end with their list item or paragraph, so each line gets its own.
  const insert = words
    .split("\n")
    .map((line) => {
      const [, prefix, rest, space] = LINE_START.exec(line)!;
      return rest ? prefix + mark + rest + mark + space : line;
    })
    .join("\n");
  return {
    from: start,
    to: end,
    insert,
    selection: [start, start + insert.length],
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
  const from = text.lastIndexOf("\n", start - 1) + 1;
  // A selection that ends right after a line break doesn't mean the next line.
  const last = end > start && text[end - 1] === "\n" ? end - 1 : end;
  const next = text.indexOf("\n", last);
  const to = next === -1 ? text.length : next;
  const lines = text.slice(from, to).split("\n");
  const pattern = PREFIXES[style];
  const isOn =
    lines.some((line) => line) &&
    lines.every((line) => !line || pattern.test(line));

  let number = 1;
  const insert = lines
    .map((line) => {
      if (isOn) return line.replace(pattern, "");
      if (!line && lines.length > 1) return line;
      // One kind of list or heading makes way for another; quotes hold both.
      const words =
        style === "quote"
          ? line
          : line.replace(/^(?:[-•*]|\d{1,3}[.)]|#{1,3}) +/, "");
      return prefix(style, number++) + words;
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
