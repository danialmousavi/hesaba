export type JournalLine = {
  id: string; account: {code: string; name: string}; description: string | null;
  debit: string; credit: string;
};
export const amount = (n: string | bigint) => BigInt(n).toLocaleString("fa-IR");

export function Balance({debit,credit}:{debit:bigint;credit:bigint}) {
  const diff = debit-credit;
  return <dl aria-live="polite" className="grid grid-cols-3 gap-3 text-sm [&>div]:rounded-xl [&>div]:p-4 [&_dd]:mt-2 [&_dd]:text-lg [&_dd]:font-bold [&_dd]:wrap-anywhere">
    <div className="bg-blue-50 text-blue-900"><dt>جمع بدهکار</dt><dd>{amount(debit)} ریال</dd></div>
    <div className="bg-violet-50 text-violet-900"><dt>جمع بستانکار</dt><dd>{amount(credit)} ریال</dd></div>
    <div className={diff ? "bg-amber-50 text-amber-950" : "bg-teal-950 text-white"}>
      <dt>{diff ? diff > 0n ? "کسری بستانکار" : "کسری بدهکار" : debit ? "سند تراز است" : "در انتظار مبلغ"}</dt>
      <dd>اختلاف {amount(diff < 0n ? -diff : diff)} ریال</dd>
    </div>
  </dl>;
}

export function JournalLines({lines}:{lines:JournalLine[]}) {
  return <div className="my-4 space-y-3">
    <table className="w-full table-fixed text-start text-sm leading-6 wrap-anywhere [&_td]:p-3 [&_th]:p-3 [&_th]:text-start">
      <caption className="sr-only">ردیف‌های سند به ریال</caption>
      <thead className="bg-slate-100"><tr><th>حساب</th><th>شرح ردیف</th><th className="text-blue-800">بدهکار (ریال)</th><th className="text-violet-800">بستانکار (ریال)</th></tr></thead>
      <tbody>{lines.map(l => <tr key={l.id} className="border-b border-slate-100 hover:bg-slate-50">
        <td className="font-semibold"><bdi>{l.account.code}</bdi> · {l.account.name}</td><td>{l.description || "—"}</td>
        <td className="font-bold text-blue-800">{l.debit==="0"?"—":amount(l.debit)}</td>
        <td className="font-bold text-violet-800">{l.credit==="0"?"—":amount(l.credit)}</td>
      </tr>)}</tbody>
    </table>
    <Balance debit={lines.reduce((s,l)=>s+BigInt(l.debit),0n)} credit={lines.reduce((s,l)=>s+BigInt(l.credit),0n)}/>
  </div>;
}
