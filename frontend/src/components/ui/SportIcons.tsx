import React from 'react';

interface IconProps {
  className?: string;
}

/** Soccer / Football ball icon matching Lucide 24x24 stroke style */
export const FootballIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.5" />
    <polygon points="12 7.5 16.3 10.6 14.7 15.6 9.3 15.6 7.7 10.6" />
    <path d="M12 2.5v5" />
    <path d="M21 9.1l-4.7 1.5" />
    <path d="M17.6 19.7l-2.9-4.1" />
    <path d="M6.4 19.7l2.9-4.1" />
    <path d="M3 9.1l4.7 1.5" />
  </svg>
);

/** Cricket stumps & ball icon matching Lucide 24x24 stroke style */
export const CricketIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M6 5v15" />
    <path d="M10.5 5v15" />
    <path d="M15 5v15" />
    <path d="M5.5 5h5" />
    <path d="M10.5 5h5" />
    <circle cx="19" cy="17" r="2.5" />
  </svg>
);

/** Basketball icon matching Lucide 24x24 stroke style */
export const BasketballIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.5" />
    <path d="M12 2.5v19" />
    <path d="M2.5 12h19" />
    <path d="M5.4 5.2a11.5 11.5 0 0 1 0 13.6" />
    <path d="M18.6 5.2a11.5 11.5 0 0 0 0 13.6" />
  </svg>
);

/** Tennis ball icon matching Lucide 24x24 stroke style */
export const TennisIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.5" />
    <path d="M6.2 4.5a9.8 9.8 0 0 1 0 15" />
    <path d="M17.8 4.5a9.8 9.8 0 0 0 0 15" />
  </svg>
);
