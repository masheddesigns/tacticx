import React from 'react';
import { Link } from 'react-router-dom';

export interface TeamLinkProps {
  teamId?: number | null;
  teamName?: string | null;
  className?: string;
  title?: string;
  children?: React.ReactNode;
}

export const TeamLink: React.FC<TeamLinkProps> = ({
  teamId,
  teamName,
  className = '',
  title,
  children,
}) => {
  const label = children ?? teamName ?? 'Team';
  if (!teamId && !teamName) {
    return <span className={className}>{label}</span>;
  }

  const to = teamId
    ? `/teams/${teamId}`
    : `/teams?q=${encodeURIComponent((teamName || '').trim())}`;

  return (
    <Link
      to={to}
      className={`hover:text-[#C2FF38] hover:underline transition-colors ${className}`}
      title={title || (teamName ? `View ${teamName} team dossier & analyzer` : 'View team dossier')}
    >
      {label}
    </Link>
  );
};
