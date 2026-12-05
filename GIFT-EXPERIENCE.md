# Wedding gift experience

## What changed

- `src/routes/success.tsx`: personalized RSVP summary, optional gift catalog, running total, skip action, and final thank-you.
- `src/components/RsvpSection.tsx` and `src/lib/rsvp.functions.ts`: RSVP now returns the main guest identifier and opens the private gift page.
- `src/lib/gifts.ts`, `gifts.functions.ts`, and `gifts.server.ts`: gift prices, validation, private access, catalog loading, and selection saving.
- `drizzle/migrations/0001_wedding_gifts_and_private_access.sql`: gifts, selections, private access, and transactional saving.
- `scripts/seed-gifts.ts`: idempotent catalog seed generator. Run `bun scripts/seed-gifts.ts` to generate the catalog SQL; apply the output through the database data-change tool.
- `src/lib/gifts.test.ts`: catalog prices, ascending order, quantity bounds, duplicate rejection, invalid identifiers, empty selections, and snapshot totals (including quantity).
- `drizzle/migrations/0005_repeatable_gifts.sql`: quantity column, one pending row per gift, repeatable paid history.

## Placeholder images

These ten local illustrations can be replaced with real photos:

| Gift | Placeholder |
| --- | --- |
| Cafezinho dos noivos | `public/gifts/coffee.svg` |
| Café da manhã | `public/gifts/breakfast.svg` |
| Rodada de drinks | `public/gifts/drinks.svg` |
| Almoço de domingo | `public/gifts/lunch.svg` |
| Jantar romântico | `public/gifts/dinner.svg` |
| Day spa para os noivos | `public/gifts/spa.svg` |
| Passeio da lua de mel | `public/gifts/excursion.svg` |
| Noite em hotel | `public/gifts/hotel.svg` |
| Jantar em restaurante renomado | `public/gifts/restaurant.svg` |
| Experiência dos sonhos da lua de mel | `public/gifts/honeymoon.svg` |

For photo replacements, add the photo under `public/gifts` and update the corresponding catalog `image_url`. Use a 4:3 image; a broken image automatically gets a neutral gift-symbol fallback.

## Test the complete flow

1. Open the home page and click the envelope seal.
2. Click **Confirmar presença**, enter a distinct test name, and send the RSVP. A personalized link can also provide the guest and companions.
3. Check the thank-you message and attendance summary. The gift catalog also appears when nobody is attending.
4. Select Cafezinho dos noivos (quantity 1) and Almoço de domingo. The total should be **R$ 180,00**.
5. Click **Presentear os noivos**. The final screen confirms the gifts and shows **Pagar presentes** when there are pending selections.
6. Reload the same success-page address in the same browser. The saved pending gifts should be selected with their quantities.
7. Remove the coffee and save again. The total should be **R$ 150,00**, with no duplicate selection.
8. Click **Agora não**. Pending choices are cleared, without changing any paid gifts.
9. Select Cafezinho dos noivos, raise quantity to **2**, and save. The total should be **R$ 60,00**. Pay in sandbox until approved, then return and choose coffee again at quantity **1**. The thank-you list should show one paid coffee ×2 and one pending coffee ×1 side by side.
10. Open the success address in a separate private browser session. It should return to the home page without exposing the guest summary. Missing or invalid guest identifiers also return home.

The private browser cookie authorizes gift edits after RSVP. Copying a guest identifier alone does not grant access. Opening the personal invite link (exact guest + companions) reclaims access on a new browser or after cookies were cleared.

## Payment

Checkout Pro (Mercado Pago) is integrated for pending gift selections.

- Migration: `drizzle/migrations/0002_payments.sql` (`payments` table, `gift_selections.payment_id`, prepare/finalize/apply RPCs).
- Server: `src/lib/payments.functions.ts`, `src/lib/mercadopago.server.ts`, webhook at `/api/webhooks/mercadopago`.
- Return pages: `/payment/success`, `/payment/failure`, `/payment/pending` (truth from our DB via `external_reference`).
- Env: `MERCADO_PAGO_ACCESS_TOKEN`, `MERCADO_PAGO_WEBHOOK_SECRET`, `APP_URL` (see `.env.example`).

### Local testing with sandbox

1. Create a Mercado Pago application and use **test** credentials / test users.
2. Set `MERCADO_PAGO_ACCESS_TOKEN` to the test access token and `MERCADO_PAGO_WEBHOOK_SECRET` from Webhooks → Configure notification.
3. Expose local `:8080` with a tunnel (Cloudflare Tunnel or ngrok). Set `APP_URL` to that HTTPS origin (no trailing slash).
4. Apply migration `0002_payments.sql` to the database.
5. RSVP, select gifts, click **Pagar presentes**, complete checkout as a test buyer.
6. Simulate outcomes with test cards / Pix: approved → selections `paid`; pending Pix → stay `pending` until paid; rejected → payment `rejected`, selections remain retryable as `pending`.
7. Confirm duplicate webhook deliveries do not un-pay an already approved payment; invalid `x-signature` returns 401.

## Verification

- `node --test src/lib/gifts.test.ts`: catalog, quantity, and total tests passing.
- Browser flow verified on mobile and desktop: envelope, RSVP, gifting, quantity, replacement, reload, private access, skipping, paid-row preservation, repeat gifts after payment, and gifting after declining attendance.
- Database reads verified the seeded catalog and saved gift/payment-state results.
- Temporary gift-flow test responses were removed after verification.