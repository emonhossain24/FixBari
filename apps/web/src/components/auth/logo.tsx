interface LogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  iconOnly?: boolean;
}

const imageSize = {
  sm: "h-8 w-10",
  md: "h-10 w-12",
  lg: "h-11 w-14",
} as const;

const textSize = {
  sm: "text-lg",
  md: "text-2xl",
  lg: "text-3xl",
} as const;

export function Logo({
  className = "",
  size = "md",
  iconOnly = false,
}: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <img
        src="/logo-mark.webp"
        alt=""
        aria-hidden="true"
        width={56}
        height={44}
        className={`${imageSize[size]} shrink-0 rounded-md object-contain`}
      />
      {!iconOnly && (
        <span
          className={`whitespace-nowrap font-black uppercase tracking-[0.1em] ${textSize[size]} text-[#20373c]`}
        >
          FIX <span className="text-[#3f7d82]">BARI</span>
        </span>
      )}
    </span>
  );
}
