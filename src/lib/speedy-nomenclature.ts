import { z } from "zod";

import { sortOffices, type OfficeRecord } from "@/lib/offices";

const BASE_URL = "https://services.speedy.bg/officesmap_v2";

const USER_AGENT =
  "beepollen-shop/1.0 (+https://github.com/Nik-Kolev/beepollen)";

export const SEARCH_TERMS = [
  ..."абвгдежзийклмнопрстуфхцчшщъьюя",
  ..."abcdefghijklmnopqrstuvwxyz",
  ..."123456789",
];

const searchSchema = z.object({
  success: z.literal(true),
  offices: z.array(z.unknown()),
});

const searchEntrySchema = z.object({
  officeId: z.number().int(),
  officeTypeName: z.string(),
});

const detailsSchema = z.object({
  error: z.unknown(),
  office: z.unknown(),
});

const officeSchema = z.object({
  id: z.number().int(),
  name: z.string().min(1),
  type: z.string(),
  address: z.object({
    siteName: z.string().min(1),
    postCode: z.string().nullable().optional(),
    localAddressString: z.string().nullable().optional(),
    x: z.number().nullable().optional(),
    y: z.number().nullable().optional(),
  }),
  workingTimeFrom: z.string(),
  workingTimeTo: z.string(),
});

export function speedyHours(from: string, to: string): string {
  return from === "00:00" && to === "23:59" ? "Денонощно" : `${from} – ${to}`;
}

export function parseSearchResult(payload: unknown): number[] {
  const parsed = searchSchema.safeParse(payload);

  if (!parsed.success) {
    throw new Error("Speedy searchOffices returned an unrecognised payload");
  }

  return parsed.data.offices.flatMap((entry) => {
    const office = searchEntrySchema.safeParse(entry);

    return office.success && office.data.officeTypeName !== "Автомат"
      ? [office.data.officeId]
      : [];
  });
}

const TOWN_AREAS: Record<string, string> = {
  ВАРНА: "Варненско",
  РУСЕ: "Русенско",
};

export function speedyCity(siteName: string, officeName: string): string {
  const match = /^(.+?)\s*\(([^)]+)\)$/.exec(officeName.trim());
  if (
    !match ||
    match[1].toLocaleLowerCase("bg-BG") !== siteName.toLocaleLowerCase("bg-BG")
  ) {
    return siteName;
  }
  const area = TOWN_AREAS[match[2].toLocaleUpperCase("bg-BG")];
  return area ? `${siteName}, ${area}` : siteName;
}

export function parseOfficeDetails(payload: unknown): OfficeRecord | null {
  const parsed = detailsSchema.safeParse(payload);

  if (!parsed.success) {
    throw new Error("Speedy getOfficeDetails returned an unrecognised payload");
  }

  if (parsed.data.error) return null;

  const office = officeSchema.safeParse(parsed.data.office);

  if (!office.success || office.data.type !== "OFFICE") return null;

  const { address } = office.data;

  return {
    code: String(office.data.id),
    name: office.data.name,
    city: speedyCity(address.siteName, office.data.name),
    postCode: address.postCode || null,
    street: address.localAddressString?.trim() ?? "",
    hours: speedyHours(office.data.workingTimeFrom, office.data.workingTimeTo),
    phone: null,
    location:
      typeof address.y === "number" && typeof address.x === "number"
        ? { lat: address.y, lng: address.x }
        : null,
  };
}

export const SPEEDY_TIMEOUT_MS = 30_000;
const PAUSE_MS = 150;

type Options = {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  pause?: () => Promise<void>;
};

async function readJson(response: Response, what: string): Promise<unknown> {
  if (!response.ok) {
    throw new Error(`Speedy ${what} responded ${response.status}`);
  }

  return response.json();
}

export async function fetchSpeedyOffices({
  fetchImpl = fetch,
  timeoutMs = SPEEDY_TIMEOUT_MS,
  pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS)),
}: Options = {}): Promise<OfficeRecord[]> {
  const ids = new Set<number>();

  for (const term of SEARCH_TERMS) {
    const url = new URL(`${BASE_URL}/api/searchOffices.php`);
    url.search = new URLSearchParams({
      countryId: "100",
      lang: "bg",
      limit: "5000",
      query: term,
    }).toString();

    const response = await fetchImpl(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(timeoutMs),
    });

    for (const id of parseSearchResult(await readJson(response, "search"))) {
      ids.add(id);
    }

    await pause();
  }

  const offices: OfficeRecord[] = [];

  for (const officeId of ids) {
    const response = await fetchImpl(`${BASE_URL}/getOfficeDetails.php`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": USER_AGENT },
      body: JSON.stringify({ officeId }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const office = parseOfficeDetails(await readJson(response, "details"));

    if (office) offices.push(office);

    await pause();
  }

  return sortOffices(offices);
}
