"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

type Props = Omit<ComponentProps<typeof Link>, "prefetch">;

/**
 * A link that only gets its page ready once someone points at it. For places
 * with a lot of links: getting all of them ready is a request each.
 */
export default function QuietLink(props: Props) {
  const [isLikely, setLikely] = useState(false);
  return (
    <Link
      {...props}
      prefetch={isLikely ? null : false}
      onPointerEnter={() => setLikely(true)}
      onFocus={() => setLikely(true)}
    />
  );
}
