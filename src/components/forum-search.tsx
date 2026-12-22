import Form from "next/form";
import { BOARD_GROUPS, MAX_SEARCH } from "@/lib/forum";

type Props = { query?: string; board?: string | null };

export function ForumSearch({ query = "", board = null }: Props) {
  return (
    <Form
      // Starts over with what the address says, after going back or forward.
      key={`${query} ${board}`}
      action="/forum/search"
      role="search"
      aria-label="Forum"
      className="flex flex-wrap gap-2 sm:flex-nowrap"
    >
      <input
        type="search"
        name="q"
        required
        maxLength={MAX_SEARCH}
        defaultValue={query}
        aria-label="Search the forum"
        placeholder="Search the forum"
        className="w-full min-w-0 rounded-md border border-line bg-panel px-3 py-2 placeholder:text-muted sm:flex-1"
      />
      <select
        name="board"
        defaultValue={board ?? ""}
        aria-label="Board"
        className="min-w-0 flex-1 rounded-md border border-line bg-panel px-3 py-2 sm:flex-none"
      >
        <option value="">All boards</option>
        {BOARD_GROUPS.map((group) => (
          <optgroup key={group.name} label={group.name}>
            {group.boards.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <button className="rounded-md bg-accent px-5 py-2 font-semibold text-ink hover:bg-fg hover:text-page">
        Search
      </button>
    </Form>
  );
}
