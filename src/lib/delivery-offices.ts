import { cache } from "react";

import { LOCAL_DELIVERY_CITY } from "@/lib/delivery";
import { officeLabel, sortOffices, type EcontOffice } from "@/lib/offices";
import prisma from "@/lib/prisma";

export const listEcontOffices = cache(async (): Promise<EcontOffice[]> => {
  const rows = await prisma.deliveryOffice.findMany({
    where: { carrier: "ECONT", city: { not: LOCAL_DELIVERY_CITY } },
    select: {
      code: true,
      name: true,
      city: true,
      postCode: true,
      street: true,
      hours: true,
      phone: true,
      latitude: true,
      longitude: true,
    },
  });

  const offices = rows.map(({ latitude, longitude, ...office }) => ({
    ...office,
    label: officeLabel(office.name, office.city),
    location:
      latitude !== null && longitude !== null
        ? { lat: latitude, lng: longitude }
        : null,
  }));

  return sortOffices(offices);
});

export function findEcontOffice(code: string) {
  return prisma.deliveryOffice.findUnique({
    where: {
      carrier_code: { carrier: "ECONT", code },
    },
    select: {
      carrier: true,
      code: true,
      name: true,
      city: true,
      street: true,
    },
  });
}
