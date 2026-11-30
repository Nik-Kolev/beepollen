import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { z } from "zod";

import type { EcontOfficeRecord } from "@/lib/offices";
import type { Carrier } from "@/generated/prisma/enums";

export const SNAPSHOT_PATHS: Record<Carrier, string> = {
  ECONT: path.join(process.cwd(), "prisma", "data", "econt-offices.json"),
  SPEEDY: path.join(process.cwd(), "prisma", "data", "speedy-offices.json"),
};

const snapshotSchema = z.array(
  z.object({
    code: z.string().min(1),
    name: z.string().min(1),
    city: z.string().min(1),
    postCode: z.string().nullable(),
    street: z.string(),
    hours: z.string(),
    phone: z.string().nullable(),
    location: z.object({ lat: z.number(), lng: z.number() }).nullable(),
  }),
);

export function readOfficeSnapshot(carrier: Carrier): EcontOfficeRecord[] {
  return snapshotSchema.parse(
    JSON.parse(readFileSync(SNAPSHOT_PATHS[carrier], "utf8")),
  );
}

export function officeRow({ location, ...office }: EcontOfficeRecord) {
  return {
    ...office,
    latitude: location?.lat ?? null,
    longitude: location?.lng ?? null,
  };
}

export function writeOfficeSnapshot(
  carrier: Carrier,
  offices: EcontOfficeRecord[],
): void {
  writeFileSync(
    SNAPSHOT_PATHS[carrier],
    `${JSON.stringify(offices, null, 2)}\n`,
    "utf8",
  );
}
