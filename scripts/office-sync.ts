import { existsSync } from "node:fs";

import type { Carrier } from "@/generated/prisma/enums";
import type { EcontOfficeRecord } from "@/lib/offices";
import { fetchEcontOffices } from "@/lib/econt-nomenclature";
import {
  readOfficeSnapshot,
  SNAPSHOT_PATHS,
  writeOfficeSnapshot,
} from "@/lib/office-snapshot";
import { fetchSpeedyOffices } from "@/lib/speedy-nomenclature";

const FETCHERS: Record<Carrier, () => Promise<EcontOfficeRecord[]>> = {
  ECONT: () => fetchEcontOffices(),
  SPEEDY: () => fetchSpeedyOffices(),
};

function byCode(offices: EcontOfficeRecord[]): Map<string, EcontOfficeRecord> {
  return new Map(offices.map((office) => [office.code, office]));
}

function describe(office: EcontOfficeRecord): string {
  return `${office.code} ${office.city}, ${office.name}`.replace(/\s+/g, " ");
}

function report(previous: EcontOfficeRecord[], next: EcontOfficeRecord[]) {
  const before = byCode(previous);
  const after = byCode(next);

  const added = next.filter((office) => !before.has(office.code));
  const removed = previous.filter((office) => !after.has(office.code));
  const changed = next.filter((office) => {
    const old = before.get(office.code);

    return old !== undefined && JSON.stringify(old) !== JSON.stringify(office);
  });

  for (const office of added) console.log(`  + ${describe(office)}`);
  for (const office of removed) console.log(`  - ${describe(office)}`);
  for (const office of changed) console.log(`  ~ ${describe(office)}`);

  console.log(
    `${next.length} offices: ${added.length} added, ${removed.length} removed, ${changed.length} changed.`,
  );
}

const MAX_SHRINK = 0.2;

function carrierArgument(): Carrier {
  const carrier = process.argv[2];

  if (carrier !== "ECONT" && carrier !== "SPEEDY") {
    throw new Error("Usage: office-sync.ts ECONT|SPEEDY");
  }

  return carrier;
}

async function main() {
  const carrier = carrierArgument();
  const path = SNAPSHOT_PATHS[carrier];
  const previous = existsSync(path) ? readOfficeSnapshot(carrier) : [];
  const next = await FETCHERS[carrier]();

  if (next.length === 0) {
    throw new Error(
      `${carrier} returned no offices; the snapshot was left alone`,
    );
  }

  if (next.length < previous.length * (1 - MAX_SHRINK)) {
    throw new Error(
      `${carrier} returned ${next.length} offices against ${previous.length} in the snapshot, which was left alone. Delete it to accept the smaller list.`,
    );
  }

  writeOfficeSnapshot(carrier, next);
  report(previous, next);
  console.log(`Wrote ${path}. Review the diff before committing it.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
