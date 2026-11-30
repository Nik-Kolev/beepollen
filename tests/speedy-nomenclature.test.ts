import assert from "node:assert/strict";
import { test } from "node:test";

import {
  fetchSpeedyOffices,
  parseOfficeDetails,
  parseSearchResult,
  SEARCH_TERMS,
  speedyHours,
} from "@/lib/speedy-nomenclature";

function rawOffice(overrides: Record<string, unknown> = {}) {
  return {
    id: 17,
    name: "АСЕНОВГРАД",
    type: "OFFICE",
    address: {
      siteName: "Асеновград",
      postCode: "4230",
      localAddressString: "ул. Гоце Делчев No 9А",
      x: 24.869962,
      y: 42.008011,
    },
    workingTimeFrom: "09:00",
    workingTimeTo: "18:30",
    ...overrides,
  };
}

function details(office: unknown) {
  return { error: null, office };
}

test("maps an office's details into the shape the snapshot stores", () => {
  assert.deepEqual(parseOfficeDetails(details(rawOffice())), {
    code: "17",
    name: "АСЕНОВГРАД",
    city: "Асеновград",
    postCode: "4230",
    street: "ул. Гоце Делчев No 9А",
    hours: "09:00 – 18:30",
    phone: null,
    location: { lat: 42.008011, lng: 24.869962 },
  });
});

test("keeps an office with no coordinates or post code, off the map", () => {
  const office = parseOfficeDetails(
    details(
      rawOffice({
        address: {
          siteName: "Асеновград",
          postCode: null,
          localAddressString: "ул. Гоце Делчев No 9А",
          x: null,
          y: null,
        },
      }),
    ),
  );

  assert.equal(office?.location, null);
  assert.equal(office?.postCode, null);
});

test("drops an office Speedy answers with an error, a locker, or a malformed record", () => {
  assert.equal(parseOfficeDetails({ error: "gone", office: null }), null);
  assert.equal(parseOfficeDetails(details(rawOffice({ type: "APT" }))), null);
  assert.equal(parseOfficeDetails(details({ id: "17" })), null);
});

test("throws on a details payload that is not Speedy's shape", () => {
  assert.throws(() => parseOfficeDetails(null), /unrecognised payload/);
  assert.throws(() => parseOfficeDetails({}), /unrecognised payload/);
  assert.throws(
    () => parseOfficeDetails({ data: rawOffice() }),
    /unrecognised payload/,
  );
});

test("lists the ids of offices from a search, leaving automats and malformed entries out", () => {
  const ids = parseSearchResult({
    success: true,
    offices: [
      { officeId: 17, officeTypeName: "Офис" },
      { officeId: 900, officeTypeName: "Автомат" },
      { officeId: "x" },
      null,
      { officeId: 190, officeTypeName: "Офис" },
    ],
  });

  assert.deepEqual(ids, [17, 190]);
});

test("throws on a search Speedy did not answer with success", () => {
  assert.throws(
    () =>
      parseSearchResult({
        success: false,
        offices: [],
        error: "Search query is empty",
      }),
    /unrecognised payload/,
  );
});

test("never searches for 0, which Speedy reads as an empty query", () => {
  assert.equal(SEARCH_TERMS.includes("0"), false);
});

test("reads a round-the-clock window as Денонощно", () => {
  assert.equal(speedyHours("00:00", "23:59"), "Денонощно");
  assert.equal(speedyHours("09:00", "18:30"), "09:00 – 18:30");
});

function fakeSpeedy(
  searches: Record<string, number[]>,
  offices: Record<number, unknown>,
) {
  const detailCalls: number[] = [];

  const fetchImpl = (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    const url = new URL(String(input));

    if (url.pathname.endsWith("/api/searchOffices.php")) {
      const ids = searches[url.searchParams.get("query") ?? ""] ?? [];

      return Response.json({
        success: true,
        offices: ids.map((officeId) => ({ officeId, officeTypeName: "Офис" })),
      });
    }

    const { officeId } = JSON.parse(String(init?.body)) as {
      officeId: number;
    };
    detailCalls.push(officeId);

    return Response.json(
      officeId in offices
        ? details(offices[officeId])
        : { error: "not found", office: null },
    );
  }) as typeof fetch;

  return { fetchImpl, detailCalls };
}

test("asks for each office's details once, however many searches found it, and sorts the list", async () => {
  const { fetchImpl, detailCalls } = fakeSpeedy(
    { а: [55, 17], о: [17, 404], я: [55] },
    {
      17: rawOffice(),
      55: rawOffice({
        id: 55,
        name: "ЯМБОЛ - ОФИС",
        address: {
          siteName: "Ямбол",
          postCode: "8600",
          localAddressString: "ул. Търговска 1",
          x: 26.5,
          y: 42.48,
        },
      }),
    },
  );

  const offices = await fetchSpeedyOffices({
    fetchImpl,
    pause: async () => {},
  });

  assert.deepEqual(detailCalls.toSorted(), [17, 404, 55].toSorted());
  assert.deepEqual(
    offices.map((office) => office.code),
    ["17", "55"],
  );
});

test("fails the whole sync when Speedy answers an error status", async () => {
  const fetchImpl = (async () =>
    new Response("down", { status: 503 })) as typeof fetch;

  await assert.rejects(
    fetchSpeedyOffices({ fetchImpl, pause: async () => {} }),
    /Speedy search responded 503/,
  );
});

test("fails the whole sync, rather than dropping the office, when its details answer an error status", async () => {
  const { fetchImpl: search } = fakeSpeedy({ а: [17] }, {});
  const fetchImpl = (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) =>
    String(input).endsWith("/getOfficeDetails.php")
      ? new Response("down", { status: 503 })
      : search(input, init)) as typeof fetch;

  await assert.rejects(
    fetchSpeedyOffices({ fetchImpl, pause: async () => {} }),
    /Speedy details responded 503/,
  );
});

test("a request Speedy never answers is abandoned at its timeout", async () => {
  const silent = ((_input: string | URL | Request, init?: RequestInit) =>
    new Promise<Response>((_, reject) => {
      const openSocket = setTimeout(() => {}, 5_000);
      init?.signal?.addEventListener("abort", () => {
        clearTimeout(openSocket);
        reject(init.signal?.reason);
      });
    })) as typeof fetch;

  await assert.rejects(
    fetchSpeedyOffices({
      fetchImpl: silent,
      timeoutMs: 20,
      pause: async () => {},
    }),
    { name: "TimeoutError" },
  );
});
