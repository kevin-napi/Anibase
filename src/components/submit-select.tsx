"use client";

import type { ComponentProps } from "react";

/** A select that submits its form as soon as something is picked. */
export function SubmitSelect(props: ComponentProps<"select">) {
  return (
    <select
      {...props}
      onChange={(event) => event.currentTarget.form?.requestSubmit()}
    />
  );
}
