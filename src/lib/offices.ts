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
  "SPEEDY",
] as const satisfies readonly Carrier[];

export type CheckoutCarrier = (typeof CHECKOUT_CARRIERS)[number];

export const CARRIER_NAMES: Record<Carrier, string> = {
  ECONT: "Еконт",
  SPEEDY: "Спиди",
};

const collator = new Intl.Collator("bg-BG");

const LOWER_WORDS = new Set(["и", "до", "жк", "ул"]);

const LOWER_ABBREVIATIONS = new Set([
  "ул",
  "бул",
  "бл",
  "кв",
  "пл",
  "ген",
  "кап",
  "проф",
  "св",
]);

const ACRONYMS = new Set([
  "ВХВП",
  "ЕСА",
  "НБУ",
  "НДК",
  "НСА",
  "РПУ",
  "ТУ",
  "OMV",
]);

const CYRILLIC_LOOKALIKES: Record<string, string> = {
  A: "А",
  B: "В",
  C: "С",
  E: "Е",
  H: "Н",
  K: "К",
  M: "М",
  O: "О",
  P: "Р",
  T: "Т",
  X: "Х",
  Y: "У",
};

const COMMON_WORDS = new Set([
  "автобусен",
  "автогара",
  "бивш",
  "болница",
  "булевард",
  "воденица",
  "водопад",
  "военна",
  "врата",
  "връх",
  "възел",
  "гара",
  "град",
  "градина",
  "градска",
  "долина",
  "езерото",
  "жилища",
  "зад",
  "зона",
  "квартал",
  "княз",
  "кукли",
  "купел",
  "ливади",
  "лъчи",
  "майка",
  "мост",
  "окръжие",
  "опера",
  "операта",
  "пазар",
  "пазара",
  "паметник",
  "патриарх",
  "планина",
  "поляна",
  "предградие",
  "река",
  "рудник",
  "село",
  "срещу",
  "старата",
  "терминал",
  "университет",
  "хан",
  "хлебозавода",
  "хотел",
  "цар",
  "църквата",
  "част",
  "шосе",
]);

function recaseWord(word: string, before: string, after: string): string {
  const lower = word.toLocaleLowerCase("bg-BG");
  const first = !/\p{L}/u.test(before);

  if (ACRONYMS.has(word) || /\d$/.test(before)) return word;
  if (!first && COMMON_WORDS.has(lower)) return lower;
  if (/\d\s*-\s*$/.test(before) && word.length <= 2) return lower;
  if (after === "." && LOWER_ABBREVIATIONS.has(lower)) return lower;
  if (after !== "." && LOWER_WORDS.has(lower)) return lower;

  return word[0] + lower.slice(1);
}

function recase(text: string): string {
  return text
    .replace(/\p{L}+/gu, (word) =>
      /\p{Script=Cyrillic}/u.test(word)
        ? word.replace(
            /[A-Z]/g,
            (letter) => CYRILLIC_LOOKALIKES[letter] ?? letter,
          )
        : word,
    )
    .replace(/Ж\.К\./g, "\0")
    .replace(/\p{L}+/gu, (word, offset: number, whole: string) =>
      recaseWord(
        word,
        whole.slice(0, offset),
        whole[offset + word.length] ?? "",
      ),
    )
    .replace(/\0/g, "ж.к.")
    .replace(/\(ж\.к\.\)/g, "(жк)")
    .replace(/\(ул\)/g, "(ул.)")
    .replace(/(^|[^\p{L}])М-Н(?!\p{L})/gu, "$1м-н")
    .replace(/(^|[^\p{L}])No\s*(?=\d)/gu, "$1№ ")
    .replace(/(\d)\s*-\s*(?=\p{Ll})/gu, "$1-")
    .replace(
      /(^|[^\p{L}])(ул|бул|бл|кв|пл|ген|кап|проф|св)\.(?=[\p{L}\d])/gu,
      "$1$2. ",
    );
}

export function officeName(name: string, city: string): string {
  const trimmed = name.trim().replace(/\s+/g, " ");
  const head = trimmed.slice(0, city.length);
  const startsWithCity =
    head.toLocaleLowerCase("bg-BG") === city.toLocaleLowerCase("bg-BG") &&
    !/\p{L}/u.test(trimmed[city.length] ?? "");
  const rest = startsWithCity
    ? trimmed.slice(city.length).replace(/^[\s\-–]+/, "")
    : trimmed;

  if (!rest || rest.toLocaleLowerCase("bg-BG") === "офис") return city;

  return /\p{Ll}/u.test(rest) ? rest : recase(rest);
}

export function officePlace(city: string, name: string): string {
  return `${city}, офис ${officeName(name, city)}`;
}

export function officeTitle(office: Pick<Office, "label">): string {
  return `Офис ${office.label}`;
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
