"use client";

import { useEffect } from "react";
import { ErrorNotice } from "@/components/error-notice";

type Props = { error: unknown; retry: () => void };

/** Any page that breaks. The header and footer stay. */
export default function PageError({ error, retry }: Props) {
  useEffect(() => console.error(error), [error]);
  return <ErrorNotice retry={retry} />;
}
