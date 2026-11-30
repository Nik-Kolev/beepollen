import { cache } from "react";

import type { Carrier } from "@/generated/prisma/enums";
import { LOCAL_DELIVERY_CITY } from "@/lib/delivery";
import { officeLabel, sortOffices, type Office } from "@/lib/offices";
import prisma from "@/lib/prisma";

export const listOffices = cache(
  async (carrier: Carrier): Promise<Office[]> => {
    const rows = await prisma.deliveryOffice.findMany({
      where: { carrier, city: { not: LOCAL_DELIVERY_CITY } },
      select: {
        carrier: true,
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
  },
);

export function findOffice(carrier: Carrier, code: string) {
  return prisma.deliveryOffice.findUnique({
    where: {
      carrier_code: { carrier, code },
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
