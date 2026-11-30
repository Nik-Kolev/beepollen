import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PrintButton } from "@/components/admin/print-button";
import { getComplaintForPrint } from "@/lib/admin-complaints";
import { requireAdmin } from "@/lib/admin-session";
import {
  CHANNEL_LABEL,
  complaintAcceptedBy,
  complaintNumber,
  REMEDY_LABEL,
} from "@/lib/complaint-messages";
import { SELLER } from "@/lib/site";
import { formatWithdrawalTime } from "@/lib/withdrawal-messages";

export const metadata: Metadata = {
  title: "Рекламация за печат",
};

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-ink-soft">{label}</dt>
          <dd className="font-semibold whitespace-pre-line">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Signature({ label }: { label: string }) {
  return (
    <p className="mt-10">
      {label}: <span className="inline-block w-56 border-b border-current" />
    </p>
  );
}

export default async function ComplaintPrint({
  params,
}: PageProps<"/admin/complaints/[id]">) {
  const { id: raw } = await params;
  await requireAdmin(`/admin/complaints/${raw}`);
  const id = Number(raw);
  const complaint =
    Number.isInteger(id) && id > 0 && id <= 2_147_483_647
      ? await getComplaintForPrint(id)
      : null;
  if (!complaint) notFound();

  const number = complaintNumber(complaint.id);
  const decidedAt = complaint.upheldAt ?? complaint.rejectedAt;

  return (
    <div className="mx-auto w-full max-w-2xl py-6">
      <div className="flex flex-wrap items-center gap-4 print:hidden">
        <Link href="/admin/complaints" className="underline underline-offset-4">
          Към регистъра
        </Link>
        <PrintButton />
      </div>

      <section aria-labelledby="document" className="mt-8">
        <h1 id="document" className="text-2xl font-semibold">
          Документ за приета рекламация {number}
        </h1>
        <Rows
          rows={[
            ["Номер в регистъра", number],
            ["Дата", formatWithdrawalTime(complaint.createdAt)],
            ["Стока", complaint.goods],
            ["Купувач", complaint.name],
            ["Адрес за връзка", complaint.address],
            ["Подадена", CHANNEL_LABEL[complaint.channel]],
            ["Приел", complaintAcceptedBy(complaint.channel)],
          ]}
        />
        <Signature label="Подпис на приелия" />
      </section>

      {decidedAt && complaint.resolution && (
        <section
          aria-labelledby="decision"
          className="mt-12 border-t pt-8 print:break-before-page print:border-0"
        >
          <h2 id="decision" className="text-2xl font-semibold">
            {complaint.upheldAt
              ? `Акт за уважена рекламация ${number}`
              : `Отговор по рекламация ${number}`}
          </h2>
          <Rows
            rows={[
              ["Рекламация", number],
              ["Подадена на", formatWithdrawalTime(complaint.createdAt)],
              ["Стока", complaint.goods],
              ["Купувачът иска", REMEDY_LABEL[complaint.remedy]],
              ["Решение", complaint.upheldAt ? "Уважена" : "Неуважена"],
              [complaint.upheldAt ? "Как" : "Причина", complaint.resolution],
              ["Дата на решението", formatWithdrawalTime(decidedAt)],
              ["Издал", SELLER.name],
            ]}
          />
          {complaint.upheldAt && (
            <p className="text-ink-soft mt-4 text-sm">
              Съставя се в два екземпляра — един за купувача и един за
              продавача.
            </p>
          )}
          <Signature label="Подпис на издалия" />
        </section>
      )}
    </div>
  );
}
