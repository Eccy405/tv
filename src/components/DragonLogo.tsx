import React from 'react';

interface DragonLogoProps {
  className?: string;
  size?: number;
}

/**
 * Logo SVG inline minimalista de Black Dragon TV.
 * Dragón negro estilizado con detalles y ojos brillantes en púrpura neón.
 * Cero peticiones a recursos externos.
 */
export const DragonLogo: React.FC<DragonLogoProps> = ({ className = '', size = 36 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="bd-bg-grad" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#181826" />
          <stop offset="100%" stopColor="#09090b" />
        </linearGradient>
        <linearGradient id="bd-purple-grad" x1="12" y1="12" x2="54" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#c084fc" />
          <stop offset="50%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#9333ea" />
        </linearGradient>
        <filter id="bd-eye-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="1.6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Marco hexagonal/escudo oscuro */}
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="14"
        fill="url(#bd-bg-grad)"
        stroke="url(#bd-purple-grad)"
        strokeWidth="1.75"
      />

      {/* Cresta y cuernos del dragón */}
      <path
        d="M22 14L15 21L21 23L16 30L24 29L27 21L22 14Z"
        fill="#0d0d12"
        stroke="#a855f7"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M36 12L31 19L39 18L46 13L41 22L32 23L36 12Z"
        fill="#0d0d12"
        stroke="#9333ea"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />

      {/* Silueta principal de la cabeza del dragón */}
      <path
        d="M19 49C18 41 21 33 25 27C28 22 35 19 42 21L51 26L46 31L52 35L42 39L35 37L38 43L29 45L26 51L19 49Z"
        fill="#09090b"
        stroke="url(#bd-purple-grad)"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />

      {/* Detalle mandibular / escama neón */}
      <path
        d="M27 39L34 36L41 37"
        stroke="#9333ea"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Ojo brillante púrpura neón */}
      <path
        d="M35 27.5L41.5 26L39 30.2L35 27.5Z"
        fill="#c084fc"
        filter="url(#bd-eye-glow)"
      />
      <circle cx="38.2" cy="27.8" r="1" fill="#ffffff" />

      {/* Chispa de señal TV en la esquina */}
      <path
        d="M46 47C48.5 47 50.5 45 50.5 42.5"
        stroke="#a855f7"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.9"
      />
      <circle cx="45.5" cy="47" r="1.4" fill="#a855f7" />
    </svg>
  );
};
