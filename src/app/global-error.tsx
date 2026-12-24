"use client";

import { useEffect } from "react";
import { ErrorNotice } from "@/components/error-notice";
import "./globals.css";

type Props = { error: unknown; retry: () => void };

/** When the header or footer breaks: this replaces the whole page. */
export default function GlobalError({ error, retry }: Props) {
  useEffect(() => console.error(error), [error]);
  return (
    <html lang="en">
      <body className="font-sans">
        <title>Anistub</title>
        <ErrorNotice retry={retry} />
      </body>
    </html>
  );
}
