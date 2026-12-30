import type { ReactNode } from 'react';

/** Stroke icons on a 24px grid. Names marked `flip` mirror in RTL (direction arrows and chevrons). */
const PATHS: Record<string, { body: ReactNode; flip?: boolean }> = {
  search: { body: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></> },
  bag: { body: <><path d="M6 8h12l-1 12H7L6 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></> },
  heart: { body: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /> },
  user: { body: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" /></> },
  menu: { body: <path d="M4 7h16M4 12h16M4 17h16" /> },
  close: { body: <path d="m6 6 12 12M18 6 6 18" /> },
  plus: { body: <path d="M12 5v14M5 12h14" /> },
  minus: { body: <path d="M5 12h14" /> },
  'chevron-down': { body: <path d="m6 9 6 6 6-6" /> },
  'chevron-right': { body: <path d="m9 6 6 6-6 6" />, flip: true },
  'arrow-right': { body: <path d="M5 12h14m-6-6 6 6-6 6" />, flip: true },
  check: { body: <path d="m5 12 5 5 9-10" /> },
  sun: { body: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5" /></> },
  moon: { body: <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" /> },
  globe: { body: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></> },
  filter: { body: <path d="M4 6h16M7 12h10M10 18h4" /> },
  trash: { body: <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /> },
  edit: { body: <path d="M4 20h4L19 9l-4-4L4 16v4Z" /> },
  truck: { body: <><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="1.8" /><circle cx="17" cy="18" r="1.8" /></> },
  shield: { body: <path d="M12 3 4 6v6c0 4.5 3.2 7.6 8 9 4.8-1.4 8-4.5 8-9V6l-8-3Z" /> },
  star: { body: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" /> },
  package: { body: <path d="m12 3 8 4v10l-8 4-8-4V7l8-4ZM4 7l8 4 8-4M12 11v10" /> },
  home: { body: <path d="m4 11 8-7 8 7v9h-5v-6H9v6H4z" /> },
  tag: { body: <><path d="M3 12V4h8l10 10-8 8L3 12Z" /><circle cx="7.5" cy="8.5" r="1.2" /></> },
  bell: { body: <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2ZM10 21h4" /> },
  settings: { body: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" /></> },
  users: { body: <><circle cx="9" cy="8" r="3.5" /><path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 15c2.4.6 4 2.2 4 5" /></> },
  chart: { body: <path d="M4 20V4M4 20h16M8 16v-5M13 16V7M18 16v-8" /> },
  logout: { body: <path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" /> },
  dots: { body: <><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></> },
  alert: { body: <path d="M12 3 2 20h20L12 3ZM12 10v4M12 17v.5" /> },
  info: { body: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></> },
};

export type IconName = keyof typeof PATHS;
export const ICON_NAMES = Object.keys(PATHS) as IconName[];

export function Icon({ name, size = 20, title }: { name: IconName; size?: number; title?: string }) {
  const icon = PATHS[name] as { body: ReactNode; flip?: boolean };
  return (
    <svg
      className="ui-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      data-flip={icon.flip ? 'true' : undefined}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {icon.body}
    </svg>
  );
}
