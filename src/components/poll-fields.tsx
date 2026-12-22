"use client";

import {
  MAX_OPTION,
  MAX_OPTIONS,
  MAX_QUESTION,
  MIN_OPTIONS,
  type PollInput,
} from "@/lib/forum";

const FIELD =
  "block w-full rounded-md border border-line bg-page px-3 py-2 font-normal";

export const EMPTY_POLL: PollInput = { question: "", options: ["", "", ""] };

type Props = { poll: PollInput; setPoll: (poll: PollInput) => void };

/** The question and options of a new poll. */
export function PollFields({ poll, setPoll }: Props) {
  const { question, options } = poll;
  return (
    <fieldset className="space-y-3">
      <legend className="mb-3 font-display text-lg font-bold">Poll</legend>
      <label className="block font-semibold">
        Question
        <input
          value={question}
          maxLength={MAX_QUESTION}
          onChange={(event) =>
            setPoll({ ...poll, question: event.target.value })
          }
          className={`mt-2 ${FIELD}`}
        />
      </label>
      {options.map((option, index) => (
        <input
          key={index}
          aria-label={`Option ${index + 1}`}
          placeholder={`Option ${index + 1}${index >= MIN_OPTIONS ? " (optional)" : ""}`}
          value={option}
          maxLength={MAX_OPTION}
          onChange={(event) =>
            setPoll({
              ...poll,
              options: options.with(index, event.target.value),
            })
          }
          className={FIELD}
        />
      ))}
      {options.length < MAX_OPTIONS && (
        <button
          type="button"
          onClick={() => setPoll({ ...poll, options: [...options, ""] })}
          className="py-1 underline hover:text-accent-ink"
        >
          Add another option
        </button>
      )}
      <p className="text-sm text-muted">
        Everyone gets one vote. You can&apos;t change the question or options
        later, but you can close the poll.
      </p>
    </fieldset>
  );
}
