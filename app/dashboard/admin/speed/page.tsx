"use client";

import { useEffect, useState } from "react";
import LoadingBar from "@/components/loading-bar";

type Stat = { count: number; median: number | null; p75: number | null; p95: number | null };
type Summary = { samples: number; ttfb: Stat; fcp: Stat; lcp: Stat };
type Data = {
  days: number;
  total: number;
  overview: { firstOpen: Summary; allOpens: Summary; mobile: Summary; desktop: Summary; tabSwitch: Stat };
  pages: ({ page: string } & Summary)[];
  routes: ({ page: string } & Stat)[];
  apis: { name: string; total: Stat; server: Stat }[];
  roles: ({ role: string } & Summary)[];
};

const s = (v: number | null) => (v == null ? "—" : v >= 1000 ? `${(v / 1000).toFixed(1)}წ` : `${v}ms`);
// ფერი: მწვანე = სწრაფი, ყვითელი = საშუალო, წითელი = ნელი
const tone = (v: number | null, good: number, bad: number) =>
  v == null ? "text-ink-soft" : v <= good ? "text-ledger" : v >= bad ? "text-danger" : "text-[#b7791f]";

function Cell({ v, good = 800, bad = 2500 }: { v: number | null; good?: number; bad?: number }) {
  return <td className={`px-1.5 py-1 text-right whitespace-nowrap ${tone(v, good, bad)}`}>{s(v)}</td>;
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="text-ink-soft">
            {head.map((h, i) => (
              <th key={i} className={`px-1.5 py-1 font-medium ${i === 0 ? "text-left" : "text-right"}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
  );
}

export default function AdminSpeedTab() {
  const [days, setDays] = useState(3);
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    setData(null);
    fetch(`/api/admin/speed?days=${days}`)
      .then((r) => r.json())
      .then(setData)
      .catch(() => {});
  }, [days]);

  const sumRow = (label: string, x: Summary) => (
    <tr key={label} className="border-t border-paper-line">
      <td className="px-1.5 py-1 text-ink">{label} <span className="text-ink-soft">({x.samples})</span></td>
      <Cell v={x.ttfb.median} good={300} bad={1000} />
      <Cell v={x.ttfb.p95} good={300} bad={1000} />
      <Cell v={x.fcp.median} />
      <Cell v={x.lcp.median} />
      <Cell v={x.lcp.p95} />
    </tr>
  );
  const sumHead = ["", "სერვერი", "სერვ. ცუდი", "გამოჩენა", "სრული", "სრ. ცუდი"];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display font-medium text-ink">სიჩქარე (რეალური მომხმარებლები)</h1>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="border border-paper-line rounded-sm px-2 py-1 text-sm bg-white"
        >
          {[1, 3, 7, 30].map((d) => (
            <option key={d} value={d}>ბოლო {d} დღე</option>
          ))}
        </select>
      </div>

      <p className="text-[13px] text-ink-soft">
        „სერვერი“ = რამდენ ხანში უპასუხა Vercel-მა; „გამოჩენა“ = პირველი შიგთავსი ეკრანზე;
        „სრული“ = მთავარი შიგთავსი ეკრანზე. რიცხვი = საშუალო (მედიანა), „ცუდი“ = ყველაზე
        ნელი 5%. ფრჩხილებში — გაზომვების რაოდენობა.
      </p>

      {!data && <LoadingBar />}
      {data && data.total === 0 && (
        <p className="text-sm text-ink-soft text-center">ჯერ მონაცემები არ არის — აპის გამოყენებისას დაგროვდება.</p>
      )}

      {data && data.total > 0 && (
        <>
          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-ink">მთლიანი სურათი</h2>
            <Table
              head={sumHead}
              rows={[
                sumRow("პირველი გახსნა", data.overview.firstOpen),
                sumRow("ყველა გახსნა", data.overview.allOpens),
                sumRow("ტელეფონი", data.overview.mobile),
                sumRow("კომპიუტერი", data.overview.desktop),
                ...data.roles.map((r) => sumRow(r.role, r)),
              ]}
            />
            <p className="text-[13px] text-ink">
              tab-ის გადართვა: საშუალოდ <b>{s(data.overview.tabSwitch.median)}</b>, ცუდ შემთხვევაში{" "}
              <b>{s(data.overview.tabSwitch.p95)}</b> ({data.overview.tabSwitch.count})
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-ink">გვერდის გახსნა — გვერდების მიხედვით</h2>
            <Table head={sumHead} rows={data.pages.map((p) => sumRow(p.page, p))} />
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-ink">tab-ზე გადასვლა (დაჭერიდან გამოჩენამდე)</h2>
            <Table
              head={["გვერდი", "საშუალო", "75%", "ცუდი"]}
              rows={data.routes.map((r) => (
                <tr key={r.page} className="border-t border-paper-line">
                  <td className="px-1.5 py-1 text-ink">{r.page} <span className="text-ink-soft">({r.count})</span></td>
                  <Cell v={r.median} good={300} bad={1500} />
                  <Cell v={r.p75} good={300} bad={1500} />
                  <Cell v={r.p95} good={300} bad={1500} />
                </tr>
              ))}
            />
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-ink">მონაცემების ჩატვირთვა (ყველაზე ნელი ზემოთ)</h2>
            <Table
              head={["მისამართი", "სულ", "სულ ცუდი", "სერვერი", "სერვ. ცუდი"]}
              rows={data.apis.map((a) => (
                <tr key={a.name} className="border-t border-paper-line">
                  <td className="px-1.5 py-1 text-ink">{a.name} <span className="text-ink-soft">({a.total.count})</span></td>
                  <Cell v={a.total.median} good={300} bad={1500} />
                  <Cell v={a.total.p95} good={300} bad={1500} />
                  <Cell v={a.server.median} good={300} bad={1500} />
                  <Cell v={a.server.p95} good={300} bad={1500} />
                </tr>
              ))}
            />
          </section>
        </>
      )}
    </div>
  );
}
