import React from 'react';
import { Settings } from 'lucide-react';

export interface IconProps {
  size?: number;
  className?: string;
  strokeWidth?: number;
  filled?: boolean;
}

export const SettingsNavIcon: React.FC<IconProps> = ({ size = 24, className = '', strokeWidth = 2, filled = false }) => (
  <Settings
    size={size}
    className={`${className} fill-none`}
    strokeWidth={filled ? 2 : strokeWidth}
    aria-hidden="true"
  />
);

export const HomeNavIcon: React.FC<IconProps> = ({ size = 24, className = '', strokeWidth = 2, filled = false }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="m3 10 9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" />
  </svg>
);

export const MapNavIcon: React.FC<IconProps> = ({ size = 24, className = '', strokeWidth = 2, filled = false }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    {filled ? (
      <path
        d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM12 6.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 1 0 0-6.4Z"
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        stroke="none"
      />
    ) : (
      <>
        <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.8" />
      </>
    )}
  </svg>
);

export const CameraNavIcon: React.FC<IconProps> = ({ size = 24, className = '', strokeWidth = 2, filled = false }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" />
    <circle cx="12" cy="13.5" r="4" fill={filled ? 'var(--color-catalog-teal)' : 'none'} />
  </svg>
);

export const RoutesNavIcon: React.FC<IconProps> = ({ size = 24, className = '', strokeWidth = 2, filled = false }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="m5 19 5-12 6 8 5-11" />
    <circle cx="5" cy="19" r="2.2" fill={filled ? 'currentColor' : 'none'} />
    <circle cx="10" cy="7" r="2.2" fill={filled ? 'currentColor' : 'none'} />
    <circle cx="16" cy="15" r="2.2" fill={filled ? 'currentColor' : 'none'} />
    <circle cx="21" cy="4" r="2.2" fill={filled ? 'currentColor' : 'none'} />
  </svg>
);

/** Retained for catalog search controls; search is no longer a navigation tab. */
export const SearchNavIcon: React.FC<IconProps> = ({ size = 24, className = '', strokeWidth = 2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.8-3.8" />
  </svg>
);
