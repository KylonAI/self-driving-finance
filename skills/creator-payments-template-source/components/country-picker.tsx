"use client";

import { ChevronDownIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";

type Country = { code: string; name: string };

// Type-to-filter country field: "ja" lists Jamaica, Japan first, then names containing "ja".
export function CountryPicker({ id, value, countries, onChange, invalid, className, placeholder = "Type to search a country", noMatch = (q: string) => `No country matches “${q}”` }: {
  id: string;
  value: string;
  countries: Country[];
  onChange: (code: string) => void;
  invalid?: boolean;
  className?: string;
  placeholder?: string;
  noMatch?: (q: string) => string;
}) {
  const selected = countries.find((c) => c.code === value);
  const [query, setQuery] = useState(selected?.name ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!open) setQuery(selected?.name ?? "");
  }, [selected?.name, open]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || (selected && q === selected.name.toLowerCase())) return countries;
    const starts = countries.filter((c) => c.name.toLowerCase().startsWith(q) || c.code.toLowerCase() === q);
    const words = countries.filter((c) => !starts.includes(c) && c.name.toLowerCase().split(/[\s(-]+/).some((w) => w.startsWith(q)));
    const contains = countries.filter((c) => !starts.includes(c) && !words.includes(c) && c.name.toLowerCase().includes(q));
    return [...starts, ...words, ...contains];
  }, [query, countries, selected]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function pick(c: Country) {
    onChange(c.code);
    setQuery(c.name);
    setOpen(false);
  }

  return (
    <div className="relative">
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-invalid={invalid ? true : undefined}
        autoComplete="off"
        className={cn("flex w-full border border-input px-3 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive placeholder:text-muted-foreground", className, "pr-9")}
        placeholder={placeholder}
        value={query}
        onFocus={(e) => { setOpen(true); setActive(0); e.currentTarget.select(); }}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }}
        onBlur={() => {
          window.setTimeout(() => {
            setOpen(false);
            const q = query.trim().toLowerCase();
            const exact = countries.find((c) => c.name.toLowerCase() === q);
            if (exact && exact.code !== value) onChange(exact.code);
            else if (!exact && matches.length === 1 && q) onChange(matches[0].code);
            else if (!exact) setQuery(selected?.name ?? "");
          }, 120);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, matches.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
          else if (e.key === "Enter") { if (open && matches[active]) { e.preventDefault(); pick(matches[active]); } }
          else if (e.key === "Escape") { setOpen(false); setQuery(selected?.name ?? ""); }
        }}
      />
      <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
      {open ? (
        <ul id={`${id}-list`} ref={listRef} role="listbox" className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-[12px] border border-[#e6dfd1] bg-[#fbfaf7] p-1 shadow-lg">
          {matches.length ? matches.map((c, i) => (
            <li
              key={c.code}
              data-index={i}
              role="option"
              aria-selected={c.code === value}
              onMouseDown={(e) => { e.preventDefault(); pick(c); }}
              onMouseEnter={() => setActive(i)}
              className={cn("cursor-pointer rounded-[8px] px-3 py-2 text-[15px]", i === active ? "bg-[#eae8e2]" : "", c.code === value ? "font-medium" : "")}
            >
              {c.name}
            </li>
          )) : <li className="px-3 py-2 text-[14px] text-muted-foreground">{noMatch(query)}</li>}
        </ul>
      ) : null}
    </div>
  );
}
