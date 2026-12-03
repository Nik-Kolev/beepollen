import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, beforeEach, test } from "node:test";

import {
  sendComplaintEmails,
  sendFiledComplaintEmails,
} from "@/lib/complaint-emails";
import {
  COMPLAINT_REFUSED,
  complaintSummaryError,
  INCOMPLETE_COMPLAINT,
} from "@/lib/complaint-messages";
import { complaintPayload } from "@/lib/complaint-payload";
import {
  COMPLAINT_EMAIL_CAPS,
  COMPLAINT_RATE_LIMIT,
  fileComplaint,
  publicComplaintResult,
} from "@/lib/complaints";
import {
  complaintReceivedEmail,
  ownerComplaintEmail,
} from "@/lib/email/templates";
import type { Outgoing } from "@/lib/email/transport";
import prisma from "@/lib/prisma";
import { resetRateLimits } from "@/lib/rate-limit";

beforeEach(() => {
  resetRateLimits();
});

after(async () => {
  resetRateLimits();
  await prisma.$disconnect();
});

const PRODUCT = "pchelen-prashets-500g";

function validComplaint(overrides: Record<string, unknown> = {}) {
  return {
    product: PRODUCT,
    reference: "bp2409261",
    name: "Иван Иванов",
    email: `complaint-${randomUUID()}@example.com`,
    phone: "0888 123 456",
    address: "гр. Попово, ул. Липа 1",
    description: "Пакетът пристигна разкъсан и прашецът беше влажен.",
    remedy: "REPLACE",
    ...overrides,
  };
}

function complaintsFrom(email: string) {
  return prisma.complaint.count({ where: { email } });
}

test("a valid complaint is written to the register with the product's own name and the buyer's details", async () => {
  const input = validComplaint();
  const now = new Date("2026-11-29T10:00:00Z");

  const result = await fileComplaint(input, null, now);

  assert.equal(result.ok, true);
  if (!result.ok) throw new Error("unreachable");

  const product = await prisma.product.findUniqueOrThrow({
    where: { slug: PRODUCT },
    select: { id: true, name: true },
  });
  const stored = await prisma.complaint.findUniqueOrThrow({
    where: { id: result.number },
  });

  assert.deepEqual(result, {
    ok: true,
    number: stored.id,
    goods: product.name,
    createdAt: now,
    notify: true,
  });
  assert.equal(stored.productId, product.id);
  assert.equal(stored.goods, product.name);
  assert.equal(stored.orderReference, "BP2409261");
  assert.equal(stored.name, "Иван Иванов");
  assert.equal(stored.email, input.email);
  assert.equal(stored.phone, "+359888123456");
  assert.equal(stored.address, "гр. Попово, ул. Липа 1");
  assert.equal(stored.remedy, "REPLACE");
  assert.equal(stored.upheldAt, null);
  assert.equal(stored.rejectedAt, null);
});

test("each complaint gets the next number in the register", async () => {
  const first = await fileComplaint(validComplaint(), null);
  const second = await fileComplaint(validComplaint(), null);

  assert.equal(first.ok && second.ok, true);
  if (!first.ok || !second.ok) throw new Error("unreachable");
  assert.ok(second.number > first.number);
});

test("the order number is optional, and a blank one is stored as none", async () => {
  const blank = validComplaint({ reference: "  " });
  const missing = validComplaint({ reference: undefined });

  for (const input of [blank, missing]) {
    const result = await fileComplaint(input, null);
    assert.equal(result.ok, true);
    if (!result.ok) throw new Error("unreachable");

    const stored = await prisma.complaint.findUniqueOrThrow({
      where: { id: result.number },
      select: { orderReference: true },
    });
    assert.equal(stored.orderReference, null);
  }
});

test("invalid fields are named and nothing is written", async () => {
  const input = validComplaint({
    reference: "12345",
    phone: "123",
    address: "",
    description: "лошо",
    remedy: "REPAIR",
  });

  const result = await fileComplaint(input, null);

  assert.deepEqual(result, {
    ok: false,
    code: "VALIDATION_ERROR",
    fields: ["reference", "phone", "address", "description", "remedy"],
  });
  assert.equal(await complaintsFrom(input.email as string), 0);
});

test("a price reduction is no longer offered, so asking for one is refused as an invalid field", async () => {
  const input = validComplaint({ remedy: "PRICE_REDUCTION" });

  const result = await fileComplaint(input, null);

  assert.deepEqual(result, {
    ok: false,
    code: "VALIDATION_ERROR",
    fields: ["remedy"],
  });
  assert.equal(await complaintsFrom(input.email as string), 0);
});

test("a product the catalogue does not hold is refused as an invalid field", async () => {
  const input = validComplaint({ product: "med-akatsiev-1kg" });

  const result = await fileComplaint(input, null);

  assert.deepEqual(result, {
    ok: false,
    code: "VALIDATION_ERROR",
    fields: ["product"],
  });
  assert.equal(await complaintsFrom(input.email as string), 0);
});

test("a filled honeypot is refused like the rate limit, and nothing is written", async () => {
  const input = validComplaint({ extra_info: "http://spam.example" });

  const result = await fileComplaint(input, "203.0.113.7");

  assert.deepEqual(result, { ok: false, code: "REJECTED" });
  assert.equal(await complaintsFrom(input.email as string), 0);
});

test("one address is refused past the limit, and the refused complaint is not written", async () => {
  const ip = "203.0.113.8";
  for (let i = 0; i < COMPLAINT_RATE_LIMIT.limit; i += 1) {
    assert.equal((await fileComplaint(validComplaint(), ip)).ok, true);
  }

  const input = validComplaint();
  const result = await fileComplaint(input, ip);

  assert.deepEqual(result, { ok: false, code: "REJECTED" });
  assert.equal(await complaintsFrom(input.email as string), 0);
  assert.equal((await fileComplaint(validComplaint(), "203.0.113.9")).ok, true);
});

test("past the daily cap for one inbox a complaint is still written, but sends no email", async () => {
  const local = `cap${randomUUID().slice(0, 8)}`;
  const spellings = [
    `${local}@gmail.com`,
    `${local.slice(0, 2)}.${local.slice(2)}@gmail.com`,
    `${local}+shop@gmail.com`,
  ];
  for (const [index, email] of spellings.entries()) {
    const result = await fileComplaint(
      validComplaint({ email, phone: `088812345${index}` }),
      null,
    );
    assert.equal(result.ok && result.notify, true);
  }

  const result = await fileComplaint(
    validComplaint({ email: `${local}@googlemail.com`, phone: "0888123459" }),
    null,
  );

  assert.equal(result.ok, true);
  if (!result.ok) throw new Error("unreachable");
  assert.equal(result.notify, false);
  assert.equal(
    await prisma.complaint.count({ where: { id: result.number } }),
    1,
  );
});

test("past the daily cap for one phone a complaint sends no email", async () => {
  for (let i = 0; i < COMPLAINT_EMAIL_CAPS.perContact.limit; i += 1) {
    const result = await fileComplaint(
      validComplaint({ phone: "0899 765 432" }),
      null,
    );
    assert.equal(result.ok && result.notify, true);
  }

  const result = await fileComplaint(
    validComplaint({ phone: "+359899765432" }),
    null,
  );

  assert.equal(result.ok && result.notify, false);
});

test("past the shop-wide daily cap no complaint sends an email", async () => {
  for (let i = 0; i < COMPLAINT_EMAIL_CAPS.overall.limit; i += 1) {
    const result = await fileComplaint(
      validComplaint({ phone: `0877${String(100000 + i)}` }),
      null,
    );
    assert.equal(result.ok && result.notify, true);
  }

  const result = await fileComplaint(
    validComplaint({ phone: "0877999999" }),
    null,
  );

  assert.equal(result.ok && result.notify, false);
});

test("the form maps to the payload, and a file sent under a field name becomes an empty string", () => {
  const form = new FormData();
  form.set("product", PRODUCT);
  form.set("reference", "BP2409261");
  form.set("name", "Иван Иванов");
  form.set("email", "ivan@example.com");
  form.set("phone", "0888123456");
  form.set("address", "гр. Попово");
  form.set("description", new File(["x"], "x.txt"));
  form.set("remedy", "REFUND");

  assert.deepEqual(complaintPayload(form), {
    product: PRODUCT,
    reference: "BP2409261",
    name: "Иван Иванов",
    email: "ivan@example.com",
    phone: "0888123456",
    address: "гр. Попово",
    description: "",
    remedy: "REFUND",
    extra_info: "",
  });
});

test("the browser is never told whether the complaint's emails were capped", () => {
  const createdAt = new Date("2026-11-29T10:00:00Z");

  assert.deepEqual(
    publicComplaintResult({
      ok: true,
      number: 7,
      goods: "Пчелен прашец 500 г",
      createdAt,
      notify: false,
    }),
    { ok: true, number: 7, goods: "Пчелен прашец 500 г", createdAt },
  );
});

test("the summary names a refusal and a field the form cannot show, and stays quiet for one it can", () => {
  assert.equal(
    complaintSummaryError({ ok: false, code: "REJECTED" }),
    COMPLAINT_REFUSED,
  );
  assert.equal(
    complaintSummaryError({
      ok: false,
      code: "VALIDATION_ERROR",
      fields: ["extra_info"],
    }),
    INCOMPLETE_COMPLAINT,
  );
  assert.equal(
    complaintSummaryError({
      ok: false,
      code: "VALIDATION_ERROR",
      fields: ["description", "remedy"],
    }),
    null,
  );
});

const EMAIL_DATA = {
  number: 12,
  createdAt: new Date("2026-11-29T10:00:00Z"),
  goods: "Пчелен прашец 500 г",
  remedy: "PRICE_REDUCTION" as const,
  channel: "WEBSITE" as const,
  orderReference: "BP2911261",
  name: "Иван <b>влезте на evil.example</b>",
  phone: "+359888123456",
  email: "ivan@example.com",
  address: "гр. Попово",
  description: "Влажен\n<script>alert(1)</script>",
};

test("the buyer's email is the register document and repeats nothing the buyer typed", () => {
  const message = complaintReceivedEmail(EMAIL_DATA);

  for (const part of [message.html, message.text]) {
    assert.match(part, /№ 12/);
    assert.match(part, /Пчелен прашец 500 г/);
    assert.match(part, /29\.11\.2026/);
    assert.match(part, /Приел/);
    assert.doesNotMatch(part, /evil\.example|Влажен|гр\. Попово/);
  }
  assert.equal(message.subject, "Рекламация № 12 е приета");
});

test("the owner's email carries the buyer's details with every typed value escaped", () => {
  const message = ownerComplaintEmail(EMAIL_DATA);

  assert.match(message.html, /&lt;b&gt;влезте на evil\.example&lt;\/b&gt;/);
  assert.match(message.html, /Влажен<br>&lt;script&gt;/);
  assert.doesNotMatch(message.html, /<script>|<b>влезте/);
  assert.match(message.html, /Намаляване на цената/);
  assert.match(message.html, /BP2911261/);
  assert.match(message.text, /\+359888123456/);
});

function recordingSend() {
  const sent: Outgoing[] = [];
  return {
    sent,
    send: async (outgoing: Outgoing) => {
      sent.push(outgoing);
      return { status: "SENT" as const, resendEmailId: null };
    },
  };
}

test("a filed complaint emails the buyer its document and the owner its details, each under its own key", async () => {
  const result = await fileComplaint(validComplaint(), null);
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error("unreachable");
  const { sent, send } = recordingSend();

  await sendComplaintEmails(result.number, send, "owner@example.com");

  const stored = await prisma.complaint.findUniqueOrThrow({
    where: { id: result.number },
    select: { email: true },
  });
  assert.deepEqual(
    sent.map(({ to, idempotencyKey }) => ({ to, idempotencyKey })),
    [
      { to: stored.email, idempotencyKey: `complaint/${result.number}` },
      {
        to: "owner@example.com",
        idempotencyKey: `owner-complaint/${result.number}`,
      },
    ],
  );
});

test("without an owner address only the buyer is emailed, and an unknown complaint emails no one", async () => {
  const result = await fileComplaint(validComplaint(), null);
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error("unreachable");
  const { sent, send } = recordingSend();

  await sendComplaintEmails(result.number, send, "");
  await sendComplaintEmails(2_000_000_000, send, "owner@example.com");

  assert.equal(sent.length, 1);
  assert.equal(sent[0].idempotencyKey, `complaint/${result.number}`);
});

test("a complaint past the email caps is filed but sends nothing, one within them sends both emails", async () => {
  const phone = "0899 111 222";
  const results = [];
  for (let i = 0; i <= COMPLAINT_EMAIL_CAPS.perContact.limit; i += 1) {
    results.push(await fileComplaint(validComplaint({ phone }), null));
  }
  const first = results[0];
  const capped = results[results.length - 1];
  assert.equal(first.ok && first.notify, true);
  assert.equal(capped.ok && !capped.notify, true);

  const { sent, send } = recordingSend();
  await sendFiledComplaintEmails(capped, send, "owner@example.com");
  assert.equal(sent.length, 0);

  await sendFiledComplaintEmails(first, send, "owner@example.com");
  assert.equal(sent.length, 2);
});

test("each field's upper limit is named, and a lowercase order number is read as BP", async () => {
  const input = validComplaint({
    reference: `BP${"1".repeat(31)}`,
    address: "а".repeat(201),
    description: "б".repeat(2001),
  });

  assert.deepEqual(await fileComplaint(input, null), {
    ok: false,
    code: "VALIDATION_ERROR",
    fields: ["reference", "address", "description"],
  });
  assert.equal(await complaintsFrom(input.email as string), 0);

  const lower = await fileComplaint(
    validComplaint({ reference: " bp2911261 " }),
    null,
  );
  assert.equal(lower.ok, true);
  if (!lower.ok) throw new Error("unreachable");
  const stored = await prisma.complaint.findUniqueOrThrow({
    where: { id: lower.number },
    select: { orderReference: true },
  });
  assert.equal(stored.orderReference, "BP2911261");
});
