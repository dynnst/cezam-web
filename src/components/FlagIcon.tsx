import React from 'react';
import { Globe } from 'lucide-react';

interface FlagIconProps {
  code?: string;
  size?: 'sm' | 'md';
  label?: string;
}

/** Renders a cross-platform 4:3 SVG country flag via flag-icons, falling back to a globe icon. */
export const FlagIcon: React.FC<FlagIconProps> = ({ code, size = 'md', label }) => {
  const cleanCode = (code ?? '').trim().toLowerCase();
  if (!cleanCode || !/^[a-z]{2}(-[a-z0-9]+)?$/.test(cleanCode)) {
    return (
      <span className={`flag-fallback flag-fallback-${size}`} aria-hidden="true">
        <Globe size={size === 'sm' ? 12 : 14} />
      </span>
    );
  }

  return (
    <span
      className={`fi fi-${cleanCode} flag-badge flag-badge-${size}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
};
