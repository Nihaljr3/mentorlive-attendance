import { NextResponse, type NextRequest } from "next/server";
import * as XLSX from "xlsx";
import { requireAdmin } from "@/lib/auth/session";
import { todayIst } from "@/lib/dates";
import { parseFilters } from "@/lib/reports/filters";
import { buildReport } from "@/lib/reports/build";

// Excel download. Admin only; the same filters and data as the on-screen report.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  await requireAdmin();
  const f = parseFilters(Object.fromEntries(req.nextUrl.searchParams), todayIst());
  const report = await buildReport(f);

  const wb = XLSX.utils.book_new();
  for (const sheet of report.sheets) {
    const header = [
      [`MENTORLIVE · ${report.title}`],
      [`Period: ${report.period}`, "", `Filters: ${report.filterText}`],
      ...report.notes.map((n) => [n]),
      [],
    ];
    const ws = XLSX.utils.aoa_to_sheet([...header, sheet.columns, ...sheet.rows]);
    const headerRow = header.length; // 0-based index of the column-name row
    // Note: frozen panes are not written by the free SheetJS edition; the header row gets an auto-filter instead.
    ws["!cols"] = sheet.columns.map((c, i) => {
      const longest = Math.max(c.length, ...sheet.rows.slice(0, 200).map((r) => String(r[i] ?? "").length));
      return { wch: Math.min(40, Math.max(6, longest + 2)) };
    });
    ws["!autofilter"] = {
      ref: XLSX.utils.encode_range({ s: { r: headerRow, c: 0 }, e: { r: headerRow + sheet.rows.length, c: sheet.columns.length - 1 } }),
    };
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }

  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${report.fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
