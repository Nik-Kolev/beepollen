import assert from "node:assert/strict";
import { test } from "node:test";

import { officeName, officePlace } from "@/lib/offices";
import { speedyCity } from "@/lib/speedy-nomenclature";

test("an office's place names its city, then the office by its readable name", () => {
  assert.equal(
    officePlace("Пробно Спиди", "ПРОБНО СПИДИ - ГАРАТА"),
    "Пробно Спиди, офис Гарата",
  );
  assert.equal(officePlace("Айтос", "Айтос Автогара"), "Айтос, офис Автогара");
  assert.equal(
    officePlace("Асеновград", "Асеновград"),
    "Асеновград, офис Асеновград",
  );
});

test("a mixed-case name loses its city prefix and keeps its own spelling", () => {
  assert.equal(
    officeName("Асеновград Долни Воден", "Асеновград"),
    "Долни Воден",
  );
  assert.equal(
    officeName("Асеновград ул. Капитан Райчо 9", "Асеновград"),
    "ул. Капитан Райчо 9",
  );
});

test("an upper-case name loses its city and separator whatever their case", () => {
  assert.equal(officeName("АСЕНОВГРАД - ЗАПАД", "Асеновград"), "Запад");
  assert.equal(officeName("АСЕНОВГРАД – ЗЪБЧЕТО", "Асеновград"), "Зъбчето");
});

test("a name that is only the city falls back to the city", () => {
  assert.equal(officeName("АСЕНОВГРАД", "Асеновград"), "Асеновград");
  assert.equal(officeName("Асеновград", "Асеновград"), "Асеновград");
});

test("a city is stripped only as a whole word", () => {
  assert.equal(officeName("Русе Изток", "Русе"), "Изток");
  assert.equal(officeName("Русенски Лом", "Русе"), "Русенски Лом");
});

test("a name that does not start with its city is kept whole", () => {
  assert.equal(officeName("Летище", "София"), "Летище");
});

test("an upper-case name is recased with its abbreviations in lower case", () => {
  assert.equal(
    officeName("АЙТОС - КИРИЛ И МЕТОДИЙ (УЛ.)", "Айтос"),
    "Кирил и Методий (ул.)",
  );
  assert.equal(
    officeName("СОФИЯ - АНТОН П. ЧЕХОВ (УЛ.)", "София"),
    "Антон П. Чехов (ул.)",
  );
  assert.equal(
    officeName("СОФИЯ - Ж.К. ЛЮЛИН БЛ.325Б", "София"),
    "ж.к. Люлин бл. 325Б",
  );
  assert.equal(
    officeName("ВАРНА - БУЛ. ВЛ. ВАРНЕНЧИК", "Варна"),
    "бул. Вл. Варненчик",
  );
  assert.equal(officeName("СОФИЯ - ЖК МЛАДОСТ 1А", "София"), "жк Младост 1А");
  assert.equal(officeName("СОФИЯ - ПЛ.ТИЧА", "София"), "пл. Тича");
  assert.equal(
    officeName("ГОРНА ОРЯХОВИЦА - СВ.КНЯЗ БОРИС I (УЛ.)", "Горна Оряховица"),
    "св. княз Борис I (ул.)",
  );
});

test("Speedy's inconsistent spellings are written one way", () => {
  assert.equal(
    officeName("СОФИЯ - МЛАДОСТ 4 (Ж.К.), БЛ.488", "София"),
    "Младост 4 (жк), бл. 488",
  );
  assert.equal(
    officeName("КНЕЖА - ДИМИТЪР БУТАНСКИ (УЛ)", "Кнежа"),
    "Димитър Бутански (ул.)",
  );
  assert.equal(
    officeName("ХАСКОВО - БЪЛГАРИЯ (БУЛ.), М-Н КИЛЕРА", "Хасково"),
    "България (бул.), м-н Килера",
  );
  assert.equal(
    officeName("БУРГАС - ЦЕНТЪР, УЛ. ЛЕРМОНТОВ NO 46", "Бургас"),
    "Център, ул. Лермонтов № 46",
  );
});

test("a town sharing its name with another is told apart by its area", () => {
  assert.equal(speedyCity("Бяла", "БЯЛА (ВАРНА)"), "Бяла, Варненско");
  assert.equal(speedyCity("Бяла", "БЯЛА (РУСЕ)"), "Бяла, Русенско");
  assert.equal(speedyCity("Бяла", "БЯЛА (ЛОВЕЧ)"), "Бяла");
  assert.equal(speedyCity("Варна", "ВАРНА - ОФИС"), "Варна");
  assert.equal(officeName("БЯЛА (ВАРНА)", "Бяла, Варненско"), "Бяла (Варна)");
});

test("an acronym keeps its capitals and an ordinal suffix is lower case", () => {
  assert.equal(
    officeName("СОФИЯ - ВИТОША (БУЛ.), ДО НДК", "София"),
    "Витоша (бул.), до НДК",
  );
  assert.equal(
    officeName("СОФИЯ - 25-ТИ СЕПТЕМВРИ (БУЛ.)", "София"),
    "25-ти Септември (бул.)",
  );
  assert.equal(officeName("ПЛОВДИВ - 2 - РО РПУ", "Пловдив"), "2-ро РПУ");
  assert.equal(
    officeName("СОФИЯ - ОВЧА КУПЕЛ 1 - ПРОМИШЛЕНА", "София"),
    "Овча купел 1 - Промишлена",
  );
});

test("a place name capitalises its first word and its proper names, not its common words", () => {
  assert.equal(officeName("СОФИЯ - КРИВА РЕКА", "София"), "Крива река");
  assert.equal(
    officeName("СОФИЯ - СТУДЕНТСКИ ГРАД - КАУФЛАНД", "София"),
    "Студентски град - Кауфланд",
  );
  assert.equal(
    officeName("СОФИЯ - МЛАДОСТ (ЖК), ХАН СЕВАР 5", "София"),
    "Младост (жк), хан Севар 5",
  );
  assert.equal(
    officeName("СОФИЯ - ЦАР СИМЕОН ВЕЛИКИ", "София"),
    "Цар Симеон Велики",
  );
  assert.equal(
    officeName("ПЛОВДИВ - РАКОВСКИ (ЖК), ЗАД ЦЪРКВАТА", "Пловдив"),
    "Раковски (жк), зад църквата",
  );
});

test("a Latin acronym on the list stays upper case, and another Latin word is capitalised", () => {
  assert.equal(
    officeName("КАЗАНЛЪК - СКЛАД, ДО OMV", "Казанлък"),
    "Склад, до OMV",
  );
  assert.equal(officeName("СОФИЯ - MALL", "София"), "Mall");
});

test("a Latin letter inside a Cyrillic word is read as its Cyrillic twin", () => {
  assert.equal(officeName("СТАРА ЗАГОРА - АЯЗМОTO", "Стара Загора"), "Аязмото");
});

test("a name that only says office falls back to the city, and spaces collapse", () => {
  assert.equal(officeName("ВАРНА - ОФИС", "Варна"), "Варна");
  assert.equal(
    officeName("СОФИЯ - ЦАРИБРОД  (УЛ.)", "София"),
    "Цариброд (ул.)",
  );
});
