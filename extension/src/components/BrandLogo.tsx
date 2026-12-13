import React from "react";

export const BrandShieldLogo: React.FC<{ size?: number; showCheck?: boolean }> = ({
  size = 36,
  showCheck = false,
}) => (
  <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className="drop-shadow-[0_0_16px_rgba(124,58,237,0.75)]"
      fill="none"
    >
      <defs>
        <linearGradient id="spoilixShieldGrad" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A855F7" />
          <stop offset="55%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#3B0764" />
        </linearGradient>
      </defs>
      <path
        d="M32 5L54 13V31C54 44.5 44.2 54.4 32 59C19.8 54.4 10 44.5 10 31V13L32 5Z"
        fill="url(#spoilixShieldGrad)"
        stroke="#C084FC"
        strokeWidth="2.5"
      />
      <path d="M26 22L43 32L26 42V22Z" fill="#FFFFFF" />
    </svg>
    {showCheck && (
      <span
        className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#0B1020] bg-[#22C55E] text-[10px] font-bold text-white shadow"
      >
        ✓
      </span>
    )}
  </div>
);
