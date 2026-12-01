import type {
  Carrier,
  ComplaintChannel,
  ComplaintRemedy,
} from "@/generated/prisma/enums";
import {
  complaintAcceptedBy,
  complaintNumber,
  REMEDY_LABEL,
} from "@/lib/complaint-messages";
import {
  type DeliveryMethod,
  deliveryText,
  DISPATCH_NOTE,
  LOCAL_DELIVERY_CITY,
} from "@/lib/delivery";
import {
  EMAIL_COLOR,
  escapeHtml,
  renderLayout,
  textFooter,
} from "@/lib/email/layout";
import {
  LEGAL_GUARANTEE_EMAIL_NOTICE,
  LEGAL_GUARANTEE_NOTICE_ALT,
  LEGAL_GUARANTEE_PATH,
  LEGAL_GUARANTEE_RIGHTS,
  YOUR_EUROPE_GUARANTEES,
} from "@/lib/legal-guarantee";
import { formatPrice } from "@/lib/money";
import { CARRIER_NAMES, officePlace } from "@/lib/offices";
import { CONTACT_EMAIL, OWNER_PHONE, SELLER, SITE_URL } from "@/lib/site";
import { formatWithdrawalTime } from "@/lib/withdrawal-messages";
import {
  CONFORMITY,
  DISPUTE_APPLICATION,
  DISPUTE_BODIES,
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

export type OrderEmailData = {
  reference: string;
  contactName: string;
  contactPhone: string;
  email: string;
  items: { name: string; quantity: number; unitPriceCents: number }[];
  deliveryMethod: DeliveryMethod;
  deliveryCents: number;
  totalCents: number;
  office: EmailOffice | null;
  unsubscribeUrl?: string;
};

export type EmailOffice = {
  carrier: Carrier;
  city: string;
  name: string;
  street: string;
};

export type WithdrawalEmailData = {
  reference: string;
  withdrawnAt: Date;
  sent: boolean;
  local: boolean;
  contactPhone: string;
  email: string;
};

export type EmailMessage = {
  subject: string;
  html: string;
  text: string;
};

const CELL = `padding:8px 0;border-bottom:1px solid ${EMAIL_COLOR.line};`;

function paragraph(html: string) {
  return `<p style="margin:0 0 16px;">${html}</p>`;
}

function officeText(office: EmailOffice) {
  return `${officePlace(office.city, office.name)}, ${office.street}`;
}

function carrierOffice(office: EmailOffice) {
  return `офис на ${CARRIER_NAMES[office.carrier]}`;
}

function summaryHtml(rows: [label: string, value: string][]) {
  const cells = rows
    .map(
      ([label, value]) => `<tr>
  <td style="padding:4px 12px 4px 0;color:${EMAIL_COLOR.inkSoft};white-space:nowrap;vertical-align:top;">${escapeHtml(label)}</td>
  <td style="padding:4px 0;font-weight:bold;">${escapeHtml(value)}</td>
</tr>`,
    )
    .join("");

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;background:${EMAIL_COLOR.ground};border-radius:8px;">
<tr><td style="padding:12px 16px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0">
${cells}
</table>
</td></tr>
</table>`;
}

function deliveryShort(order: Pick<OrderEmailData, "office">) {
  return order.office
    ? `${CARRIER_NAMES[order.office.carrier]}, ${officeText(order.office)}`
    : `На ръка, гр. ${LOCAL_DELIVERY_CITY}`;
}

function orderSummary(order: OrderEmailData) {
  return summaryHtml([
    ["Поръчка", order.reference],
    ["Общо", formatPrice(order.totalCents)],
    ["Доставка", deliveryShort(order)],
    [
      "Плащане",
      order.office && order.deliveryCents === 0
        ? "при получаване, плюс доставката по тарифата на куриера"
        : "при получаване",
    ],
  ]);
}

function linesHtml(order: OrderEmailData) {
  const rows = order.items
    .map(
      (item) => `<tr>
  <td style="${CELL}">${escapeHtml(item.name)}<br><span style="color:${EMAIL_COLOR.inkSoft};white-space:nowrap;">${item.quantity} × ${formatPrice(item.unitPriceCents)}</span></td>
  <td align="right" style="${CELL}white-space:nowrap;">${formatPrice(item.quantity * item.unitPriceCents)}</td>
</tr>`,
    )
    .join("");

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;border-top:1px solid ${EMAIL_COLOR.line};">
${rows}
<tr>
  <td style="padding:8px 0 0;color:${EMAIL_COLOR.inkSoft};">Доставка</td>
  <td align="right" style="padding:8px 0 0;">${escapeHtml(deliveryText(order.deliveryMethod, order.deliveryCents))}</td>
</tr>
<tr>
  <td style="padding:8px 0 0;font-weight:bold;">Общо</td>
  <td align="right" style="padding:8px 0 0;font-weight:bold;color:${EMAIL_COLOR.action};white-space:nowrap;">${formatPrice(order.totalCents)}</td>
</tr>
</table>`;
}

function linesText(order: OrderEmailData) {
  return [
    ...order.items.map(
      (item) =>
        `${item.name} — ${item.quantity} × ${formatPrice(item.unitPriceCents)} = ${formatPrice(item.quantity * item.unitPriceCents)}`,
    ),
    `Доставка: ${deliveryText(order.deliveryMethod, order.deliveryCents)}`,
    `Общо: ${formatPrice(order.totalCents)}`,
  ].join("\n");
}

function deliverySentence(order: OrderEmailData) {
  return order.office
    ? `Ще изпратим поръчката до ${carrierOffice(order.office)}: ${officeText(order.office)}. ${DISPATCH_NOTE}`
    : `Ще се свържем с вас по телефона, за да уговорим доставката в гр. ${LOCAL_DELIVERY_CITY}.`;
}

function link(href: string, label: string) {
  return `<a href="${escapeHtml(href)}" style="color:${EMAIL_COLOR.action};">${escapeHtml(label)}</a>`;
}

const LEGAL_GUARANTEE_URL = `${SITE_URL}${LEGAL_GUARANTEE_PATH}`;

const LEGAL_GUARANTEE_HTML = [
  `<a href="${escapeHtml(LEGAL_GUARANTEE_URL)}" style="display:block;margin:0 0 12px;"><img src="${SITE_URL}${LEGAL_GUARANTEE_EMAIL_NOTICE}" width="550" alt="${escapeHtml(LEGAL_GUARANTEE_NOTICE_ALT)}" style="display:block;border:0;width:100%;max-width:550px;height:auto;"></a>`,
  paragraph(
    `${link(LEGAL_GUARANTEE_URL, LEGAL_GUARANTEE_RIGHTS)} · ${link(YOUR_EUROPE_GUARANTEES.href, YOUR_EUROPE_GUARANTEES.display)}`,
  ),
].join("\n");

const LEGAL_GUARANTEE_TEXT = `${LEGAL_GUARANTEE_RIGHTS}: ${LEGAL_GUARANTEE_URL}. Повече: ${YOUR_EUROPE_GUARANTEES.href}.`;

const SUBSCRIBED =
  "Абонирани сте за промоциите и известията ни за ново зареждане.";

function subscribedHtml(order: OrderEmailData) {
  return order.unsubscribeUrl
    ? [
        paragraph(
          `${escapeHtml(SUBSCRIBED)} ${link(order.unsubscribeUrl, "Отписване")}`,
        ),
      ]
    : [];
}

function subscribedText(order: OrderEmailData) {
  return order.unsubscribeUrl
    ? [`${SUBSCRIBED} Отписване: ${order.unsubscribeUrl}`]
    : [];
}

const SELLER_LINE = `Продавач: ${SELLER.name}, ${SELLER.address}, ЕИК ${SELLER.eik}, тел. ${OWNER_PHONE.display}, ${CONTACT_EMAIL}.`;

const WITHDRAWAL_TERMS = [
  WITHDRAWAL_RIGHT,
  SEALED_PACKAGES,
  RETURN_TERMS,
  REFUND_TERMS,
];

const WITHDRAW_URL = `${SITE_URL}/withdraw`;

const TERMS_URL = `${SITE_URL}/terms`;

const WITHDRAWAL_WAYS_HTML = paragraph(
  `Отказ можете да заявите онлайн на ${link(WITHDRAW_URL, WITHDRAW_URL)}, ${escapeHtml(WITHDRAWAL_BY_FORM)}, или ${escapeHtml(WITHDRAWAL_BY_STATEMENT)}. ${escapeHtml(WITHDRAWAL_DEADLINE)} Повече има в ${link(TERMS_URL, "общите условия")}.`,
);

const WITHDRAWAL_WAYS_TEXT = `Отказ можете да заявите онлайн на ${WITHDRAW_URL}, ${WITHDRAWAL_BY_FORM}, или ${WITHDRAWAL_BY_STATEMENT}. ${WITHDRAWAL_DEADLINE} Повече има в общите условия: ${TERMS_URL}.`;

const DISPUTES_HTML = paragraph(
  `${escapeHtml(DISPUTE_BODIES)} ${escapeHtml(DISPUTE_APPLICATION.lead)} ${link(DISPUTE_APPLICATION.href, DISPUTE_APPLICATION.label)}.`,
);

const DISPUTES_TEXT = `${DISPUTE_BODIES} ${DISPUTE_APPLICATION.lead} ${DISPUTE_APPLICATION.label}: ${DISPUTE_APPLICATION.href}.`;

const WITHDRAWAL_FORM_HTML = `${paragraph(`<strong>${escapeHtml(WITHDRAWAL_FORM.title)}</strong><br>${escapeHtml(WITHDRAWAL_FORM.intro)}`)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;background:${EMAIL_COLOR.ground};border-radius:8px;">
<tr><td style="padding:12px 16px 4px;">
${WITHDRAWAL_FORM.lines.map((line) => `<p style="margin:0 0 8px;">${escapeHtml(line)}</p>`).join("\n")}
<p style="margin:0 0 8px;color:${EMAIL_COLOR.inkSoft};">${escapeHtml(WITHDRAWAL_FORM.note)}</p>
</td></tr>
</table>`;

const WITHDRAWAL_FORM_TEXT = [
  `${WITHDRAWAL_FORM.title}. ${WITHDRAWAL_FORM.intro}`,
  ...WITHDRAWAL_FORM.lines,
  WITHDRAWAL_FORM.note,
].join("\n");

export function orderAcceptedEmail(order: OrderEmailData): EmailMessage {
  const greeting = `Здравейте! Приехме поръчка ${order.reference}.`;
  const payment = "Плащате при получаване.";

  return {
    subject: `Поръчка ${order.reference} е приета`,
    html: renderLayout({
      preheader: `${greeting} ${payment}`,
      heading: "Благодарим за поръчката!",
      bodyHtml: [
        paragraph(escapeHtml(greeting)),
        orderSummary(order),
        linesHtml(order),
        paragraph(`${escapeHtml(deliverySentence(order))} ${payment}`),
        ...WITHDRAWAL_TERMS.map((line) => paragraph(escapeHtml(line))),
        WITHDRAWAL_WAYS_HTML,
        paragraph(escapeHtml(CONFORMITY)),
        LEGAL_GUARANTEE_HTML,
        DISPUTES_HTML,
        paragraph(escapeHtml(SELLER_LINE)),
        WITHDRAWAL_FORM_HTML,
        ...subscribedHtml(order),
      ].join("\n"),
    }),
    text: [
      "Благодарим за поръчката!",
      greeting,
      linesText(order),
      `${deliverySentence(order)} ${payment}`,
      ...WITHDRAWAL_TERMS,
      WITHDRAWAL_WAYS_TEXT,
      CONFORMITY,
      LEGAL_GUARANTEE_TEXT,
      DISPUTES_TEXT,
      SELLER_LINE,
      WITHDRAWAL_FORM_TEXT,
      ...subscribedText(order),
      textFooter(),
    ].join("\n\n"),
  };
}

export function ownerNotificationEmail(order: OrderEmailData): EmailMessage {
  const delivery = order.office
    ? `До ${carrierOffice(order.office)}: ${officeText(order.office)}`
    : `Доставка на ръка в гр. ${LOCAL_DELIVERY_CITY}`;
  const contact = `${order.contactName}, ${order.contactPhone}, ${order.email}`;

  return {
    subject: `Нова поръчка ${order.reference} — ${formatPrice(order.totalCents)}`,
    html: renderLayout({
      preheader: `${order.contactName} · ${formatPrice(order.totalCents)}`,
      heading: `Нова поръчка ${order.reference}`,
      toOwner: true,
      bodyHtml: [
        summaryHtml([
          ["Общо", formatPrice(order.totalCents)],
          ["Доставка", deliveryShort(order)],
        ]),
        paragraph(
          `${escapeHtml(order.contactName)}<br>${link(`tel:${order.contactPhone}`, order.contactPhone)}<br>${link(`mailto:${order.email}`, order.email)}`,
        ),
        linesHtml(order),
        paragraph(link(`${SITE_URL}/admin/orders`, "Отвори поръчките")),
      ].join("\n"),
    }),
    text: [
      `Нова поръчка ${order.reference}`,
      contact,
      delivery,
      linesText(order),
      `${SITE_URL}/admin/orders`,
    ].join("\n\n"),
  };
}

export function withdrawalReceivedEmail(
  withdrawal: WithdrawalEmailData,
): EmailMessage {
  const received = `Здравейте! Получихме отказа ви от договора по поръчка ${withdrawal.reference}, заявен на ${formatWithdrawalTime(withdrawal.withdrawnAt)}.`;
  const content = `Данни от поръчката: телефон ${withdrawal.contactPhone}, имейл ${withdrawal.email}.`;
  const next = !withdrawal.sent
    ? "Поръчката няма да бъде изпратена."
    : withdrawal.local
      ? "Ще ви се обадим, за да уговорим как да ни върнете стоката."
      : `Ще ви се обадим, за да уговорим връщането. ${OFFICE_RETURN}`;

  return {
    subject: `Отказът от договора по поръчка ${withdrawal.reference} е получен`,
    html: renderLayout({
      preheader: next,
      heading: "Отказът е получен",
      bodyHtml: [
        paragraph(escapeHtml(received)),
        paragraph(escapeHtml(content)),
        paragraph(escapeHtml(next)),
      ].join("\n"),
    }),
    text: ["Отказът е получен", received, content, next, textFooter()].join(
      "\n\n",
    ),
  };
}

export function ownerWithdrawalEmail(
  withdrawal: WithdrawalEmailData & { withdrawalName: string | null },
): EmailMessage {
  const received = `Купувачът заяви отказ от поръчка ${withdrawal.reference} на ${formatWithdrawalTime(withdrawal.withdrawnAt)}.`;
  const next = withdrawal.sent
    ? "Поръчката вече е изпратена или предадена — уговорете връщането на стоката."
    : "Поръчката още не е изпратена — не я изпращайте.";
  const name = withdrawal.withdrawalName ? [withdrawal.withdrawalName] : [];

  return {
    subject: `Отказ от поръчка ${withdrawal.reference}`,
    html: renderLayout({
      preheader: next,
      heading: `Отказ от поръчка ${withdrawal.reference}`,
      toOwner: true,
      bodyHtml: [
        paragraph(escapeHtml(received)),
        paragraph(escapeHtml(next)),
        paragraph(
          [
            ...name.map(escapeHtml),
            link(`tel:${withdrawal.contactPhone}`, withdrawal.contactPhone),
            link(`mailto:${withdrawal.email}`, withdrawal.email),
          ].join("<br>"),
        ),
        paragraph(link(`${SITE_URL}/admin/orders`, "Отвори поръчките")),
      ].join("\n"),
    }),
    text: [
      `Отказ от поръчка ${withdrawal.reference}`,
      received,
      next,
      [...name, withdrawal.contactPhone, withdrawal.email].join(", "),
      `${SITE_URL}/admin/orders`,
    ].join("\n\n"),
  };
}

export function ownerWithdrawalUnacknowledgedEmail(
  withdrawal: WithdrawalEmailData,
): EmailMessage {
  const failed = `Потвърждението на отказа от поръчка ${withdrawal.reference} не стигна до купувача и след няколко опита.`;
  const call = `Обадете му се днес на ${withdrawal.contactPhone} и потвърдете отказа по телефона.`;

  return {
    subject: `Потвърждението за отказ от ${withdrawal.reference} не стигна`,
    html: renderLayout({
      preheader: call,
      heading: "Потвърждението не стигна",
      toOwner: true,
      bodyHtml: [
        paragraph(escapeHtml(failed)),
        paragraph(escapeHtml(call)),
        paragraph(
          link(`tel:${withdrawal.contactPhone}`, withdrawal.contactPhone),
        ),
        paragraph(link(`${SITE_URL}/admin/orders`, "Отвори поръчките")),
      ].join("\n"),
    }),
    text: [
      "Потвърждението не стигна",
      failed,
      call,
      `${SITE_URL}/admin/orders`,
    ].join("\n\n"),
  };
}

export type UnmatchedWithdrawalEmailData = {
  reference: string;
  orderPhone: string;
  typed: { name: string; phone: string; email: string };
};

export function ownerUnmatchedWithdrawalEmail(
  withdrawal: UnmatchedWithdrawalEmailData,
): EmailMessage {
  const { reference, orderPhone, typed } = withdrawal;
  const refused = `Някой заяви отказ от поръчка ${reference}, но телефонът или имейлът не съвпаднаха с поръчката, затова сайтът не прие отказа.`;
  const check = `Обадете се на телефона от поръчката, ${orderPhone}, и проверете дали купувачът се отказва. Отказ, заявен в срок, важи и така.`;
  const later =
    "Следващите такива опити за тази поръчка се виждат само в историята ѝ.";
  const typedLines = [
    `Име: ${typed.name}`,
    `Телефон: ${typed.phone}`,
    `Имейл: ${typed.email}`,
  ];

  return {
    subject: `Неприет отказ от поръчка ${reference}`,
    html: renderLayout({
      preheader: check,
      heading: `Неприет отказ от поръчка ${reference}`,
      toOwner: true,
      bodyHtml: [
        paragraph(escapeHtml(refused)),
        paragraph(
          ["Въведено във формата:", ...typedLines].map(escapeHtml).join("<br>"),
        ),
        paragraph(escapeHtml(check)),
        paragraph(escapeHtml(later)),
        paragraph(link(`${SITE_URL}/admin/orders`, "Отвори поръчките")),
      ].join("\n"),
    }),
    text: [
      `Неприет отказ от поръчка ${reference}`,
      refused,
      ["Въведено във формата:", ...typedLines].join("\n"),
      check,
      later,
      `${SITE_URL}/admin/orders`,
    ].join("\n\n"),
  };
}

export type ComplaintEmailData = {
  number: number;
  createdAt: Date;
  goods: string;
  remedy: ComplaintRemedy;
  orderReference: string | null;
  name: string;
  phone: string;
  email: string;
  address: string;
  description: string;
};

export function complaintReceivedEmail(
  complaint: Pick<ComplaintEmailData, "number" | "createdAt" | "goods"> & {
    channel: ComplaintChannel;
  },
): EmailMessage {
  const number = complaintNumber(complaint.number);
  const received =
    "Здравейте! Приехме рекламацията ви и я вписахме в регистъра на рекламациите. Този имейл е документът за това.";
  const rows: [string, string][] = [
    ["Номер в регистъра", number],
    ["Дата", formatWithdrawalTime(complaint.createdAt)],
    ["Стока", complaint.goods],
    ["Приел", complaintAcceptedBy(complaint.channel)],
  ];
  const next = `Ще ви се обадим, за да уговорим как да я решим. Документа за плащане, ако го имате, и снимки на стоката изпратете, като отговорите на този имейл. Ако имате въпроси, обадете се на ${OWNER_PHONE.display}.`;

  return {
    subject: `Рекламация ${number} е приета`,
    html: renderLayout({
      preheader: `Рекламацията е вписана под ${number}.`,
      heading: "Рекламацията е приета",
      bodyHtml: [
        paragraph(escapeHtml(received)),
        summaryHtml(rows),
        paragraph(escapeHtml(next)),
      ].join("\n"),
    }),
    text: [
      "Рекламацията е приета",
      received,
      rows.map(([label, value]) => `${label}: ${value}`).join("\n"),
      next,
      textFooter(),
    ].join("\n\n"),
  };
}

export function ownerComplaintEmail(
  complaint: ComplaintEmailData,
): EmailMessage {
  const number = complaintNumber(complaint.number);
  const rows: [string, string][] = [
    ["Дата", formatWithdrawalTime(complaint.createdAt)],
    ["Стока", complaint.goods],
    ["Поръчка", complaint.orderReference ?? "не е посочена"],
    ["Иска", REMEDY_LABEL[complaint.remedy]],
    ["Име", complaint.name],
    ["Адрес", complaint.address],
  ];
  const description = escapeHtml(complaint.description).replaceAll(
    "\n",
    "<br>",
  );

  return {
    subject: `Рекламация ${number}`,
    html: renderLayout({
      preheader: `${complaint.goods}: ${REMEDY_LABEL[complaint.remedy]}`,
      heading: `Рекламация ${number}`,
      toOwner: true,
      bodyHtml: [
        summaryHtml(rows),
        paragraph(description),
        paragraph(
          [
            link(`tel:${complaint.phone}`, complaint.phone),
            link(`mailto:${complaint.email}`, complaint.email),
          ].join("<br>"),
        ),
        paragraph(link(`${SITE_URL}/admin/complaints`, "Отвори рекламациите")),
      ].join("\n"),
    }),
    text: [
      `Рекламация ${number}`,
      rows.map(([label, value]) => `${label}: ${value}`).join("\n"),
      complaint.description,
      [complaint.phone, complaint.email].join(", "),
      `${SITE_URL}/admin/complaints`,
    ].join("\n\n"),
  };
}

export type ComplaintDecisionEmailData = {
  number: number;
  createdAt: Date;
  goods: string;
  upheld: boolean;
  decidedAt: Date;
  resolution: string;
};

export function complaintDecisionEmail(
  complaint: ComplaintDecisionEmailData,
): EmailMessage {
  const number = complaintNumber(complaint.number);
  const heading = complaint.upheld
    ? `Акт за уважена рекламация ${number}`
    : `Отговор по рекламация ${number}`;
  const intro = complaint.upheld
    ? "Здравейте! Уважихме рекламацията ви. Този имейл е вашият екземпляр от акта за това."
    : "Здравейте! Разгледахме рекламацията ви и не можем да я уважим. Причината е по-долу.";
  const rows: [string, string][] = [
    ["Рекламация", number],
    ["Подадена на", formatWithdrawalTime(complaint.createdAt)],
    ["Стока", complaint.goods],
    ["Решение", complaint.upheld ? "Уважена" : "Неуважена"],
    [complaint.upheld ? "Как" : "Причина", complaint.resolution],
    ["Дата на решението", formatWithdrawalTime(complaint.decidedAt)],
    ["Издал", SELLER.name],
  ];
  const next = complaint.upheld
    ? `Ако имате въпроси, обадете се на ${OWNER_PHONE.display}.`
    : `Ако не сте съгласни, обадете ни се на ${OWNER_PHONE.display}. Можете да се обърнете и към Комисията за защита на потребителите или към съда.`;

  return {
    subject: heading,
    html: renderLayout({
      preheader: complaint.upheld ? "Рекламацията е уважена." : intro,
      heading,
      bodyHtml: [
        paragraph(escapeHtml(intro)),
        summaryHtml(rows),
        paragraph(escapeHtml(next)),
      ].join("\n"),
    }),
    text: [
      heading,
      intro,
      rows.map(([label, value]) => `${label}: ${value}`).join("\n"),
      next,
      textFooter(),
    ].join("\n\n"),
  };
}

export function orderSentEmail(
  order: OrderEmailData & { office: EmailOffice },
): EmailMessage {
  const sent = `Здравейте! Изпратихме поръчка ${order.reference} до ${carrierOffice(order.office)}: ${officeText(order.office)}.`;
  const courier =
    order.deliveryCents > 0 ? "" : " и доставката по тарифата на куриера";
  const pay = `При получаване ще платите ${formatPrice(order.totalCents)}${courier}.`;

  return {
    subject: `Поръчка ${order.reference} е изпратена`,
    html: renderLayout({
      preheader: pay,
      heading: "Поръчката е изпратена",
      bodyHtml: [
        paragraph(escapeHtml(sent)),
        summaryHtml([
          ["Поръчка", order.reference],
          ["За плащане", formatPrice(order.totalCents)],
          ["Офис", officeText(order.office)],
        ]),
        paragraph(escapeHtml(pay)),
      ].join("\n"),
    }),
    text: ["Поръчката е изпратена", sent, pay, textFooter()].join("\n\n"),
  };
}

export function orderUpdatedEmail(order: OrderEmailData): EmailMessage {
  const updated = `Здравейте! Обновихме данните по поръчка ${order.reference}.`;
  const payment = "Плащате при получаване.";
  const phone = `Телефонът, на който ще ви търсим: ${order.contactPhone}.`;

  return {
    subject: `Поръчка ${order.reference} е обновена`,
    html: renderLayout({
      preheader: updated,
      heading: "Поръчката е обновена",
      bodyHtml: [
        paragraph(escapeHtml(updated)),
        orderSummary(order),
        linesHtml(order),
        paragraph(`${escapeHtml(deliverySentence(order))} ${payment}`),
        paragraph(escapeHtml(phone)),
        ...subscribedHtml(order),
      ].join("\n"),
    }),
    text: [
      "Поръчката е обновена",
      updated,
      linesText(order),
      `${deliverySentence(order)} ${payment}`,
      phone,
      ...subscribedText(order),
      textFooter(),
    ].join("\n\n"),
  };
}

export function orderCancelledEmail(
  order: OrderEmailData,
  withdrawn = false,
): EmailMessage {
  const cancelled = withdrawn
    ? `Здравейте! Поръчка ${order.reference} е анулирана след отказа ви и няма да бъде изпратена.`
    : `Здравейте! Поръчка ${order.reference} е анулирана и няма да бъде изпратена.`;
  const contact = `За въпроси: ${OWNER_PHONE.display}.`;

  return {
    subject: `Поръчка ${order.reference} е анулирана`,
    html: renderLayout({
      preheader: cancelled,
      heading: "Поръчката е анулирана",
      bodyHtml: [
        paragraph(escapeHtml(cancelled)),
        paragraph(escapeHtml(contact)),
      ].join("\n"),
    }),
    text: ["Поръчката е анулирана", cancelled, contact, textFooter()].join(
      "\n\n",
    ),
  };
}
