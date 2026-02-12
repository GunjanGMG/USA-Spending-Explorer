"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type SamSuggestion = {
  legalBusinessName?: string;
  ueiSAM?: string;
  ueiSam?: string;
  uei?: string;
};

function getSuggestionUei(item: SamSuggestion): string {
  return (item.ueiSAM || item.ueiSam || item.uei || "").trim();
}

type RecentRecipient = {
  name: string;
  uei?: string;
};

const RECENT_RECIPIENTS_KEY = "usaspending_recipient_recent_v1";

export default function RecipientSearchClient({
  initialValue
}: {
  initialValue: string;
}) {
  const router = useRouter();
  const [isSearching, startSearchTransition] = useTransition();
  const [query, setQuery] = useState(initialValue);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<SamSuggestion[]>([]);
  const [recentRecipients, setRecentRecipients] = useState<RecentRecipient[]>([]);

  const cleanedQuery = query.trim();

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(RECENT_RECIPIENTS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as RecentRecipient[];
      if (Array.isArray(parsed)) setRecentRecipients(parsed.slice(0, 8));
    } catch {
      // Ignore malformed storage values.
    }
  }, []);

  useEffect(() => {
    const term = cleanedQuery;
    if (term.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/sam?text=${encodeURIComponent(term)}`, {
          method: "GET",
          cache: "no-store"
        });
        if (!response.ok) {
          setSuggestions([]);
          return;
        }
        const payload = (await response.json()) as SamSuggestion[] | { entityData?: SamSuggestion[]; results?: SamSuggestion[] };
        const rows = Array.isArray(payload) ? payload : payload.entityData ?? payload.results ?? [];
        setSuggestions(rows.slice(0, 8));
      } catch {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [cleanedQuery]);

  const hasSuggestions = useMemo(() => suggestions.length > 0, [suggestions]);

  const submitSearch = (value: string, uei?: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    const nextUei = (uei || "").trim();
    const search = nextUei || trimmed;

    const normalized = (text: string) =>
      text
        .toUpperCase()
        .replace(/\s+/g, " ")
        .trim();
    setRecentRecipients((prev) => {
      const deduped = prev.filter((item) => {
        const sameName = normalized(item.name) === normalized(trimmed);
        const sameUei = (item.uei || "").toUpperCase() === nextUei.toUpperCase();
        return !(sameName && sameUei);
      });
      const next = [{ name: trimmed, uei: nextUei || undefined }, ...deduped].slice(0, 8);
      try {
        sessionStorage.setItem(RECENT_RECIPIENTS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write failures.
      }
      return next;
    });

    const params = new URLSearchParams();
    params.set("search", search);
    params.set("name", trimmed);
    if (nextUei) params.set("uei", nextUei);
    startSearchTransition(() => {
      router.push(`/recipient?${params.toString()}`);
    });
  };

  return (
    <section className="usaspending-card p-4 md:p-5">
      <div className="relative">
        <label className="text-xs uppercase tracking-[0.18em] text-slate-500">Search Recipient</label>
        <div className="mt-2 flex gap-2">
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submitSearch(query);
              }
            }}
            className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            placeholder="Search by recipient name or UEI"
          />
          <button
            type="button"
            onClick={() => submitSearch(query)}
            disabled={isSearching}
            className="rounded bg-[#1a4480] px-4 py-2 text-sm font-semibold text-white hover:bg-[#15386b] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSearching ? "Searching…" : "Search"}
          </button>
        </div>
        {open && (hasSuggestions || loading) && (
          <div className="absolute z-20 mt-1 w-full rounded border border-slate-300 bg-white shadow-sm">
            {loading && <div className="px-3 py-2 text-sm text-slate-500">Loading…</div>}
            {!loading &&
              suggestions.map((item, index) => {
                const name = item.legalBusinessName || "Unknown";
                const uei = getSuggestionUei(item);
                return (
                  <button
                    key={`${name}-${uei}-${index}`}
                    type="button"
                    className="block w-full border-b border-slate-100 px-3 py-2 text-left text-sm hover:bg-slate-50"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setQuery(name);
                      setOpen(false);
                      submitSearch(name, uei);
                    }}
                  >
                    <span className="font-medium text-slate-900">{name}</span>
                    <span className="ml-2 text-slate-500">{uei ? `(${uei})` : ""}</span>
                  </button>
                );
              })}
          </div>
        )}
      </div>
      {recentRecipients.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-[0.16em] text-slate-500">Recent</span>
          {recentRecipients.map((item, index) => (
            <button
              key={`${item.name}-${item.uei || "no-uei"}-${index}`}
              type="button"
              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-[#1a4480] hover:bg-slate-50"
              onClick={() => {
                setQuery(item.name);
                submitSearch(item.name, item.uei);
              }}
            >
              {item.name}
              {item.uei ? ` (${item.uei})` : ""}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
