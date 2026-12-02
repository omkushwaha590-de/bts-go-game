import { useState } from 'react';
import type { BtsMember } from '../data/btsData';

interface MemberAvatarProps {
  member: BtsMember;
  srcOverride?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'card';
  dimmed?: boolean;
}

function getInitials(stageName: string): string {
  const clean = stageName.replace(/\(.*?\)/g, '').trim();
  if (clean.includes('-')) {
    return clean
      .split('-')
      .map((part) => part[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  }
  return clean.slice(0, 2).toUpperCase();
}

export function MemberAvatar({
  member,
  srcOverride,
  className = '',
  size = 'md',
  dimmed = false,
}: MemberAvatarProps) {
  const [hasError, setHasError] = useState(false);
  const resolvedSrc = srcOverride || member.photoPath;

  const textSizeClass =
    size === 'sm'
      ? 'text-sm'
      : size === 'lg'
        ? 'text-3xl'
        : size === 'card'
          ? 'text-4xl'
          : 'text-base';

  if (hasError || !resolvedSrc) {
    return (
      <div
        className={`flex items-center justify-center font-bold tracking-wider text-white select-none ${textSizeClass} ${dimmed ? 'opacity-45 grayscale' : ''} ${className}`}
        style={{
          background: `radial-gradient(circle at 30% 25%, ${member.accentColor}cc, #2a124c 65%, #120822 100%)`,
        }}
        aria-label={member.stageName}
      >
        {getInitials(member.stageName)}
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={member.stageName}
      onError={() => setHasError(true)}
      className={`object-cover object-top ${dimmed ? 'opacity-45 grayscale' : ''} ${className}`}
      loading="lazy"
    />
  );
}
