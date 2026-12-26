import type { ReactNode } from "react";

/** For a link or button with a TicketLabel in it. */
export const TICKET_BUTTON =
  "inline-flex items-stretch overflow-hidden rounded-md border border-line bg-panel text-left text-[0.9375rem] leading-tight font-semibold hover:border-accent hover:text-accent-ink disabled:opacity-60";

type Props = { icon: IconName; children: ReactNode };

/** A small ticket: a drawing on the stub, and what the button does. */
export function TicketLabel({ icon, children }: Props) {
  const isStern = ["block", "ban", "picture"].includes(icon);
  return (
    <>
      <span
        className={`grid shrink-0 place-items-center border-r-2 border-dashed border-ink/40 px-2 py-1.5 ${isStern ? "bg-[#ffd3d3]" : "bg-accent"}`}
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden
          className="size-5.5 stroke-ink [stroke-width:1.5]"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          {ICONS[icon]}
        </svg>
      </span>
      <span className="self-center py-2 pr-3 pl-2.5">{children}</span>
    </>
  );
}

const BLUE = "#6fcbf6";
const BROWN = "#8a5a3c";
const GREEN = "#5fcf8e";
const INK = "#0f2f47";
const PINK = "#ff9db5";
const RED = "#ee5a5f";
const SKIN = "#ffe0c7";
const SUN = "#ffd44f";

type PersonProps = { at: string; hair: string; shirt: string };
const Person = ({ at, hair, shirt }: PersonProps) => (
  <g transform={at}>
    <path d="M-6.5 9.5q0-6 6.5-6t6.5 6z" fill={shirt} />
    <circle cy="-1.5" r="4.7" fill={SKIN} />
    <path
      d="M-4.9-1q-.8-6 4.9-6 5.7 0 4.9 6-1.6-.5-2.6-2.5-3 1.6-7.2 2.5z"
      fill={hair}
    />
    <path d="M-1.7.1v.5M1.9.1v.5" />
  </g>
);

/** What happens to a friend, on a round mark next to them. */
const PersonWith = ({ color, sign }: { color: string; sign: string }) => (
  <>
    <Person at="translate(10 12) scale(1.08)" hair={BROWN} shirt={BLUE} />
    <circle cx="18" cy="17.5" r="5" fill={color} />
    <path d={sign} fill="none" strokeWidth="1.9" />
  </>
);

const CROSS = "M16.2 15.7l3.6 3.6M19.8 15.7l-3.6 3.6";

const ICONS = {
  list: (
    <>
      <path
        d="M5 2.5h13v18l-2.2-1.6-2.2 1.6-2.1-1.6-2.2 1.6-2.1-1.6L5 20.5z"
        fill="#fff"
      />
      <path d="M5 2.5h13v4H5z" fill={PINK} />
      <path
        d="M11 10h4M11 14h4M7.3 9.8l.8.9 1.3-1.7M7.3 13.8l.8.9 1.3-1.7"
        fill="none"
      />
    </>
  ),
  edit: (
    <>
      <path d="M3 21l1.3-5.3L15.5 4.5l4 4L8.3 19.7z" fill={SUN} />
      <path d="M3 21l1.3-5.3 4 4z" fill={SKIN} />
      <path
        d="M15.5 4.5l1.6-1.6q1.2-1.1 2.4 0l1.6 1.6q1.1 1.2 0 2.4l-1.6 1.6z"
        fill={PINK}
      />
      <path d="M13.4 6.6l4 4" />
    </>
  ),
  friends: (
    <>
      <Person at="translate(16 10) scale(.88)" hair={BROWN} shirt={PINK} />
      <Person at="translate(8.3 12)" hair={INK} shirt={BLUE} />
    </>
  ),
  add: <PersonWith color={GREEN} sign="M18 15v5M15.5 17.5h5" />,
  remove: <PersonWith color="#fff" sign="M15.5 17.5h5" />,
  accept: <PersonWith color={GREEN} sign="M15.7 17.7l1.7 1.7 3-3.6" />,
  decline: <PersonWith color="#fff" sign={CROSS} />,
  message: (
    <>
      <path
        d="M3 5.5Q3 3.5 5 3.5h14q2 0 2 2v9q0 2-2 2h-7.5L6.5 21v-4.5H5q-2 0-2-2z"
        fill="#fff"
      />
      <path
        d="M12 13.4q-4-2.4-4-4.7 0-1.9 1.9-1.9 1.4 0 2.1 1.3.7-1.3 2.1-1.3 1.9 0 1.9 1.9 0 2.3-4 4.7z"
        fill={PINK}
      />
    </>
  ),
  block: (
    <>
      <circle cx="12" cy="12" r="9.2" fill={RED} />
      <path d="M6.5 9.9h11v4.2h-11z" fill="#fff" />
    </>
  ),
  unblock: (
    <>
      <circle cx="12" cy="12" r="9.2" fill={GREEN} />
      <path
        d="M7.5 12.2l3.2 3.3 5.9-6.7"
        fill="none"
        stroke="#fff"
        strokeWidth="2.6"
      />
    </>
  ),
  // A photo with a cross on it.
  picture: (
    <>
      <path d="M3 3.5h15v17H3z" fill="#fff" />
      <path d="M5.5 6h10v9h-10z" fill={BLUE} />
      <path d="M6.5 15q0-4 4-4t4 4z" fill={PINK} />
      <circle cx="10.5" cy="9.3" r="2" fill={SKIN} />
      <circle cx="18" cy="17.5" r="5" fill={RED} />
      <path d={CROSS} stroke="#fff" strokeWidth="1.9" />
    </>
  ),
  // A judge's hammer.
  ban: (
    <>
      <path d="M12.5 9.5l2.2 2.2-8.4 8.4q-1.1 1.1-2.2 0t0-2.2z" fill={BROWN} />
      <path d="M8.5 8.5l5.5-5.5 7 7-5.5 5.5z" fill={SUN} />
      <path d="M7.3 7.3l2.5 2.5M14.3 14.3l2.3 2.3M12.9 1.9l2.3 2.3M19.9 8.9l2.3 2.3" />
      <path d="M13 21.5h8" />
    </>
  ),
};
export type IconName = keyof typeof ICONS;
