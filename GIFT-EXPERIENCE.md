# Wedding gift experience

## What changed

- `src/routes/success.tsx`: personalized RSVP summary, optional gift catalog, running total, skip action, and final thank-you.
- `src/components/RsvpSection.tsx` and `src/lib/rsvp.functions.ts`: RSVP now returns the main guest identifier and opens the private gift page.
- `src/lib/gifts.ts`, `gifts.functions.ts`, and `gifts.server.ts`: gift prices, validation, private access, catalog loading, and selection saving.
- `drizzle/migrations/0001_wedding_gifts_and_private_access.sql`: gifts, selections, private access, and transactional saving.
- `scripts/seed-gifts.ts`: idempotent catalog seed generator. Run `bun scripts/seed-gifts.ts` to generate the catalog SQL; apply the output through the database data-change tool.
- `src/lib/gifts.test.ts`: catalog prices, ascending order, image files, featured names, duplicate rejection, invalid identifiers, empty selections, and snapshot totals.

## Catalog images

Twenty local photos under `public/gifts`, ordered by price. The "Mais escolhido" badge is driven by `featuredGiftNames` in `src/lib/gifts.ts` (buffet, almoço de domingo, jantar romântico, day spa).

| Gift | Image |
| --- | --- |
| Café da manhã na cama | `public/gifts/1-coffe.jpeg` |
| Vale uma folga da academia | `public/gifts/2-gym-day-off.jpeg` |
| Rodada de drinks | `public/gifts/3-drinks.jpeg` |
| Piquenique dos recém-casados | `public/gifts/4-picnic.jpeg` |
| Primeiro lugar na fila do buffet | `public/gifts/7-buffet.jpeg` |
| Plano mensal de cabelo e barba do noivo | `public/gifts/9-groom-barber.jpeg` |
| Almoço de domingo | `public/gifts/5-lunch.jpeg` |
| Dia de jogo sem reclamações da esposa | `public/gifts/6-sports.jpeg` |
| Mensalidade dos noivos marombeiros | `public/gifts/8-gym-month.jpeg` |
| Babá das meninas Sol e Liz | `public/gifts/11-sol-and-liz-babysitter.jpeg` |
| Jantar romântico | `public/gifts/12-romantic-dinner.jpeg` |
| Calmantes para a noiva | `public/gifts/10-bride-calm-pills.jpeg` |
| Kit sobrevivência para intolerantes | `public/gifts/13-intolerant-kit.jpeg` |
| Day spa para os noivos | `public/gifts/14-spa.jpeg` |
| Diária na cabana | `public/gifts/16-cabin-day.jpeg` |
| Passeio da lua de mel | `public/gifts/15-special-tour.jpeg` |
| Viagem especial de lua de mel | `public/gifts/17-special-trip.jpeg` |
| Pé na areia dos recém-casados | `public/gifts/18-foot-in-the-sand.jpeg` |
| Vale uma viagem especial sem olhar o extrato bancário | `public/gifts/19-plane-trip-without-look-account-tatement.jpeg` |
| Escapadinha romântica para Gramado | `public/gifts/20-gramado-trip.jpeg` |

To swap a photo, replace the file under `public/gifts` or update the corresponding catalog `image_url`. Use a 4:3 image; a broken image automatically gets a neutral gift-symbol fallback. Re-seed after catalog edits: `bun scripts/seed-gifts.ts`, then apply the SQL.

## Test the complete flow

1. Open the home page and click the envelope seal.
2. Click **Confirmar presença**, enter a distinct test name, and send the RSVP. A personalized link can also provide the guest and companions.
3. Check the thank-you message and attendance summary. The gift catalog also appears when nobody is attending.
4. Select Café da manhã na cama and Almoço de domingo. The total should be **R$ 280,00**.
5. Click **Presentear os noivos**. The final screen confirms the gifts and shows **Pagar presentes** when there are pending selections.
6. Reload the same success-page address in the same browser. The saved pending gifts should be selected.
7. Remove the café da manhã and save again. The total should be **R$ 200,00**, with no duplicate selection.
8. Click **Agora não**. Pending choices are cleared, without changing any paid gifts.
9. Open the success address in a separate private browser session. It should return to the home page without exposing the guest summary. Missing or invalid guest identifiers also return home.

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

- `node --test src/lib/gifts.test.ts`: catalog and selection tests passing.
- Browser flow verified on mobile and desktop: envelope, RSVP, gifting, replacement, reload, private access, skipping, paid-row preservation, and gifting after declining attendance.
- Database reads verified the seeded catalog and saved gift/payment-state results.
- Temporary gift-flow test responses were removed after verification.