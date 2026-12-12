import { useState } from 'react';
import { GraduationCap } from 'lucide-react';

interface SchoolLogoProps {
  src?: string | null;
  schoolName: string;
  sizeClass?: string;
}

export function SchoolLogo({
  src,
  schoolName,
  sizeClass = 'w-10 h-10',
}: SchoolLogoProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${sizeClass} rounded-xl bg-[#0F172A] border border-[#D97706]/50 flex items-center justify-center text-[#F59E0B] shrink-0`}
        aria-label={`Logo ${schoolName}`}
      >
        <GraduationCap className="w-5 h-5" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`Logo ${schoolName}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} rounded-xl object-cover border border-[#D97706]/40 bg-[#0F172A] shrink-0`}
    />
  );
}
