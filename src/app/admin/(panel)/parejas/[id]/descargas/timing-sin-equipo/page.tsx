import { TimingSchedule, VendorTimingTable } from "@/components/planner/timing";
import { PrintSheet } from "@/components/print/print-sheet";
import { downloadsPath } from "@/components/print/sheets";
import { coupleTiming } from "@/core/timing";
import { sheetCouple } from "../data";

export const dynamic = "force-dynamic";

/** The timing as the couple sees it: no team columns and no team-only moments. */
export default async function TimingWithoutTeamDownloadPage({ params }: { params: Promise<{ id: string }> }) {
  const couple = await sheetCouple(params);
  return (
    <PrintSheet couple={couple} title="Timing" back={downloadsPath(couple.id)}>
      <TimingSchedule timing={coupleTiming(couple.timing)} showHoursMinutes={couple.timingSettings.showHoursMinutes} />
      <VendorTimingTable items={couple.vendorTiming} />
    </PrintSheet>
  );
}
