import Image from "next/image";
import Link from "next/link";
import type { NewsArticle } from "@/types/news";

export type NewsCardVariant = "lead" | "grid" | "horizontal" | "compact";

interface NewsCardProps {
  article: NewsArticle;
  variant?: NewsCardVariant;
  priorityImage?: boolean;
  showSubheadline?: boolean;
}

export function NewsCard({
  article,
  variant = "grid",
  priorityImage = false,
  showSubheadline = false,
}: NewsCardProps) {
  const href = `/news/${article.slug}`;

  if (variant === "lead") {
    return (
      <article className="group rounded-xl border border-border bg-surface overflow-hidden shadow-xs">
        <Link href={href} className="block">
          <div className="aspect-video w-full overflow-hidden bg-background relative">
            <Image
              src={article.imageUrl}
              alt={article.imageAlt}
              width={800}
              height={450}
              priority={priorityImage}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
            <div className="absolute top-3 left-3 flex items-center gap-2">
              <span className="rounded bg-accent px-2.5 py-1 text-xs font-bold text-white shadow-xs">
                {article.categoryName}
              </span>
              {article.isSample && (
                <span className="rounded bg-black/70 px-2 py-1 text-[10px] font-medium text-[#fde68a]">
                  नमूना खबर
                </span>
              )}
            </div>
          </div>

          <div className="p-4 sm:p-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted mb-2">
              <span>{article.publishedTimeLabel}</span>
              <span aria-hidden="true">•</span>
              <span>{article.author}</span>
              <span aria-hidden="true">•</span>
              <span>{article.readTimeMinutes} मिनट पठन</span>
            </div>
            <h2 className="font-serif text-xl sm:text-2xl lg:text-3xl font-bold text-foreground leading-snug group-hover:text-accent transition-colors">
              {article.title}
            </h2>
            {article.subheadline && (
              <p className="mt-2.5 text-sm sm:text-base text-muted leading-relaxed">
                {article.subheadline}
              </p>
            )}
          </div>
        </Link>
      </article>
    );
  }

  if (variant === "horizontal") {
    return (
      <article className="group rounded-xl border border-border bg-surface p-3 sm:p-4 hover:border-accent/40 transition-colors">
        <Link href={href} className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-start">
          <div className="w-full sm:w-44 shrink-0 aspect-video rounded-lg overflow-hidden bg-background relative">
            <Image
              src={article.imageUrl}
              alt={article.imageAlt}
              width={800}
              height={450}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs mb-1.5">
              <span className="font-bold text-accent">{article.categoryName}</span>
              {article.district && (
                <span className="rounded bg-accent-muted px-1.5 py-0.5 text-[11px] font-medium text-accent">
                  {article.district}
                </span>
              )}
              <span className="text-muted">• {article.publishedTimeLabel}</span>
              {article.isSample && (
                <span className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted">
                  नमूना
                </span>
              )}
            </div>

            <h3 className="font-serif text-base sm:text-lg font-bold text-foreground leading-snug group-hover:text-accent transition-colors line-clamp-2">
              {article.title}
            </h3>

            <p className="mt-1.5 text-xs sm:text-sm text-muted leading-relaxed line-clamp-2">
              {article.summary}
            </p>
          </div>
        </Link>
      </article>
    );
  }

  if (variant === "compact") {
    return (
      <article className="group py-3 first:pt-0 last:pb-0">
        <Link href={href} className="flex items-start gap-3">
          <div className="w-24 shrink-0 aspect-video rounded-md overflow-hidden bg-background">
            <Image
              src={article.imageUrl}
              alt={article.imageAlt}
              width={800}
              height={450}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] text-muted mb-1">
              <span className="font-semibold text-accent">{article.categoryName}</span>
              <span>• {article.publishedTimeLabel}</span>
            </div>
            <h3 className="text-sm font-bold text-foreground leading-snug group-hover:text-accent transition-colors line-clamp-2">
              {article.title}
            </h3>
          </div>
        </Link>
      </article>
    );
  }

  // Default: "grid"
  return (
    <article className="group rounded-xl border border-border bg-surface overflow-hidden flex flex-col hover:border-accent/40 transition-colors">
      <Link href={href} className="flex flex-col flex-1">
        <div className="aspect-video w-full overflow-hidden bg-background relative">
          <Image
            src={article.imageUrl}
            alt={article.imageAlt}
            width={800}
            height={450}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <span className="absolute top-2.5 left-2.5 rounded bg-black/75 px-2 py-0.5 text-[11px] font-semibold text-white">
            {article.district ? `${article.categoryName} • ${article.district}` : article.categoryName}
          </span>
          {article.isSample && (
            <span className="absolute top-2.5 right-2.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] text-[#fde68a]">
              नमूना
            </span>
          )}
        </div>

        <div className="p-3.5 sm:p-4 flex-1 flex flex-col">
          <h3 className="font-serif text-base font-bold text-foreground leading-snug group-hover:text-accent transition-colors line-clamp-3">
            {article.title}
          </h3>
          {showSubheadline && article.subheadline && (
            <p className="mt-1.5 text-xs text-muted line-clamp-2">{article.subheadline}</p>
          )}
          <div className="mt-auto pt-3 flex items-center justify-between text-[11px] text-muted">
            <span>{article.publishedTimeLabel}</span>
            <span>{article.readTimeMinutes} मिनट</span>
          </div>
        </div>
      </Link>
    </article>
  );
}
