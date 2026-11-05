import React from 'react';

interface BrandMarkProps {
  inverted?: boolean;
  compact?: boolean;
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  inverted = false,
  compact = false,
  className = ''
}) => {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <span className="relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#0066FF] text-white shadow-[0_0_28px_rgba(0,102,255,0.35)]">
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M6.5 4.5h7.2c3.1 0 5.3 1.8 5.3 4.7 0 3.1-2.2 5-5.5 5h-3l-1.2 5.3H5.6L6.5 4.5Z" fill="white" fillOpacity="0.96" />
          <path d="M9.8 8.4h3.7c1.1 0 1.8.5 1.8 1.5s-.7 1.6-1.9 1.6h-2.9l-.7-3.1Z" fill="#0066FF" />
          <path d="M14.8 13.2h1.3v6.1h-3.3l.7-3.1h-2.4l.5-3h3.2Z" fill="white" fillOpacity="0.38" />
        </svg>
      </span>
      {!compact && (
        <span className={`text-[17px] font-extrabold tracking-[-0.04em] ${inverted ? 'text-white' : 'text-[#071426]'}`}>
          PayPilot
        </span>
      )}
    </div>
  );
};
