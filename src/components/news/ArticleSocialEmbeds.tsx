import type { SocialEmbedItem, SocialEmbedPlatform } from "@/types/news";

const PLATFORM_META: Record<
  SocialEmbedPlatform,
  { label: string; badgeClass: string; ctaLabel: string }
> = {
  youtube: {
    label: "YouTube वीडियो फ़ीड",
    badgeClass: "bg-red-100 text-red-800 border-red-200",
    ctaLabel: "YouTube पर देखें ↗",
  },
  x: {
    label: "X (Twitter) पोस्ट",
    badgeClass: "bg-slate-900 text-white border-slate-800",
    ctaLabel: "X पर पोस्ट देखें ↗",
  },
  instagram: {
    label: "Instagram रील / पोस्ट",
    badgeClass: "bg-pink-100 text-pink-800 border-pink-200",
    ctaLabel: "Instagram पर देखें ↗",
  },
  facebook: {
    label: "Facebook पोस्ट / वीडियो",
    badgeClass: "bg-blue-100 text-blue-900 border-blue-200",
    ctaLabel: "Facebook पर देखें ↗",
  },
  whatsapp: {
    label: "WhatsApp चैनल अपडेट",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    ctaLabel: "WhatsApp पर जुड़ें ↗",
  },
  telegram: {
    label: "Telegram चैनल फ़ीड",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
    ctaLabel: "Telegram पर देखें ↗",
  },
  other: {
    label: "सोशल मीडिया फ़ीड",
    badgeClass: "bg-[#eef4ff] text-[#0c306a] border-[#cddefc]",
    ctaLabel: "फ़ीड खोलें ↗",
  },
};

function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    let candidate = "";
    if (host.includes("youtu.be")) {
      candidate = parsed.pathname.replace(/^\//, "").split("/")[0] ?? "";
    } else if (host.includes("youtube.com")) {
      if (parsed.pathname === "/watch") {
        candidate = parsed.searchParams.get("v") ?? "";
      } else if (parsed.pathname.startsWith("/shorts/")) {
        candidate = parsed.pathname.slice("/shorts/".length).split("/")[0] ?? "";
      } else if (parsed.pathname.startsWith("/embed/")) {
        candidate = parsed.pathname.slice("/embed/".length).split("/")[0] ?? "";
      }
    }
    return /^[a-zA-Z0-9_-]{6,15}$/.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function ArticleSocialEmbeds({ embeds }: { embeds: SocialEmbedItem[] }) {
  if (!embeds || embeds.length === 0) return null;

  return (
    <section
      aria-label="संबंधित सोशल मीडिया फ़ीड"
      className="mt-6 space-y-4 border-t border-border pt-5"
    >
      <h2 className="font-serif text-base font-bold text-foreground">
        संबंधित सोशल मीडिया फ़ीड व वीडियो
      </h2>
      <div className="space-y-4">
        {embeds.map((item, idx) => {
          const meta = PLATFORM_META[item.platform] ?? PLATFORM_META.other;
          const ytId =
            item.platform === "youtube" ? extractYouTubeVideoId(item.url) : null;

          if (ytId) {
            return (
              <figure
                key={`${item.url}-${idx}`}
                className="rounded-xl border border-border bg-surface overflow-hidden"
              >
                <div className="aspect-video w-full bg-black">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${ytId}`}
                    title={item.caption || `YouTube वीडियो ${idx + 1}`}
                    loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                </div>
                {item.caption && (
                  <figcaption className="px-4 py-2 text-xs text-muted border-t border-border">
                    {item.caption}
                  </figcaption>
                )}
              </figure>
            );
          }

          return (
            <div
              key={`${item.url}-${idx}`}
              className="rounded-xl border border-border bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <span
                  className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                >
                  {meta.label}
                </span>
                {item.caption && (
                  <p className="text-sm font-semibold text-foreground">{item.caption}</p>
                )}
                <p className="text-xs text-muted break-all">{item.url}</p>
              </div>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 rounded-lg bg-[#0c306a] px-3.5 py-2 text-xs font-bold text-white hover:opacity-95"
              >
                {meta.ctaLabel}
              </a>
            </div>
          );
        })}
      </div>
    </section>
  );
}
