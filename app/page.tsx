"use client";

import Link from "next/link";
import { useEffect, useState, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  extractSocioEconomicStatusesFromSba,
  fetchAwardDetails,
  fetchPrimeTransactions,
  fetchSbaCertificationsByUei,
  fetchSamEntityByText,
  fetchSubawards,
  getSubawardActionDate,
  getSubawardAmount,
  getSubawardDescription,
  getSubawardId,
  getSubawardRecipient,
  getSubawardUei,
  parseAwardId,
  type AwardDetails,
  type TransactionRecord,
  type SubawardRecord,
  type SbaSearchResult
} from "../lib/usaspending";
import { downloadCsv } from "../lib/csv";

const DEFAULT_LINK =
  "https://www.usaspending.gov/award/CONT_AWD_EDFSA15C0006_9100_-NONE-_-NONE-";
const HOME_STATE_STORAGE_KEY = "usaspending_home_state_v1";

type GoalRow = {
  label: string;
  goal2025: number;
  achievementByYear: Record<string, number>;
  categoryByYear: Record<string, number>;
};
type GoalDefinition = {
  label: string;
  goal2025: number;
  match: (statuses: string[]) => boolean;
};

const UEI_NOT_FOUND_LABEL = "UEI not found in SBA Small Business Search";
const DEFAULT_2025_GOALS = { small: 23, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 };
const SBA_2025_GOALS_BY_DEPT: Record<string, { small: number; sdb: number; wosb: number; sdvosb: number; hubzone: number }> = {
  "1200": { small: 22.0, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "1300": { small: 57.76, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "1400": { small: 45.87, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "1500": { small: 36.0, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "1600": { small: 65.38, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "1900": { small: 50.83, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "2000": { small: 25.0, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "2400": { small: 40.89, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "2800": { small: 55.0, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "3100": { small: 40.0, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "3600": { small: 10.33, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "4700": { small: 23.0, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "4900": { small: 23.51, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "6800": { small: 50.0, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "6900": { small: 43.02, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "7000": { small: 47.0, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "7200": { small: 30.66, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "7300": { small: 44.0, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "7500": { small: 23.0, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "8000": { small: 40.9, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "8600": { small: 28.0, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "8900": { small: 49.0, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "9100": { small: 39.5, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 },
  "9700": { small: 30.0, sdb: 5, wosb: 5, sdvosb: 5, hubzone: 3 }
};

type SortKey =
  | "subawardId"
  | "recipient"
  | "uei"
  | "status"
  | "actionDate"
  | "amount"
  | "description";

type SamSuggestion = {
  legalBusinessName?: string;
  ueiSAM?: string;
  ueiSam?: string;
  uei?: string;
};

function formatMoney(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  }).format(value || 0);
}

function formatDate(value: string): string {
  if (!value || value === "—") return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
}

function normalizeRecipientKey(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export default function HomePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [awardLink, setAwardLink] = useState(DEFAULT_LINK);
  const [recentAwardLinks, setRecentAwardLinks] = useState<string[]>([]);
  const [awardDetails, setAwardDetails] = useState<AwardDetails | null>(null);
  const [subawards, setSubawards] = useState<SubawardRecord[]>([]);
  const [subawardTotal, setSubawardTotal] = useState(0);
  const [sbaResults, setSbaResults] = useState<Record<string, SbaSearchResult | null>>({});
  const [primeTransactions, setPrimeTransactions] = useState<TransactionRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("amount");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [subawardQuery, setSubawardQuery] = useState("");
  const [summaryYearFilter, setSummaryYearFilter] = useState<string | null>(null);
  const [summaryCategoryFilter, setSummaryCategoryFilter] = useState<string | null>(null);
  const [hasHydratedFromStorage, setHasHydratedFromStorage] = useState(false);
  const [hasHydratedFromQuery, setHasHydratedFromQuery] = useState(false);
  const [recipientSuggestions, setRecipientSuggestions] = useState<SamSuggestion[]>([]);
  const [recipientSuggestLoading, setRecipientSuggestLoading] = useState(false);
  const [showRecipientSuggest, setShowRecipientSuggest] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(HOME_STATE_STORAGE_KEY);
      if (!raw) {
        setHasHydratedFromStorage(true);
        return;
      }
      const saved = JSON.parse(raw) as {
        awardLink?: string;
        recentAwardLinks?: string[];
        awardDetails?: AwardDetails | null;
        subawards?: SubawardRecord[];
        subawardTotal?: number;
        sbaResults?: Record<string, SbaSearchResult | null>;
        primeTransactions?: TransactionRecord[];
        sortKey?: SortKey;
        sortDirection?: "asc" | "desc";
        subawardQuery?: string;
        summaryYearFilter?: string | null;
        summaryCategoryFilter?: string | null;
      };
      if (saved.awardLink) setAwardLink(saved.awardLink);
      if (saved.recentAwardLinks) setRecentAwardLinks(saved.recentAwardLinks.slice(0, 8));
      if (saved.awardDetails) setAwardDetails(saved.awardDetails);
      if (saved.subawards) setSubawards(saved.subawards);
      if (typeof saved.subawardTotal === "number") setSubawardTotal(saved.subawardTotal);
      if (saved.sbaResults) setSbaResults(saved.sbaResults);
      if (saved.primeTransactions) setPrimeTransactions(saved.primeTransactions);
      if (saved.sortKey) setSortKey(saved.sortKey);
      if (saved.sortDirection) setSortDirection(saved.sortDirection);
      if (typeof saved.subawardQuery === "string") setSubawardQuery(saved.subawardQuery);
      if (typeof saved.summaryYearFilter === "string" || saved.summaryYearFilter === null) {
        setSummaryYearFilter(saved.summaryYearFilter ?? null);
      }
      if (typeof saved.summaryCategoryFilter === "string" || saved.summaryCategoryFilter === null) {
        setSummaryCategoryFilter(saved.summaryCategoryFilter ?? null);
      }
    } catch {
      // Ignore corrupted session state and continue with defaults.
    } finally {
      setHasHydratedFromStorage(true);
    }
  }, []);

  useEffect(() => {
    if (!hasHydratedFromStorage) return;
    try {
      const state = {
        awardLink,
        recentAwardLinks,
        awardDetails,
        subawards,
        subawardTotal,
        sbaResults,
        primeTransactions,
        sortKey,
        sortDirection,
        subawardQuery,
        summaryYearFilter,
        summaryCategoryFilter
      };
      sessionStorage.setItem(HOME_STATE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage write failures.
    }
  }, [
    hasHydratedFromStorage,
    awardLink,
    recentAwardLinks,
    awardDetails,
    subawards,
    subawardTotal,
    sbaResults,
    primeTransactions,
    sortKey,
    sortDirection,
    subawardQuery,
    summaryYearFilter,
    summaryCategoryFilter
  ]);

  const goalDefinitions = useMemo<GoalDefinition[]>(() => {
    const deptCode = awardDetails?.funding_subtier_code?.trim() ?? "";
    const deptGoals = SBA_2025_GOALS_BY_DEPT[deptCode] ?? DEFAULT_2025_GOALS;
    return [
      { label: "Small Business", goal2025: deptGoals.small, match: (_: string[]) => true },
      {
        label: "Small Disadvantaged Business",
        goal2025: deptGoals.sdb,
        match: (statuses: string[]) => statuses.includes("8(a) or 8(a) Joint Venture")
      },
      {
        label: "Women Owned Small Business",
        goal2025: deptGoals.wosb,
        match: (statuses: string[]) =>
          statuses.includes("Women-Owned Small Business (WOSB)") ||
          statuses.includes("Economically-Disadvantaged Women-Owned Small Business (EDWOSB)")
      },
      {
        label: "Service Disabled Veteran Owned",
        goal2025: deptGoals.sdvosb,
        match: (statuses: string[]) => statuses.includes("Service-Disabled Veteran-Owned Small Business (SDVOSB)")
      },
      {
        label: "HUBZone Small Business",
        goal2025: deptGoals.hubzone,
        match: (statuses: string[]) => statuses.includes("HUBZone")
      },
      { label: UEI_NOT_FOUND_LABEL, goal2025: 0, match: () => false }
    ];
  }, [awardDetails?.funding_subtier_code]);

  const primeTotalsByYear = useMemo<Record<string, number>>(() => {
    const totals = new Map<string, number>();
    for (const tx of primeTransactions) {
      const amount = Number(tx.federal_action_obligation ?? 0) || 0;
      const actionDate = tx.action_date ?? "";
      const year = (() => {
        if (!actionDate) return "Unknown";
        const parsed = new Date(actionDate);
        if (Number.isNaN(parsed.getTime())) return "Unknown";
        return String(parsed.getFullYear());
      })();
      totals.set(year, (totals.get(year) ?? 0) + amount);
    }
    const result: Record<string, number> = {};
    for (const [year, amount] of totals.entries()) {
      if (year === "Unknown") continue;
      result[year] = amount;
    }
    return result;
  }, [primeTransactions]);

  const subawardTotalsByYear = useMemo<Record<string, number>>(() => {
    const totals = new Map<string, number>();
    for (const record of subawards) {
      const amount = getSubawardAmount(record);
      const actionDate = getSubawardActionDate(record);
      const year = (() => {
        if (!actionDate || actionDate === "—") return "Unknown";
        const parsed = new Date(actionDate);
        if (Number.isNaN(parsed.getTime())) return "Unknown";
        return String(parsed.getFullYear());
      })();
      totals.set(year, (totals.get(year) ?? 0) + amount);
    }
    const result: Record<string, number> = {};
    for (const [year, amount] of totals.entries()) {
      if (year === "Unknown") continue;
      result[year] = amount;
    }
    return result;
  }, [subawards]);

  const totalSubawardAmount = useMemo(
    () => subawards.reduce((sum, record) => sum + getSubawardAmount(record), 0),
    [subawards]
  );

  const filteredSubawards = useMemo(() => {
    const query = subawardQuery.trim().toLowerCase();
    return subawards.filter((record) => {
      const actionDate = getSubawardActionDate(record);
      const year = (() => {
        if (!actionDate || actionDate === "—") return "Unknown";
        const parsed = new Date(actionDate);
        if (Number.isNaN(parsed.getTime())) return "Unknown";
        return String(parsed.getFullYear());
      })();
      const recipient = getSubawardRecipient(record);
      const description = getSubawardDescription(record);
      const sbaMatch = sbaResults[normalizeRecipientKey(recipient)];
      const statuses = extractSocioEconomicStatusesFromSba(sbaMatch)
        .filter((value) => value && value !== "Unspecified")
      const status = statuses.join(", ");

      if (summaryYearFilter && year !== summaryYearFilter) return false;
      if (summaryCategoryFilter) {
        const categoryDef = goalDefinitions.find((goal) => goal.label === summaryCategoryFilter);
        if (!categoryDef) return false;
        const matchesCategory =
          (summaryCategoryFilter === UEI_NOT_FOUND_LABEL && sbaMatch?.sba_lookup === "no-match") ||
          categoryDef.match(statuses);
        if (!matchesCategory) return false;
      }

      if (!query) return true;
      const fields = [
        getSubawardId(record),
        recipient,
        getSubawardUei(record),
        description,
        status
      ]
        .filter(Boolean)
        .map((value) => String(value).toLowerCase());
      return fields.some((value) => value.includes(query));
    });
  }, [subawards, sbaResults, subawardQuery, summaryYearFilter, summaryCategoryFilter, goalDefinitions]);

  const sortedSubawards = useMemo(() => {
    const rows = [...filteredSubawards];
    const getStatusString = (record: SubawardRecord) => {
      const recipient = getSubawardRecipient(record);
      const sbaStatuses = extractSocioEconomicStatusesFromSba(sbaResults[normalizeRecipientKey(recipient)]).filter(
        (status) => status && status !== "Unspecified"
      );
      return sbaStatuses.join(", ");
    };

    const getSortValue = (record: SubawardRecord) => {
      switch (sortKey) {
        case "subawardId":
          return getSubawardId(record);
        case "recipient":
          return getSubawardRecipient(record);
        case "uei":
          return getSubawardUei(record);
        case "status":
          return getStatusString(record);
        case "actionDate": {
          const value = getSubawardActionDate(record);
          const parsed = value ? new Date(value) : null;
          return parsed && !Number.isNaN(parsed.getTime()) ? parsed.getTime() : 0;
        }
        case "amount":
          return getSubawardAmount(record);
        case "description":
          return getSubawardDescription(record);
        default:
          return "";
      }
    };

    rows.sort((a, b) => {
      const aValue = getSortValue(a);
      const bValue = getSortValue(b);
      if (typeof aValue === "number" && typeof bValue === "number") {
        return sortDirection === "asc" ? aValue - bValue : bValue - aValue;
      }
      const aStr = String(aValue ?? "").toLowerCase();
      const bStr = String(bValue ?? "").toLowerCase();
      if (aStr === bStr) return 0;
      return sortDirection === "asc" ? (aStr < bStr ? -1 : 1) : (aStr > bStr ? -1 : 1);
    });

    return rows;
  }, [filteredSubawards, sbaResults, sortKey, sortDirection]);

  const pagedSubawards = useMemo(() => sortedSubawards, [sortedSubawards]);

  const goalTable = useMemo<GoalRow[]>(() => {
    const totalsByYear = new Map<string, number>();
    const categoryByYear = new Map<string, Record<string, number>>();

    for (const record of subawards) {
      const amount = getSubawardAmount(record);
      const actionDate = getSubawardActionDate(record);
      const year = (() => {
        if (!actionDate || actionDate === "—") return "Unknown";
        const parsed = new Date(actionDate);
        if (Number.isNaN(parsed.getTime())) return "Unknown";
        return String(parsed.getFullYear());
      })();
      totalsByYear.set(year, (totalsByYear.get(year) ?? 0) + amount);

      const recipient = getSubawardRecipient(record);
      const sbaMatch = sbaResults[normalizeRecipientKey(recipient)];
      const statuses = extractSocioEconomicStatusesFromSba(sbaMatch).filter(
        (status) => status && status !== "Unspecified"
      );

      if (sbaMatch?.sba_lookup === "no-match") {
        const current = categoryByYear.get(UEI_NOT_FOUND_LABEL) ?? {};
        categoryByYear.set(UEI_NOT_FOUND_LABEL, {
          ...current,
          [year]: (current[year] ?? 0) + amount
        });
      }

      for (const goal of goalDefinitions) {
        if (!goal.match(statuses)) continue;
        const current = categoryByYear.get(goal.label) ?? {};
        categoryByYear.set(goal.label, {
          ...current,
          [year]: (current[year] ?? 0) + amount
        });
      }
    }

    const years = Array.from(
      new Set([
        ...Array.from(totalsByYear.keys()),
        ...Object.keys(primeTotalsByYear)
      ])
    )
      .filter((year) => year !== "Unknown")
      .sort();
    return goalDefinitions.map((goal) => {
      const byYear = categoryByYear.get(goal.label) ?? {};
      const achievementByYear: Record<string, number> = {};
      for (const year of years) {
        const total = primeTotalsByYear[year] ?? totalsByYear.get(year) ?? 0;
        const categoryTotal = byYear[year] ?? 0;
        achievementByYear[year] = total ? (categoryTotal / total) * 100 : 0;
      }
      return {
        label: goal.label,
        goal2025: goal.goal2025,
        achievementByYear,
        categoryByYear: byYear
      };
    });
  }, [subawards, sbaResults, primeTotalsByYear, goalDefinitions]);

  async function handleGenerate(nextAwardLink?: string) {
    setError(null);
    const trimmedAwardLink = (nextAwardLink ?? awardLink).trim();
    const directAwardId =
      !trimmedAwardLink.includes("/") && trimmedAwardLink.includes("_") ? trimmedAwardLink : null;
    const awardId = parseAwardId(trimmedAwardLink) ?? directAwardId;
    if (!awardId) {
      if (trimmedAwardLink) {
        const normalized = normalizeRecipientKey(trimmedAwardLink);
        const exactSuggestion = recipientSuggestions.find((item) => {
          const name = (item.legalBusinessName ?? "").trim();
          return name && normalizeRecipientKey(name) === normalized;
        });
        const suggestionUei = (exactSuggestion?.ueiSAM || exactSuggestion?.ueiSam || exactSuggestion?.uei || "").trim();
        const recipientSearch = suggestionUei || trimmedAwardLink;
        const params = new URLSearchParams();
        params.set("search", recipientSearch);
        params.set("name", trimmedAwardLink);
        if (suggestionUei) params.set("uei", suggestionUei);
        router.push(`/recipient?${params.toString()}`);
        return;
      }
      setError("Enter an award URL, award ID, or recipient name.");
      return;
    }
    const shareableAwardUrl = `https://www.usaspending.gov/award/${awardId}`;
    router.replace(`/?awardUrl=${encodeURIComponent(shareableAwardUrl)}`, { scroll: false });
    setRecentAwardLinks((prev) => {
      const next = [shareableAwardUrl, ...prev.filter((value) => value !== shareableAwardUrl)];
      return next.slice(0, 8);
    });
    setLoading(true);
    try {
      const [award, subawardData, primeData] = await Promise.all([
        fetchAwardDetails(awardId),
        fetchSubawards(awardId),
        fetchPrimeTransactions(awardId)
      ]);
      setAwardDetails(award);
      const allSubawards = subawardData.results ?? [];
      setSubawards(allSubawards);
      setSubawardTotal(subawardData.page_metadata?.total ?? subawardData.total ?? allSubawards.length);
      setPrimeTransactions(primeData.results ?? []);
      const recipientSearchTerms = new Map<string, string>();
      for (const record of subawardData.results ?? []) {
        const recipient = getSubawardRecipient(record);
        if (!recipient || recipient === "—") continue;
        const uei = getSubawardUei(record);
        const searchTerm = uei && uei !== "—" ? uei : recipient;
        const key = normalizeRecipientKey(recipient);
        if (!recipientSearchTerms.has(key)) {
          recipientSearchTerms.set(key, searchTerm);
        }
      }
      const sbaEntries = await Promise.all(
        Array.from(recipientSearchTerms.entries()).map(async ([recipientKey, searchTerm]) => {
          try {
            const samEntity = await fetchSamEntityByText(searchTerm);
            if (!samEntity?.uei) {
              return [
                recipientKey,
                samEntity ? { ...samEntity, sba_lookup: "no-uei" } : samEntity
              ] as const;
            }
            const sba = await fetchSbaCertificationsByUei(samEntity.uei);
            if (!sba) {
              return [
                recipientKey,
                { ...samEntity, sba_lookup: "no-match" }
              ] as const;
            }
            return [
              recipientKey,
              {
                ...samEntity,
                ...sba,
                uei: samEntity.uei ?? sba?.uei,
                cage_code: samEntity.cage_code ?? sba?.cage_code,
                sba_lookup: "matched"
              }
            ] as const;
          } catch {
            return [recipientKey, null] as const;
          }
        })
      );
      setSbaResults(Object.fromEntries(sbaEntries));
      if (!subawardData.results?.length) {
        setError("No subawards returned. You may need to provide the exact API request.");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!hasHydratedFromStorage || hasHydratedFromQuery) return;
    const awardUrlFromQuery = searchParams.get("awardUrl")?.trim();
    if (awardUrlFromQuery) {
      setAwardLink(awardUrlFromQuery);
      void handleGenerate(awardUrlFromQuery);
    }
    setHasHydratedFromQuery(true);
  }, [searchParams, hasHydratedFromStorage, hasHydratedFromQuery]);

  useEffect(() => {
    const value = awardLink.trim();
    const looksLikeUrl = /^https?:\/\//i.test(value);
    const looksLikeAwardId = !value.includes("/") && value.includes("_");
    if (!value || value.length < 2 || looksLikeUrl || looksLikeAwardId) {
      setRecipientSuggestions([]);
      setRecipientSuggestLoading(false);
      return;
    }
    const timer = setTimeout(async () => {
      setRecipientSuggestLoading(true);
      try {
        const response = await fetch(`/api/sam?text=${encodeURIComponent(value)}`, {
          method: "GET",
          cache: "no-store"
        });
        if (!response.ok) {
          setRecipientSuggestions([]);
          return;
        }
        const payload = (await response.json()) as SamSuggestion[] | { entityData?: SamSuggestion[]; results?: SamSuggestion[] };
        const items = Array.isArray(payload) ? payload : payload.entityData ?? payload.results ?? [];
        setRecipientSuggestions(items.slice(0, 8));
      } catch {
        setRecipientSuggestions([]);
      } finally {
        setRecipientSuggestLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [awardLink]);

  const goalYears = Object.keys(goalTable[0]?.achievementByYear ?? {});
  const primeGrandTotal = goalYears.reduce((sum, year) => sum + (primeTotalsByYear[year] ?? 0), 0);

  const getSubawardStatusText = (record: SubawardRecord): string => {
    const recipient = getSubawardRecipient(record);
    const sbaResult = sbaResults[normalizeRecipientKey(recipient)];
    const sbaStatuses = extractSocioEconomicStatusesFromSba(sbaResult).filter(
      (status) => status && status !== "Unspecified"
    );
    if (sbaStatuses.length) return sbaStatuses.join(", ");
    if (sbaResult?.sba_lookup === "no-match") return UEI_NOT_FOUND_LABEL;
    return "No SBA certs found";
  };

  const exportSubawardSummaryCsv = () => {
    const headers = ["Category", ...goalYears, "2025 Goal", "Total"];
    const rows: Array<Array<string | number>> = goalTable.map((row) => {
      const total = Object.values(row.categoryByYear).reduce((sum, value) => sum + value, 0);
      const yearCells = goalYears.map(
        (year) => `${row.achievementByYear[year]?.toFixed(2) ?? "0.00"}% | ${formatMoney(row.categoryByYear[year] ?? 0)}`
      );
      return [
        row.label,
        ...yearCells,
        row.goal2025 ? `${row.goal2025.toFixed(1)}%` : "—",
        formatMoney(total)
      ];
    });

    if (goalTable.length > 0) {
      const totalsByYear = goalYears.reduce<Record<string, number>>((acc, year) => {
        acc[year] = subawardTotalsByYear[year] ?? 0;
        return acc;
      }, {});
      const primeByYear = goalYears.reduce<Record<string, number>>((acc, year) => {
        acc[year] = primeTotalsByYear[year] ?? 0;
        return acc;
      }, {});
      const totalAll = Object.values(totalsByYear).reduce((sum, value) => sum + value, 0);
      const primeAll = Object.values(primeByYear).reduce((sum, value) => sum + value, 0);

      rows.push([
        "Total (Subawards)",
        ...goalYears.map((year) => formatMoney(totalsByYear[year] ?? 0)),
        "—",
        formatMoney(totalAll)
      ]);
      rows.push([
        "Total (Prime)",
        ...goalYears.map((year) => formatMoney(primeByYear[year] ?? 0)),
        "—",
        formatMoney(primeAll)
      ]);
      rows.push([
        "Subawards % of Prime",
        ...goalYears.map((year) => {
          const primeTotal = primeByYear[year] ?? 0;
          const subTotal = totalsByYear[year] ?? 0;
          return `${(primeTotal ? (subTotal / primeTotal) * 100 : 0).toFixed(2)}%`;
        }),
        "—",
        `${(primeAll ? (totalAll / primeAll) * 100 : 0).toFixed(2)}%`
      ]);
    }

    downloadCsv("sub-award-summary.csv", headers, rows);
  };

  const exportSubawardsCsv = () => {
    const headers = [
      "Sub-Award ID",
      "Recipient Name",
      "UEI",
      "Socio-Economic Status",
      "Action Date",
      "Amount",
      "Description"
    ];
    const rows = sortedSubawards.map((record) => [
      getSubawardId(record),
      getSubawardRecipient(record),
      (() => {
        const directUei = getSubawardUei(record);
        if (directUei && directUei !== "—") return directUei;
        const recipient = getSubawardRecipient(record);
        return sbaResults[normalizeRecipientKey(recipient)]?.uei || "—";
      })(),
      getSubawardStatusText(record),
      formatDate(getSubawardActionDate(record)),
      formatMoney(getSubawardAmount(record)),
      getSubawardDescription(record)
    ]);
    downloadCsv("sub-awards.csv", headers, rows);
  };

  return (
    <main className="min-h-screen bg-white">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-none items-center justify-between px-6 py-4 md:px-12">
          <div className="flex items-center gap-3">
            <a href="https://gmgarcdata.com" target="_blank" rel="noreferrer" className="flex items-center gap-3 text-xl font-semibold text-slate-900">
              <img
                src="https://gmgarcdata.com/gmg-logo.png"
                alt="GMG ArcData logo"
                className="h-10 w-auto"
              />
              <span>GMG ArcData LLC</span>
            </a>

          </div>
          <nav className="hidden items-center gap-5 text-sm font-medium text-slate-700 md:flex">
            <a href="https://gmgarcdata.com/services" target="_blank" rel="noreferrer" className="hover:text-slate-900">
              Services
            </a>
            <a href="https://gmgarcdata.com/domains" target="_blank" rel="noreferrer" className="hover:text-slate-900">
              Domains
            </a>
            <a href="https://gmgarcdata.com/past-performance" target="_blank" rel="noreferrer" className="hover:text-slate-900">
              Customer Stories
            </a>
            <a href="https://gmgarcdata.com/careers" target="_blank" rel="noreferrer" className="hover:text-slate-900">
              Careers
            </a>
            <a href="https://gmgarcdata.com/about" target="_blank" rel="noreferrer" className="hover:text-slate-900">
              About GMG
            </a>
            <a href="https://gmgarcdata.com/contact" target="_blank" rel="noreferrer" className="hover:text-slate-900">
              Contact Us
            </a>
          </nav>
          <button
            type="button"
            aria-label="Open navigation"
            className="rounded border border-slate-300 px-3 py-1 text-lg text-slate-700 md:hidden"
          >
            ☰
          </button>
        </div>
      </header>

      <section className="mx-auto flex w-full max-w-none flex-col gap-8 px-6 py-8 md:px-12">
        <div className="usaspending-card p-6">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Delivery Order (DO)</p>
              <h2 className="text-lg font-semibold text-slate-900">{awardDetails?.award_id ?? "—"}</h2>
            </div>
            <form
              className="flex flex-col gap-3 md:flex-row md:items-end"
              onSubmit={(event) => {
                event.preventDefault();
                void handleGenerate();
              }}
            >
              <label className="relative flex flex-1 flex-col gap-2 text-sm font-semibold text-slate-700">
                Award URL / Award ID / Recipient Name
                <input
                  className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                  value={awardLink}
                  onChange={(event) => {
                    setAwardLink(event.target.value);
                    setShowRecipientSuggest(true);
                  }}
                  onFocus={() => setShowRecipientSuggest(true)}
                  onBlur={() => setTimeout(() => setShowRecipientSuggest(false), 120)}
                  placeholder="https://www.usaspending.gov/award/... or CONT_AWD_... or recipient name"
                />
                {showRecipientSuggest && (recipientSuggestLoading || recipientSuggestions.length > 0) && (
                  <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded border border-slate-300 bg-white shadow-sm">
                    {recipientSuggestLoading && (
                      <div className="px-3 py-2 text-sm font-normal text-slate-500">Searching recipients…</div>
                    )}
                    {!recipientSuggestLoading &&
                      recipientSuggestions.map((item, index) => {
                        const name = (item.legalBusinessName ?? "").trim();
                        const uei = (item.ueiSAM || item.ueiSam || item.uei || "").trim();
                        if (!name) return null;
                        return (
                          <button
                            key={`${name}-${uei}-${index}`}
                            type="button"
                            className="block w-full border-b border-slate-100 px-3 py-2 text-left text-sm font-normal hover:bg-slate-50"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                              setAwardLink(name);
                              setShowRecipientSuggest(false);
                              const params = new URLSearchParams();
                              params.set("search", uei || name);
                              params.set("name", name);
                              if (uei) params.set("uei", uei);
                              router.push(`/recipient?${params.toString()}`);
                            }}
                          >
                            <span className="font-medium text-slate-900">{name}</span>
                            <span className="ml-2 text-slate-500">{uei ? `(${uei})` : ""}</span>
                          </button>
                        );
                      })}
                  </div>
                )}
              </label>
              <button
                type="submit"
                disabled={loading}
                className="rounded bg-[#1a4480] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#15386b] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Loading…" : "Generate"}
              </button>
            </form>
            {error && <p className="text-sm text-red-600">{error}</p>}
            {recentAwardLinks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs uppercase tracking-[0.18em] text-slate-500">Recent</span>
                {recentAwardLinks.map((url) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setAwardLink(url)}
                    className="max-w-full truncate rounded border border-slate-300 bg-white px-2 py-1 text-xs text-[#1a4480] hover:border-slate-400"
                    title={url}
                  >
                    {url}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <section className="usaspending-divider pt-6">
          <div className="grid gap-6 md:grid-cols-3">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Awarding Agency</p>
              <p className="mt-2 text-sm font-semibold text-[#1a4480]">
                {awardDetails?.funding_office_agency ??
                  awardDetails?.awarding_agency ??
                  awardDetails?.funding_agency ??
                  awardDetails?.funding_toptier_name ??
                  "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Funding Agency: {awardDetails?.funding_subtier_name ?? awardDetails?.funding_agency ?? "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Top-Tier Agency: {awardDetails?.funding_toptier_name ?? "—"}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Recipient</p>
              {awardDetails?.recipient_name ? (
                <Link
                  href={{
                    pathname: "/recipient",
                    query: {
                      search: awardDetails.recipient_uei || awardDetails.recipient_name,
                      name: awardDetails.recipient_name,
                      uei: awardDetails.recipient_uei || ""
                    }
                  }}
                  className="mt-2 inline-block text-sm font-semibold text-[#1a4480] underline underline-offset-2"
                >
                  {awardDetails.recipient_name}
                </Link>
              ) : (
                <p className="mt-2 text-sm font-semibold text-[#1a4480]">Recipient</p>
              )}
              <p className="mt-1 text-xs text-slate-500">
                Recipient UEI: {awardDetails?.recipient_uei ?? "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Parent Recipient: {awardDetails?.parent_recipient_name ?? "—"}
                {awardDetails?.parent_recipient_uei ? ` (${awardDetails.parent_recipient_uei})` : ""}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Address: {awardDetails?.recipient_address_line1 ?? "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {[awardDetails?.recipient_city_name, awardDetails?.recipient_state_code]
                  .filter(Boolean)
                  .join(", ") || "—"}
                {awardDetails?.recipient_zip5 ? ` ${awardDetails.recipient_zip5}` : ""}
                {awardDetails?.recipient_zip4 ? `-${awardDetails.recipient_zip4}` : ""}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {awardDetails?.recipient_country_name ?? "—"}
                {awardDetails?.recipient_congressional_code
                  ? ` · Congressional District ${awardDetails.recipient_congressional_code}`
                  : ""}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Business Categories:{" "}
                {awardDetails?.recipient_business_categories?.length
                  ? awardDetails.recipient_business_categories.slice(0, 4).join(", ")
                  : "—"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Period of Performance: {formatDate(awardDetails?.pop_start_date ?? "—")} to{" "}
                {formatDate(awardDetails?.pop_end_date ?? "—")}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Potential End Date: {formatDate(awardDetails?.pop_potential_end_date ?? "—")}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Award Amount</p>
              <p className="mt-2 text-lg font-semibold text-slate-900">
                {awardDetails ? formatMoney(awardDetails.award_amount ?? 0) : "—"}
              </p>
              <p className="mt-2 text-xs text-slate-500">Total Subaward Amount</p>
              <p className="text-sm font-semibold text-slate-900">{formatMoney(totalSubawardAmount)}</p>
              <p className="mt-2 text-xs text-slate-500">NAICS</p>
              <p className="text-sm text-slate-700">
                {awardDetails?.naics_code ? `${awardDetails.naics_code}` : "—"}
                {awardDetails?.naics_description ? ` · ${awardDetails.naics_description}` : ""}
              </p>
            </div>
          </div>
        </section>

        <section className="usaspending-card p-6 w-full">
          <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">Description</h3>
          <p className="mt-3 text-sm text-slate-700">
            {awardDetails?.description ??
              "Load an award to pull its description and summarize subaward activity."}
          </p>
        </section>

        <section className="usaspending-card p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-600">Sub-Award Summary</h3>
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400">Percent of annual spend</span>
              <button
                type="button"
                onClick={exportSubawardSummaryCsv}
                className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
                title="Export table to CSV"
              >
                ⬇ Export CSV
              </button>
            </div>
          </div>
          <div className="usaspending-table mt-4 table-scroll w-full">
            <table className="min-w-[1000px] w-full border-collapse text-left text-sm">
              <thead>
                <tr>
                  <th className="px-4 py-3">Category</th>
                  {goalYears.map((year) => (
                    <th key={`ach-${year}`} className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          setSummaryYearFilter((current) => (current === year ? null : year))
                        }
                        className={`hover:underline ${summaryYearFilter === year ? "text-[#1a4480] underline" : ""}`}
                        title={`Filter subawards to ${year}`}
                      >
                        {year}
                      </button>
                    </th>
                  ))}
                  <th className="px-4 py-3">2025 Goal</th>
                  <th className="px-4 py-3">Total</th>
                </tr>
              </thead>
              <tbody className="text-slate-800">
                {goalTable.map((row) => {
                  const sumTotal = Object.values(row.categoryByYear).reduce((sum, value) => sum + value, 0);
                  const totalPct = primeGrandTotal ? (sumTotal / primeGrandTotal) * 100 : 0;
                  return (
                    <tr key={row.label}>
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        <button
                          type="button"
                          onClick={() =>
                            setSummaryCategoryFilter((current) => (current === row.label ? null : row.label))
                          }
                          className={`text-left hover:underline ${
                            summaryCategoryFilter === row.label ? "text-[#1a4480] underline" : ""
                          }`}
                          title={`Filter subawards to ${row.label}`}
                        >
                          {row.label}
                        </button>
                      </td>
                      {Object.entries(row.achievementByYear).map(([year, value]) => (
                        <td key={`${row.label}-${year}`} className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSummaryCategoryFilter(row.label);
                              setSummaryYearFilter(year);
                            }}
                            className={`flex flex-col gap-1 text-left hover:underline ${
                              summaryCategoryFilter === row.label && summaryYearFilter === year
                                ? "text-[#1a4480] underline"
                                : ""
                            }`}
                            title={`Filter subawards to ${row.label} in ${year}`}
                          >
                            <span>{value.toFixed(2)}%</span>
                            <span className="text-xs text-slate-500">
                              {formatMoney(row.categoryByYear[year] ?? 0)}
                            </span>
                          </button>
                        </td>
                      ))}
                      <td className="px-4 py-3">{row.goal2025 ? `${row.goal2025.toFixed(1)}%` : "—"}</td>
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        <div className="flex flex-col gap-1">
                          <span>{formatMoney(sumTotal)}</span>
                          <span className="text-xs text-slate-500">{totalPct.toFixed(2)}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {goalTable.length > 0 && (() => {
                  const years = goalYears;
                  const totalsByYear = years.reduce<Record<string, number>>((acc, year) => {
                    acc[year] = subawardTotalsByYear[year] ?? 0;
                    return acc;
                  }, {});
                  const primeByYear = years.reduce<Record<string, number>>((acc, year) => {
                    acc[year] = primeTotalsByYear[year] ?? 0;
                    return acc;
                  }, {});
                  const totalAll = Object.values(totalsByYear).reduce((sum, value) => sum + value, 0);
                  const primeAll = Object.values(primeByYear).reduce((sum, value) => sum + value, 0);
                  return (
                    <>
                      <tr>
                        <td className="px-4 py-3 font-semibold text-slate-800">Total (Subawards)</td>
                        {years.map((year) => (
                          <td key={`total-${year}`} className="px-4 py-3">
                            <span className="text-sm font-semibold text-slate-800">
                              {formatMoney(totalsByYear[year] ?? 0)}
                            </span>
                          </td>
                        ))}
                        <td className="px-4 py-3">—</td>
                        <td className="px-4 py-3 font-semibold text-slate-800">{formatMoney(totalAll)}</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-semibold text-slate-800">Total (Prime)</td>
                        {years.map((year) => (
                          <td key={`prime-${year}`} className="px-4 py-3">
                            <span className="text-sm font-semibold text-slate-800">
                              {formatMoney(primeByYear[year] ?? 0)}
                            </span>
                          </td>
                        ))}
                        <td className="px-4 py-3">—</td>
                        <td className="px-4 py-3 font-semibold text-slate-800">{formatMoney(primeAll)}</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-semibold text-slate-800">Subawards % of Prime</td>
                        {years.map((year) => {
                          const primeTotal = primeByYear[year] ?? 0;
                          const subTotal = totalsByYear[year] ?? 0;
                          const pct = primeTotal ? (subTotal / primeTotal) * 100 : 0;
                          return (
                            <td key={`pct-${year}`} className="px-4 py-3">
                              <span className="text-sm font-semibold text-slate-800">{pct.toFixed(2)}%</span>
                            </td>
                          );
                        })}
                        <td className="px-4 py-3">—</td>
                        <td className="px-4 py-3 font-semibold text-slate-800">
                          {primeAll ? ((totalAll / primeAll) * 100).toFixed(2) + "%" : "0.00%"}
                        </td>
                      </tr>
                    </>
                  );
                })()}
                {!goalTable.length && (
                  <tr>
                    <td className="px-4 py-6 text-center text-slate-500" colSpan={goalYears.length + 3}>
                      No goal summary available yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="usaspending-card p-6 w-full">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-600">Sub-Awards</h3>
              <div className="text-xs uppercase tracking-[0.2em] text-slate-500">
                Total Sub-Awards: {subawardTotal}
              </div>
              {(summaryYearFilter || summaryCategoryFilter) && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  {summaryYearFilter && (
                    <span className="rounded border border-slate-300 bg-slate-100 px-2 py-1 text-slate-700">
                      Year: {summaryYearFilter}
                    </span>
                  )}
                  {summaryCategoryFilter && (
                    <span className="rounded border border-slate-300 bg-slate-100 px-2 py-1 text-slate-700">
                      Category: {summaryCategoryFilter}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSummaryYearFilter(null);
                      setSummaryCategoryFilter(null);
                    }}
                    className="rounded border border-slate-300 px-2 py-1 text-slate-700 hover:bg-slate-100"
                  >
                    Clear filter
                  </button>
                </div>
              )}
            </div>
            <div className="flex items-center gap-3">
              <label className="text-xs uppercase tracking-[0.2em] text-slate-500" htmlFor="subaward-search">
                Search
              </label>
              <input
                id="subaward-search"
                className="rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                placeholder="Search subawards"
                value={subawardQuery}
                onChange={(event) => setSubawardQuery(event.target.value)}
              />
              <button
                type="button"
                onClick={exportSubawardsCsv}
                className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
                title="Export table to CSV"
              >
                ⬇ Export CSV
              </button>
            </div>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Showing {filteredSubawards.length} of {subawards.length} subawards
          </div>
          <div className="usaspending-table mt-4 table-scroll w-full">
            <table className="min-w-[1200px] w-full border-collapse text-left text-sm">
              <thead>
                <tr>
                  <th className="pb-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSortKey("subawardId");
                        setSortDirection(sortKey === "subawardId" && sortDirection === "asc" ? "desc" : "asc");
                      }}
                      className="flex items-center gap-2"
                    >
                      Sub-Award ID
                      {sortKey === "subawardId" && <span>{sortDirection === "asc" ? "↑" : "↓"}</span>}
                    </button>
                  </th>
                  <th className="pb-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSortKey("recipient");
                        setSortDirection(sortKey === "recipient" && sortDirection === "asc" ? "desc" : "asc");
                      }}
                      className="flex items-center gap-2"
                    >
                      Recipient Name
                      {sortKey === "recipient" && <span>{sortDirection === "asc" ? "↑" : "↓"}</span>}
                    </button>
                  </th>
                  <th className="pb-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSortKey("uei");
                        setSortDirection(sortKey === "uei" && sortDirection === "asc" ? "desc" : "asc");
                      }}
                      className="flex items-center gap-2"
                    >
                      UEI
                      {sortKey === "uei" && <span>{sortDirection === "asc" ? "↑" : "↓"}</span>}
                    </button>
                  </th>
                  <th className="pb-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSortKey("status");
                        setSortDirection(sortKey === "status" && sortDirection === "asc" ? "desc" : "asc");
                      }}
                      className="flex items-center gap-2"
                    >
                      Socio-Economic Status
                      {sortKey === "status" && <span>{sortDirection === "asc" ? "↑" : "↓"}</span>}
                    </button>
                  </th>
                  <th className="pb-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSortKey("actionDate");
                        setSortDirection(sortKey === "actionDate" && sortDirection === "asc" ? "desc" : "asc");
                      }}
                      className="flex items-center gap-2"
                    >
                      Action Date
                      {sortKey === "actionDate" && <span>{sortDirection === "asc" ? "↑" : "↓"}</span>}
                    </button>
                  </th>
                  <th className="pb-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSortKey("amount");
                        setSortDirection(sortKey === "amount" && sortDirection === "asc" ? "desc" : "asc");
                      }}
                      className="flex items-center gap-2"
                    >
                      Amount
                      {sortKey === "amount" && <span>{sortDirection === "asc" ? "↑" : "↓"}</span>}
                    </button>
                  </th>
                  <th className="pb-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSortKey("description");
                        setSortDirection(sortKey === "description" && sortDirection === "asc" ? "desc" : "asc");
                      }}
                      className="flex items-center gap-2"
                    >
                      Description
                      {sortKey === "description" && <span>{sortDirection === "asc" ? "↑" : "↓"}</span>}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="text-slate-800">
                {pagedSubawards.map((record) => (
                  <tr key={getSubawardId(record)}>
                    <td className="px-4 py-3 font-semibold text-slate-800">{getSubawardId(record)}</td>
                    <td className="px-4 py-3">
                      {(() => {
                        const recipient = getSubawardRecipient(record);
                        const directUei = getSubawardUei(record);
                        const sbaUei = sbaResults[normalizeRecipientKey(recipient)]?.uei;
                        const uei = directUei && directUei !== "—" ? directUei : sbaUei;
                        const search = uei && uei !== "—" ? uei : recipient;
                        return (
                          <Link
                            href={{
                              pathname: "/recipient",
                              query: {
                                search,
                                name: recipient,
                                uei: uei && uei !== "—" ? uei : ""
                              }
                            }}
                            className="font-semibold text-[#1a4480] underline underline-offset-2"
                          >
                            {recipient}
                          </Link>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3">
                      {(() => {
                        const directUei = getSubawardUei(record);
                        if (directUei && directUei !== "—") return directUei;
                        const recipient = getSubawardRecipient(record);
                        const sbaUei = sbaResults[normalizeRecipientKey(recipient)]?.uei;
                        return sbaUei || "—";
                      })()}
                    </td>
                    <td className="px-4 py-3">
                      {(() => {
                        const statusText = getSubawardStatusText(record);
                        if (statusText !== "No SBA certs found") return statusText;
                        return (
                          <a
                            href="https://search.certifications.sba.gov/advanced?page=0"
                            target="_blank"
                            rel="noreferrer"
                            className="text-slate-500 underline underline-offset-2"
                          >
                            No SBA certs found
                          </a>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3">{formatDate(getSubawardActionDate(record))}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800">{formatMoney(getSubawardAmount(record))}</td>
                    <td className="px-4 py-3 text-slate-600">{getSubawardDescription(record)}</td>
                  </tr>
                ))}
                {!pagedSubawards.length && (
                  <tr>
                    <td className="px-4 py-6 text-center text-slate-500" colSpan={7}>
                      No subawards loaded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </section>
    </main>
  );
}
