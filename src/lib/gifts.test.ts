import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { featuredGiftNames, giftSeeds, giftSelectionSchema, selectionTotal } from "./gifts";

const expectedPrices: [string, number][] = [
  ["Café da manhã na cama", 8000],
  ["Vale uma folga da academia", 12000],
  ["Rodada de drinks", 15000],
  ["Piquenique dos recém-casados", 15000],
  ["Primeiro lugar na fila do buffet", 18000],
  ["Plano mensal de cabelo e barba do noivo", 18000],
  ["Almoço de domingo", 20000],
  ["Dia de jogo sem reclamações da esposa", 25000],
  ["Mensalidade dos noivos marombeiros", 25000],
  ["Babá das meninas Sol e Liz", 25000],
  ["Jantar romântico", 25000],
  ["Calmantes para a noiva", 30000],
  ["Kit sobrevivência para intolerantes", 30000],
  ["Day spa para os noivos", 50000],
  ["Diária na cabana", 60000],
  ["Passeio da lua de mel", 80000],
  ["Viagem especial de lua de mel", 120000],
  ["Pé na areia dos recém-casados", 150000],
  ["Vale uma viagem especial sem olhar o extrato bancário", 250000],
  ["Escapadinha romântica para Gramado", 350000],
];

for (const [name, cents] of expectedPrices) {
  test(`${name} costs ${cents} cents`, () => assert.equal(giftSeeds.find((gift) => gift.name === name)?.price_cents, cents));
}

test("catalog has twenty gifts in ascending price order", () => {
  assert.equal(giftSeeds.length, 20);
  assert.deepEqual(
    giftSeeds.map((gift) => gift.price_cents),
    [8000, 12000, 15000, 15000, 18000, 18000, 20000, 25000, 25000, 25000, 25000, 30000, 30000, 50000, 60000, 80000, 120000, 150000, 250000, 350000],
  );
});

test("gift names are unique", () => {
  const names = giftSeeds.map((gift) => gift.name);
  assert.equal(new Set(names).size, names.length);
});

test("every catalog image file exists", () => {
  const publicRoot = join(process.cwd(), "public");
  for (const gift of giftSeeds) {
    assert.equal(existsSync(join(publicRoot, gift.image_url.replace(/^\//, ""))), true, gift.image_url);
  }
});

test("featured gift names match catalog entries", () => {
  const names = new Set(giftSeeds.map((gift) => gift.name));
  for (const name of featuredGiftNames) {
    assert.equal(names.has(name), true, name);
  }
});

const guestId = "11111111-1111-4111-8111-111111111111";
const giftId = "22222222-2222-4222-8222-222222222222";

test("duplicate gift identifiers are rejected", () => assert.equal(giftSelectionSchema.safeParse({ guestId, giftIds: [giftId, giftId] }).success, false));
test("invalid guest identifiers are rejected", () => assert.equal(giftSelectionSchema.safeParse({ guestId: "unknown", giftIds: [giftId] }).success, false));
test("skipping gifts accepts an empty selection", () => assert.equal(giftSelectionSchema.safeParse({ guestId, giftIds: [] }).success, true));
test("selection total uses stored price snapshots", () => assert.equal(selectionTotal([{ price_cents_at_selection: 3000 }, { price_cents_at_selection: 15000 }]), 18000));
