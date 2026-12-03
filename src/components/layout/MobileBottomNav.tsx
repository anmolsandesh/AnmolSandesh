"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const BOTTOM_NAV_ITEMS = [
  { label: "होम", href: "/", icon: "home" },
  { label: "देश", href: "/category/desh", icon: "globe" },
  { label: "प्रदेश", href: "/category/madhya-pradesh", icon: "map" },
  { label: "वीडियो", href: "/videos", icon: "video" },
  { label: "ई-पेपर", href: "/epaper", icon: "paper" },
] as const;

function BottomIcon({ icon }: { icon: (typeof BOTTOM_NAV_ITEMS)[number]["icon"] }) {
  switch (icon) {
    case "home":
      return (
        <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
        </svg>
      );
    case "globe":
      return (
        <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </svg>
      );
    case "map":
      return (
        <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M12 21s-6-5.6-6-10a6 6 0 1 1 12 0c0 4.4-6 10-6 10Z" />
          <circle cx="12" cy="11" r="2.2" />
        </svg>
      );
    case "video":
      return (
        <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="3" y="5" width="14" height="14" rx="2" />
          <path d="m17 10 4-2.5v9L17 14z" />
        </svg>
      );
    case "paper":
      return (
        <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M4 5h13v14H4z" />
          <path d="M17 8h3v10a1 1 0 0 1-1 1h-2M7 9h7M7 13h7M7 16h4" />
        </svg>
      );
  }
}

export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="मोबाइल त्वरित नेविगेशन"
      className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-surface/95 backdrop-blur-sm shadow-[0_-2px_10px_rgba(0,0,0,0.08)]"
    >
      <ul className="grid grid-cols-5">
        {BOTTOM_NAV_ITEMS.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[54px] py-1.5 text-[11px] font-medium transition-colors ${
                  active
                    ? "text-accent font-bold border-t-2 border-accent bg-accent-muted/40"
                    : "text-muted hover:text-foreground border-t-2 border-transparent"
                }`}
              >
                <BottomIcon icon={item.icon} />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
