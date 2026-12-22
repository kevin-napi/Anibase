import { parsePostText, type Block, type Inline } from "@/lib/post-text";
import { Emote } from "./emote";
import { Spoiler } from "./spoiler";

const LINK = "underline hover:text-accent-ink";
const TAGS = {
  bold: "strong",
  italic: "em",
  underline: "u",
  strike: "s",
} as const;

/** A post's text, with its marks turned into elements. */
export function PostText({ body }: { body: string }) {
  return (
    <div className="max-w-prose space-y-3 leading-relaxed wrap-anywhere">
      <Blocks blocks={parsePostText(body)} />
    </div>
  );
}

function Blocks({ blocks }: { blocks: Block[] }) {
  return blocks.map((block, index) => {
    switch (block.type) {
      case "text":
        return (
          <p
            key={index}
            className={`whitespace-pre-line ${isJustEmotes(block.children) ? "text-3xl" : ""}`}
          >
            <Marks nodes={block.children} />
          </p>
        );
      case "heading":
        return (
          <h2
            key={index}
            className="font-display text-xl leading-tight font-bold"
          >
            <Marks nodes={block.children} />
          </h2>
        );
      case "quote":
        return (
          <blockquote
            key={index}
            className="space-y-3 border-l-4 border-accent pl-3 text-muted"
          >
            <Blocks blocks={block.blocks} />
          </blockquote>
        );
      case "list": {
        const items = block.items.map((item, place) => (
          <li
            key={place}
            value={block.numbers?.[place]}
            className="whitespace-pre-line"
          >
            <Marks nodes={item} />
          </li>
        ));
        return block.numbers === null ? (
          <ul key={index} className="list-disc space-y-1 pl-6">
            {items}
          </ul>
        ) : (
          <ol key={index} className="list-decimal space-y-1 pl-8">
            {items}
          </ol>
        );
      }
    }
  });
}

/** Up to three emotes with nothing else are shown big. */
function isJustEmotes(nodes: Inline[]): boolean {
  const emotes = nodes.filter(({ type }) => type === "emote");
  return (
    emotes.length > 0 &&
    emotes.length <= 3 &&
    nodes.every(
      (node) =>
        node.type === "emote" || (node.type === "text" && !node.text.trim()),
    )
  );
}

function Marks({ nodes }: { nodes: Inline[] }) {
  return nodes.map((node, index) => {
    switch (node.type) {
      case "text":
        return node.text;
      case "emote":
        return <Emote key={index} name={node.name} />;
      case "link":
        return (
          <span key={index}>
            <a
              href={node.href}
              rel="nofollow ugc noopener noreferrer"
              className={LINK}
            >
              {node.label ?? node.href}
            </a>
            {/* So nobody is sent somewhere other than the words say. */}
            {node.label && (
              <span className="text-sm text-muted">
                {" "}
                ({new URL(node.href).hostname})
              </span>
            )}
          </span>
        );
      case "spoiler":
        return (
          <Spoiler key={index}>
            <Marks nodes={node.children} />
          </Spoiler>
        );
      default: {
        const Tag = TAGS[node.type];
        return (
          <Tag key={index}>
            <Marks nodes={node.children} />
          </Tag>
        );
      }
    }
  });
}
