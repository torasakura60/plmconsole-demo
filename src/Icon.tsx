const P: Record<string, string> = {
  home: 'M3 11l9-7 9 7M5 10v10h14V10',
  folder: 'M3 6h6l2 2h10v11H3z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
  send: 'M4 12l16-8-6 16-3-7z',
  check: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12.5l2.6 2.5L16 9.5',
  note: 'M5 3h10l4 4v14H5zM9 9h6M9 13h6M9 17h4',
  gantt: 'M4 6h8M8 12h10M6 18h7M3 3v18',
  tree: 'M12 3v4M12 7H6v4M12 7h6v4M6 11v3M18 11v3M4 14h4v4H4zM16 14h4v4h-4z',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 1 0 0-6M22 21c0-3-2-5-5-5',
  route: 'M6 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM18 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM6 9v3a3 3 0 0 0 3 3h6',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  menu: 'M4 6h16M4 12h16M4 18h16',
  chevron: 'M15 6l-6 6 6 6',
  download: 'M12 4v11M7 10l5 5 5-5M4 20h16',
  upload: 'M12 15V4M7 9l5-5 5 5M4 20h16',
  reset: 'M4 4v6h6M4 10a8 8 0 1 1 2 6',
  clip: 'M8 12l6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l7-7',
  pen: 'M3 21l3-1 11-11-2-2L4 18l-1 3zM14 6l2-2 4 4-2 2',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
};

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] ?? P.cube} />
    </svg>
  );
}
