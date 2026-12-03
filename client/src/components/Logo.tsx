interface LogoProps {
  // Show only the stacked mark (for tight spaces like the editor header)
  markOnly?: boolean;
  className?: string;
}

// StackForge logo drawn as SVG + text: crisp at any size, transparent background,
// and it uses the theme's brand colors (no image box or border around it).
const Logo = ({ markOnly = false, className = "" }: LogoProps) => {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        viewBox="0 0 32 32"
        className="h-8 w-8 shrink-0"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="sf-logo-grad" x1="4" y1="4" x2="28" y2="28">
            <stop offset="0" style={{ stopColor: "var(--primary)" }} />
            <stop offset="1" style={{ stopColor: "var(--secondary)" }} />
          </linearGradient>
        </defs>
        {/* top layer */}
        <path d="M16 3 28 9.5 16 16 4 9.5 16 3Z" fill="#ffffff" />
        {/* middle + bottom layers */}
        <path
          d="M4 15.5 16 22 28 15.5"
          stroke="url(#sf-logo-grad)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M4 21.5 16 28 28 21.5"
          stroke="url(#sf-logo-grad)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!markOnly && (
        <span className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground leading-none">
          Stack<span className="text-brand">Forge</span>
        </span>
      )}
      {markOnly && <span className="sr-only">StackForge</span>}
    </span>
  );
};

export default Logo;
