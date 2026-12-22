import Image from "next/image";
import type { PostImage } from "@/lib/forum-data";

type Props = { images: PostImage[]; by: string | undefined };

/** The pictures under a post. Each opens in full on its own. */
export function PostImages({ images, by }: Props) {
  if (images.length === 0) return null;
  return (
    <ul className="mt-4 flex flex-wrap items-start gap-3">
      {images.map(({ id, width, height }, index) => (
        <li key={id}>
          <a href={`/api/images/${id}`}>
            <Image
              src={`/api/images/${id}`}
              alt={`Image ${index + 1} posted by ${by ?? "someone"}`}
              width={width}
              height={height}
              className={`h-auto w-auto rounded-md bg-page object-contain ${images.length === 1 ? "max-h-120 max-w-full" : "max-h-56 max-w-full"}`}
            />
          </a>
        </li>
      ))}
    </ul>
  );
}
