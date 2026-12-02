import assert from "node:assert/strict";
import { after, test } from "node:test";

import {
  orderAcceptedEmail,
  orderCancelledEmail,
  type OrderEmailData,
  orderSentEmail,
  orderUpdatedEmail,
  ownerNotificationEmail,
  withdrawalReceivedEmail,
} from "@/lib/email/templates";
import { COURIER_DELIVERY, LOCAL_DELIVERY_CITY } from "@/lib/delivery";
import { escapeHtml } from "@/lib/email/layout";
import { type EmailClient, sendEmail } from "@/lib/email/transport";
import { EMAIL_WARNING_LIMIT, emailUsage } from "@/lib/email/usage";
import {
  LEGAL_GUARANTEE_EMAIL_NOTICE,
  LEGAL_GUARANTEE_NOTICE_ALT,
  LEGAL_GUARANTEE_PATH,
  YOUR_EUROPE_GUARANTEES,
} from "@/lib/legal-guarantee";
import { formatPrice } from "@/lib/money";
import prisma from "@/lib/prisma";
import { CONTACT_EMAIL, OWNER_PHONE, SELLER, SITE_URL } from "@/lib/site";
import {
  CONFORMITY,
  DISPUTE_APPLICATION,
  DISPUTE_BODIES,
  LOCAL_RETURN,
  OFFICE_RETURN,
  REFUND_TERMS,
  RETURN_TERMS,
  SEALED_PACKAGES,
  WITHDRAWAL_BY_FORM,
  WITHDRAWAL_BY_STATEMENT,
  WITHDRAWAL_DEADLINE,
  WITHDRAWAL_FORM,
  WITHDRAWAL_RIGHT,
} from "@/lib/withdrawal-terms";

after(async () => {
  await prisma.$disconnect();
});

const OFFICE = {
  carrier: "ECONT" as const,
  city: "Павликени",
  name: "Павликени",
  street: "пл. Стефан Караджа №16",
};

const OFFICE_TEXT = "Павликени, офис Павликени, пл. Стефан Караджа №16";

const ORDER: OrderEmailData = {
  reference: "BP2210261",
  contactName: "Мария Иванова",
  contactPhone: "+359899777888",
  email: "maria.ivanova@example.com",
  items: [
    { name: "Пчелен прашец 500 г", quantity: 2, unitPriceCents: 1200 },
    { name: "Пчелен прашец 1 кг", quantity: 1, unitPriceCents: 2200 },
  ],
  deliveryMethod: "OFFICE",
  deliveryCents: 0,
  totalCents: 4600,
  office: OFFICE,
};

const LOCAL_ORDER: OrderEmailData = {
  ...ORDER,
  deliveryMethod: "LOCAL",
  office: null,
};

const PRICED_ORDER: OrderEmailData = {
  ...ORDER,
  deliveryCents: 590,
  totalCents: 5190,
};

const WITHDRAWAL = {
  reference: ORDER.reference,
  withdrawnAt: new Date("2026-10-22T07:30:00Z"),
  sent: false,
  local: false,
  contactPhone: ORDER.contactPhone,
  email: ORDER.email,
};

const ALL = [
  orderAcceptedEmail(ORDER),
  ownerNotificationEmail(ORDER),
  orderSentEmail({ ...ORDER, office: OFFICE }),
  orderCancelledEmail(ORDER),
  withdrawalReceivedEmail(WITHDRAWAL),
];

test("every email names its order in the subject, the HTML and the text", () => {
  for (const message of ALL) {
    assert.match(message.subject, /BP2210261/);
    assert.match(message.html, /BP2210261/);
    assert.match(message.text, /BP2210261/);
  }
});

test("every email to the buyer carries the owner's phone in both versions", () => {
  for (const message of [
    orderAcceptedEmail(ORDER),
    orderSentEmail({ ...ORDER, office: OFFICE }),
    orderCancelledEmail(ORDER),
    withdrawalReceivedEmail(WITHDRAWAL),
  ]) {
    assert.ok(message.html.includes(OWNER_PHONE.display));
    assert.ok(message.text.includes(OWNER_PHONE.display));
  }
});

test("the text version carries no markup", () => {
  for (const message of ALL) {
    assert.doesNotMatch(message.text, /<[a-z/!]/i);
  }
});

test("the frame draws the emblem and the hive from the site", () => {
  const { html } = orderAcceptedEmail(ORDER);

  assert.ok(html.includes(`${SITE_URL}/email/emblem.png`));
  assert.ok(html.includes(`${SITE_URL}/email/hive.png`));
});

function summaryRows(html: string) {
  const start = html.indexOf("border-radius:8px;");
  assert.ok(start > 0, "no summary box");
  const box = html.slice(start, html.indexOf("</td></tr>", start));

  return [
    ...box.matchAll(/<td[^>]*>([^<]*)<\/td>\s*<td[^>]*>([^<]*)<\/td>/g),
  ].map(([, label, value]) => `${label}: ${value}`);
}

test("the accepted and updated emails open with the reference, total, delivery and payment", () => {
  for (const { html } of [
    orderAcceptedEmail(ORDER),
    orderUpdatedEmail(ORDER),
  ]) {
    assert.deepEqual(summaryRows(html), [
      `Поръчка: ${ORDER.reference}`,
      `Общо: ${formatPrice(ORDER.totalCents)}`,
      `Доставка: Еконт, ${OFFICE_TEXT}`,
      "Плащане: при получаване, плюс доставката по тарифата на куриера",
    ]);
  }

  assert.equal(
    summaryRows(orderAcceptedEmail({ ...ORDER, office: null }).html)[2],
    `Доставка: На ръка, гр. ${LOCAL_DELIVERY_CITY}`,
  );
});

test("the owner's and the sent email open with their own summary", () => {
  assert.deepEqual(summaryRows(ownerNotificationEmail(ORDER).html), [
    `Общо: ${formatPrice(ORDER.totalCents)}`,
    `Доставка: Еконт, ${OFFICE_TEXT}`,
  ]);
  assert.deepEqual(
    summaryRows(orderSentEmail({ ...ORDER, office: OFFICE }).html),
    [
      `Поръчка: ${ORDER.reference}`,
      `За плащане: ${formatPrice(ORDER.totalCents)}`,
      `Офис: ${OFFICE_TEXT}`,
    ],
  );
});

test("the accepted email lists each line, the delivery and the total", () => {
  const { html, text } = orderAcceptedEmail(ORDER);

  for (const body of [html, text]) {
    assert.ok(body.includes("Пчелен прашец 500 г"));
    assert.ok(body.includes("Пчелен прашец 1 кг"));
    assert.ok(body.includes(formatPrice(2400)));
    assert.ok(body.includes(COURIER_DELIVERY));
    assert.ok(body.includes(formatPrice(4600)));
    assert.ok(!body.includes("Такса"));
    assert.ok(body.includes(OFFICE_TEXT));
    assert.ok(body.includes("Плащате при получаване."));
    assert.ok(body.includes(`${SITE_URL}/withdraw`));
  }
});

test("an accepted order for Popovo promises a phone call and free delivery", () => {
  const { html, text } = orderAcceptedEmail(LOCAL_ORDER);

  for (const body of [html, text]) {
    assert.ok(body.includes("доставката в гр. Попово"));
    assert.match(body, /[Бб]езплатна/);
    assert.ok(!body.includes("до офис на Еконт:"));
    assert.ok(!body.includes(`Еконт, ${OFFICE.name}`));
  }
});

test("the owner's notification carries the buyer's contact and a link to the orders", () => {
  const { html, text } = ownerNotificationEmail(ORDER);

  for (const body of [html, text]) {
    assert.ok(body.includes("+359899777888"));
    assert.ok(body.includes("maria.ivanova@example.com"));
    assert.ok(body.includes(`${SITE_URL}/admin/orders`));
  }
  assert.ok(html.includes('href="tel:+359899777888"'));
  assert.ok(!html.includes(OWNER_PHONE.display));
  assert.ok(!text.includes(OWNER_PHONE.display));
});

test("the withdrawal email gives the Sofia time and says what happens next", () => {
  const unsent = withdrawalReceivedEmail(WITHDRAWAL);
  const sent = withdrawalReceivedEmail({ ...WITHDRAWAL, sent: true });

  assert.ok(unsent.text.includes("22.10.2026 г., 10:30"));
  assert.ok(unsent.text.includes("Поръчката няма да бъде изпратена."));
  assert.ok(!sent.text.includes("Поръчката няма да бъде изпратена."));
});

test("an office buyer who withdraws after dispatch is told how to send it back, not the Popovo hand-over arrangement", () => {
  const { html, text } = withdrawalReceivedEmail({ ...WITHDRAWAL, sent: true });

  for (const body of [html, text]) {
    assert.ok(body.includes(OFFICE_RETURN));
    assert.ok(!body.includes(LOCAL_RETURN));
  }
});

test("a Popovo buyer who withdraws after the hand-over is called, never sent to an office", () => {
  const { html, text } = withdrawalReceivedEmail({
    ...WITHDRAWAL,
    sent: true,
    local: true,
  });

  for (const body of [html, text]) {
    assert.ok(
      body.includes(
        "Ще ви се обадим, за да уговорим как да ни върнете стоката.",
      ),
    );
    assert.ok(!body.includes("Еконт"));
  }
});

test("the withdrawal email restates the phone and the email of the order withdrawn", () => {
  const { html, text } = withdrawalReceivedEmail(WITHDRAWAL);

  for (const body of [html, text]) {
    assert.ok(body.includes(ORDER.reference));
    assert.ok(
      body.includes(
        `Данни от поръчката: телефон ${ORDER.contactPhone}, имейл ${ORDER.email}.`,
      ),
    );
    assert.ok(!body.includes(ORDER.contactName));
  }
});

test("the accepted order carries the seller and the same withdrawal terms, dispute bodies and withdrawal form as /terms", () => {
  const { html, text } = orderAcceptedEmail(ORDER);

  for (const body of [html, text]) {
    assert.ok(
      body.includes(
        `Продавач: ${SELLER.name}, ${SELLER.address}, ЕИК ${SELLER.eik}, тел. ${OWNER_PHONE.display}, ${CONTACT_EMAIL}.`,
      ),
    );
    for (const sentence of [
      WITHDRAWAL_RIGHT,
      SEALED_PACKAGES,
      WITHDRAWAL_BY_FORM,
      WITHDRAWAL_BY_STATEMENT,
      WITHDRAWAL_DEADLINE,
      RETURN_TERMS,
      REFUND_TERMS,
      CONFORMITY,
      DISPUTE_BODIES,
      DISPUTE_APPLICATION.lead,
      DISPUTE_APPLICATION.label,
      DISPUTE_APPLICATION.href,
      WITHDRAWAL_FORM.title,
      WITHDRAWAL_FORM.intro,
      ...WITHDRAWAL_FORM.lines,
      WITHDRAWAL_FORM.note,
    ]) {
      assert.ok(body.includes(sentence), sentence);
    }
  }
});

test("the accepted order carries the EU's legal guarantee notice and its links", () => {
  const { html, text } = orderAcceptedEmail(ORDER);
  const page = `${SITE_URL}${LEGAL_GUARANTEE_PATH}`;

  assert.ok(
    html.includes(`<img src="${SITE_URL}${LEGAL_GUARANTEE_EMAIL_NOTICE}"`),
  );
  assert.ok(html.includes(`alt="${escapeHtml(LEGAL_GUARANTEE_NOTICE_ALT)}"`));
  assert.ok(html.includes(`href="${page}"`));
  assert.ok(html.includes(`href="${YOUR_EUROPE_GUARANTEES.href}"`));
  assert.ok(text.includes(page));
  assert.ok(text.includes(YOUR_EUROPE_GUARANTEES.href));
});

test("the cancelled email names no reason the owner did not give, and gives the shop's phone", () => {
  const { html, text } = orderCancelledEmail(ORDER);

  for (const body of [html, text]) {
    assert.ok(
      body.includes(
        `Поръчка ${ORDER.reference} е анулирана и няма да бъде изпратена.`,
      ),
    );
    assert.ok(!body.includes("защото"));
    assert.ok(body.includes(OWNER_PHONE.display));
  }
});

test("an order cancelled after the buyer withdrew says so", () => {
  const { html, text } = orderCancelledEmail(ORDER, true);

  for (const body of [html, text]) {
    assert.ok(body.includes("е анулирана след отказа ви"));
  }
});

test("the sent email names the office and the sum to pay on collection", () => {
  const { text } = orderSentEmail({ ...ORDER, office: OFFICE });

  assert.ok(text.includes(`до офис на Еконт: ${OFFICE_TEXT}.`));
  assert.ok(
    text.includes(
      `При получаване ще платите ${formatPrice(4600)} и доставката по тарифата на куриера.`,
    ),
  );
});

test("an older order with a delivery price still shows that price and charges it", () => {
  const accepted = orderAcceptedEmail(PRICED_ORDER);
  const sent = orderSentEmail({ ...PRICED_ORDER, office: OFFICE });

  for (const body of [accepted.html, accepted.text]) {
    assert.ok(body.includes(formatPrice(590)));
    assert.ok(body.includes(formatPrice(5190)));
    assert.ok(!body.includes(COURIER_DELIVERY));
  }
  assert.ok(
    sent.text.includes(`При получаване ще платите ${formatPrice(5190)}.`),
  );
});

test("an order to a Speedy office names Speedy and the office's readable name in every email", () => {
  const office = {
    carrier: "SPEEDY" as const,
    city: "Пробно Спиди",
    name: "ПРОБНО СПИДИ - ГАРАТА",
    street: "ул. Гаровна №7",
  };
  const speedy = { ...ORDER, office };
  const place = "Пробно Спиди, офис Гарата, ул. Гаровна №7";

  assert.ok(
    orderAcceptedEmail(speedy).text.includes(
      `Ще изпратим поръчката до офис на Спиди: ${place}.`,
    ),
  );
  assert.ok(
    orderSentEmail(speedy).text.includes(
      `Изпратихме поръчка ${ORDER.reference} до офис на Спиди: ${place}.`,
    ),
  );
  assert.equal(
    summaryRows(ownerNotificationEmail(speedy).html)[1],
    `Доставка: Спиди, ${place}`,
  );
  assert.ok(
    ownerNotificationEmail(speedy).text.includes(`До офис на Спиди: ${place}`),
  );
  for (const message of [
    orderAcceptedEmail(speedy),
    orderSentEmail(speedy),
    ownerNotificationEmail(speedy),
  ]) {
    assert.ok(!message.text.includes("офис на Еконт:"), message.text);
  }
});

test("an accepted order says nothing about a subscription unless given an unsubscribe link", () => {
  const url = `${SITE_URL}/subscription/unsubscribe?token=unsubscribe.1.x`;
  const subscribed = orderAcceptedEmail({ ...ORDER, unsubscribeUrl: url });

  assert.doesNotMatch(orderAcceptedEmail(ORDER).text, /Абонирани сте/);
  assert.match(subscribed.text, /Абонирани сте/);
  assert.ok(subscribed.text.includes(url));
  assert.ok(subscribed.html.includes(`href="${url}"`));
});

test("no field of any email can inject markup", () => {
  const hostile = `"'><img src=x onerror=alert(1)>`;
  const office = {
    carrier: "SPEEDY" as const,
    city: hostile,
    name: hostile,
    street: hostile,
  };
  const order: OrderEmailData = {
    ...ORDER,
    reference: hostile,
    contactName: hostile,
    contactPhone: hostile,
    email: hostile,
    items: [{ name: hostile, quantity: 1, unitPriceCents: 100 }],
    office,
  };

  for (const { html } of [
    orderAcceptedEmail(order),
    orderAcceptedEmail({ ...order, office: null }),
    ownerNotificationEmail(order),
    ownerNotificationEmail({ ...order, office: null }),
    orderSentEmail({ ...order, office }),
    orderCancelledEmail(order),
    orderUpdatedEmail(order),
    withdrawalReceivedEmail({ ...WITHDRAWAL, reference: hostile }),
    orderAcceptedEmail({ ...order, unsubscribeUrl: hostile }),
  ]) {
    assert.ok(!html.includes("<img src=x"), html);
    assert.ok(!html.includes(`"'>`));
  }
});

test("emails to the buyer do not repeat the name the buyer typed", () => {
  const named = { ...ORDER, contactName: "Посетете evil.example" };

  for (const message of [
    orderAcceptedEmail(named),
    orderSentEmail({ ...named, office: OFFICE }),
    orderCancelledEmail(named),
  ]) {
    assert.ok(!message.html.includes("evil.example"));
    assert.ok(!message.text.includes("evil.example"));
  }
});

function fakeClient(answer: () => Promise<unknown>) {
  const calls: { payload: Record<string, unknown>; options: unknown }[] = [];
  const client = {
    emails: {
      send: (payload: Record<string, unknown>, options: unknown) => {
        calls.push({ payload, options });
        return answer();
      },
    },
  } as unknown as EmailClient;

  return { client, calls };
}

const OUTGOING = {
  to: ORDER.email,
  message: orderAcceptedEmail(ORDER),
  idempotencyKey: "order-accepted/BP2210261",
};

const ENV = { RESEND_API_KEY: "re_test", EMAIL_REPLY_TO: "owner@example.com" };

async function recordedSince(since: Date) {
  return (
    await prisma.emailSend.findMany({
      where: { createdAt: { gte: since } },
      orderBy: { id: "asc" },
    })
  ).map((send) => send.status);
}

test("with no API key the email is skipped and nothing is sent", async () => {
  const since = new Date();
  assert.deepEqual(await sendEmail(OUTGOING, {}), {
    status: "SKIPPED",
    resendEmailId: null,
  });
  assert.deepEqual(await recordedSince(since), []);
});

test("every send that reaches Resend is recorded with its outcome, and one stopped before it is not", async () => {
  const since = new Date();

  await sendEmail(
    OUTGOING,
    ENV,
    fakeClient(async () => ({ data: { id: "1" }, error: null })).client,
  );
  await sendEmail(
    OUTGOING,
    ENV,
    fakeClient(async () => ({
      data: null,
      error: { name: "validation_error", message: "domain not verified" },
    })).client,
  );
  await sendEmail(
    OUTGOING,
    ENV,
    fakeClient(async () => {
      throw new Error("network down");
    }).client,
  );
  await sendEmail(
    OUTGOING,
    { RESEND_API_KEY: "re_test" },
    fakeClient(async () => ({ data: { id: "2" }, error: null })).client,
  );

  assert.deepEqual(await recordedSince(since), ["SENT", "FAILED", "FAILED"]);
});

test("a send that cannot be recorded still answers with its outcome", async () => {
  const sent = await sendEmail(
    OUTGOING,
    ENV,
    fakeClient(async () => ({ data: { id: "1" }, error: null })).client,
    async () => {
      throw new Error("database locked");
    },
  );
  assert.deepEqual(sent, { status: "SENT", resendEmailId: "1" });

  const failed = await sendEmail(
    OUTGOING,
    ENV,
    fakeClient(async () => {
      throw new Error("network down");
    }).client,
    async () => {
      throw new Error("database locked");
    },
  );
  assert.deepEqual(failed, { status: "FAILED", resendEmailId: null });
});

test("the usage counts sent emails of the last 24 hours and warns from the limit", async () => {
  const now = new Date("2001-01-01T12:00:00Z");
  const hour = 60 * 60 * 1000;
  await prisma.emailSend.deleteMany({
    where: { createdAt: { lt: new Date("2002-01-01T00:00:00Z") } },
  });
  await prisma.emailSend.createMany({
    data: [
      ...Array.from({ length: EMAIL_WARNING_LIMIT - 1 }, () => ({
        status: "SENT" as const,
        createdAt: new Date(now.getTime() - hour),
      })),
      { status: "FAILED", createdAt: new Date(now.getTime() - hour) },
      { status: "SENT", createdAt: new Date(now.getTime() - 25 * hour) },
      { status: "SENT", createdAt: new Date(now.getTime() + 1) },
    ],
  });

  assert.deepEqual(await emailUsage(now), {
    sent: EMAIL_WARNING_LIMIT - 1,
    overLimit: false,
  });

  await prisma.emailSend.create({
    data: { status: "SENT", createdAt: new Date(now.getTime() - 24 * hour) },
  });
  assert.deepEqual(await emailUsage(now), {
    sent: EMAIL_WARNING_LIMIT,
    overLimit: true,
  });
  await prisma.emailSend.deleteMany({
    where: { createdAt: new Date(now.getTime() - 24 * hour) },
  });

  await prisma.emailSend.create({
    data: { status: "SENT", createdAt: new Date(now.getTime() - hour) },
  });
  assert.deepEqual(await emailUsage(now), {
    sent: EMAIL_WARNING_LIMIT,
    overLimit: true,
  });
});

test("a send carries the sender, reply-to, both versions and the idempotency key, and answers with Resend's id", async () => {
  const { client, calls } = fakeClient(async () => ({
    data: { id: "1" },
    error: null,
  }));

  assert.deepEqual(await sendEmail(OUTGOING, ENV, client), {
    status: "SENT",
    resendEmailId: "1",
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].payload.to, ORDER.email);
  assert.equal(calls[0].payload.replyTo, "owner@example.com");
  assert.match(String(calls[0].payload.from), /onboarding@resend\.dev/);
  assert.equal(calls[0].payload.subject, OUTGOING.message.subject);
  assert.equal(calls[0].payload.html, OUTGOING.message.html);
  assert.equal(calls[0].payload.text, OUTGOING.message.text);
  assert.deepEqual(calls[0].options, {
    idempotencyKey: "order-accepted/BP2210261",
  });
});

test("a send passes its headers through to Resend", async () => {
  const { client, calls } = fakeClient(async () => ({
    data: { id: "1" },
    error: null,
  }));
  const headers = { "List-Unsubscribe": "<https://example.com/u>" };

  await sendEmail({ ...OUTGOING, headers }, ENV, client);

  assert.deepEqual(calls[0].payload.headers, headers);
});

test("a configured sender replaces the test sender", async () => {
  const { client, calls } = fakeClient(async () => ({
    data: { id: "1" },
    error: null,
  }));

  await sendEmail(
    OUTGOING,
    { ...ENV, EMAIL_FROM: "Поръчки <orders@example.com>" },
    client,
  );

  assert.equal(calls[0].payload.from, "Поръчки <orders@example.com>");
});

test("an error Resend answers with, rather than throws, is a failed send", async () => {
  const { client } = fakeClient(async () => ({
    data: null,
    error: { name: "validation_error", message: "domain not verified" },
  }));

  assert.deepEqual(await sendEmail(OUTGOING, ENV, client), {
    status: "FAILED",
    resendEmailId: null,
  });
});

test("a send that throws is a failed send, not a crash", async () => {
  const { client } = fakeClient(async () => {
    throw new Error("network down");
  });

  assert.deepEqual(await sendEmail(OUTGOING, ENV, client), {
    status: "FAILED",
    resendEmailId: null,
  });
});

test("a key with no reply-to address fails without sending", async () => {
  const { client, calls } = fakeClient(async () => ({
    data: { id: "1" },
    error: null,
  }));

  assert.deepEqual(
    await sendEmail(OUTGOING, { RESEND_API_KEY: "re_test" }, client),
    { status: "FAILED", resendEmailId: null },
  );
  assert.equal(calls.length, 0);
});
