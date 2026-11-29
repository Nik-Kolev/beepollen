import type { Metadata } from "next";
import Link from "next/link";

import { AdminHeader } from "@/components/admin/admin-header";
import {
  ComplaintDecisionForm,
  DecidedComplaint,
} from "@/components/admin/complaint-decision-form";
import { ComplaintEntryForm } from "@/components/admin/complaint-entry-form";
import {
  type AdminComplaint,
  complaintStatus,
  listAllComplaintGoods,
  listComplaints,
} from "@/lib/admin-complaints";
import { requireAdmin } from "@/lib/admin-session";
import {
  CHANNEL_LABEL,
  complaintNumber,
  REMEDY_LABEL,
} from "@/lib/complaint-messages";
import { formatWithdrawalTime } from "@/lib/withdrawal-messages";

export const metadata: Metadata = {
  title: "Рекламации",
};

const STATUS_LABEL = {
  OPEN: "Нова",
  UPHELD: "Уважена",
  REJECTED: "Отказана",
} as const;

const EMAIL_LABEL = {
  SENT: "изпратен на купувача",
  FAILED: "не стигна до купувача — обадете му се",
  SKIPPED: "не е изпратен (имейлите са изключени)",
  BOUNCED: "върнат като недоставен — обадете му се",
} as const;

const EMAIL_UNCONFIRMED_AFTER_MS = 10 * 60 * 1000;

function decisionEmailLabel(complaint: AdminComplaint, decidedAt: Date) {
  if (!complaint.email) return "няма имейл — разпечатайте акта за купувача";
  if (complaint.resolutionEmail) return EMAIL_LABEL[complaint.resolutionEmail];

  return Date.now() - decidedAt.getTime() > EMAIL_UNCONFIRMED_AFTER_MS
    ? "не е потвърдено, че е изпратен — обадете му се"
    : "изпраща се…";
}

function Decision({ complaint }: { complaint: AdminComplaint }) {
  const decidedAt = complaint.upheldAt ?? complaint.rejectedAt;
  if (!decidedAt) {
    return (
      <ComplaintDecisionForm
        id={complaint.id}
        hasEmail={complaint.email !== null}
      />
    );
  }

  return (
    <DecidedComplaint id={complaint.id}>
      <dl className="border-line mt-4 grid gap-x-4 gap-y-1 border-t pt-4 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="text-ink-soft">
          {complaint.upheldAt ? "Как е решена" : "Причина за отказа"}
        </dt>
        <dd className="mb-2 whitespace-pre-line sm:mb-0">
          {complaint.resolution}
        </dd>
        <dt className="text-ink-soft">Решена на</dt>
        <dd className="mb-2 sm:mb-0">
          <time dateTime={decidedAt.toISOString()}>
            {formatWithdrawalTime(decidedAt)}
          </time>
          {complaint.adminEmail && `, ${complaint.adminEmail}`}
        </dd>
        <dt className="text-ink-soft">Имейл с решението</dt>
        <dd>{decisionEmailLabel(complaint, decidedAt)}</dd>
      </dl>
    </DecidedComplaint>
  );
}

export default async function AdminComplaints() {
  const { email } = await requireAdmin("/admin/complaints");
  const [complaints, goods] = await Promise.all([
    listComplaints(),
    listAllComplaintGoods(),
  ]);

  return (
    <div className="w-full">
      <AdminHeader
        title="Рекламации"
        email={email}
        current="/admin/complaints"
        legend="Регистърът на рекламациите, най-новата отгоре. Решете всяка нова до един месец. Купувачът получава документа и решението по имейл, а ако няма имейл, разпечатайте ги и му ги дайте или изпратете по пощата."
      />

      <ComplaintEntryForm goods={goods} />

      {complaints.length === 0 ? (
        <p className="mt-6">Няма подадени рекламации.</p>
      ) : (
        <ul role="list" className="mt-6 flex flex-col gap-4">
          {complaints.map((complaint) => {
            const status = complaintStatus(complaint);

            return (
              <li key={complaint.id}>
                <article
                  aria-labelledby={`complaint-${complaint.id}`}
                  className="bg-surface ring-line rounded-xl p-4 shadow-sm ring-1 sm:p-5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2
                      id={`complaint-${complaint.id}`}
                      className="text-lg font-semibold"
                    >
                      Рекламация {complaintNumber(complaint.id)}
                    </h2>
                    <p
                      className={
                        status === "OPEN"
                          ? "bg-action text-action-ink rounded-full px-3 py-1 text-sm font-semibold"
                          : "text-ink-soft text-sm font-semibold"
                      }
                    >
                      {STATUS_LABEL[status]}
                    </p>
                  </div>
                  <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
                    <dt className="text-ink-soft">Подадена на</dt>
                    <dd className="mb-2 sm:mb-0">
                      <time dateTime={complaint.createdAt.toISOString()}>
                        {formatWithdrawalTime(complaint.createdAt)}
                      </time>
                    </dd>
                    <dt className="text-ink-soft">Стока</dt>
                    <dd className="mb-2 sm:mb-0">{complaint.goods}</dd>
                    <dt className="text-ink-soft">Поръчка</dt>
                    <dd className="mb-2 sm:mb-0">
                      {complaint.orderReference ? (
                        <Link
                          href={`/admin/orders?q=${encodeURIComponent(complaint.orderReference)}`}
                          className="underline underline-offset-4"
                        >
                          {complaint.orderReference}
                        </Link>
                      ) : (
                        "не е посочена"
                      )}
                    </dd>
                    <dt className="text-ink-soft">Иска</dt>
                    <dd className="mb-2 sm:mb-0">
                      {REMEDY_LABEL[complaint.remedy]}
                    </dd>
                    <dt className="text-ink-soft">Купувач</dt>
                    <dd className="mb-2 sm:mb-0">
                      {complaint.name},{" "}
                      <a
                        href={`tel:${complaint.phone}`}
                        className="underline underline-offset-4"
                      >
                        {complaint.phone}
                      </a>
                      {complaint.email && (
                        <>
                          ,{" "}
                          <a
                            href={`mailto:${complaint.email}`}
                            className="break-all underline underline-offset-4"
                          >
                            {complaint.email}
                          </a>
                        </>
                      )}
                    </dd>
                    <dt className="text-ink-soft">Подадена</dt>
                    <dd className="mb-2 sm:mb-0">
                      {CHANNEL_LABEL[complaint.channel]}
                      {complaint.enteredBy &&
                        `, вписана от ${complaint.enteredBy}`}
                    </dd>
                    <dt className="text-ink-soft">Адрес</dt>
                    <dd className="mb-2 sm:mb-0">{complaint.address}</dd>
                  </dl>
                  <p className="mt-3 whitespace-pre-line">
                    {complaint.description}
                  </p>
                  <Decision complaint={complaint} />
                  <p className="mt-4 text-sm">
                    <Link
                      href={`/admin/complaints/${complaint.id}`}
                      className="underline underline-offset-4"
                    >
                      {status === "OPEN"
                        ? "Документ за печат"
                        : "Документ и решение за печат"}
                    </Link>
                  </p>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
