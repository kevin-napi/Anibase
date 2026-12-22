import Image from "next/image";

type Props = { name: string; image: string | null; size: number };

export function Avatar({ name, image, size }: Props) {
  if (!image) {
    return (
      <span
        aria-hidden
        className="grid place-items-center rounded-full border border-line bg-panel font-semibold"
        style={{ width: size, height: size }}
      >
        {name.charAt(0).toUpperCase()}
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
      className="rounded-full bg-panel object-cover"
      style={{ width: size, height: size }}
    />
  );
}
