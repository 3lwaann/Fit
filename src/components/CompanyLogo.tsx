"use client";

import { useLogo } from "@/lib/logoCache";

// Company logo, found once (company site, LinkedIn) and saved, so it isn't
// looked up again. Shows the first letter until a logo is found, or if none exists.

export function CompanyLogo({ name, link, location, size = 32 }: { name: string; link?: string; location?: string; size?: number }) {
  const logo = useLogo(name || "", link, location);
  const letter = (name.trim()[0] ?? "?").toUpperCase();
  const box = { width: size, height: size };

  return (
    <span
      className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-xs font-semibold text-slate-500 ring-1 ring-slate-200/70"
      style={box}
    >
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="" className="absolute inset-0 h-full w-full bg-white object-contain p-1" />
      ) : (
        letter
      )}
    </span>
  );
}
