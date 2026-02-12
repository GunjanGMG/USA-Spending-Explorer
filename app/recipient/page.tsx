import Link from "next/link";
import {
  extractSocioEconomicStatusesFromSba,
  fetchRecipientTransactions,
  fetchSbaCertificationsByUei
} from "../../lib/usaspending";
import NaicsSummaryClient from "./naics-summary-client";
import RecipientSearchClient from "./recipient-search-client";
import TransactionsTableClient from "./transactions-table-client";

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

type SearchParams = {
  search?: string;
  name?: string;
  uei?: string;
};

export default async function RecipientPage({
  searchParams
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const search = (params.search || params.uei || params.name || "").trim();

  if (!search) {
    return (
      <main className="min-h-screen bg-white p-6 md:p-10">
        <div className="mx-auto max-w-7xl">
          <p className="text-sm text-slate-600">Missing recipient search input.</p>
          <Link href="/" className="mt-4 inline-block text-sm text-[#1a4480] underline">
            Back to award page
          </Link>
        </div>
      </main>
    );
  }

  const [awardsResult, subawardsResult] = await Promise.allSettled([
    fetchRecipientTransactions(search, "awards"),
    fetchRecipientTransactions(search, "subawards")
  ]);

  const awards = awardsResult.status === "fulfilled" ? awardsResult.value : [];
  const subawards = subawardsResult.status === "fulfilled" ? subawardsResult.value : [];
  const transactions = [...awards, ...subawards].sort((a, b) => b.award_amount - a.award_amount);

  const summaryMap = new Map<string, { year: string; naicsCode: string; naicsDescription: string; amount: number; count: number }>();
  for (const tx of transactions) {
    const year = tx.start_date ? String(new Date(tx.start_date).getFullYear()) : "Unknown";
    const naicsCode = tx.naics_code || "Unknown";
    const naicsDescription = tx.naics_description || "Unknown NAICS";
    const key = `${year}::${naicsCode}`;
    const current = summaryMap.get(key) ?? { year, naicsCode, naicsDescription, amount: 0, count: 0 };
    summaryMap.set(key, {
      ...current,
      amount: current.amount + (tx.award_amount || 0),
      count: current.count + 1
    });
  }

  const summaryRows = Array.from(summaryMap.values()).sort((a, b) => {
    if (a.year !== b.year) return b.year.localeCompare(a.year);
    return b.amount - a.amount;
  });

  const recipientName =
    transactions[0]?.recipient_name ||
    params.name ||
    "Recipient";

  const awardsOnly = transactions.filter((tx) => tx.spending_level === "awards");
  const subawardsOnly = transactions.filter((tx) => tx.spending_level === "subawards");
  const totalAmount = transactions.reduce((sum, tx) => sum + (tx.award_amount || 0), 0);
  const awardsTotal = awardsOnly.reduce((sum, tx) => sum + (tx.award_amount || 0), 0);
  const subawardsTotal = subawardsOnly.reduce((sum, tx) => sum + (tx.award_amount || 0), 0);
  const knownStartDates = transactions
    .map((tx) => tx.start_date)
    .filter((value): value is string => Boolean(value))
    .sort();
  const knownEndDates = transactions
    .map((tx) => tx.end_date)
    .filter((value): value is string => Boolean(value))
    .sort();
  const primaryUei =
    params.uei ||
    transactions.find((tx) => tx.recipient_uei)?.recipient_uei ||
    "—";
  const sbaProfile =
    primaryUei !== "—"
      ? await fetchSbaCertificationsByUei(primaryUei).catch(() => null)
      : null;
  const businessCategories = (() => {
    if (!sbaProfile?.business_types) return [];
    if (Array.isArray(sbaProfile.business_types)) return sbaProfile.business_types.filter(Boolean);
    return sbaProfile.business_types
      .split(/[,;/]/g)
      .map((value) => value.trim())
      .filter(Boolean);
  })();
  const activeCerts = (sbaProfile?.certs ?? []).filter(
    (cert) => cert && (cert.active === true || cert.status === "Active")
  );
  const socioEconomicStatuses = extractSocioEconomicStatusesFromSba(sbaProfile);
  const topAgency = (() => {
    const counts = new Map<string, number>();
    for (const tx of transactions) {
      const agency = tx.awarding_agency?.trim();
      if (!agency) continue;
      counts.set(agency, (counts.get(agency) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";
  })();
  const topNaics = summaryRows[0];

  return (
    <main className="min-h-screen bg-white p-6 md:p-10">
      <section className="mx-auto flex w-full max-w-none flex-col gap-8">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Recipient Profile</p>
            <h1 className="mt-2 text-2xl font-semibold text-slate-900">{recipientName}</h1>
            <p className="mt-1 text-sm text-slate-600">Search key: {search}</p>
          </div>
          <Link href="/" className="text-sm text-[#1a4480] underline">
            Back to award page
          </Link>
        </div>

        <RecipientSearchClient initialValue={params.name || params.uei || search} />

        <section className="usaspending-card p-6">
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-600">
            Recipient Profile
          </h2>
          <div className="mt-4 grid gap-4 text-sm md:grid-cols-2 xl:grid-cols-4">
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Recipient UEI</p>
              <p className="mt-1 font-semibold text-slate-900">{primaryUei}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Transactions</p>
              <p className="mt-1 font-semibold text-slate-900">{transactions.length}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Awards</p>
              <p className="mt-1 font-semibold text-slate-900">
                {awardsOnly.length} · {formatMoney(awardsTotal)}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Subawards</p>
              <p className="mt-1 font-semibold text-slate-900">
                {subawardsOnly.length} · {formatMoney(subawardsTotal)}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Total Amount</p>
              <p className="mt-1 font-semibold text-slate-900">{formatMoney(totalAmount)}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Period</p>
              <p className="mt-1 font-semibold text-slate-900">
                {knownStartDates.length ? formatDate(knownStartDates[0]) : "—"} to{" "}
                {knownEndDates.length ? formatDate(knownEndDates[knownEndDates.length - 1]) : "—"}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Top Awarding Agency</p>
              <p className="mt-1 font-semibold text-slate-900">{topAgency}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Top NAICS</p>
              <p className="mt-1 font-semibold text-slate-900">
                {topNaics ? `${topNaics.naicsCode} · ${topNaics.naicsDescription}` : "—"}
              </p>
            </div>
            <div className="md:col-span-2">
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Business Categories</p>
              <p className="mt-1 font-semibold text-slate-900">
                {businessCategories.length ? businessCategories.join(", ") : "—"}
              </p>
            </div>
            <div className="md:col-span-2 xl:col-span-4">
              <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Small Business Certifications</p>
              {activeCerts.length ? (
                <div className="mt-1 space-y-1">
                  {activeCerts.map((cert, index) => (
                    <p key={`${cert.name}-${index}`} className="font-semibold text-slate-900">
                      {cert.name}
                      {cert.entranceDate ? ` · Start ${formatDate(cert.entranceDate)}` : ""}
                      {cert.exitDate ? ` · End ${formatDate(cert.exitDate)}` : ""}
                    </p>
                  ))}
                </div>
              ) : socioEconomicStatuses.length ? (
                <p className="mt-1 font-semibold text-slate-900">{socioEconomicStatuses.join(", ")}</p>
              ) : (
                <p className="mt-1 font-semibold text-slate-900">No active SBA certifications found</p>
              )}
            </div>
          </div>
        </section>

        <NaicsSummaryClient summaryRows={summaryRows} />
        <TransactionsTableClient transactions={transactions} />
      </section>
    </main>
  );
}
