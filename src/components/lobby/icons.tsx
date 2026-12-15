// Line icons used by the lobby screens (same strokes as the concept art).
const I = ({ d, size = 16, sw = 2, children }: { d?: string; size?: number; sw?: number; children?: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d ? <path d={d} /> : children}
  </svg>
);
export const CheckIcon = (p: { size?: number }) => <I size={p.size ?? 12} sw={3} d="M5 12l5 5 9-10" />;
export const LockIcon = (p: { size?: number }) => (
  <I size={p.size ?? 12} sw={2.5}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></I>
);
export const ClockIcon = (p: { size?: number }) => (
  <I size={p.size ?? 12} sw={2.5}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></I>
);
export const UsersIcon = (p: { size?: number }) => <I size={p.size ?? 16} d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />;
export const HomeIcon = (p: { size?: number }) => <I size={p.size ?? 12} sw={2.5} d="M3 11l9-8 9 8M5 10v10h14V10" />;
export const ShieldIcon = (p: { size?: number }) => <I size={p.size ?? 12} sw={2.5} d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />;
export const SparkIcon = (p: { size?: number }) => <I size={p.size ?? 16} d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6" />;
export const CalIcon = (p: { size?: number }) => (
  <I size={p.size ?? 18}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></I>
);
export const ShareIcon = (p: { size?: number }) => <I size={p.size ?? 16} d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13" />;
export const PlusIcon = (p: { size?: number }) => <I size={p.size ?? 22} d="M12 5v14M5 12h14" />;
export const BackIcon = (p: { size?: number }) => <I size={p.size ?? 20} d="M15 18l-6-6 6-6" />;
export const PenIcon = (p: { size?: number }) => <I size={p.size ?? 16} d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />;
export const AlertIcon = (p: { size?: number }) => (
  <I size={p.size ?? 12} sw={2.5}><path d="M12 3l10 18H2z" /><path d="M12 10v4M12 17.5v.5" /></I>
);
export const EyeIcon = (p: { size?: number }) => (
  <I size={p.size ?? 18}><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></I>
);
export const DoorIcon = (p: { size?: number }) => <I size={p.size ?? 18} d="M14 3h5v18h-5M10 17l5-5-5-5M15 12H3" />;
