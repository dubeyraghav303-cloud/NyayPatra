import React from 'react';

interface BrandMarkProps {
  className?: string;
}

/**
 * Bespoke architectural SVG monogram for NyayPatra:
 * Combines a Foolscap court folio double-margin rule (Seal Vermilion #8C1D18)
 * with a cantilevered precision balance beam in Archival Carbon (#141413) & Brass (#8A6D3B).
 * Zero generic SaaS icon-in-a-blue-square aesthetic.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({ className = 'h-7 w-7' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <rect x="1" y="1" width="30" height="30" rx="2" fill="#141413" />
    <rect x="1.5" y="1.5" width="29" height="29" rx="1.5" stroke="#3A3A36" strokeWidth="1" />
    {/* Foolscap Left Binding Rule in Seal Vermilion */}
    <line x1="8.5" y1="5" x2="8.5" y2="27" stroke="#B43B34" strokeWidth="1.35" />
    {/* Architectural Precision Balance Fulcrum & Beam in Warm Ivory & Brass */}
    <line x1="18" y1="8.5" x2="18" y2="24.5" stroke="#F7F7F5" strokeWidth="1.5" />
    <line x1="12" y1="12.5" x2="24.5" y2="10.5" stroke="#C6A46C" strokeWidth="1.5" />
    <circle cx="18" cy="11.5" r="1.6" fill="#C6A46C" />
    <line x1="14.5" y1="24.5" x2="21.5" y2="24.5" stroke="#F7F7F5" strokeWidth="1.5" />
  </svg>
);
