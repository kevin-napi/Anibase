"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { PollInput } from "@/lib/forum";
import { closePoll, createPoll, vote } from "@/lib/forum-actions";
import type { Poll } from "@/lib/forum-data";
import { EMPTY_POLL, PollFields } from "./poll-fields";
import { useForumAction } from "./use-forum-action";

const PRIMARY =
  "rounded-md bg-accent px-4 py-2 font-semibold text-ink hover:bg-fg hover:text-page disabled:opacity-60";
const LINK = "py-2 underline hover:text-accent-ink";
const BOX = "rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)] sm:p-6";

type Props = {
  topicId: number;
  poll: Poll;
  /** Set for people who have to sign in to vote. */
  signInHref: string | null;
  /** Whether this is the person who started the topic. */
  isOwner: boolean;
};

/** A topic's poll: vote first, or look at the results. */
export function PollBox({ topicId, poll, signInHref, isOwner }: Props) {
  const { question, isClosed, options, choice } = poll;
  const canVote = !isClosed && !signInHref;
  const [isVoting, setIsVoting] = useState(choice === null);
  const { error, isPending, run } = useForumAction();
  const total = options.reduce((sum, { votes }) => sum + votes, 0);
  const showsForm = canVote && isVoting;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const position = Number(new FormData(event.currentTarget).get("option"));
    run(
      () => vote(topicId, position),
      () => setIsVoting(false),
    );
  }

  return (
    <section aria-label="Poll" className={BOX}>
      <h2 className="font-display text-xl leading-tight font-bold wrap-anywhere">
        Poll: {question}
      </h2>
      {showsForm ? (
        <form onSubmit={submit} className="mt-4">
          <div className="grid gap-3">
            {options.map(({ text }, position) => (
              <label key={position} className="flex items-start gap-3">
                <input
                  type="radio"
                  name="option"
                  value={position}
                  defaultChecked={position === choice}
                  required
                  className="mt-0.5 size-5 shrink-0 accent-accent"
                />
                <span className="wrap-anywhere">{text}</span>
              </label>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
            <button disabled={isPending} className={PRIMARY}>
              Vote
            </button>
            <button
              type="button"
              onClick={() => setIsVoting(false)}
              className={LINK}
            >
              See results
            </button>
          </div>
        </form>
      ) : (
        <>
          <ul className="mt-4 max-w-xl space-y-3">
            {options.map(({ text, votes }, position) => {
              const percent = total && Math.round((100 * votes) / total);
              return (
                <li key={position}>
                  <p className="flex justify-between gap-4">
                    <span className="min-w-0 wrap-anywhere">
                      {text}
                      {position === choice && (
                        <span className="font-semibold"> (your vote)</span>
                      )}
                    </span>
                    <span className="shrink-0">
                      <span className="font-semibold">{percent}%</span> ({votes}
                      )
                    </span>
                  </p>
                  <div
                    aria-hidden
                    className="mt-1 h-3 overflow-hidden rounded-full bg-page"
                  >
                    <div
                      className={`h-full rounded-full ${position === choice ? "bg-sun" : "bg-accent"}`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-muted">
            {total} {total === 1 ? "vote" : "votes"}
            {isClosed && ". This poll is closed."}
          </p>
          {canVote && (
            <button onClick={() => setIsVoting(true)} className={LINK}>
              {choice === null ? "Vote" : "Change your vote"}
            </button>
          )}
          {!isClosed && signInHref && (
            <Link href={signInHref} className={`inline-block ${LINK}`}>
              Sign in to vote
            </Link>
          )}
        </>
      )}
      {isOwner && (
        <button
          disabled={isPending}
          onClick={() => run(() => closePoll(topicId, !isClosed))}
          className="mt-3 block text-sm text-muted underline hover:text-accent-ink"
        >
          {isClosed ? "Reopen the poll" : "Close the poll"}
        </button>
      )}
      <p role="alert" className="mt-2 text-sm empty:sr-only">
        {error}
      </p>
    </section>
  );
}

/** Lets whoever started a topic add a poll to it later. */
export function AddPoll({ topicId }: { topicId: number }) {
  const [poll, setPoll] = useState<PollInput | null>(null);
  const { error, isPending, run } = useForumAction();
  if (!poll) {
    return (
      <button onClick={() => setPoll(EMPTY_POLL)} className={LINK}>
        Add a poll
      </button>
    );
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        run(() => createPoll(topicId, poll));
      }}
      className={BOX}
    >
      <PollFields poll={poll} setPoll={setPoll} />
      <div className="mt-4 flex items-center gap-4">
        <button disabled={isPending} className={PRIMARY}>
          Add poll
        </button>
        <button type="button" onClick={() => setPoll(null)} className={LINK}>
          Cancel
        </button>
      </div>
      <p role="alert" className="mt-2 text-sm empty:sr-only">
        {error}
      </p>
    </form>
  );
}
