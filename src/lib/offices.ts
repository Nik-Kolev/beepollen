import type { Carrier } from "@/generated/prisma/enums";

export type Office = {
  carrier: Carrier;
  code: string;
  name: string;
  label: string;
  city: string;
  postCode: string | null;
  street: string;
  hours: string;
  phone: string | null;
  location: { lat: number; lng: number } | null;
};

export type OfficeRecord = Omit<Office, "label" | "carrier">;

export const CHECKOUT_CARRIERS = [
  "ECONT",
] as const satisfies readonly Carrier[];

export const TODO_ECONT_TARIFF_CENTS = 590;

const collator = new Intl.Collator("bg-BG");

export function officeLabel(name: string, city: string): string {
  return name === city || name.startsWith(`${city} `)
    ? name
    : `${city}, ${name}`;
}

export function officeCount(total: number): string {
  return `${total} ${total === 1 ? "офис" : "офиса"}`;
}

export function listCities(offices: Office[]): string[] {
  return [...new Set(offices.map((office) => office.city))].sort(
    collator.compare,
  );
}

export function sortOffices<T extends OfficeRecord>(offices: T[]): T[] {
  return [...offices].sort(
    (a, b) =>
      collator.compare(a.city, b.city) || collator.compare(a.name, b.name),
  );
}
