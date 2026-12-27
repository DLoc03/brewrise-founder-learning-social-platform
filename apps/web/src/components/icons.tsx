type IconProps = { className?: string };

function base(path: React.ReactNode) {
  return function Icon({ className = "h-5 w-5" }: IconProps) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
        {path}
      </svg>
    );
  };
}

export const CompassIcon = base(<><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></>);
export const BookIcon = base(<><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5z" /><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" /></>);
export const RocketIcon = base(<><path d="M5 15c-1.5 1.2-2 5-2 5s3.8-.5 5-2" /><path d="M14 4c3-2 7-2 7-2s0 4-2 7l-7 7-5-5z" /><circle cx="14.5" cy="9.5" r="1.8" /></>);
export const UsersIcon = base(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5" /><path d="M16 5.2a3.5 3.5 0 0 1 0 6.1M18.5 15.4c1.6.7 2.6 2.2 3 4.6" /></>);
export const UserIcon = base(<><circle cx="12" cy="8" r="4" /><path d="M4.5 21c.9-3.8 3.9-6 7.5-6s6.6 2.2 7.5 6" /></>);
export const PlusIcon = base(<path d="M12 5v14M5 12h14" />);
export const PlayIcon = base(<path d="m7 4.5 13 7.5-13 7.5z" />);
export const CheckIcon = base(<path d="m4.5 12.5 5 5 10-11" />);
export const EyeIcon = base(<><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" /><circle cx="12" cy="12" r="3" /></>);
export const EyeOffIcon = base(<><path d="m3 3 18 18" /><path d="M10.6 5.2A9.8 9.8 0 0 1 12 5c6 0 9.5 7 9.5 7a17.6 17.6 0 0 1-3.2 3.9M6.6 6.9C3.9 8.7 2.5 12 2.5 12S6 19 12 19c1.5 0 2.9-.4 4.1-1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>);
export const SearchIcon = base(<><circle cx="11" cy="11" r="7" /><path d="m20.5 20.5-4.8-4.8" /></>);
export const LayersIcon = base(<><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></>);
export const FlagIcon = base(<><path d="M5 21V4" /><path d="M5 4h12l-2.5 4L17 12H5" /></>);
export const SendIcon = base(<><path d="m21 3-9.5 9.5" /><path d="M21 3 14 21l-2.5-8.5L3 10z" /></>);
export const BuildingIcon = base(<><rect x="5" y="3" width="14" height="18" rx="1.5" /><path d="M9 7h2m2 0h2M9 11h2m2 0h2M9 15h2m2 0h2M10 21v-3h4v3" /></>);
export const ArrowRightIcon = base(<><path d="M4 12h15m-6-7 7 7-7 7" /></>);
export const ArrowLeftIcon = base(<><path d="M20 12H5m6-7-7 7 7 7" /></>);
export const GraduationIcon = base(<><path d="m12 4 10 5-10 5L2 9z" /><path d="M6 11.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5M22 9v5" /></>);
export const ShieldIcon = base(<><path d="M12 3 5 5.5v5.7c0 4.6 3 7.9 7 9.8 4-1.9 7-5.2 7-9.8V5.5z" /><path d="m9 11.5 2.2 2.2L15.5 9.5" /></>);
export const LogoutIcon = base(<><path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" /><path d="m16 17 5-5-5-5M21 12H9" /></>);
export const ClockIcon = base(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>);
export const SparkIcon = base(<path d="M12 3v4m0 10v4M3 12h4m10 0h4M5.6 5.6l2.8 2.8m7.2 7.2 2.8 2.8m0-12.8-2.8 2.8M8.4 15.6l-2.8 2.8" />);
export const GlobeIcon = base(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3Z" /></>);
export const DashboardIcon = base(<><rect x="3.5" y="3.5" width="7" height="7" rx="1.8" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.8" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.8" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.8" /></>);
export const BriefcaseIcon = base(<><rect x="3" y="7.5" width="18" height="12" rx="2" /><path d="M9 7.5V6a3 3 0 0 1 3-3v0a3 3 0 0 1 3 3v1.5M3 13h18" /></>);
export const ChartIcon = base(<><path d="M4 20V10m6 10V4m6 16v-8m4 8H2" /></>);
export const SettingsIcon = base(<><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v3m0 12.4v3M2.8 12h3m12.4 0h3M5.5 5.5l2.1 2.1m8.8 8.8 2.1 2.1m0-13-2.1 2.1m-8.8 8.8-2.1 2.1" /></>);
export const HandshakeIcon = base(<><path d="m8 12 3.5 3.5a2 2 0 0 0 3 0L18 12" /><path d="M3 8.5 7.5 5l4.5 3 4.5-3L21 8.5l-3 3.5" /><path d="m7 15-2.5 2.5a1.8 1.8 0 0 0 2.5 2.5L9.5 17.5" /></>);
export const AwardIcon = base(<><circle cx="12" cy="9" r="5.5" /><path d="m8.8 13.5-1.8 7 5-2.8 5 2.8-1.8-7" /></>);
export const ChevronDownIcon = base(<path d="m5 9 7 7 7-7" />);
export const StarIcon = base(<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" />);
export const TagIcon = base(<><path d="M3.5 12.5v-9h9L21 12l-8.5 8.5z" /><circle cx="8" cy="8" r="1.6" /></>);
export const QuoteIcon = base(<path d="M5 17c-1.2-1-2-2.6-2-4.5C3 8.6 5.6 5.6 9.5 4.5l.8 2C7.8 7.4 6.6 8.8 6.4 10.5H9v6.5H5Zm10 0c-1.2-1-2-2.6-2-4.5 0-3.9 2.6-6.9 6.5-7.9l.8 2c-2.5.9-3.7 2.3-3.9 4H19v6.5h-4Z" />);
export const PencilIcon = base(<><path d="M17 3.5a2.8 2.8 0 0 1 4 4L8 20.5l-5 1 1-5z" /><path d="m14.5 6 4 4" /></>);
export const LockIcon = base(<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>);
export const FileIcon = base(<><path d="M6 2.5h8L19 7.5v14H6z" /><path d="M13.5 2.5v5.5H19" /></>);
export const BookmarkIcon = base(<path d="M6 3.5h12V21l-6-4.2L6 21z" />);
export const MessageIcon = base(<path d="M21 12a8 8 0 0 1-8 8H4l2.3-2.9A8 8 0 1 1 21 12z" />);
export const GripIcon = base(<><circle cx="9" cy="6" r="1.4" fill="currentColor" stroke="none" /><circle cx="15" cy="6" r="1.4" fill="currentColor" stroke="none" /><circle cx="9" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="15" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="9" cy="18" r="1.4" fill="currentColor" stroke="none" /><circle cx="15" cy="18" r="1.4" fill="currentColor" stroke="none" /></>);
