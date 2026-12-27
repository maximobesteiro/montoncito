export const headerButton =
  "flex h-11 min-w-0 cursor-pointer items-center justify-center rounded hover:bg-current/10 active:bg-current/15 focus-visible:outline-2 focus-visible:outline-offset-2";

const icons = {
  user: (
    <>
      <circle cx="12" cy="7" r="4" />
      <path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2" />
    </>
  ),
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
    </>
  ),
  dark: <path d="M21 13A9 9 0 1 1 11 3a8 8 0 0 0 10 10Z" />,
  system: (
    <>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M12 17v4m-4 0h8" />
    </>
  ),
  check: <path d="m5 12 4 4L19 6" />,
};

export function HeaderIcon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      className="shrink-0"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icons[name]}
    </svg>
  );
}
