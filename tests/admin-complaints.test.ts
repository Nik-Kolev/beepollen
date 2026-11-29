import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, beforeEach, test } from "node:test";

import {
  complaintStatus,
  recordComplaint,
  resolveComplaint,
} from "@/lib/admin-complaints";
import {
  sendComplaintDecisionEmail,
  sendComplaintEmails,
} from "@/lib/complaint-emails";
import { fileComplaint } from "@/lib/complaints";
import { complaintDecisionEmail } from "@/lib/email/templates";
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

async function filedComplaint() {
  const result = await fileComplaint(
    {
      product: "pchelen-prashets-500g",
      name: "Иван Иванов",
      email: `admin-complaint-${randomUUID()}@example.com`,
      phone: "0888123456",
      address: "гр. Попово, ул. Липа 1",
      description: "Пакетът пристигна разкъсан.",
      remedy: "REPLACE",
    },
    null,
  );
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error("unreachable");
  return result.number;
}

function stored(id: number) {
  return prisma.complaint.findUniqueOrThrow({
    where: { id },
    select: {
      upheldAt: true,
      rejectedAt: true,
      resolution: true,
      adminEmail: true,
      resolutionEmail: true,
    },
  });
}

test("upholding records the time, the resolution and the admin who decided", async () => {
  const id = await filedComplaint();
  const now = new Date("2026-11-30T09:00:00Z");

  const result = await resolveComplaint(
    { id: String(id), decision: "uphold", resolution: "  Заменихме пакета.  " },
    "admin@example.com",
    now,
  );

  assert.deepEqual(result, { ok: true, id, decision: "uphold" });
  assert.deepEqual(await stored(id), {
    upheldAt: now,
    rejectedAt: null,
    resolution: "Заменихме пакета.",
    adminEmail: "admin@example.com",
    resolutionEmail: null,
  });
  assert.equal(complaintStatus(await stored(id)), "UPHELD");
});

test("rejecting records the time in its own column", async () => {
  const id = await filedComplaint();
  const now = new Date("2026-11-30T09:00:00Z");

  await resolveComplaint(
    { id, decision: "reject", resolution: "Срокът от две години е изтекъл." },
    "admin@example.com",
    now,
  );

  const row = await stored(id);
  assert.equal(row.rejectedAt?.getTime(), now.getTime());
  assert.equal(row.upheldAt, null);
  assert.equal(complaintStatus(row), "REJECTED");
});

test("a decided complaint cannot be decided again, so two screens never both write", async () => {
  const id = await filedComplaint();
  await resolveComplaint(
    { id, decision: "uphold", resolution: "Заменихме пакета." },
    "first@example.com",
  );

  const second = await resolveComplaint(
    { id, decision: "reject", resolution: "Отказвам рекламацията." },
    "second@example.com",
  );

  assert.deepEqual(second, { ok: false, code: "STALE" });
  const row = await stored(id);
  assert.equal(row.rejectedAt, null);
  assert.equal(row.adminEmail, "first@example.com");
  assert.equal(row.resolution, "Заменихме пакета.");
});

test("an unknown complaint is answered as not found", async () => {
  assert.deepEqual(
    await resolveComplaint(
      {
        id: 2_000_000_000,
        decision: "uphold",
        resolution: "Заменихме пакета.",
      },
      "admin@example.com",
    ),
    { ok: false, code: "NOT_FOUND" },
  );
});

test("a missing decision or too short a resolution is named and nothing is written", async () => {
  const id = await filedComplaint();

  const result = await resolveComplaint(
    { id, decision: "maybe", resolution: "да" },
    "admin@example.com",
  );

  assert.deepEqual(result, {
    ok: false,
    code: "VALIDATION_ERROR",
    fields: ["decision", "resolution"],
  });
  assert.equal(complaintStatus(await stored(id)), "OPEN");
});

test("a resolution past 1000 characters is named and nothing is written", async () => {
  const id = await filedComplaint();

  const result = await resolveComplaint(
    { id, decision: "uphold", resolution: "в".repeat(1001) },
    "admin@example.com",
  );

  assert.deepEqual(result, {
    ok: false,
    code: "VALIDATION_ERROR",
    fields: ["resolution"],
  });
  assert.equal(complaintStatus(await stored(id)), "OPEN");
});

test("the upheld email is the buyer's copy of the act, the refusal names its reason", () => {
  const base = {
    number: 4,
    createdAt: new Date("2026-11-29T10:00:00Z"),
    goods: "Пчелен прашец 500 г",
    decidedAt: new Date("2026-11-30T09:00:00Z"),
  };

  const upheld = complaintDecisionEmail({
    ...base,
    upheld: true,
    resolution: "Заменихме <b>пакета</b>.",
  });
  assert.equal(upheld.subject, "Акт за уважена рекламация № 4");
  assert.match(upheld.html, /вашият екземпляр от акта/);
  assert.match(upheld.html, /Заменихме &lt;b&gt;пакета&lt;\/b&gt;\./);
  assert.match(upheld.text, /Дата на решението: 30\.11\.2026/);

  const rejected = complaintDecisionEmail({
    ...base,
    upheld: false,
    resolution: "Срокът е изтекъл.",
  });
  assert.equal(rejected.subject, "Отговор по рекламация № 4");
  assert.match(rejected.text, /Решение: Неуважена/);
  assert.match(rejected.text, /Причина: Срокът е изтекъл\./);
  assert.match(rejected.text, /Комисията за защита на потребителите/);
});

test("the decision email goes to the buyer once per complaint and its outcome is kept", async () => {
  const id = await filedComplaint();
  await resolveComplaint(
    { id, decision: "uphold", resolution: "Заменихме пакета." },
    "admin@example.com",
  );
  const sent: Outgoing[] = [];

  await sendComplaintDecisionEmail(id, async (outgoing) => {
    sent.push(outgoing);
    return { status: "FAILED", resendEmailId: null };
  });

  const complaint = await prisma.complaint.findUniqueOrThrow({
    where: { id },
    select: { email: true, resolutionEmail: true },
  });
  assert.deepEqual(
    sent.map(({ to, idempotencyKey }) => ({ to, idempotencyKey })),
    [{ to: complaint.email, idempotencyKey: `complaint-decision/${id}` }],
  );
  assert.equal(complaint.resolutionEmail, "FAILED");
});

function phoneComplaint(overrides: Record<string, unknown> = {}) {
  return {
    channel: "PHONE",
    product: "pchelen-prashets-500g",
    name: "Петър Петров",
    phone: "0877 123 456",
    email: "",
    address: "с. Ковачевец",
    description: "Обади се, пакетът бил отворен.",
    remedy: "REFUND",
    ...overrides,
  };
}

test("a complaint taken by phone is written with its channel and the admin who entered it, and needs no email", async () => {
  const now = new Date("2026-11-30T08:00:00Z");

  const result = await recordComplaint(
    phoneComplaint(),
    "admin@example.com",
    now,
  );

  assert.equal(result.ok, true);
  if (!result.ok) throw new Error("unreachable");
  assert.equal(result.hasEmail, false);
  const row = await prisma.complaint.findUniqueOrThrow({
    where: { id: result.number },
    select: {
      channel: true,
      enteredBy: true,
      email: true,
      phone: true,
      createdAt: true,
    },
  });
  assert.deepEqual(row, {
    channel: "PHONE",
    enteredBy: "admin@example.com",
    email: null,
    phone: "+359877123456",
    createdAt: now,
  });
});

test("a complaint taken by email needs the address, and a missing channel is named", async () => {
  assert.deepEqual(
    await recordComplaint(
      phoneComplaint({ channel: "EMAIL" }),
      "admin@example.com",
    ),
    { ok: false, code: "VALIDATION_ERROR", fields: ["email"] },
  );
  assert.deepEqual(
    await recordComplaint(
      phoneComplaint({ channel: "WEBSITE" }),
      "admin@example.com",
    ),
    { ok: false, code: "VALIDATION_ERROR", fields: ["channel"] },
  );
});

test("the admin can register a product no longer on sale, which the public form refuses", async () => {
  const entered = await recordComplaint(
    phoneComplaint({ product: "lorem-ipsum" }),
    "admin@example.com",
  );
  assert.equal(entered.ok, true);

  const filed = await fileComplaint(
    {
      product: "lorem-ipsum",
      name: "Иван Иванов",
      email: `public-${randomUUID()}@example.com`,
      phone: "0888123456",
      address: "гр. Попово, ул. Липа 1",
      description: "Пакетът пристигна разкъсан.",
      remedy: "REPLACE",
    },
    null,
  );
  assert.deepEqual(filed, {
    ok: false,
    code: "VALIDATION_ERROR",
    fields: ["product"],
  });
});

test("an entered complaint emails its document to the buyer, naming the channel, and never the owner", async () => {
  const email = `entered-${randomUUID()}@example.com`;
  const result = await recordComplaint(
    phoneComplaint({ channel: "EMAIL", email }),
    "admin@example.com",
  );
  assert.equal(result.ok && result.hasEmail, true);
  if (!result.ok) throw new Error("unreachable");
  const sent: Outgoing[] = [];

  await sendComplaintEmails(
    result.number,
    async (outgoing) => {
      sent.push(outgoing);
      return { status: "SENT", resendEmailId: null };
    },
    "owner@example.com",
  );

  assert.deepEqual(
    sent.map(({ to }) => to),
    [email],
  );
  assert.match(sent[0].message.text, /Приел: .+, по имейл/);
});

test("a complaint without an email gets no document or decision email", async () => {
  const result = await recordComplaint(phoneComplaint(), "admin@example.com");
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error("unreachable");
  await resolveComplaint(
    { id: result.number, decision: "uphold", resolution: "Върнахме парите." },
    "admin@example.com",
  );
  const sent: Outgoing[] = [];
  const send = async (outgoing: Outgoing) => {
    sent.push(outgoing);
    return { status: "SENT" as const, resendEmailId: null };
  };

  await sendComplaintEmails(result.number, send, "owner@example.com");
  await sendComplaintDecisionEmail(result.number, send);

  assert.equal(sent.length, 0);
});

test("an undecided complaint sends no decision email", async () => {
  const id = await filedComplaint();
  const sent: Outgoing[] = [];

  await sendComplaintDecisionEmail(id, async (outgoing) => {
    sent.push(outgoing);
    return { status: "SENT", resendEmailId: null };
  });

  assert.equal(sent.length, 0);
});
