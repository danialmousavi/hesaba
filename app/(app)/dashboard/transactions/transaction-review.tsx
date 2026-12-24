import { useState } from "react";
import { Modal } from "@/components/ui/overlays";
import { Button } from "@/components/ui/primitives";
import { organizationFetch as fetch } from "@/lib/organization-fetch";
import { accountName, rial, TransactionSummary } from "./transaction-card";
import type { Draft, Posted } from "./types";

type Props = {
  draft: Draft; action: "delete" | "post"; onClose: () => void;
  onDone: (journal: Posted["journalEntry"]) => void; onFailure: (message: string) => void;
};

export function TransactionReview({ draft, action, onClose, onDone, onFailure }: Props) {
  const [pending, setPending] = useState(false);
  const posting = action === "post";
  const accounts = draft.type === "INCOME" ? [draft.settlementAccount, draft.categoryAccount] : [draft.categoryAccount, draft.settlementAccount];
  const uncertain = posting ? "نتیجه ثبت نامشخص است. قبل از تلاش دوباره، اسناد و تب ثبت‌شده را بررسی کنید." : "نتیجه حذف نامشخص است. فهرست را بررسی کنید.";
  async function confirm() {
    if (pending) return;
    setPending(true);
    try {
      const response = await fetch("/api/transactions/" + draft.id + (posting ? "/post" : ""), {
        method: posting ? "POST" : "DELETE",
        headers: { "x-expected-updated-at": draft.updatedAt },
      });
      const body = await response.json();
      if (!response.ok) return onFailure(response.status >= 500 ? uncertain : body.error || "عملیات انجام نشد.");
      onDone(posting ? body.journal : null);
    } catch { onFailure(uncertain); }
    finally { setPending(false); }
  }
  return <Modal open onOpenChange={open => { if (!open && !pending) onClose(); }}
    title={posting ? "پیش‌نمایش سند حسابداری" : "حذف پیش‌نویس"}
    description={posting ? "با تأیید، سند ثبت می‌شود و مبلغ در گزارش‌ها می‌آید." : "این پیش‌نویس حذف شود؟ این کار قابل بازگشت نیست."}>
    <div className="space-y-4">
      <TransactionSummary item={draft}/>
      {posting && <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
        {accounts.map((account,i) => <div key={i} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm wrap-anywhere">
          <dt className="flex items-center gap-2">
            <span className={"shrink-0 rounded-lg px-2 py-1 text-xs " + (i ? "bg-violet-50 text-violet-900" : "bg-blue-50 text-blue-900")}>{i ? "بستانکار" : "بدهکار"}</span>
            <span>{accountName(account)}</span>
          </dt>
          <dd className="ms-auto font-bold">{rial(draft.amount)}</dd>
        </div>)}
      </dl>}
      <div className="flex flex-wrap gap-2">
        <Button className="grow" variant={posting ? "primary" : "danger"} loading={pending} onClick={confirm}>{posting ? "تأیید و ثبت نهایی" : "تأیید حذف"}</Button>
        <Button variant="outline" disabled={pending} onClick={onClose}>انصراف</Button>
      </div>
    </div>
  </Modal>;
}
