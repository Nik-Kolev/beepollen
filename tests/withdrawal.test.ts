import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";

import { sendUnmatchedWithdrawalEmail } from "@/lib/order-emails";
import { placeOrder } from "@/lib/orders";
import prisma from "@/lib/prisma";
import { resetRateLimits, takeTokens } from "@/lib/rate-limit";
import {
  publicWithdrawalResult,
  UNMATCHED_OWNER_CAP,
  WITHDRAWAL_RATE_LIMIT,
  withdrawFromOrder,
} from "@/lib/withdrawal";
import {
  INCOMPLETE_WITHDRAWAL,
  NOT_FOUND,
  WITHDRAWAL_REFUSED,
  withdrawalSummaryError,
} from "@/lib/withdrawal-messages";
import { withdrawalPayload } from "@/lib/withdrawal-payload";

import { validCheckoutInput } from "./support/checkout";

before(() => {
  resetRateLimits();
});

after(async () => {
  resetRateLimits();
  await prisma.$disconnect();
});

async function placedOrder() {
  const email = `withdraw-${randomUUID()}@example.com`;
  const result = await placeOrder(
    validCheckoutInput({ email, phone: "0888 123 456" }),
    null,
  );

  assert.equal(result.ok, true);
  if (!result.ok) throw new Error("unreachable");

  return {
    reference: result.order.reference,
    name: "Иван Иванов",
    email,
    phone: "0888123456",
  };
}

function withdrawnAt(reference: string) {
  return prisma.order
    .findUniqueOrThrow({ where: { reference }, select: { withdrawnAt: true } })
    .then((order) => order.withdrawnAt);
}

function cancelledAt(reference: string) {
  return prisma.order
    .findUniqueOrThrow({ where: { reference }, select: { cancelledAt: true } })
    .then((order) => order.cancelledAt);
}

test("a matching reference, phone and email records the withdrawal time on the order, and closes it while unsent", async () => {
  const input = await placedOrder();
  const now = new Date("2026-10-18T09:30:00Z");

  const result = await withdrawFromOrder(input, null, now);

  assert.deepEqual(result, {
    ok: true,
    reference: input.reference,
    withdrawnAt: now,
    repeated: false,
    sent: false,
  });
  assert.deepEqual(await withdrawnAt(input.reference), now);
  assert.deepEqual(await cancelledAt(input.reference), now);
});

test("a withdrawal from an order already sent says so, and leaves the order open for its return", async () => {
  const input = await placedOrder();
  await prisma.order.update({
    where: { reference: input.reference },
    data: { sentAt: new Date("2026-10-17T10:00:00Z") },
  });

  const result = await withdrawFromOrder(input, null);

  assert.equal(result.ok && result.sent, true);
  assert.equal(await cancelledAt(input.reference), null);
});

test("a withdrawal on an order the owner already cancelled keeps the owner's cancellation time", async () => {
  const input = await placedOrder();
  const cancelled = new Date("2026-10-17T10:00:00Z");
  await prisma.order.update({
    where: { reference: input.reference },
    data: { cancelledAt: cancelled },
  });

  const result = await withdrawFromOrder(
    input,
    null,
    new Date("2026-10-18T09:30:00Z"),
  );

  assert.equal(result.ok, true);
  assert.deepEqual(await cancelledAt(input.reference), cancelled);
});

test("the name the buyer typed on the form is kept on the order", async () => {
  const input = await placedOrder();

  await withdrawFromOrder({ ...input, name: "  Мария Петрова " }, null);

  const order = await prisma.order.findUniqueOrThrow({
    where: { reference: input.reference },
    select: { withdrawalName: true },
  });
  assert.equal(order.withdrawalName, "Мария Петрова");
});

test("an order sent between the withdrawal's read and its write is reported as sent", async () => {
  const input = await placedOrder();
  const transaction = prisma.$transaction;
  prisma.$transaction = (async (...args: Parameters<typeof transaction>) => {
    await prisma.order.update({
      where: { reference: input.reference },
      data: { sentAt: new Date("2026-10-18T09:29:00Z") },
    });
    return transaction.apply(prisma, args);
  }) as typeof transaction;

  try {
    const result = await withdrawFromOrder(input, null);
    assert.equal(result.ok && result.sent, true);
    assert.equal(await cancelledAt(input.reference), null);
  } finally {
    prisma.$transaction = transaction;
  }
});

test("the reference, phone and email match however the buyer spells them", async () => {
  const input = await placedOrder();

  const result = await withdrawFromOrder(
    {
      ...input,
      reference: ` ${input.reference.toLowerCase()} `,
      email: ` ${input.email.toUpperCase()} `,
      phone: "+359 88 812 3456",
    },
    null,
  );

  assert.equal(result.ok, true);
});

test("a second withdrawal keeps the first time and says it was repeated", async () => {
  const input = await placedOrder();
  const first = new Date("2026-10-18T09:30:00Z");

  await withdrawFromOrder(input, null, first);
  const second = await withdrawFromOrder(
    input,
    null,
    new Date("2026-10-19T12:00:00Z"),
  );

  assert.deepEqual(second, {
    ok: true,
    reference: input.reference,
    withdrawnAt: first,
    repeated: true,
    sent: false,
  });
  assert.deepEqual(await withdrawnAt(input.reference), first);
});

test("two withdrawals arriving together record one time, and both report it", async () => {
  const input = await placedOrder();
  const first = new Date("2026-10-18T09:30:00Z");
  const second = new Date("2026-10-18T09:30:01Z");

  const results = await Promise.all([
    withdrawFromOrder(input, null, first),
    withdrawFromOrder(input, null, second),
  ]);

  const stored = await withdrawnAt(input.reference);
  assert.ok(stored);
  assert.deepEqual(
    results.map((result) => (result.ok ? result.repeated : null)).sort(),
    [false, true],
  );
  for (const result of results) {
    assert.equal(result.ok && result.withdrawnAt.getTime(), stored.getTime());
  }
});

test("a reference that is not in the order format is a field error and spends no attempt", async () => {
  resetRateLimits();
  const input = await placedOrder();
  const ip = "198.51.100.90";

  for (let i = 0; i <= WITHDRAWAL_RATE_LIMIT.limit; i++) {
    const result = await withdrawFromOrder({ ...input, reference: "BP1" }, ip);
    assert.deepEqual(result, {
      ok: false,
      code: "VALIDATION_ERROR",
      fields: ["reference"],
    });
  }

  const allowed = await withdrawFromOrder(input, ip);
  assert.equal(allowed.ok, true);
});

test("an unknown reference and a mismatched phone or email get the same public answer and withdraw nothing", async () => {
  const input = await placedOrder();

  const answers = await Promise.all([
    withdrawFromOrder({ ...input, reference: "BP0101990" }, null),
    withdrawFromOrder({ ...input, phone: "0888999999" }, null),
    withdrawFromOrder({ ...input, email: "someone-else@example.com" }, null),
  ]);

  for (const answer of answers) {
    assert.deepEqual(publicWithdrawalResult(answer), {
      ok: false,
      code: "NOT_FOUND",
    });
  }
  assert.equal(await withdrawnAt(input.reference), null);
});

function unmatchedEvents(reference: string) {
  return prisma.orderEvent.findMany({
    where: { order: { reference }, kind: "WITHDRAWAL_UNMATCHED" },
    orderBy: { id: "asc" },
    select: { id: true, changes: true },
  });
}

test("a mismatched phone or email keeps what was typed on the order, beside what the order holds", async () => {
  resetRateLimits();
  const input = await placedOrder();
  const typed = {
    ...input,
    name: "Мария Петрова",
    phone: "0877111222",
    email: "maria@example.com",
  };

  const answer = await withdrawFromOrder(typed, null);

  const events = await unmatchedEvents(input.reference);
  assert.equal(events.length, 1);
  assert.deepEqual(answer, {
    ok: false,
    code: "UNMATCHED",
    eventId: events[0].id,
    notifyOwner: true,
  });
  assert.deepEqual(events[0].changes, [
    { field: "name", from: "Иван Иванов", to: "Мария Петрова" },
    { field: "phone", from: "+359888123456", to: "+359877111222" },
    { field: "email", from: input.email, to: "maria@example.com" },
  ]);
});

function ownerSend(status: "SENT" | "FAILED") {
  return async () => ({ status, resendEmailId: null });
}

async function emailOwnerAbout(
  answer: Awaited<ReturnType<typeof withdrawFromOrder>>,
  status: "SENT" | "FAILED",
) {
  if (answer.ok || answer.code !== "UNMATCHED") {
    throw new Error("the withdrawal was not unmatched");
  }
  await sendUnmatchedWithdrawalEmail(
    answer.eventId,
    ownerSend(status),
    "owner@example.com",
  );
}

test("once the owner has been emailed about a mismatched attempt, later ones on that order ask nothing", async () => {
  resetRateLimits();
  const input = await placedOrder();

  const first = await withdrawFromOrder(
    { ...input, phone: "0877111222" },
    null,
  );
  await emailOwnerAbout(first, "SENT");
  const second = await withdrawFromOrder(
    { ...input, email: "other@example.com" },
    null,
  );

  assert.equal(
    !first.ok && first.code === "UNMATCHED" && first.notifyOwner,
    true,
  );
  assert.equal(
    !second.ok && second.code === "UNMATCHED" && second.notifyOwner,
    false,
  );
  assert.equal((await unmatchedEvents(input.reference)).length, 2);
});

test("a mismatched attempt whose owner email never went out leaves the next one to tell the owner", async () => {
  resetRateLimits();
  const input = await placedOrder();

  const first = await withdrawFromOrder(
    { ...input, phone: "0877111222" },
    null,
  );
  await emailOwnerAbout(first, "FAILED");
  const second = await withdrawFromOrder(
    { ...input, email: "other@example.com" },
    null,
  );

  assert.equal(
    !second.ok && second.code === "UNMATCHED" && second.notifyOwner,
    true,
  );
});

test("a mismatched attempt the shop-wide cap kept from the owner leaves the next one to tell them", async () => {
  resetRateLimits();
  for (let i = 0; i < UNMATCHED_OWNER_CAP.limit; i++) {
    takeTokens([
      { key: "withdrawal-unmatched-owner", options: UNMATCHED_OWNER_CAP },
    ]);
  }
  const input = await placedOrder();

  const capped = await withdrawFromOrder(
    { ...input, phone: "0877111222" },
    null,
  );
  resetRateLimits();
  const next = await withdrawFromOrder(
    { ...input, email: "other@example.com" },
    null,
  );

  assert.equal(
    !capped.ok && capped.code === "UNMATCHED" && capped.notifyOwner,
    false,
  );
  assert.equal(!next.ok && next.code === "UNMATCHED" && next.notifyOwner, true);
});

test("an attempt on an erased order is answered as unknown and keeps nothing", async () => {
  const input = await placedOrder();
  await prisma.order.update({
    where: { reference: input.reference },
    data: { contactName: "Изтрит клиент", contactPhone: "" },
  });

  const answer = await withdrawFromOrder(input, null);

  assert.deepEqual(answer, { ok: false, code: "NOT_FOUND" });
  assert.equal((await unmatchedEvents(input.reference)).length, 0);
  assert.equal(await withdrawnAt(input.reference), null);
});

test("a mismatch on a cancelled or already withdrawn order is kept but tells no one", async () => {
  resetRateLimits();
  const cancelled = await placedOrder();
  await prisma.order.update({
    where: { reference: cancelled.reference },
    data: { cancelledAt: new Date() },
  });
  const withdrawnOrder = await placedOrder();
  assert.equal((await withdrawFromOrder(withdrawnOrder, null)).ok, true);

  for (const input of [cancelled, withdrawnOrder]) {
    const answer = await withdrawFromOrder(
      { ...input, phone: "0877111222" },
      null,
    );
    assert.equal(!answer.ok && answer.code, "UNMATCHED");
    assert.equal(
      !answer.ok && answer.code === "UNMATCHED" && answer.notifyOwner,
      false,
    );
    assert.equal((await unmatchedEvents(input.reference)).length, 1);
  }
});

test("the owner is told about at most the shop-wide cap of unmatched attempts a day", async () => {
  resetRateLimits();
  const notified: boolean[] = [];

  for (let i = 0; i <= UNMATCHED_OWNER_CAP.limit; i++) {
    const input = await placedOrder();
    const answer = await withdrawFromOrder(
      { ...input, phone: "0877111222" },
      null,
    );
    notified.push(
      !answer.ok && answer.code === "UNMATCHED" && answer.notifyOwner,
    );
  }

  assert.deepEqual(notified, [
    ...Array(UNMATCHED_OWNER_CAP.limit).fill(true),
    false,
  ]);
  resetRateLimits();
});

test("an unknown reference keeps nothing", async () => {
  const before = await prisma.orderEvent.count({
    where: { kind: "WITHDRAWAL_UNMATCHED" },
  });

  const answer = await withdrawFromOrder(
    {
      reference: "BP0101990",
      name: "Иван Иванов",
      email: "nobody@example.com",
      phone: "0888123456",
    },
    null,
  );

  assert.deepEqual(answer, { ok: false, code: "NOT_FOUND" });
  assert.equal(
    await prisma.orderEvent.count({ where: { kind: "WITHDRAWAL_UNMATCHED" } }),
    before,
  );
});

test("the name is required but not matched against the order", async () => {
  const input = await placedOrder();

  const missing = await withdrawFromOrder({ ...input, name: "" }, null);
  assert.deepEqual(missing, {
    ok: false,
    code: "VALIDATION_ERROR",
    fields: ["name"],
  });

  const different = await withdrawFromOrder(
    { ...input, name: "Петър Петров" },
    null,
  );
  assert.equal(different.ok, true);
});

test("every field is required and reported by name", async () => {
  const result = await withdrawFromOrder(
    withdrawalPayload(new FormData()),
    null,
  );

  assert.deepEqual(result, {
    ok: false,
    code: "VALIDATION_ERROR",
    fields: ["reference", "name", "email", "phone"],
  });
});

test("a filled honeypot is refused like the rate limit and records nothing", async () => {
  const input = await placedOrder();

  const result = await withdrawFromOrder(
    { ...input, extra_info: "https://spam.example" },
    null,
  );

  assert.deepEqual(result, { ok: false, code: "REJECTED" });
  assert.equal(await withdrawnAt(input.reference), null);
});

test("an address is refused after the configured number of attempts, matching or not", async () => {
  resetRateLimits();
  const input = await placedOrder();
  const ip = "198.51.100.70";

  for (let i = 0; i < WITHDRAWAL_RATE_LIMIT.limit; i++) {
    const miss = await withdrawFromOrder(
      { ...input, reference: "BP0101990" },
      ip,
    );
    assert.deepEqual(miss, { ok: false, code: "NOT_FOUND" });
  }

  const blocked = await withdrawFromOrder(input, ip);
  assert.deepEqual(blocked, { ok: false, code: "REJECTED" });
  assert.equal(await withdrawnAt(input.reference), null);

  const otherAddress = await withdrawFromOrder(input, "198.51.100.71");
  assert.equal(otherAddress.ok, true);
});

test("attempts from every IPv6 address of one /64 count against the same limit", async () => {
  resetRateLimits();
  const input = await placedOrder();

  for (let i = 0; i < WITHDRAWAL_RATE_LIMIT.limit; i++) {
    const miss = await withdrawFromOrder(
      { ...input, reference: "BP0101990" },
      `2001:db8:12:3500::${i + 1}`,
    );
    assert.deepEqual(miss, { ok: false, code: "NOT_FOUND" });
  }

  const blocked = await withdrawFromOrder(input, "2001:db8:12:3500:ffff::1");
  assert.deepEqual(blocked, { ok: false, code: "REJECTED" });

  const neighbour = await withdrawFromOrder(input, "2001:db8:12:3501::1");
  assert.equal(neighbour.ok, true);
});

test("withdrawal attempts do not spend the same address's order limit", async () => {
  resetRateLimits();
  const ip = "198.51.100.80";

  for (let i = 0; i < WITHDRAWAL_RATE_LIMIT.limit; i++) {
    await withdrawFromOrder(
      {
        reference: "BP0101990",
        name: "Иван Иванов",
        email: "nobody@example.com",
        phone: "0888123456",
      },
      ip,
    );
  }

  const order = await placeOrder(validCheckoutInput(), ip);
  assert.equal(order.ok, true);
});

test("the payload reads a file sent under a field name as an empty string", () => {
  const formData = new FormData();
  formData.append("reference", new File(["x"], "x.txt"));
  formData.append("email", "a@example.com");

  assert.deepEqual(withdrawalPayload(formData), {
    reference: "",
    name: "",
    email: "a@example.com",
    phone: "",
    extra_info: "",
  });
});

test("the summary names a missing order, a refusal and a field the form cannot show", () => {
  assert.equal(withdrawalSummaryError(null), null);
  assert.equal(
    withdrawalSummaryError({ ok: false, code: "NOT_FOUND" }),
    NOT_FOUND,
  );
  assert.equal(
    withdrawalSummaryError({ ok: false, code: "REJECTED" }),
    WITHDRAWAL_REFUSED,
  );
  assert.equal(
    withdrawalSummaryError({
      ok: false,
      code: "VALIDATION_ERROR",
      fields: ["email"],
    }),
    null,
  );
  assert.equal(
    withdrawalSummaryError({
      ok: false,
      code: "VALIDATION_ERROR",
      fields: ["email", "extra_info"],
    }),
    INCOMPLETE_WITHDRAWAL,
  );
});
