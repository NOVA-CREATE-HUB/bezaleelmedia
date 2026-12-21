/*
 * The dashboard's line icons: 20px, 1.6px strokes, current colour. Always
 * beside a visible label, so they are hidden from screen readers.
 */

function Svg({ children }: { children: React.ReactNode }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

export function IconOverview() {
  return (
    <Svg>
      <rect x="3.5" y="3.5" width="7" height="9" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="5" rx="2" />
      <rect x="13.5" y="11.5" width="7" height="9" rx="2" />
      <rect x="3.5" y="15.5" width="7" height="5" rx="2" />
    </Svg>
  );
}

export function IconAnalytics() {
  return (
    <Svg>
      <path d="M4 20.5h16" />
      <path d="M6.5 16.5v-4M11 16.5V7.5M15.5 16.5v-6M20 16.5V4.5" />
    </Svg>
  );
}

export function IconAccount() {
  return (
    <Svg>
      <circle cx="12" cy="8.5" r="3.8" />
      <path d="M4.5 20c1.4-3.4 4.2-5 7.5-5s6.1 1.6 7.5 5" />
    </Svg>
  );
}

export function IconExternal() {
  return (
    <Svg>
      <path d="M14 4.5h5.5V10" />
      <path d="M19.5 4.5 11 13" />
      <path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
    </Svg>
  );
}

export function IconSignOut() {
  return (
    <Svg>
      <path d="M14.5 4.5H18a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-3.5" />
      <path d="M10 8 6 12l4 4" />
      <path d="M6 12h10" />
    </Svg>
  );
}

export function IconMenu() {
  return (
    <Svg>
      <path d="M4 7h16M4 12h16M4 17h10" />
    </Svg>
  );
}

export function IconInbox() {
  return (
    <Svg>
      <path d="M3.5 13.5 6 5.5a2 2 0 0 1 1.9-1.4h8.2A2 2 0 0 1 18 5.5l2.5 8" />
      <path d="M3.5 13.5V18a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-4.5h-5a3 3 0 0 1-6 0z" />
    </Svg>
  );
}

export function IconReview() {
  return (
    <Svg>
      <path d="M4.5 12.5l4.5 4.5L19.5 6.5" />
    </Svg>
  );
}

export function IconProjects() {
  return (
    <Svg>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="M10 9.5l4.5 2.5L10 14.5z" />
    </Svg>
  );
}

export function IconServices() {
  return (
    <Svg>
      <path d="M12 3.8l8 4.2-8 4.2-8-4.2z" />
      <path d="M4 12.2l8 4.2 8-4.2" />
      <path d="M4 16.2l8 4 8-4" />
    </Svg>
  );
}

export function IconPage() {
  return (
    <Svg>
      <path d="M6.5 3.5h7l4 4v13h-11z" />
      <path d="M13.5 3.5v4h4" />
      <path d="M9 12.5h6M9 16h6" />
    </Svg>
  );
}

export function IconJournal() {
  return (
    <Svg>
      <path d="M4.5 5.5c2.6-1 5.1-.8 7.5 1v13c-2.4-1.8-4.9-2-7.5-1z" />
      <path d="M19.5 5.5c-2.6-1-5.1-.8-7.5 1v13c2.4-1.8 4.9-2 7.5-1z" />
    </Svg>
  );
}

export function IconQuote() {
  return (
    <Svg>
      <path d="M4.5 18.5v-4.2c0-3.6 1.8-6.3 5-7.8" />
      <path d="M13.5 18.5v-4.2c0-3.6 1.8-6.3 5-7.8" />
      <path d="M4.5 14.5h4v4h-4zM13.5 14.5h4v4h-4z" />
    </Svg>
  );
}

export function IconClients() {
  return (
    <Svg>
      <rect x="3.5" y="7.5" width="17" height="12" rx="2.5" />
      <path d="M9 7.5v-2a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2" />
      <path d="M3.5 12.5h17" />
    </Svg>
  );
}

export function IconImage() {
  return (
    <Svg>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="M20.5 15.5l-5-5-9 9" />
    </Svg>
  );
}

export function IconVideo() {
  return (
    <Svg>
      <rect x="3.5" y="6.5" width="12" height="11" rx="2.5" />
      <path d="M15.5 10.5l5-3v9l-5-3" />
    </Svg>
  );
}

export function IconHome() {
  return (
    <Svg>
      <path d="M4 10.5l8-6.5 8 6.5" />
      <path d="M6 9v10.5h12V9" />
      <path d="M10 19.5v-5h4v5" />
    </Svg>
  );
}

export function IconMenus() {
  return (
    <Svg>
      <path d="M4.5 6.5h15M4.5 12h15M8.5 17.5h11" />
    </Svg>
  );
}

export function IconSettings() {
  return (
    <Svg>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6" />
    </Svg>
  );
}

export function IconBudget() {
  return (
    <Svg>
      <path d="M12 3.5v17" />
      <path d="M16 7.5c0-1.7-1.8-3-4-3s-4 1.3-4 3 1.8 2.6 4 3.2 4 1.6 4 3.3-1.8 3-4 3-4-1.3-4-3" />
    </Svg>
  );
}

export function IconCustomers() {
  return (
    <Svg>
      <circle cx="9" cy="9" r="3.2" />
      <path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8" />
      <circle cx="16.8" cy="9.8" r="2.4" />
      <path d="M16.5 14.4c2.2.2 3.6 1.7 4 4.1" />
    </Svg>
  );
}

export function IconStaff() {
  return (
    <Svg>
      <rect x="4" y="3.5" width="16" height="17" rx="2.5" />
      <circle cx="12" cy="10" r="2.8" />
      <path d="M7.5 17c.7-2 2.4-3.2 4.5-3.2s3.8 1.2 4.5 3.2" />
    </Svg>
  );
}

export function IconActivity() {
  return (
    <Svg>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </Svg>
  );
}
