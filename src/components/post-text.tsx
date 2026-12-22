import { parsePostText, type Inline } from "@/lib/post-text";
import { Spoiler } from "./spoiler";

/** A post's text, with its few marks turned into elements. */
export function PostText({ body }: { body: string }) {
  return (
    <div className="max-w-prose space-y-3 leading-relaxed wrap-anywhere">
      {parsePostText(body).map(({ type, children }, index) =>
        type === "quote" ? (
          <blockquote
            key={index}
            className="border-l-4 border-accent pl-3 whitespace-pre-line text-muted"
          >
            <Marks nodes={children} />
          </blockquote>
        ) : (
          <p key={index} className="whitespace-pre-line">
            <Marks nodes={children} />
          </p>
        ),
      )}
    </div>
  );
}

function Marks({ nodes }: { nodes: Inline[] }) {
  return nodes.map((node, index) => {
    switch (node.type) {
      case "text":
        return node.text;
      case "link":
        return (
          <a
            key={index}
            href={node.href}
            rel="nofollow ugc noopener noreferrer"
            className="underline hover:text-accent-ink"
          >
            {node.href}
          </a>
        );
      case "bold":
        return (
          <strong key={index}>
            <Marks nodes={node.children} />
          </strong>
        );
      case "spoiler":
        return (
          <Spoiler key={index}>
            <Marks nodes={node.children} />
          </Spoiler>
        );
    }
  });
}
