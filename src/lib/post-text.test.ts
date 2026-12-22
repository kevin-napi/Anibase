import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePostText, quotePost } from "./post-text.ts";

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
    const link = parsePostText(body)[0].children.find(
      (node) => node.type === "link",
    );
    return link?.type === "link" && link.href;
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
