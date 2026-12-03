"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { PRIMARY_CATEGORIES } from "@/data/categories";
import { TopUtilityDate } from "@/components/layout/TopUtilityDate";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const searchInputId = useId();
  const drawerId = useId();

  const [mobileMenuForPath, setMobileMenuForPath] = useState<string | null>(null);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [dropdownState, setDropdownState] = useState<{
    path: string;
    slug: string | null;
  }>({ path: pathname, slug: null });
  const [expandedMobileSlug, setExpandedMobileSlug] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const mobileMenuOpen = mobileMenuForPath === pathname;
  const openDropdownSlug = dropdownState.path === pathname ? dropdownState.slug : null;

  const setMobileMenuOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    setMobileMenuForPath((prevPath) => {
      const prevOpen = prevPath === pathname;
      const target = typeof next === "function" ? next(prevOpen) : next;
      return target ? pathname : null;
    });
  };

  const setOpenDropdownSlug = (next: string | null | ((prev: string | null) => string | null)) => {
    setDropdownState((prev) => {
      const currentSlug = prev.path === pathname ? prev.slug : null;
      const targetSlug = typeof next === "function" ? next(currentSlug) : next;
      return { path: pathname, slug: targetSlug };
    });
  };

  const navRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerCloseButtonRef = useRef<HTMLButtonElement>(null);
  const wasDrawerOpenRef = useRef(false);

  // Manage focus when opening/closing the mobile navigation drawer
  useEffect(() => {
    if (mobileMenuOpen) {
      wasDrawerOpenRef.current = true;
      drawerCloseButtonRef.current?.focus();
    } else if (wasDrawerOpenRef.current) {
      wasDrawerOpenRef.current = false;
      menuButtonRef.current?.focus();
    }
  }, [mobileMenuOpen]);

  // Close desktop dropdown on outside click or Escape
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDropdownState({ path: pathname, slug: null });
        setMobileMenuForPath(null);
        setMobileSearchOpen(false);
      }
    }
    function handlePointerDown(e: PointerEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setDropdownState({ path: pathname, slug: null });
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [pathname]);

  function handleSearchSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
    setMobileSearchOpen(false);
    setMobileMenuOpen(false);
  }

  function isActiveRoute(href: string) {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <header className="no-print bg-surface border-b border-border">
      {/* A. Top Utility Bar */}
      <div className="bg-[#081c3d] text-[#f1f5f9] text-xs">
        <div className="mx-auto max-w-7xl px-3 sm:px-4 h-9 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-block size-2 rounded-full bg-[#e30900] shrink-0" aria-hidden="true" />
            <TopUtilityDate />
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <Link href="/epaper" className="hover:text-[#cddefc] transition-colors font-medium">
              ई-पेपर
            </Link>
            <Link href="/videos" className="hidden sm:inline hover:text-[#cddefc] transition-colors">
              वीडियो
            </Link>
            <Link href="/photos" className="hidden sm:inline hover:text-[#cddefc] transition-colors">
              फोटो गैलरी
            </Link>
            <Link href="/info/about" className="hidden md:inline hover:text-[#cddefc] transition-colors">
              हमारे बारे में
            </Link>
            <Link href="/info/contact" className="hidden md:inline hover:text-[#cddefc] transition-colors">
              संपर्क
            </Link>
            <button
              type="button"
              onClick={() => setMobileSearchOpen((prev) => !prev)}
              aria-expanded={mobileSearchOpen}
              aria-controls="header-search-panel"
              aria-label="खबरें खोजें"
              className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <span className="hidden sm:inline">खोजें</span>
            </button>
          </div>
        </div>
      </div>

      {/* B. Main Masthead */}
      <div className="mx-auto max-w-7xl px-3 sm:px-4 py-3 sm:py-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:gap-6">
          {/* Brand Logo + Mobile Hamburger */}
          <div className="flex items-center justify-between gap-3">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls={drawerId}
              aria-label={mobileMenuOpen ? "मेनू बंद करें" : "मेनू खोलें"}
              className="lg:hidden inline-flex items-center justify-center size-10 rounded-lg border border-border bg-background text-foreground hover:bg-accent-muted transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? (
                <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              ) : (
                <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>

            <Link href="/" className="flex items-center gap-3 group min-w-0">
              <div className="rounded-lg bg-white px-2 py-1 shadow-2xs shrink-0 border border-border/60">
                <Image
                  src="/images/brand/anmol-sandesh-logo.png"
                  alt="अनमोल संदेश डिजिटल (Anmol Sandesh Digital)"
                  width={180}
                  height={146}
                  priority
                  className="h-11 sm:h-14 w-auto object-contain"
                />
              </div>
              <div className="hidden sm:block min-w-0">
                <p className="text-xs font-semibold tracking-wide text-accent truncate">
                  सत्य, संवेदना और संवाद
                </p>
                <p className="mt-0.5 text-[11px] text-muted truncate">
                  मध्य प्रदेश व देश का स्वतंत्र हिंदी डिजिटल समाचार पत्र
                </p>
              </div>
            </Link>

            <Link
              href="/epaper"
              className="lg:hidden inline-flex items-center gap-1 rounded-md bg-[#e30900] px-2.5 py-2 text-xs font-semibold text-white hover:opacity-95 shrink-0"
            >
              ई-पेपर
            </Link>
          </div>

          {/* Desktop Search + E-Paper CTA */}
          <div className="hidden lg:flex items-center gap-3 flex-1 max-w-xl justify-end">
            <search className="w-72 shrink-0">
              <form onSubmit={handleSearchSubmit} className="relative flex items-center">
                <label htmlFor={searchInputId} className="sr-only">
                  समाचार खोजें
                </label>
                <input
                  id={searchInputId}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="समाचार, जिला या विषय खोजें..."
                  className="w-full rounded-lg border border-border bg-background pl-3 pr-9 py-2 text-sm text-foreground placeholder:text-muted focus:outline-2 focus:outline-accent"
                />
                <button
                  type="submit"
                  aria-label="खोजें"
                  className="absolute right-2 p-1 text-muted hover:text-accent cursor-pointer"
                >
                  <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                  </svg>
                </button>
              </form>
            </search>
            <Link
              href="/epaper"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#e30900] px-4 py-2 text-xs font-bold text-white hover:bg-[#c80800] transition-colors shadow-xs shrink-0"
            >
              आज का ई-पेपर
            </Link>
          </div>
        </div>

        {/* Collapsible Search Panel (Mobile / Utility trigger) */}
        {mobileSearchOpen && (
          <div id="header-search-panel" className="mt-3 pt-3 border-t border-border">
            <search>
              <form onSubmit={handleSearchSubmit} className="flex gap-2">
                <label htmlFor={`${searchInputId}-panel`} className="sr-only">
                  समाचार खोजें
                </label>
                <input
                  id={`${searchInputId}-panel`}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="खबरें, मध्य प्रदेश जिला या विषय खोजें..."
                  autoFocus
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-2 focus:outline-accent"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:opacity-95 cursor-pointer"
                >
                  खोजें
                </button>
              </form>
            </search>
            <Link
              href="/epaper"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#e30900] px-4 py-2 text-xs font-bold text-white hover:bg-[#c80800] transition-colors shadow-xs shrink-0"
            >
              आज का ई-पेपर
            </Link>
          </div>
        )}
      </div>

      {/* C. Primary Navigation (Desktop + Mobile Hamburger Drawer) */}
      <nav
        ref={navRef}
        aria-label="मुख्य नेविगेशन"
        className="bg-[#0c306a] text-white border-t border-[#16428a] sticky top-0 z-40 shadow-xs"
      >
        {/* Desktop Horizontal Nav */}
        <div className="hidden lg:block mx-auto max-w-7xl px-4">
          <ul className="flex items-center flex-wrap gap-x-0.5 py-0.5 text-[13px] font-medium">
            {PRIMARY_CATEGORIES.map((category) => {
              const active = isActiveRoute(category.href);
              const hasSub = Boolean(category.subcategories?.length);
              const isOpen = openDropdownSlug === category.slug;
              const submenuId = `desktop-sub-${category.slug}`;

              return (
                <li
                  key={category.slug}
                  className="relative"
                  onMouseEnter={() => {
                    if (hasSub) setOpenDropdownSlug(category.slug);
                  }}
                  onMouseLeave={() => {
                    if (hasSub) setOpenDropdownSlug(null);
                  }}
                >
                  <div className="flex items-center">
                    <Link
                      href={category.href}
                      aria-current={active ? "page" : undefined}
                      className={`px-2.5 py-2.5 inline-flex items-center gap-1 whitespace-nowrap transition-colors border-b-2 ${
                        active
                          ? "border-[#e30900] bg-white/15 text-[#cddefc] font-semibold"
                          : "border-transparent hover:bg-white/10 text-white"
                      }`}
                    >
                      <span>{category.name}</span>
                    </Link>

                    {hasSub && (
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={submenuId}
                        aria-label={`${category.name} उप-श्रेणियाँ`}
                        onClick={() =>
                          setOpenDropdownSlug((prev) =>
                            prev === category.slug ? null : category.slug,
                          )
                        }
                        className="py-2.5 pr-1.5 pl-0.5 hover:bg-white/10 text-white/90 cursor-pointer"
                      >
                        <svg
                          className={`size-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`}
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <path
                            fillRule="evenodd"
                            d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </button>
                    )}
                  </div>

                  {hasSub && isOpen && (
                    <ul
                      id={submenuId}
                      className="absolute left-0 top-full min-w-52 rounded-b-lg border border-border bg-surface text-foreground shadow-lg py-1.5 z-50"
                    >
                      {category.subcategories!.map((sub) => (
                        <li key={sub.slug}>
                          <Link
                            href={sub.href}
                            className="block px-4 py-2 text-sm hover:bg-accent-muted hover:text-accent transition-colors"
                          >
                            {sub.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        {/* Mobile Quick Horizontal Strip */}
        <div className="lg:hidden overflow-x-auto no-scrollbar">
          <ul className="flex items-center gap-1 px-3 py-2 text-xs font-medium whitespace-nowrap">
            {PRIMARY_CATEGORIES.map((category) => {
              const active = isActiveRoute(category.href);
              return (
                <li key={category.slug}>
                  <Link
                    href={category.href}
                    aria-current={active ? "page" : undefined}
                    className={`inline-block rounded-full px-3 py-1 transition-colors ${
                      active
                        ? "bg-[#fde047] text-[#1a1816] font-bold"
                        : "bg-white/10 text-white hover:bg-white/20"
                    }`}
                  >
                    {category.name}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Mobile Hamburger Drawer */}
        {mobileMenuOpen && (
          <div
            id={drawerId}
            className="lg:hidden fixed inset-x-0 top-0 bottom-0 z-50 bg-black/50 flex"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileMenuOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="मोबाइल श्रेणी मेनू"
              className="w-[min(85dvw,22rem)] h-dvh bg-surface text-foreground overflow-y-auto shadow-2xl flex flex-col"
            >
              <div className="flex items-center justify-between px-4 py-3.5 bg-[#0c306a] text-white">
                <span className="font-serif font-bold text-lg">अनमोल संदेश डिजिटल</span>
                <button
                  ref={drawerCloseButtonRef}
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="मेनू बंद करें"
                  className="p-1.5 rounded hover:bg-white/15 cursor-pointer"
                >
                  <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="p-3 border-b border-border">
                <search>
                  <form onSubmit={handleSearchSubmit} className="flex gap-2">
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="खबरें खोजें..."
                      aria-label="खबरें खोजें"
                      className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      खोजें
                    </button>
                  </form>
                </search>
              </div>

              <ul className="flex-1 divide-y divide-border/70 px-2 py-2">
                {PRIMARY_CATEGORIES.map((category) => {
                  const hasSub = Boolean(category.subcategories?.length);
                  const expanded = expandedMobileSlug === category.slug;
                  const active = isActiveRoute(category.href);
                  const subId = `mobile-sub-${category.slug}`;

                  return (
                    <li key={category.slug} className="py-0.5">
                      <div className="flex items-center justify-between">
                        <Link
                          href={category.href}
                          aria-current={active ? "page" : undefined}
                          className={`flex-1 px-3 py-2.5 text-sm rounded-md ${
                            active ? "font-bold text-accent bg-accent-muted" : "font-medium text-foreground"
                          }`}
                        >
                          {category.name}
                        </Link>
                        {hasSub && (
                          <button
                            type="button"
                            aria-expanded={expanded}
                            aria-controls={subId}
                            aria-label={`${category.name} उप-श्रेणियाँ`}
                            onClick={() =>
                              setExpandedMobileSlug((prev) =>
                                prev === category.slug ? null : category.slug,
                              )
                            }
                            className="p-2.5 text-muted hover:text-accent cursor-pointer"
                          >
                            <svg
                              className={`size-4 transition-transform ${expanded ? "rotate-180" : ""}`}
                              viewBox="0 0 20 20"
                              fill="currentColor"
                              aria-hidden="true"
                            >
                              <path
                                fillRule="evenodd"
                                d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                                clipRule="evenodd"
                              />
                            </svg>
                          </button>
                        )}
                      </div>

                      {hasSub && (
                        <ul id={subId} hidden={!expanded} className="pl-6 pr-2 pb-2 space-y-1">
                          {category.subcategories!.map((sub) => (
                            <li key={sub.slug}>
                              <Link
                                href={sub.href}
                                className="block rounded px-2.5 py-1.5 text-xs text-muted hover:text-accent hover:bg-accent-muted"
                              >
                                • {sub.name}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}
      </nav>
    </header>
  );
}
