"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SettingsButton } from "@/components/settings-button";

const LINKS = [
  { href: "/", label: "Cases", icon: "cases" },
  { href: "/cause-list", label: "Cause List", icon: "list" },
  { href: "/cgat-import", label: "Import", icon: "import" },
] as const;

function Icon({ name }: { name: (typeof LINKS)[number]["icon"] }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {name === "cases" && (
        <>
          <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
        </>
      )}
      {name === "list" && <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />}
      {name === "import" && <path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 17v1.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V17" />}
    </svg>
  );
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

// Top bar on every page (brand, page links on desktop, theme picker) plus a
// bottom tab bar on phones. The tabs are plain links with large tap areas,
// so a single tap always navigates.
export function AppNav() {
  const pathname = usePathname();

  return (
    <>
      {/* Deep emerald brand bar, the same on every page and theme. */}
      <header className="sticky top-0 z-40 border-b border-black/20 bg-[#0D3928] text-white shadow-md">
        <div className="mx-auto flex h-[68px] w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* Emblem on the left, firm name beside it. On narrow phones the
              name wraps to "SMA Law / Associates" rather than being cut. */}
          <Link href="/" className="flex min-w-0 items-center gap-3 rounded-lg" aria-label="SMA Law Associates, CAT Case Tracker home">
            <Image
              src="/icons/logo-mark-gold-v4.png"
              alt=""
              width={54}
              height={54}
              className="h-[54px] w-[54px] shrink-0"
              priority
            />
            <span className="flex flex-col font-[family-name:var(--font-brand)] text-[19px] leading-[1.02] font-semibold tracking-[0.02em] text-[#E8D5A6] min-[420px]:flex-row min-[420px]:gap-[0.3em] min-[420px]:text-[22px] min-[420px]:leading-none sm:text-[25px]">
              <span className="whitespace-nowrap">SMA Law</span>
              <span className="whitespace-nowrap">Associates</span>
            </span>
          </Link>

          <nav aria-label="Pages" className="hidden items-center gap-1 rounded-full border border-white/15 bg-white/10 p-1 md:flex">
            {LINKS.map((l) => {
              const active = isActive(pathname, l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={[
                    "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-[#E8D5A6] text-[#0D3928] shadow-sm"
                      : "text-white/80 hover:bg-white/10 hover:text-white",
                  ].join(" ")}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>

          <SettingsButton />
        </div>
      </header>

      <nav
        aria-label="Pages"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3">
          {LINKS.map((l) => {
            const active = isActive(pathname, l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={[
                  "flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors",
                  active ? "text-accent-strong" : "text-muted",
                ].join(" ")}
              >
                <span
                  className={[
                    "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                    active ? "bg-accent-bg" : "",
                  ].join(" ")}
                >
                  <Icon name={l.icon} />
                </span>
                {l.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
