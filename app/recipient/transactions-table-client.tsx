"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { type RecipientTransaction } from "../../lib/usaspending";
import { downloadCsv } from "../../lib/csv";

type SortKey =
  | "spending_level"
  | "sub_award_id"
  | "award_id"
  | "recipient_uei"
  | "awarding_agency"
  | "naics"
  | "start_date"
  | "end_date"
  | "award_amount"
  | "description";

const PAGE_SIZE = 200;

function formatMoney(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  }).format(value || 0);
}

function formatDate(value?: string): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
}

function asDateValue(value?: string): number {
  if (!value) return -Infinity;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? -Infinity : parsed.getTime();
}

export default function TransactionsTableClient({
  transactions
}: {
  transactions: RecipientTransaction[];
}) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("start_date");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const sortIcon = (key: SortKey) => {
    if (sortKey !== key) return "↕";
    return sortDirection === "asc" ? "↑" : "↓";
  };

  const filteredTransactions = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return transactions;
    return transactions.filter((tx) => {
      const haystack = [
        tx.spending_level,
        tx.sub_award_id,
        tx.award_id,
        tx.recipient_name,
        tx.recipient_uei,
        tx.awarding_agency,
        tx.awarding_sub_agency,
        tx.naics_code,
        tx.naics_description,
        tx.start_date,
        tx.end_date,
        tx.description
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [transactions, query]);

  const sortedTransactions = useMemo(() => {
    const copy = [...filteredTransactions];
    copy.sort((a, b) => {
      let result = 0;
      if (sortKey === "award_amount") {
        result = (a.award_amount ?? 0) - (b.award_amount ?? 0);
      } else if (sortKey === "start_date") {
        result = asDateValue(a.start_date) - asDateValue(b.start_date);
      } else if (sortKey === "end_date") {
        result = asDateValue(a.end_date) - asDateValue(b.end_date);
      } else if (sortKey === "naics") {
        const left = `${a.naics_code ?? ""} ${a.naics_description ?? ""}`;
        const right = `${b.naics_code ?? ""} ${b.naics_description ?? ""}`;
        result = left.localeCompare(right);
      } else {
        const left = String((a as unknown as Record<string, unknown>)[sortKey] ?? "");
        const right = String((b as unknown as Record<string, unknown>)[sortKey] ?? "");
        result = left.localeCompare(right);
      }
      return sortDirection === "asc" ? result : -result;
    });
    return copy;
  }, [filteredTransactions, sortDirection, sortKey]);

  const totalPages = Math.max(1, Math.ceil(sortedTransactions.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageRows = sortedTransactions.slice(pageStart, pageStart + PAGE_SIZE);

  const setSort = (key: SortKey) => {
    setPage(1);
    if (sortKey === key) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDirection(key === "award_amount" ? "desc" : "asc");
  };

  return (
    <section className="usaspending-card p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-600">
            All Transactions (Awards + Subawards)
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {sortedTransactions.length} results · page {safePage} of {totalPages} · {PAGE_SIZE} rows per page
          </p>
        </div>
        <label className="text-xs uppercase tracking-[0.18em] text-slate-500">
          Search
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            className="mt-2 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm normal-case tracking-normal text-slate-900 md:w-80"
            placeholder="Search transactions"
          />
        </label>
      </div>
      <div className="mt-2 flex justify-end">
        <button
          type="button"
          onClick={() =>
            downloadCsv(
              "recipient-transactions.csv",
              [
                "Spending Level",
                "Sub-Award ID",
                "Award ID",
                "Recipient UEI",
                "Awarding Agency",
                "NAICS",
                "Start Date",
                "End Date",
                "Amount",
                "Description"
              ],
              sortedTransactions.map((tx) => [
                tx.spending_level,
                tx.sub_award_id || "—",
                tx.award_id || "—",
                tx.recipient_uei || "—",
                tx.awarding_agency || "—",
                `${tx.naics_code || "—"}${tx.naics_description ? ` · ${tx.naics_description}` : ""}`,
                formatDate(tx.start_date),
                formatDate(tx.end_date),
                formatMoney(tx.award_amount),
                tx.description || "—"
              ])
            )
          }
          className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
          title="Export table to CSV"
        >
          ⬇ Export CSV
        </button>
      </div>

      <div className="usaspending-table mt-4 table-scroll w-full">
        <table className="min-w-[1200px] w-full border-collapse text-left text-sm">
          <thead>
            <tr>
              <th className="px-4 py-3">
                <button type="button" onClick={() => setSort("spending_level")} className="inline-flex items-center gap-1">
                  Spending Level <span aria-hidden="true">{sortIcon("spending_level")}</span>
                </button>
              </th>
              <th className="px-4 py-3">
                <button type="button" onClick={() => setSort("sub_award_id")} className="inline-flex items-center gap-1">
                  Sub-Award ID <span aria-hidden="true">{sortIcon("sub_award_id")}</span>
                </button>
              </th>
              <th className="px-4 py-3">
                <button type="button" onClick={() => setSort("award_id")} className="inline-flex items-center gap-1">
                  Award ID <span aria-hidden="true">{sortIcon("award_id")}</span>
                </button>
              </th>
              <th className="px-4 py-3">
                <button type="button" onClick={() => setSort("recipient_uei")} className="inline-flex items-center gap-1">
                  Recipient UEI <span aria-hidden="true">{sortIcon("recipient_uei")}</span>
                </button>
              </th>
              <th className="px-4 py-3">
                <button type="button" onClick={() => setSort("awarding_agency")} className="inline-flex items-center gap-1">
                  Awarding Agency <span aria-hidden="true">{sortIcon("awarding_agency")}</span>
                </button>
              </th>
              <th className="px-4 py-3">
                <button type="button" onClick={() => setSort("naics")} className="inline-flex items-center gap-1">
                  NAICS <span aria-hidden="true">{sortIcon("naics")}</span>
                </button>
              </th>
              <th className="px-4 py-3">
                <button type="button" onClick={() => setSort("start_date")} className="inline-flex items-center gap-1">
                  Start Date <span aria-hidden="true">{sortIcon("start_date")}</span>
                </button>
              </th>
              <th className="px-4 py-3">
                <button type="button" onClick={() => setSort("end_date")} className="inline-flex items-center gap-1">
                  End Date <span aria-hidden="true">{sortIcon("end_date")}</span>
                </button>
              </th>
              <th className="px-4 py-3">
                <button type="button" onClick={() => setSort("award_amount")} className="inline-flex items-center gap-1">
                  Amount <span aria-hidden="true">{sortIcon("award_amount")}</span>
                </button>
              </th>
              <th className="px-4 py-3">
                <button type="button" onClick={() => setSort("description")} className="inline-flex items-center gap-1">
                  Description <span aria-hidden="true">{sortIcon("description")}</span>
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="text-slate-800">
            {pageRows.map((tx, index) => (
              <tr key={`${tx.internal_id ?? tx.generated_internal_id ?? tx.award_id}-${pageStart + index}`}>
                <td className="px-4 py-3 uppercase">{tx.spending_level}</td>
                <td className="px-4 py-3">{tx.sub_award_id || "—"}</td>
                <td className="px-4 py-3">
                  {tx.award_id ? (
                    <Link
                      href={{
                        pathname: "/",
                        query: {
                          awardUrl: `https://www.usaspending.gov/award/${tx.award_generated_id || tx.award_id}`
                        }
                      }}
                      className="text-[#1a4480] underline underline-offset-2"
                    >
                      {tx.award_id}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-4 py-3">{tx.recipient_uei || "—"}</td>
                <td className="px-4 py-3">{tx.awarding_agency || "—"}</td>
                <td className="px-4 py-3">
                  {tx.naics_code || "—"}
                  {tx.naics_description ? ` · ${tx.naics_description}` : ""}
                </td>
                <td className="px-4 py-3">{formatDate(tx.start_date)}</td>
                <td className="px-4 py-3">{formatDate(tx.end_date)}</td>
                <td className="px-4 py-3 font-semibold">{formatMoney(tx.award_amount)}</td>
                <td className="px-4 py-3 text-slate-600">{tx.description || "—"}</td>
              </tr>
            ))}
            {!pageRows.length && (
              <tr>
                <td className="px-4 py-6 text-center text-slate-500" colSpan={10}>
                  No transactions found for this recipient.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-end gap-2 text-sm">
        <button
          type="button"
          className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
          onClick={() => setPage(1)}
          disabled={safePage <= 1}
        >
          First
        </button>
        <button
          type="button"
          className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
          onClick={() => setPage((prev) => Math.max(1, prev - 1))}
          disabled={safePage <= 1}
        >
          Prev
        </button>
        <span className="px-2 text-slate-600">
          {safePage} / {totalPages}
        </span>
        <button
          type="button"
          className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
          onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
          disabled={safePage >= totalPages}
        >
          Next
        </button>
        <button
          type="button"
          className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
          onClick={() => setPage(totalPages)}
          disabled={safePage >= totalPages}
        >
          Last
        </button>
      </div>
    </section>
  );
}
