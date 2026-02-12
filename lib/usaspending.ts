export type AwardDetails = {
  award_id: string;
  recipient_name?: string;
  recipient_uei?: string;
  parent_recipient_name?: string;
  parent_recipient_uei?: string;
  recipient_business_categories?: string[];
  recipient_address_line1?: string;
  recipient_city_name?: string;
  recipient_state_code?: string;
  recipient_zip5?: string;
  recipient_zip4?: string;
  recipient_country_name?: string;
  recipient_congressional_code?: string;
  award_amount?: number;
  description?: string;
  awarding_agency?: string;
  funding_agency?: string;
  funding_office_agency?: string;
  funding_subtier_code?: string;
  funding_subtier_name?: string;
  funding_toptier_name?: string;
  award_type?: string;
  naics_code?: string;
  naics_description?: string;
  pop_start_date?: string;
  pop_end_date?: string;
  pop_potential_end_date?: string;
};

export type SubawardRecord = {
  id?: number | string;
  subaward_id?: string;
  recipient_name?: string;
  subawardee_name?: string;
  subawardee_legal_business_name?: string;
  uei?: string;
  subawardee_uei?: string;
  amount?: number;
  subaward_amount?: number;
  action_date?: string;
  subaward_action_date?: string;
  description?: string;
  subaward_description?: string;
  socio_economic_status?: string | string[];
  socio_economic_statuses?: string[];
  sub_business_type?: string | string[];
  business_types?: string[];
};

export type SbaCertification = {
  name: string;
  active?: boolean;
  status?: string;
  entranceDate?: string;
  exitDate?: string;
};

export type SbaSearchResult = {
  legal_business_name?: string;
  dba_name?: string;
  uei?: string;
  cage_code?: string;
  certs?: SbaCertification[];
  business_types?: string[] | string;
  sba_lookup?: "matched" | "no-match" | "no-uei";
  active_8a_boolean?: boolean;
  active_8a_jv_boolean?: boolean;
  active_hz_boolean?: boolean;
  active_wosb_boolean?: boolean;
  active_edwosb_boolean?: boolean;
  active_vosb_boolean?: boolean;
  active_sdvosb_boolean?: boolean;
};

export type SubawardResponse = {
  results?: SubawardRecord[];
  page_metadata?: {
    total?: number;
    page?: number;
    hasNext?: boolean;
  };
  total?: number;
};

const DEFAULT_AWARD_ENDPOINT = "https://api.usaspending.gov/api/v2/awards/";
const DEFAULT_SUBAWARDS_ENDPOINT = "https://api.usaspending.gov/api/v2/subawards/";
const DEFAULT_TRANSACTIONS_ENDPOINT = "https://api.usaspending.gov/api/v2/transactions/";
const DEFAULT_SPENDING_BY_AWARD_ENDPOINT = "https://api.usaspending.gov/api/v2/search/spending_by_award/";
const DEFAULT_SAM_ENTITY_ENDPOINT = "/api/sam";
const DEFAULT_SBA_SEARCH_ENDPOINT = "https://search.certifications.sba.gov/_api/v2/search";

export function parseAwardId(awardUrl: string): string | null {
  try {
    const url = new URL(awardUrl.trim());
    const segments = url.pathname.split("/").filter(Boolean);
    const awardIndex = segments.indexOf("award");
    if (awardIndex === -1) return null;
    const awardId = segments[awardIndex + 1];
    return awardId ? decodeURIComponent(awardId) : null;
  } catch {
    return null;
  }
}

function buildAwardEndpoint(awardId: string): string {
  const override = process.env.NEXT_PUBLIC_USASPENDING_AWARD_ENDPOINT;
  const base = override?.trim() || DEFAULT_AWARD_ENDPOINT;
  if (base.includes("{award_id}")) {
    return base.replace("{award_id}", encodeURIComponent(awardId));
  }
  return `${base.replace(/\/+$/, "")}/${encodeURIComponent(awardId)}/`;
}

function buildSubawardsEndpoint(): string {
  const override = process.env.NEXT_PUBLIC_USASPENDING_SUBAWARDS_ENDPOINT;
  return (override?.trim() || DEFAULT_SUBAWARDS_ENDPOINT).replace(/\/+$/, "") + "/";
}

export async function fetchAwardDetails(awardId: string): Promise<AwardDetails> {
  const endpoint = buildAwardEndpoint(awardId);
  const response = await fetch(endpoint, {
    method: "GET",
    headers: { "Content-Type": "application/json" }
  });
  if (!response.ok) {
    throw new Error(`Award details request failed (${response.status}).`);
  }
  const data = (await response.json()) as Record<string, unknown>;
  const recipient = data.recipient as Record<string, unknown> | undefined;
  const recipientLocation = recipient?.location as Record<string, unknown> | undefined;
  const recipientLocationFlat = data.recipient_location as Record<string, unknown> | undefined;
  const fundingAgency = data.funding_agency as Record<string, unknown> | undefined;
  const fundingAgencyToptier = fundingAgency?.toptier_agency as Record<string, unknown> | undefined;
  const fundingAgencySubtier = fundingAgency?.subtier_agency as Record<string, unknown> | undefined;
  const awardingAgency = data.awarding_agency as Record<string, unknown> | undefined;
  const naics = data.naics as Record<string, unknown> | undefined;
  const primeAward = data.prime_award as Record<string, unknown> | undefined;
  const latestContract = data.latest_transaction_contract_data as Record<string, unknown> | undefined;
  const read = (...values: unknown[]): string | undefined => {
    for (const value of values) {
      if (typeof value === "string" && value.trim()) return value;
    }
    return undefined;
  };
  return {
    award_id: awardId,
    recipient_name: read(
      data.recipient_name,
      recipient?.recipient_name,
      recipient?.recipient_name_raw,
      primeAward?.recipient_name
    ),
    recipient_uei: read(
      data.recipient_uei,
      recipient?.recipient_uei,
      recipient?.uei
    ),
    parent_recipient_name: read(
      data.parent_recipient_name,
      recipient?.parent_recipient_name
    ),
    parent_recipient_uei: read(
      data.parent_recipient_uei,
      recipient?.parent_recipient_uei
    ),
    recipient_business_categories: Array.isArray(recipient?.business_categories)
      ? (recipient.business_categories as string[]).filter(Boolean)
      : [],
    recipient_address_line1: read(
      recipientLocation?.address_line1,
      recipientLocationFlat?.address_line1
    ),
    recipient_city_name: read(
      recipientLocation?.city_name,
      recipientLocationFlat?.city_name
    ),
    recipient_state_code: read(
      recipientLocation?.state_code,
      recipientLocationFlat?.state_code
    ),
    recipient_zip5: read(
      recipientLocation?.zip5,
      recipientLocationFlat?.zip5
    ),
    recipient_zip4: read(
      recipientLocation?.zip4,
      recipientLocationFlat?.zip4
    ),
    recipient_country_name: read(
      recipientLocation?.country_name,
      recipientLocationFlat?.country_name
    ),
    recipient_congressional_code: read(
      recipientLocation?.congressional_code,
      recipientLocationFlat?.congressional_code
    ),
    award_amount: Number(data.award_amount ?? data.total_obligation ?? data.total_outlay ?? 0),
    description: read(data.description, data.award_description, primeAward?.description),
    awarding_agency: read(
      fundingAgency?.office_agency_name,
      awardingAgency?.office_agency_name,
      fundingAgencyToptier?.name,
      fundingAgencySubtier?.name,
      data.funding_agency_name,
      data.awarding_agency_name,
      awardingAgency?.agency_name,
      awardingAgency?.name,
      awardingAgency?.subtier_name,
      awardingAgency?.toptier_name,
      data.agency_name,
      primeAward?.awarding_agency_name
    ),
    funding_agency: read(
      fundingAgencySubtier?.name,
      data.funding_agency_name,
      fundingAgency?.agency_name,
      fundingAgency?.name,
      fundingAgency?.subtier_name,
      fundingAgency?.toptier_name,
      primeAward?.funding_agency_name
    ),
    funding_office_agency: read(
      fundingAgency?.office_agency_name,
      awardingAgency?.office_agency_name
    ),
    funding_subtier_code: read(
      fundingAgencySubtier?.code,
      fundingAgency?.["subtier_code"],
      fundingAgency?.["code"]
    ),
    funding_subtier_name: read(
      fundingAgencySubtier?.["name"],
      fundingAgency?.subtier_name
    ),
    funding_toptier_name: read(
      fundingAgencyToptier?.["name"],
      fundingAgency?.toptier_name
    ),
    award_type: read(data.award_type, data.category, primeAward?.award_type),
    naics_code:
      read(
        latestContract?.naics,
        data.naics_code,
        naics?.naics_code,
        primeAward?.naics_code
      ),
    naics_description:
      read(
        latestContract?.naics_description,
        data.naics_description,
        naics?.naics_description,
        primeAward?.naics_description
      ),
    pop_start_date: read(
      (data.period_of_performance as Record<string, unknown> | undefined)?.start_date,
      data.pop_start_date,
      primeAward?.period_of_performance_start_date
    ),
    pop_end_date: read(
      (data.period_of_performance as Record<string, unknown> | undefined)?.end_date,
      data.pop_end_date,
      primeAward?.period_of_performance_current_end_date
    ),
    pop_potential_end_date: read(
      (data.period_of_performance as Record<string, unknown> | undefined)?.potential_end_date,
      data.pop_potential_end_date,
      primeAward?.period_of_performance_potential_end_date
    )
  };
}

export async function fetchSubawards(awardId: string, limit = 100): Promise<SubawardResponse> {
  const endpoint = buildSubawardsEndpoint();
  let page = 1;
  let hasNext = true;
  const allResults: SubawardRecord[] = [];
  let total: number | undefined;

  while (hasNext) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        award_id: awardId,
        page,
        limit,
        sort: "amount",
        order: "desc"
      })
    });
    if (!response.ok) {
      throw new Error(`Subawards request failed (${response.status}).`);
    }
    const payload = (await response.json()) as SubawardResponse;
    if (payload.results?.length) {
      allResults.push(...payload.results);
    }
    total = payload.page_metadata?.total ?? payload.total ?? total;
    hasNext = Boolean(payload.page_metadata?.hasNext);
    page += 1;
    if (!payload.page_metadata) {
      hasNext = false;
    }
  }

  return {
    results: allResults,
    page_metadata: {
      total: total ?? allResults.length,
      page: 1,
      hasNext: false
    },
    total: total ?? allResults.length
  };
}

export type TransactionRecord = {
  action_date?: string;
  federal_action_obligation?: number;
};

export type TransactionsResponse = {
  results?: TransactionRecord[];
  page_metadata?: {
    hasNext?: boolean;
    page?: number;
  };
};

export type RecipientTransaction = {
  internal_id?: number | string;
  generated_internal_id?: string;
  award_generated_id?: string;
  award_id: string;
  sub_award_id?: string;
  recipient_name: string;
  recipient_uei?: string;
  award_amount: number;
  total_outlays?: number;
  description?: string;
  contract_award_type?: string;
  awarding_agency?: string;
  awarding_sub_agency?: string;
  start_date?: string;
  end_date?: string;
  naics_code?: string;
  naics_description?: string;
  spending_level: "awards" | "subawards";
};

type SpendingByAwardPageResponse = {
  results?: Array<Record<string, unknown>>;
  page_metadata?: {
    page?: number;
    hasNext?: boolean;
    last_record_unique_id?: number | string;
    last_record_sort_value?: string;
  };
};

export async function fetchPrimeTransactions(awardId: string, limit = 5000): Promise<TransactionsResponse> {
  const endpoint = process.env.NEXT_PUBLIC_USASPENDING_TRANSACTIONS_ENDPOINT?.trim() || DEFAULT_TRANSACTIONS_ENDPOINT;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      award_id: awardId,
      page: 1,
      sort: "federal_action_obligation",
      order: "asc",
      limit
    })
  });
  if (!response.ok) {
    throw new Error(`Transactions request failed (${response.status}).`);
  }
  return (await response.json()) as TransactionsResponse;
}

function parseSpendingByAwardRow(
  row: Record<string, unknown>,
  spendingLevel: "awards" | "subawards"
): RecipientTransaction {
  const naics = row["NAICS"] as Record<string, unknown> | undefined;
  if (spendingLevel === "subawards") {
    return {
      internal_id: (row.internal_id as number | string | undefined) ?? (row["internal_id"] as number | string | undefined),
      generated_internal_id: row.generated_internal_id as string | undefined,
      award_generated_id: row["prime_award_generated_internal_id"] as string | undefined,
      award_id: (row["Prime Award ID"] as string) ?? "",
      sub_award_id: row["Sub-Award ID"] as string | undefined,
      recipient_name: (row["Sub-Awardee Name"] as string) ?? (row["Recipient Name"] as string) ?? "",
      recipient_uei: (row["Sub-Recipient UEI"] as string) ?? (row["Recipient UEI"] as string) ?? undefined,
      award_amount: Number(row["Sub-Award Amount"] ?? 0) || 0,
      total_outlays: Number(row["Total Outlays"] ?? 0) || 0,
      description: row["Sub-Award Description"] as string | undefined,
      contract_award_type: row["Sub-Award Type"] as string | undefined,
      awarding_agency: row["Awarding Agency"] as string | undefined,
      awarding_sub_agency: row["Awarding Sub Agency"] as string | undefined,
      start_date: row["Sub-Award Date"] as string | undefined,
      end_date: row["End Date"] as string | undefined,
      naics_code: naics?.code as string | undefined,
      naics_description: naics?.description as string | undefined,
      spending_level: spendingLevel
    };
  }
  return {
    internal_id: (row.internal_id as number | string | undefined) ?? (row["internal_id"] as number | string | undefined),
    generated_internal_id: row.generated_internal_id as string | undefined,
    award_generated_id:
      (row.generated_internal_id as string | undefined) ??
      (row["generated_internal_id"] as string | undefined),
    award_id: (row["Award ID"] as string) ?? "",
    recipient_name: (row["Recipient Name"] as string) ?? "",
    recipient_uei: row["Recipient UEI"] as string | undefined,
    award_amount: Number(row["Award Amount"] ?? 0) || 0,
    total_outlays: Number(row["Total Outlays"] ?? 0) || 0,
    description: row["Description"] as string | undefined,
    contract_award_type: row["Contract Award Type"] as string | undefined,
    awarding_agency: row["Awarding Agency"] as string | undefined,
    awarding_sub_agency: row["Awarding Sub Agency"] as string | undefined,
    start_date: row["Start Date"] as string | undefined,
    end_date: row["End Date"] as string | undefined,
    naics_code: naics?.code as string | undefined,
    naics_description: naics?.description as string | undefined,
    spending_level: spendingLevel
  };
}

export async function fetchRecipientTransactions(
  recipientSearchText: string,
  spendingLevel: "awards" | "subawards" = "awards",
  limit = 100
): Promise<RecipientTransaction[]> {
  const endpoint =
    process.env.NEXT_PUBLIC_USASPENDING_SPENDING_BY_AWARD_ENDPOINT?.trim() || DEFAULT_SPENDING_BY_AWARD_ENDPOINT;
  const results: RecipientTransaction[] = [];
  let page = 1;
  let hasNext = true;

  while (hasNext) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filters: {
          time_period: [{ start_date: "2007-10-01", end_date: "2026-09-30" }],
          award_type_codes:
            spendingLevel === "subawards"
              ? ["A", "B", "C", "D", "IDV_A", "IDV_B", "IDV_B_A", "IDV_B_B", "IDV_B_C", "IDV_C", "IDV_D", "IDV_E"]
              : ["A", "B", "C", "D"],
          recipient_search_text: [recipientSearchText]
        },
        page,
        limit,
        sort: spendingLevel === "subawards" ? "Sub-Award Amount" : "Award Amount",
        order: "desc",
        auditTrail: "Results Table - Spending by award search",
        fields: [
          ...(spendingLevel === "subawards"
            ? [
                "Sub-Award ID",
                "Sub-Awardee Name",
                "Sub-Award Amount",
                "Sub-Award Date",
                "Sub-Award Description",
                "Sub-Recipient UEI",
                "Sub-Recipient Location",
                "Sub-Award Primary Place of Performance",
                "Sub-Award Type",
                "Prime Award ID",
                "Prime Recipient Name",
                "Prime Award Recipient UEI",
                "Awarding Agency",
                "Awarding Sub Agency",
                "NAICS",
                "PSC",
                "recipient_id",
                "prime_award_recipient_id"
              ]
            : [
                "Award ID",
                "Recipient Name",
                "Award Amount",
                "Total Outlays",
                "Description",
                "Contract Award Type",
                "Recipient UEI",
                "Recipient Location",
                "Primary Place of Performance",
                "Awarding Agency",
                "Awarding Sub Agency",
                "Start Date",
                "End Date",
                "NAICS",
                "PSC",
                "recipient_id",
                "prime_award_recipient_id"
              ])
        ],
        spending_level: spendingLevel
      })
    });
    if (!response.ok) {
      throw new Error(`Spending by award request failed (${response.status}).`);
    }
    const payload = (await response.json()) as SpendingByAwardPageResponse;
    for (const row of payload.results ?? []) {
      results.push(parseSpendingByAwardRow(row, spendingLevel));
    }
    hasNext = Boolean(payload.page_metadata?.hasNext);
    page += 1;
  }

  return results;
}

function normalizeEntityName(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isUei(value: string): boolean {
  return /^[A-Z0-9]{12}$/i.test(value.trim());
}

function extractEntityField(result: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = result[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  const entity = result.entityRegistration;
  if (entity && typeof entity === "object") {
    for (const key of keys) {
      const value = (entity as Record<string, unknown>)[key];
      if (typeof value === "string" && value.trim()) return value;
    }
  }
  return undefined;
}

function extractBusinessTypes(result: Record<string, unknown>): string[] {
  const candidates: Array<string | string[] | undefined> = [];
  const raw = result.businessTypes ?? result.businessType ?? result.sbaBusinessTypes;
  if (typeof raw === "string" || Array.isArray(raw)) candidates.push(raw as string | string[]);
  const entity = result.entityRegistration;
  if (entity && typeof entity === "object") {
    const entityRaw =
      (entity as Record<string, unknown>).businessTypes ??
      (entity as Record<string, unknown>).businessType ??
      (entity as Record<string, unknown>).sbaBusinessTypes;
    if (typeof entityRaw === "string" || Array.isArray(entityRaw)) candidates.push(entityRaw as string | string[]);
  }
  return candidates
    .flatMap((value) => (Array.isArray(value) ? value : value.split(/[,;/]/g)))
    .map((value) => value.trim())
    .filter(Boolean);
}

export async function fetchSamEntityByText(searchTerm: string): Promise<SbaSearchResult | null> {
  const endpoint = process.env.NEXT_PUBLIC_SAM_ENTITY_ENDPOINT?.trim() || DEFAULT_SAM_ENTITY_ENDPOINT;
  const url = endpoint.startsWith("http")
    ? new URL(endpoint)
    : new URL(endpoint, "http://localhost");
  url.searchParams.set("text", searchTerm);
  const response = await fetch(endpoint.startsWith("http") ? url.toString() : `${endpoint}?${url.searchParams.toString()}`, {
    method: "GET",
    headers: { "Content-Type": "application/json" }
  });
  if (!response.ok) {
    throw new Error(`SAM entity request failed (${response.status}).`);
  }
  const payload = (await response.json()) as
    | Record<string, unknown>[]
    | {
        entityData?: Record<string, unknown>[];
        results?: Record<string, unknown>[];
      };
  const results = Array.isArray(payload)
    ? payload
    : payload.entityData ?? payload.results ?? [];
  if (!results.length) return null;

  if (isUei(searchTerm)) {
    const exact = results.find((result) => {
      const uei = extractEntityField(result, ["uei", "ueiSAM", "ueiSam"]);
      return uei?.toUpperCase() === searchTerm.toUpperCase();
    });
    if (!exact) return null;
    return {
      legal_business_name: extractEntityField(exact, ["legalBusinessName", "legalBusinessNameValue"]),
      dba_name: extractEntityField(exact, ["dbaName", "doingBusinessAsName"]),
      uei: extractEntityField(exact, ["uei", "ueiSAM", "ueiSam"]),
      cage_code: extractEntityField(exact, ["cageCode", "cage"]),
      business_types: extractBusinessTypes(exact)
    };
  }

  const normalizedTerm = normalizeEntityName(searchTerm);
  const exact = results.find((result) => {
    const legalRaw = extractEntityField(result, ["legalBusinessName", "legalBusinessNameValue"]) ?? "";
    const dbaRaw = extractEntityField(result, ["dbaName", "doingBusinessAsName"]) ?? "";
    const legal = legalRaw ? normalizeEntityName(legalRaw) : "";
    const dba = dbaRaw ? normalizeEntityName(dbaRaw) : "";
    return legal === normalizedTerm || dba === normalizedTerm;
  });

  if (!exact) return null;
  return {
    legal_business_name: extractEntityField(exact, ["legalBusinessName", "legalBusinessNameValue"]),
    dba_name: extractEntityField(exact, ["dbaName", "doingBusinessAsName"]),
    uei: extractEntityField(exact, ["uei", "ueiSAM", "ueiSam"]),
    cage_code: extractEntityField(exact, ["cageCode", "cage"]),
    business_types: extractBusinessTypes(exact)
  };
}

export async function fetchSbaCertificationsByUei(uei: string): Promise<SbaSearchResult | null> {
  const endpoint = process.env.NEXT_PUBLIC_SBA_SEARCH_ENDPOINT?.trim() || DEFAULT_SBA_SEARCH_ENDPOINT;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      searchProfiles: { searchTerm: uei },
      location: { states: [], zipCodes: [], counties: [], districts: [], msas: [] },
      sbaCertifications: { activeCerts: [], isPreviousCert: false, operatorType: "Or" },
      naics: { codes: [], isPrimary: false, operatorType: "Or" },
      selfCertifications: { certifications: [], operatorType: "Or" },
      keywords: { list: [], operatorType: "Or" },
      lastUpdated: { date: { label: "Anytime", value: "anytime" } },
      samStatus: { isActiveSAM: false },
      qualityAssuranceStandards: { qas: [] },
      bondingLevels: {
        constructionIndividual: "",
        constructionAggregate: "",
        serviceIndividual: "",
        serviceAggregate: ""
      },
      businessSize: { relationOperator: "at-least", numberOfEmployees: "" },
      annualRevenue: { relationOperator: "at-least", annualGrossRevenue: "" },
      entityDetailId: ""
    })
  });
  if (!response.ok) {
    throw new Error(`SBA search request failed (${response.status}).`);
  }
  const payload = (await response.json()) as { results?: SbaSearchResult[] };
  const results = payload.results ?? [];
  if (!results.length) return null;
  const exact = results.find((result) => (result.uei ?? "").toUpperCase() === uei.toUpperCase());
  return exact ?? null;
}

const SOCIO_ECONOMIC_LABELS = [
  { label: "8(a) or 8(a) Joint Venture", match: /\b8\(a\)\b/i },
  { label: "HUBZone", match: /hub ?zone/i },
  { label: "Women-Owned Small Business (WOSB)", match: /\bwosb\b|women[- ]owned/i },
  {
    label: "Economically-Disadvantaged Women-Owned Small Business (EDWOSB)",
    match: /edwosb|economically[- ]disadvantaged/i
  },
  { label: "Veteran-Owned Small Business (VOSB)", match: /\bvosb\b|veteran[- ]owned/i },
  { label: "Service-Disabled Veteran-Owned Small Business (SDVOSB)", match: /sdvosb|service[- ]disabled/i }
];

export function extractSocioEconomicStatusesFromSba(result: SbaSearchResult | null): string[] {
  if (!result) return [];
  const hits = new Set<string>();
  if (result.active_8a_boolean || result.active_8a_jv_boolean) {
    hits.add("8(a) or 8(a) Joint Venture");
  }
  if (result.active_hz_boolean) hits.add("HUBZone");
  if (result.active_wosb_boolean) hits.add("Women-Owned Small Business (WOSB)");
  if (result.active_edwosb_boolean) hits.add("Economically-Disadvantaged Women-Owned Small Business (EDWOSB)");
  if (result.active_vosb_boolean) hits.add("Veteran-Owned Small Business (VOSB)");
  if (result.active_sdvosb_boolean) hits.add("Service-Disabled Veteran-Owned Small Business (SDVOSB)");

  if (result.certs?.length) {
    for (const cert of result.certs) {
      if (!cert?.name) continue;
      const isActive = cert.active === true || cert.status === "Active";
      if (!isActive) continue;
      for (const label of SOCIO_ECONOMIC_LABELS) {
        if (label.match.test(cert.name)) hits.add(label.label);
      }
    }
  }

  const businessTypes = result.business_types
    ? Array.isArray(result.business_types)
      ? result.business_types
      : result.business_types.split(/[,;/]/g)
    : [];
  for (const entry of businessTypes.map((value) => value.trim()).filter(Boolean)) {
    for (const label of SOCIO_ECONOMIC_LABELS) {
      if (label.match.test(entry)) hits.add(label.label);
    }
  }

  return Array.from(hits);
}

export function extractSocioEconomicStatuses(record: SubawardRecord): string[] {
  const raw: string[] = [];
  const candidates: Array<string | string[] | undefined> = [
    record.socio_economic_status,
    record.socio_economic_statuses,
    record.sub_business_type,
    record.business_types
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    if (Array.isArray(candidate)) {
      raw.push(...candidate.filter(Boolean));
    } else {
      raw.push(candidate);
    }
  }

  const normalized = raw
    .flatMap((entry) => entry.split(/[,;/]/g))
    .map((entry) => entry.trim())
    .filter(Boolean);

  const hits = new Set<string>();
  for (const entry of normalized) {
    for (const label of SOCIO_ECONOMIC_LABELS) {
      if (label.match.test(entry)) {
        hits.add(label.label);
      }
    }
  }

  return hits.size ? Array.from(hits) : [];
}

export function getSubawardAmount(record: SubawardRecord): number {
  const value = record.amount ?? record.subaward_amount ?? 0;
  return Number(value) || 0;
}

export function getSubawardId(record: SubawardRecord): string {
  if (record.subaward_id) return record.subaward_id;
  if (record.id !== undefined) return String(record.id);
  return "—";
}

export function getSubawardRecipient(record: SubawardRecord): string {
  return record.recipient_name || record.subawardee_name || record.subawardee_legal_business_name || "—";
}

export function getSubawardUei(record: SubawardRecord): string {
  return record.uei || record.subawardee_uei || "—";
}

export function getSubawardActionDate(record: SubawardRecord): string {
  return record.action_date || record.subaward_action_date || "—";
}

export function getSubawardDescription(record: SubawardRecord): string {
  return record.description || record.subaward_description || "—";
}
