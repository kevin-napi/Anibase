/** A ticket with an A on it, whose crossbar is where the ticket tears. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="4 -3 92 106" aria-hidden className={className}>
      <g transform="rotate(-7 50 50)">
        <path
          fill="#6fcbf6"
          d="M21 3h58a9 9 0 0 1 9 9v41a6.5 6.5 0 0 0-6.2 4.5H18.2A6.5 6.5 0 0 0 12 53V12a9 9 0 0 1 9-9z"
        />
        <path
          fill="#ffd44f"
          d="M18.2 61.5h63.6A6.5 6.5 0 0 0 88 66v22a9 9 0 0 1-9 9H21a9 9 0 0 1-9-9V66a6.5 6.5 0 0 0 6.2-4.5z"
        />
        <path
          fill="#0f2f47"
          d="M41 15h18l10.900 42.500H55.200L50 36l-5.200 21.500H30.100zM29 61.5h42L77.500 87H61.300l-3.400-14H42.100l-3.400 14H22.500z"
        />
      </g>
    </svg>
  );
}
