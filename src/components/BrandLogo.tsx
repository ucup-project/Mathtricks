import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export const BRAND_LOGO_SRC = '/assets/aistudio/IMG_3043_1d2314b5.png';

interface BrandLogoProps {
  to?: string;
  compactMobile?: boolean;
}

export function BrandLogo({ to, compactMobile = false }: BrandLogoProps) {
  const { user } = useApp();
  const [imgFailed, setImgFailed] = useState(false);

  // Logged-in users navigate straight to the learning workspace when clicking the logo
  const resolvedTo = user ? (to && to !== '/' ? to : '/learn') : (to ?? '/');

  return (
    <Link
      to={resolvedTo}
      className="inline-flex items-center gap-2 sm:gap-2.5 text-zinc-100 hover:text-white transition-colors whitespace-nowrap shrink-0 group"
    >
      {imgFailed ? (
        <span
          aria-hidden="true"
          className={`flex ${
            compactMobile ? 'h-7 w-7 sm:h-8 sm:w-8' : 'h-8 w-8'
          } items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-mono text-[15px] font-semibold shrink-0`}
        >
          π
        </span>
      ) : (
        <img
          src={BRAND_LOGO_SRC}
          alt="MathTricks Logo"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`block ${
            compactMobile ? 'h-7 w-7 sm:h-8 sm:w-8' : 'h-8 w-8'
          } rounded-lg object-cover border border-zinc-700/80 shadow-xs shrink-0`}
        />
      )}
      <span
        className={`${
          compactMobile ? 'text-[14px] sm:text-[17px]' : 'text-[17px]'
        } font-bold tracking-tight`}
      >
        Math<span className="text-emerald-400">Tricks</span>
      </span>
    </Link>
  );
}
