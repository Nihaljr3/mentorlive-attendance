// Small inline icons (24x24, stroke). Decorative: always aria-hidden.
type P = { className?: string };
const base = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: false,
};

export const IconDashboard = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="3" y="3" width="7" height="9" rx="1.5" />
    <rect x="14" y="3" width="7" height="5" rx="1.5" />
    <rect x="14" y="12" width="7" height="9" rx="1.5" />
    <rect x="3" y="16" width="7" height="5" rx="1.5" />
  </svg>
);
export const IconApprovals = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12.5l3 3 5-6" />
  </svg>
);
export const IconUsers = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="9" cy="8" r="3" />
    <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
    <circle cx="17" cy="9" r="2.5" />
    <path d="M17 14c2.5 0 4.5 2 4.5 5" />
  </svg>
);
export const IconReports = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 20V11M10 20V4M16 20v-7M22 20H2" />
  </svg>
);
export const IconSettings = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </svg>
);
export const IconClock = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);
export const IconMenu = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </svg>
);
export const IconClose = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
export const IconAlert = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 4l9 16H3L12 4z" />
    <path d="M12 10v4M12 17.5v.01" />
  </svg>
);
export const IconLogout = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9" />
  </svg>
);
export const IconCheck = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
export const IconUserOff = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7" />
    <path d="M3 3l18 18" />
  </svg>
);

// --- Added for the redesign (same 24px stroke style as above) ---
export const IconCalendar = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>
);
export const IconSearch = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M16 16l4.5 4.5" />
  </svg>
);
export const IconChevronLeft = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M14.5 6l-6 6 6 6" />
  </svg>
);
export const IconChevronRight = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M9.5 6l6 6-6 6" />
  </svg>
);
export const IconChevronDown = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M6 9.5l6 6 6-6" />
  </svg>
);
export const IconDownload = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M4.5 19.5h15" />
  </svg>
);
export const IconPlus = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const IconMapPin = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </svg>
);
export const IconFile = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M6 3.5h8l4 4V20.5H6z" />
    <path d="M14 3.5V8h4M9 13h6M9 16.5h6" />
  </svg>
);
export const IconInfo = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5.5M12 7.5v.01" />
  </svg>
);
export const IconLock = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8 10.5V8a4 4 0 018 0v2.5" />
  </svg>
);
export const IconBuilding = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M5 21V4.5h9V21M14 9.5h5V21M3 21h18M8.5 8.5h2M8.5 12h2M8.5 15.5h2" />
  </svg>
);
export const IconLeave = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8" />
  </svg>
);
export const IconTrend = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M3.5 17l5.5-5.5 3.5 3.5 7-7.5M15 7.5h5v5" />
  </svg>
);
export const IconRefresh = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M19.5 12a7.5 7.5 0 11-2.2-5.3M19.5 4.5v4.5H15" />
  </svg>
);
export const IconSpinner = ({ className }: P) => (
  <svg {...base} className={`animate-spin ${className ?? ""}`}>
    <path d="M12 3.5a8.5 8.5 0 108.5 8.5" />
  </svg>
);
export const IconMail = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="3" y="5.5" width="18" height="13" rx="2" />
    <path d="M3.5 7l8.5 6 8.5-6" />
  </svg>
);
export const IconEdit = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
  </svg>
);
export const IconShield = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M12 3.5l7 2.8v5.4c0 4.4-3 7.7-7 8.8-4-1.1-7-4.4-7-8.8V6.3l7-2.8z" />
    <path d="M9 12l2.2 2.2L15 10.5" />
  </svg>
);
export const IconLogin = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M15 4h4v16h-4M8 8l-4 4 4 4M4 12h11" />
  </svg>
);
