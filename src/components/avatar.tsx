import Image from "next/image";
import { initial } from "@/lib/format";

type Props = { name: string; image: string | null; size: number };

export function Avatar({ name, image, size }: Props) {
  if (!image) {
    return (
      <span
        aria-hidden
        className="grid shrink-0 place-items-center rounded-full border border-line bg-panel font-semibold"
        style={{ width: size, height: size }}
      >
        {initial(name)}
      </span>
    );
  }
  return (
    <Image
      src={image}
      alt=""
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      className="shrink-0 rounded-full bg-panel object-cover"
      style={{ width: size, height: size }}
    />
  );
}
