interface AppFooterProps {
  withMobileBottomOffset?: boolean;
  className?: string;
}

export function AppFooter({
  withMobileBottomOffset = false,
  className = '',
}: AppFooterProps) {
  return (
    <footer
      className={`w-full border-t border-violet-200/80 bg-white/70 backdrop-blur-xs px-4 sm:px-6 lg:px-8 py-3.5 ${
        withMobileBottomOffset ? 'pb-20 md:pb-3.5' : ''
      } ${className}`}
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-1.5 font-serif italic text-[15px] font-medium tracking-wide text-[#0F172A]/85">
        <span className="text-left">App Dev. By_Majesty&apos;02</span>
        <span className="text-right text-[#1E3A8A]/90">
          copyright©️smk_mafsada@2026
        </span>
      </div>
    </footer>
  );
}
