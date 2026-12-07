import React from 'react';

interface BrandLogoProps {
  logoData?: string;
  className?: string;
  forcePaper?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  logoData,
  className = 'h-10 w-auto',
  forcePaper = false,
}) => {
  if (logoData) {
    return (
      <img
        src={logoData}
        alt="Gsglobal Logistics"
        referrerPolicy="no-referrer"
        className={`${className} object-contain`}
      />
    );
  }

  const strokeClass = forcePaper
    ? 'stroke-[#132a4a]'
    : 'stroke-[#132a4a] dark:stroke-[#e8eef6]';
  const fillClass = forcePaper
    ? 'fill-[#132a4a]'
    : 'fill-[#132a4a] dark:fill-[#e8eef6]';

  return (
    <svg
      viewBox="0 0 284 96"
      role="img"
      aria-label="Gsglobal Logistics"
      className={className}
    >
      <path
        className={strokeClass}
        fill="none"
        strokeWidth="3.6"
        strokeLinecap="round"
        d="M19.5 66.5 A34 34 0 1 1 69.9 22.0 M79.6 35.6 A34 34 0 0 1 25.3 73.3"
      />
      <path
        className={strokeClass}
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        d="M20.5 28 Q45 34 65 26 M44 14.5 Q37 22 35 30 M52 14.5 Q58 21 59 28 M31 69 Q52 63 75 68 M38 67 Q40 75 45 81.5 M60 66.5 Q57 75 52 81.5"
      />
      <path
        className={strokeClass}
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        d="M43 40 C39 34 24 34 23 47 C22 54 26 59 31 59 M34 48 L43 48 M49 56 C53 63 72 63 73 53 L73 51 L56 51"
      />
      <path
        fill="#df6828"
        d="M10 68 C20 71 38 60 76 20 L79 23 C42 64 21 74 10 68 Z"
      />
      <path
        fill="#cc551c"
        d="M11 73 C22 76 40 65 78 23 L81 26 C44 68 23 79 11 73 Z"
      />
      <path
        fill="#b84414"
        d="M13 78 C25 81 43 70 80 26 L83 28 C47 73 27 84 13 78 Z"
      />
      <path fill="#cc551c" d="M70 16 L92 11 L86 33 L79 24 Z" />
      <text
        x="102"
        y="53"
        fontFamily="Barlow, Arial, sans-serif"
        fontWeight="700"
        fontSize="40"
        letterSpacing="-0.6"
        className={fillClass}
      >
        Gsglobal
      </text>
      <text
        x="180"
        y="74"
        textAnchor="middle"
        fontFamily="Barlow, Arial, sans-serif"
        fontWeight="600"
        fontSize="14"
        letterSpacing="8.5"
        fill="#c9541d"
      >
        LOGISTICS
      </text>
    </svg>
  );
};
