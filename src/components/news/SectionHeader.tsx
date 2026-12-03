import Link from "next/link";

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  href?: string;
  ctaLabel?: string;
  headingId?: string;
}

export function SectionHeader({
  title,
  subtitle,
  href,
  ctaLabel = "सभी देखें",
  headingId,
}: SectionHeaderProps) {
  return (
    <div className="flex items-end justify-between gap-4 border-b-2 border-border pb-2.5 mb-4">
      <div className="min-w-0">
        <h2
          id={headingId}
          className="font-serif text-lg sm:text-2xl font-bold text-foreground flex items-center gap-2.5"
        >
          <span className="inline-block w-1.5 h-6 rounded-full bg-accent shrink-0" aria-hidden="true" />
          <span className="truncate">{title}</span>
        </h2>
        {subtitle && <p className="mt-0.5 text-xs sm:text-sm text-muted">{subtitle}</p>}
      </div>

      {href && (
        <Link
          href={href}
          className="shrink-0 text-xs sm:text-sm font-semibold text-accent hover:underline inline-flex items-center gap-1"
        >
          <span>{ctaLabel}</span>
          <span aria-hidden="true">→</span>
        </Link>
      )}
    </div>
  );
}
