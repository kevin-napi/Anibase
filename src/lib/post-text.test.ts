import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parsePostText,
  plainText,
  quotePost,
  type Block,
  type Inline,
} from "./post-text.ts";

/** The tree as compact tags, to compare at a glance. */
function show(body: string): string {
  const inline = (nodes: Inline[]): string =>
    nodes
      .map((node) => {
        if (node.type === "text") return node.text;
        if (node.type === "emote") return `{${node.name}}`;
        if (node.type === "link") return `{${node.label ?? ""}@${node.href}}`;
        return `<${node.type[0]}>${inline(node.children)}</${node.type[0]}>`;
      })
      .join("");
  const blocks = (list: Block[]): string =>
    list
      .map((block) => {
        if (block.type === "quote") return `quote(${blocks(block.blocks)})`;
        if (block.type === "list") {
          return `list${block.numbers?.join() ?? ""}(${block.items.map(inline).join("; ")})`;
        }
        const text = inline(block.children);
        return block.type === "heading" ? `heading(${text})` : text;
      })
      .join(" / ");
  return blocks(parsePostText(body));
}

const text = (value: string) => ({ type: "text", text: value });

test("marks become a tree", () => {
  assert.deepEqual(parsePostText("a **b** ||c **d**||"), [
    {
      type: "text",
      children: [
        text("a "),
        { type: "bold", children: [text("b")] },
        text(" "),
        {
          type: "spoiler",
          children: [text("c "), { type: "bold", children: [text("d")] }],
        },
      ],
    },
  ]);
  assert.deepEqual(parsePostText("2 ** 3 || <b>"), [
    { type: "text", children: [text("2 ** 3 || <b>")] },
  ]);
});

test("only web addresses become links, without the sentence around them", () => {
  assert.deepEqual(parsePostText("See https://a.example/x?y=1."), [
    {
      type: "text",
      children: [
        text("See "),
        { type: "link", href: "https://a.example/x?y=1" },
        text("."),
      ],
    },
  ]);
  assert.deepEqual(parsePostText("javascript:alert(1)"), [
    { type: "text", children: [text("javascript:alert(1)")] },
  ]);
});

test("lines with > are quotes", () => {
  assert.deepEqual(
    parsePostText("> one\n>two\n\nreply").map(({ type }) => type),
    ["quote", "text"],
  );
});

test("quoting drops older quotes and never opens a spoiler", () => {
  assert.equal(
    quotePost("Al*ice", "> old\nnew\n\nline"),
    "> **Alice** wrote:\n> new\n>\n> line\n\n",
  );
  const long = quotePost("A", `||${"x".repeat(900)}||`);
  assert.ok(long.trimEnd().endsWith("…||"));
  assert.equal(long.split("||").length, 3);
});

test("links keep brackets that belong to them", () => {
  const href = (body: string) => {
    const [block] = parsePostText(body);
    const link =
      block.type === "text" &&
      block.children.find((node) => node.type === "link");
    return link && link.type === "link" && link.href;
  };
  const wiki = "https://en.wikipedia.org/wiki/Bleach_(manga)";
  assert.equal(href(wiki), wiki);
  assert.equal(href(`(see ${wiki}).`), wiki);
  assert.equal(href("(https://example.com/a)!"), "https://example.com/a");
});

test("a link that is all dots doesn't take long", () => {
  const start = performance.now();
  parsePostText(`http://a${".".repeat(9_900)}a`.repeat(20));
  assert.ok(performance.now() - start < 200);
});

test("every style works, alone and together", () => {
  assert.equal(show("*a* __b__ ~~c~~"), "<i>a</i> <u>b</u> <s>c</s>");
  assert.equal(show("***a***"), "<b><i>a</i></b>");
  assert.equal(show("**a *b***"), "<b>a <i>b</i></b>");
  assert.equal(show("*a **b***"), "<i>a <b>b</b></i>");
  assert.equal(show("*a **b** c*"), "<i>a <b>b</b> c</i>");
  assert.equal(show("__**~~*a*~~**__"), "<u><b><s><i>a</i></s></b></u>");
});

test("marks that mean nothing stay as typed", () => {
  for (const body of [
    "5 * 3 * 2 = 30",
    "2*3*4",
    "a ** b",
    "snake__case__name",
    "____",
    "~~~~",
    "****",
    "***",
    "**open",
    "*a **b",
    "||||",
    "a || b",
    ":nope: 10:30:45",
    "[a](javascript:alert(1))",
    "#1 anime",
    "-5",
    "3.5 stars",
  ]) {
    assert.equal(show(body), body);
  }
});

test("lines become headings, lists and quotes", () => {
  assert.equal(
    show("## Top\n1. a\n2. **b**\n\n- c\n- d\nend"),
    "heading(Top) / list1,2(a; <b>b</b>) / list(c; d) / end",
  );
  assert.equal(show("4. a\n5. b"), "list4,5(a; b)");
  assert.equal(show("> - a\n> > b\nc"), "quote(list(a) / quote(b)) / c");
  assert.equal(show("*a* b"), "<i>a</i> b");
});

test("nothing uncovers a spoiler", () => {
  assert.equal(show("||a **b|| c**"), "<s>a **b</s> c**");
  assert.equal(show("||a\n- b\n## c||"), "<s>a\n- b\n## c</s>");
  assert.equal(show("- a ||b\n- c|| d\n- e"), "list(a <s>b\n- c</s> d; e)");
  assert.equal(show("> ||a\n> - b||\nc"), "quote(<s>a\n- b</s>) / c");
  assert.equal(show("> ||a\n> > b||"), "quote(<s>a\n> b</s>)");
  // One that has no partner leaves the others alone.
  assert.equal(show("**a || b** ||c||"), "<b>a || b</b> <s>c</s>");
  assert.equal(show("> a || b\n\nc ||d||"), "quote(a || b) / c <s>d</s>");
  assert.equal(show("a || b\n> c\n||d||"), "a || b / quote(c) / <s>d</s>");
});

test("quoting keeps spoilers covered", () => {
  const quoted = (name: string, body: string) =>
    show(`${quotePost(name, body)}mine ||x||`);
  for (const [body, shown] of [
    ["||a||", "<s>a</s>"],
    ["if (a || b)", "if (a | | b)"],
    ["a || b\n> c\n||d||", "a | | b\n<s>d</s>"],
    ["2 ** 3\n> q\n||c ** d||", "2 * * 3\n<s>c * * d</s>"],
    ["**a || b** ||c||", "<b>a | | b</b> <s>c</s>"],
  ]) {
    assert.equal(
      quoted("Ann", body),
      `quote(<b>Ann</b> wrote:\n${shown}) / mine <s>x</s>`,
    );
  }
  assert.match(quoted("**", "||c ** d||"), /Someone.*\n<s>c/);
  assert.match(quoted("A||n||", "||a||"), /<s>a<\/s>\) \/ mine <s>x<\/s>$/);
  assert.match(quoted("Ann", `||${"a ".repeat(300)}||`), /…<\/s>\) \/ mine/);
  assert.ok(!quoted("[a](https://a.example)", "b").includes("{a@"));
});

test("lists show the numbers that were typed", () => {
  assert.equal(show("3. c\n2. b\n1. a"), "list3,2,1(c; b; a)");
});

test("addresses end where marks and emotes start", () => {
  const link = "{@https://a.example/b}";
  assert.equal(show("__https://a.example/b__"), `<u>${link}</u>`);
  assert.equal(show("~~https://a.example/b.~~"), `<s>${link}.</s>`);
  assert.equal(show("https://a.example/b:fire:"), `${link}{fire}`);
  assert.equal(show("https://a.example/b__"), "{@https://a.example/b__}");
});

test("styles work inside Japanese and Korean sentences", () => {
  assert.equal(
    show("これは__すごい__です *本*と~~本~~だ"),
    "これは<u>すごい</u>です <i>本</i>と<s>本</s>だ",
  );
  assert.equal(show("__책__을"), "<u>책</u>을");
});

test("links with a label keep their address", () => {
  assert.equal(
    show("[**my** list](https://a.example/b_(c)?d=1), ok"),
    "{**my** list@https://a.example/b_(c)?d=1}, ok",
  );
});

test("known emotes are found, even next to words", () => {
  assert.equal(show("nice:laugh::fire:"), "nice{laugh}{fire}");
});

test("search results show words, not marks or spoilers", () => {
  assert.equal(
    plainText("## Hi\n> old\n- **a** :fire: ||b||\n[c](https://a.example)"),
    "Hi old a [spoiler] c",
  );
});

test("hostile posts are quick and don't crash", () => {
  for (const piece of [
    "*",
    "**a",
    "*a ",
    "||",
    "||a\n",
    "> ",
    ">",
    "[a](https://a",
    "[",
    "__a ~~b *c ||d ",
    "(https://a.example/(",
    ":a",
    "- \n",
    `- ${" ".repeat(4990)}\nx\n`,
    "https://a.example:fire:",
    `https://a.example/${":fire:".repeat(1600)}`,
  ]) {
    const body = piece.repeat(Math.floor(10_000 / piece.length));
    const start = performance.now();
    parsePostText(body);
    plainText(body);
    quotePost("Ann", body);
    assert.ok(performance.now() - start < 100, piece);
  }
});
