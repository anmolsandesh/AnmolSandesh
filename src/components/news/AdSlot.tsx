interface AdSlotProps {
  variant?: "leaderboard" | "banner" | "sidebar";
  label?: string;
  className?: string;
  /** Render a subtle placeholder only when explicitly requested (e.g. admin preview) */
  showPlaceholder?: boolean;
}

export function AdSlot({
  variant = "banner",
  label = "विज्ञापन स्थान",
  className = "",
  showPlaceholder = false,
}: AdSlotProps) {
  if (!showPlaceholder) {
    return null;
  }

  const sizeClasses = {
    leaderboard: "min-h-[68px] sm:min-h-[90px] w-full",
    banner: "min-h-[90px] sm:min-h-[110px] w-full",
    sidebar: "min-h-[250px] w-full",
  }[variant];

  return (
    <aside
      aria-label="विज्ञापन क्षेत्र"
      className={`no-print rounded-lg border border-dashed border-border bg-surface/80 flex flex-col items-center justify-center px-4 py-3 text-center ${sizeClasses} ${className}`}
    >
      <span className="text-[10px] uppercase tracking-[0.18em] text-muted font-medium">
        Advertisement • विज्ञापन
      </span>
      <p className="mt-1 text-xs sm:text-sm font-medium text-muted">
        {label} ({variant === "sidebar" ? "300×250" : "Responsive 728×90"})
      </p>
    </aside>
  );
}
