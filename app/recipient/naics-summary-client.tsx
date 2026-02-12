"use client";

import { useMemo, useState } from "react";
import { downloadCsv } from "../../lib/csv";

function formatMoney(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  }).format(value || 0);
}

type SummaryRow = {
  year: string;
  naicsCode: string;
  naicsDescription: string;
  amount: number;
  count: number;
};

const PAGE_SIZES = [25, 50, 100, 200];

export default function NaicsSummaryClient({ summaryRows }: { summaryRows: SummaryRow[] }) {
  const [pageSize, setPageSize] = useState(50);
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(summaryRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return summaryRows.slice(start, start + pageSize);
  }, [summaryRows, safePage, pageSize]);

  return (
    <section className="usaspending-card p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-600">
          Summary by Year and NAICS
        </h2>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                "recipient-summary-by-naics.csv",
                ["Year", "NAICS Code", "NAICS Description", "Transactions", "Total Amount"],
                summaryRows.map((row) => [
                  row.year,
                  row.naicsCode,
                  row.naicsDescription,
                  row.count,
                  formatMoney(row.amount)
                ])
              )
            }
            className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-100"
            title="Export table to CSV"
          >
            ⬇ Export CSV
          </button>
          <label htmlFor="naics-page-size">Rows per page</label>
          <select
            id="naics-page-size"
            value={pageSize}
            onChange={(event) => {
              setPageSize(Number(event.target.value));
              setPage(1);
            }}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-sm text-slate-700"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-2 text-xs text-slate-500">
        {summaryRows.length} results · page {safePage} of {totalPages}
      </div>
      <div className="usaspending-table mt-4 table-scroll w-full">
        <table className="min-w-[900px] w-full border-collapse text-left text-sm">
          <thead>
            <tr>
              <th className="px-4 py-3">Year</th>
              <th className="px-4 py-3">NAICS Code</th>
              <th className="px-4 py-3">NAICS Description</th>
              <th className="px-4 py-3">Transactions</th>
              <th className="px-4 py-3">Total Amount</th>
            </tr>
          </thead>
          <tbody className="text-slate-800">
            {visibleRows.map((row) => (
              <tr key={`${row.year}-${row.naicsCode}`}>
                <td className="px-4 py-3">{row.year}</td>
                <td className="px-4 py-3">{row.naicsCode}</td>
                <td className="px-4 py-3">{row.naicsDescription}</td>
                <td className="px-4 py-3">{row.count}</td>
                <td className="px-4 py-3 font-semibold">{formatMoney(row.amount)}</td>
              </tr>
            ))}
            {!visibleRows.length && (
              <tr>
                <td className="px-4 py-6 text-center text-slate-500" colSpan={5}>
                  No transactions found.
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
