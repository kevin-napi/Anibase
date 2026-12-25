"use client";

import Link from "next/link";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { NO_PROFILE } from "@/lib/forum";
import type { GivenRole, StaffRole } from "@/lib/staff";
import { addStaffMember, setStaffRole } from "@/lib/staff-actions";
import { StaffBadge } from "./staff-badge";
import { useOnLeave } from "./use-on-leave";

const BUTTON =
  "rounded-md border border-line px-4 py-2 font-semibold hover:border-accent hover:text-accent-ink aria-disabled:opacity-60";

type Member = {
  userId: string;
  role: StaffRole;
  handle: string | null;
  name: string | null;
  /** Until when they're muted. A ban can still come with a login. */
  status: string | null;
  isBanned: boolean;
};

/** What to ask first, if anything. */
const askAbout = (role: GivenRole, name: string) =>
  role === "admin" &&
  `Make ${name} an admin? They'll be able to give gifts on Discord, see the log of those, and mute other staff.`;

/** Lets an owner choose who moderates. */
export function StaffList({
  viewerId,
  staff,
}: {
  viewerId: string;
  staff: Member[];
}) {
  // Where something was done, as what to say goes there. Null is at the form,
  // also about people who aren't in the list any more.
  const [message, setMessage] = useState<{ at: string | null; text: string }>({
    at: null,
    text: "",
  });
  useOnLeave(() => setMessage({ at: null, text: "" }));
  const [isPending, startTransition] = useTransition();
  const messageRef = useRef<HTMLParagraphElement>(null);
  const isListed = staff.some(({ userId }) => userId === message.at);

  function run(
    at: string | null,
    question: string | false,
    action: () => Promise<{ error?: string }>,
    done: string,
    onDone?: () => void,
  ) {
    // Not with disabled, which would lose the place of whoever uses a keyboard.
    // Before the question, or a yes to it would come to nothing.
    if (isPending || (question && !window.confirm(question))) return;
    setMessage({ at, text: "" });
    startTransition(async () => {
      const { error } = await action().catch(() => ({
        error: "We couldn't reach Anistub. Check your connection.",
      }));
      setMessage({ at, text: error ?? done });
      if (!error) onDone?.();
    });
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const username = String(data.get("username")).trim().replace(/^@/, "");
    const role = data.get("role") as GivenRole;
    run(
      null,
      askAbout(role, `@${username}`),
      () => addStaffMember(username, role),
      `Done. @${username} is ${role === "admin" ? "an admin" : "a moderator"} now.`,
      () => form.reset(),
    );
  }

  function change({ userId }: Member, name: string, role: GivenRole) {
    run(
      userId,
      askAbout(role, name),
      () => setStaffRole(userId, role),
      `Done. ${name} is ${role === "admin" ? "an admin" : "a moderator"} now.`,
    );
  }

  function remove({ userId, status, isBanned }: Member, name: string) {
    const goesOn = status ? ` Their ${isBanned ? "ban" : "mute"} goes on.` : "";
    const question = `Take the role of ${name} away? They lose their badge and can't moderate any more.${goesOn}`;
    run(
      userId,
      question,
      () => setStaffRole(userId, null),
      `Done. ${name} isn't staff any more.`,
      // The button that was pressed is about to go.
      () => messageRef.current?.focus(),
    );
  }

  return (
    <>
      <form
        onSubmit={add}
        className="rounded-lg bg-panel p-5 shadow-[0_3px_0_var(--color-line)] sm:p-6"
      >
        <h2 className="font-display text-xl font-bold">Add someone</h2>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 basis-52 font-semibold">
            Username
            <input
              name="username"
              required
              maxLength={30}
              placeholder="@"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="mt-2 block h-11 w-full rounded-md border border-line bg-page px-3 font-normal placeholder:text-muted"
            />
          </label>
          <label className="font-semibold">
            Role
            <select
              name="role"
              className="mt-2 block h-11 rounded-md border border-line bg-page px-3 font-normal text-fg"
            >
              <option value="moderator">Moderator</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          <button
            aria-disabled={isPending}
            className="h-11 rounded-md bg-accent px-4 font-semibold text-ink hover:bg-fg hover:text-page aria-disabled:opacity-60"
          >
            Add
          </button>
        </div>
        <p
          ref={messageRef}
          tabIndex={-1}
          role="status"
          className="mt-3 wrap-anywhere empty:sr-only"
        >
          {!isListed && message.text}
        </p>
      </form>

      <h2 className="mt-12 font-display text-2xl font-bold">
        The team ({staff.length})
      </h2>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {staff.map((member) => {
          const { userId, role, handle, name, status, isBanned } = member;
          const called = name ?? "this person";
          const about = <span className="sr-only">: {name ?? NO_PROFILE}</span>;
          return (
            <li key={userId} className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {handle ? (
                      <Link
                        href={`/u/${handle}`}
                        className="font-semibold wrap-anywhere hover:text-accent-ink"
                      >
                        {name}
                      </Link>
                    ) : (
                      <span className="font-semibold">{NO_PROFILE}</span>
                    )}
                    <StaffBadge role={role} />
                  </p>
                  <p className="mt-1 text-muted wrap-anywhere">
                    {/* All we have to tell them apart by. */}
                    {handle ? `@${handle}` : `Account ${userId}`}
                    {userId === viewerId && ", that's you"}
                  </p>
                  {status && <p className="mt-1">{status}</p>}
                </div>
                {role !== "owner" && userId !== viewerId && (
                  <div className="flex flex-wrap gap-3">
                    <Link href={`/moderation/ban/${userId}`} className={BUTTON}>
                      {isBanned ? "Lift ban" : status ? "Edit mute" : "Mute"}
                      {about}
                    </Link>
                    <button
                      aria-disabled={isPending}
                      onClick={() =>
                        change(
                          member,
                          called,
                          role === "admin" ? "moderator" : "admin",
                        )
                      }
                      className={BUTTON}
                    >
                      Make {role === "admin" ? "moderator" : "admin"}
                      {about}
                    </button>
                    <button
                      aria-disabled={isPending}
                      onClick={() => remove(member, called)}
                      className={BUTTON}
                    >
                      Take role away
                      {about}
                    </button>
                  </div>
                )}
              </div>
              <p role="status" className="mt-2 wrap-anywhere empty:sr-only">
                {message.at === userId && message.text}
              </p>
            </li>
          );
        })}
      </ul>
    </>
  );
}
