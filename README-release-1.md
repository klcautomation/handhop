# HandHop by KLC Crew App, Release 1

**Inspection only. Do not merge, deploy, or apply migrations to production.** Base: `c4e182649d326c78bc616c9b614e0a8335b4e8ed`. All workflow fixtures are fictional. The store directory is public map data, not customer data.

## What is in this release

- Four opt-in crew tabs: Today, Leads, Jobs, and Me / Mi cuenta. A lead stays under Leads until claimed and scheduled; a scheduled marketplace request appears under Jobs. Account settings still link to the existing view for privately booked crew work.
- A scheduled marketplace request can get a line-item estimate. Publish it to the homeowner’s existing private status page and send the link using the crew member’s Messages or Mail app, or copy it. The app does not send those messages automatically. The same page handles approve or decline and shows the latest estimate. A decline allows a new version; the approved estimate is locked.
- A completed marketplace request with an approved estimate creates one invoice with identical lines. The crew’s saved HTTPS payment link is copied to the invoice; later profile changes do not silently replace an issued link. The homeowner pays the crew directly. The crew checks the receipt with its provider and then marks the invoice paid. The app never receives or moves funds, and a Pay click does not mark it paid.
- Parts run sorts a bounded Louisville / Southern Indiana OpenStreetMap snapshot by straight-line distance. It uses the device location only after a deliberate tap and computes rankings on-device. A town selection works when location is off. Links open maps through OS-specific links and include a browser map fallback. No scraping, external calls on each tap for data, or price comparison.

## Flags, migration and isolation

`supabase-migrations/20261208_hh_release_1.sql` creates three tables for the workspace opt-in and payment link, estimate revisions and invoice snapshots. It adds scoped authenticated RPCs, anonymous status-token RPCs, a token lookup index and a trigger guarding marketplace completion/release. New tables have RLS and no direct access for browser roles. Server RPCs recheck membership, the opt-in flag, ownership, state and amounts. The trigger only requires an approved estimate for an enabled workspace and protects estimates attached to the same claim. The workspace flag is false by default, including when no row exists. A missing RPC or flag yields the legacy app. No writes to `public.jobs`, no change to `app/config.js`, and no Stripe webhook changes.

Only on a **disposable test database** with the prerequisite marketplace schema, enable a fake workspace after applying the migration:

```sql
insert into public.hh_r1_workspaces(workspace_id, enabled)
values ('<fake-workspace-uuid>', true)
on conflict (workspace_id) do update set enabled = excluded.enabled;
```

Set `enabled = false` on the fixture workspace to check the default experience. This hides the Release 1 surfaces, including private finance access, without deleting its data. Do not use this as a rollback plan for a live workspace with open invoices. The existing crew subscription and first-booking rules remain in force, with zero per-lead fees. Only owners and admins manage money and share private links; regular crew can see their workspace's work and finish an approved job.

## Verify locally

**Do not use the tracked live app configuration for manual writes.** The browser suites serve the actual files locally, intercept all Supabase calls and block other remote requests. They use only fake accounts and fake jobs. For a disposable Supabase integration environment, serve an isolated copy and inject a local/test configuration at runtime; do not commit a changed config file. The SQL fixture is standalone against an **empty, disposable** PostgreSQL database, since it creates temporary test tenant roles and a minimal underlying schema:

```sh
psql "$DISPOSABLE_DB" -v ON_ERROR_STOP=1 -f scripts/tests/release1-db-fixture.sql
node --test tools/test-release1-parts.js
# With Playwright and Chromium installed separately:
CHROMIUM_BIN=/path/to/chromium node --test scripts/tests/release1-crew.test.cjs
HH_CHROMIUM_PATH=/path/to/chromium node scripts/tests/release1-homeowner.browser.cjs
```

1. **Flag off:** Sign in as an owner for a fixture without an enabled flag. Existing navigation and jobs remain available; linked homeowner pages show existing status only. Flip the flag on for a different fake crew and verify the four tabs, including at 320 and 390 pixels. Switch both roles between English and Spanish.
2. **Post and claim:** As a homeowner, post a fake project at `/post-a-job/`, then keep its private status link. As an enabled crew, open Leads and claim it. Attempt to claim it from a second crew; that crew must not get the lead or homeowner contact. See that the private status page reflects the claimed state. Do not put real details into these fixtures.
3. **Schedule:** Open the claimed lead, arrange a time with the homeowner, pick a date and time in Eastern time and save. Check it moved from Leads to Jobs. A second crew must not be able to read the claimed request's finance records.
4. **Estimate:** Open the job and create an estimate, e.g. two units at $12. Publish and share the status link privately. Verify $24, quantity and unit price as the homeowner. Decline once, revise on the crew side and verify that trying to approve the old revision cannot approve the revised quote. Approve the replacement. A crew cannot force the request to finished while approval is pending.
5. **Invoice and pay:** Save a fake HTTPS payment link in Me, mark the approved job finished and tap Create invoice. Verify one unpaid invoice with the same items and total even after a double tap or retry. Open the homeowner status link and confirm Pay goes to the saved external link. Do not perform a real payment. Verify the invoice stays unpaid until the crew uses Mark paid and confirms. Reload the homeowner page and verify Paid with no Pay button.
6. **Parts run:** Open it from a scheduled or finished job. Grant device location or pick a town. Compare the distance ordering and exercise Open now, Open late, Tool rental and Directions. Confirm missing data is marked unknown, and an empty filter, denied location, delayed data and failed data load all have a clear path forward.
7. **Faults and privacy:** Test slow loading, an empty board, an offline/failed request and Retry. Verify another workspace cannot write estimates or invoices, invalid links are rejected, no public payload contains the private status token, and no writes reach `public.jobs`. Confirm the homeowner’s private status URLs are not cached by the service worker.

## What still needs review

- The hosted production site, actual customer mail or texts, real merchant payment and phone-native directions were not tested or activated. Use an isolated test tenant plus a phone to verify these before any release. The SQL fixture exercises the PostgreSQL engine and checked-in legacy request definitions, not a hosted Supabase tenant.
- The status link is a bearer credential. Anyone with it can read its status and respond to the estimate; it is not identity verification. Share privately. The app does not attest who clicked or contact the homeowner on its own.
- The crew must use a link that can collect the invoice total and verify the payment independently. This release has no provider callback, amount reconciliation, refunds, tax engine, accounting posting, or payment disputes.
- Store hours and rental are only as complete as OpenStreetMap tags. Unsupported hours are shown as unknown; late means open at 8 p.m. local based on listed hours, not a guarantee. Distances are not driving routes. Refresh the snapshot as a deliberate follow-up, not on every visit. [OpenStreetMap attribution and license](https://www.openstreetmap.org/copyright).
- Images supplied with the brief were visual references. No fifth tab, homeowner account product, price scraping, shopping list or receipt handling was included.

## Files changed

- `README-release-1.md`: review instructions and complete copy inventory.
- `app/index.html`: loads the opt-in assets.
- `app/js/app.js`: checks workspace flag and routes to the shell.
- `app/js/release1-parts.js`: local store search, status filters and map links.
- `app/js/release1.js`: crew views, validated editing and the RPC adapter.
- `app/release1-store-data.json`: bounded attributed OpenStreetMap snapshot.
- `app/release1.css`: responsive tokens and crew shell layout.
- `app/sw.js`: crew cache version and assets.
- `app/vendor/inter/InterVariable.woff2`: vendored font or icons and their license.
- `app/vendor/inter/OFL.txt`: vendored font or icons and their license.
- `app/vendor/lucide/LICENSE`: vendored font or icons and their license.
- `app/vendor/lucide/briefcase-business.svg`: vendored font or icons and their license.
- `app/vendor/lucide/calendar-days.svg`: vendored font or icons and their license.
- `app/vendor/lucide/inbox.svg`: vendored font or icons and their license.
- `app/vendor/lucide/user-round.svg`: vendored font or icons and their license.
- `post-a-job/index.html`: adds finance block and privacy policy for referring URLs.
- `post-a-job/post.js`: connects finance to the existing private status flow.
- `post-a-job/release1.css`: homeowner finance layout.
- `post-a-job/release1.js`: estimate response, invoice details and external payment link.
- `scripts/tests/release1-crew.test.cjs`: isolated regression tests or snapshot generation.
- `scripts/tests/release1-db-fixture.sql`: isolated regression tests or snapshot generation.
- `scripts/tests/release1-homeowner.browser.cjs`: isolated regression tests or snapshot generation.
- `supabase-migrations/20261208_hh_release_1.sql`: additive opt-in database schema and RPCs.
- `sw.js`: public cache update and private status URL bypass.
- `tools/test-release1-parts.js`: supporting release asset.

## English and Latin American Spanish strings

| Surface | Key | English | Español |
|---|---|---|---|
| Crew | today | Today | Hoy |
| Crew | leads | Leads | Solicitudes |
| Crew | jobs | Jobs | Trabajos |
| Crew | me | Me | Mi cuenta |
| Crew | nav | Crew navigation | Navegación de la cuadrilla |
| Crew | loading | Loading… | Cargando… |
| Crew | tryAgain | Try again | Intentar de nuevo |
| Crew | fetchError | Couldn't load this screen. Check your connection and try again. | No pudimos cargar esta pantalla. Revisa tu conexión e inténtalo de nuevo. |
| Crew | saveError | Couldn't save this change. Check your connection and try again. | No pudimos guardar el cambio. Revisa tu conexión e inténtalo de nuevo. |
| Crew | changed | This item changed. Refresh before trying again. | Este elemento cambió. Actualiza la pantalla antes de intentarlo de nuevo. |
| Crew | cardRequired | A card is required for your crew account before claiming a lead. There is no lead fee. | Tu cuadrilla debe tener una tarjeta en su cuenta antes de tomar una solicitud. No se cobra por solicitud. |
| Crew | accountPlan | Crew account and plan | Cuenta y plan de la cuadrilla |
| Crew | todo | Next step | Siguiente paso |
| Crew | lookLeads | See leads | Ver solicitudes |
| Crew | seeJobs | See jobs | Ver trabajos |
| Crew | todaysJobs | Today's jobs | Trabajos de hoy |
| Crew | noToday | No jobs scheduled for today. | No hay trabajos programados para hoy. |
| Crew | noLeads | No unscheduled leads to show. | No hay solicitudes sin programar. |
| Crew | noJobs | No scheduled or finished jobs to show. | No hay trabajos programados ni terminados. |
| Crew | leadIntro | Unscheduled requests. Claim a lead, then pick a date and time. | Solicitudes sin programar. Toma una y elige la fecha y la hora. |
| Crew | jobsIntro | Scheduled and finished work. | Trabajos programados y terminados. |
| Crew | claim | Claim lead | Tomar solicitud |
| Crew | schedule | Schedule job | Programar trabajo |
| Crew | reviewJob | Open job | Abrir trabajo |
| Crew | available | Available | Disponible |
| Crew | claimed | Claimed | Tomada |
| Crew | scheduled | Scheduled | Programado |
| Crew | done | Finished | Terminado |
| Crew | reschedule | Reschedule | Cambiar horario |
| Crew | release | Return lead to the board | Devolver solicitud a la lista |
| Crew | confirmRelease | Return this lead to the board so another crew can claim it? | ¿Devolver esta solicitud a la lista para que otra cuadrilla pueda tomarla? |
| Crew | back | Back | Volver |
| Crew | date | Date | Fecha |
| Crew | time | Time | Hora |
| Crew | setSchedule | Save schedule | Guardar horario |
| Crew | scheduleZone | Times are Eastern. | Horario del Este. |
| Crew | past | Choose today or a future date and time. | Elige una fecha y hora de hoy o más adelante. |
| Crew | scheduleHint | Agree on a time with the homeowner before scheduling. | Acuerda un horario con el dueño de casa antes de programar el trabajo. |
| Crew | estimate | Estimate | Cotización |
| Crew | createEstimate | Write estimate | Preparar cotización |
| Crew | reviseEstimate | Revise estimate | Revisar cotización |
| Crew | amount | Total | Total |
| Crew | line | Description | Descripción |
| Crew | qty | Qty | Cant. |
| Crew | price | Price each ($) | Precio unitario ($) |
| Crew | addLine | Add item | Agregar partida |
| Crew | removeLine | Remove item | Quitar partida |
| Crew | sendEstimate | Publish estimate | Publicar cotización |
| Crew | estimateHint | Publish it to the homeowner's status page, then send them their private link. | Publica la cotización en la página de seguimiento y luego envíale su enlace privado al dueño de casa. |
| Crew | invalidLines | Add at least one item with a description, a valid quantity and a price. | Agrega al menos una partida con descripción, cantidad válida y precio. |
| Crew | sent | Waiting for approval | Pendiente de aprobación |
| Crew | approved | Approved | Aprobada |
| Crew | declined | Declined | Rechazada |
| Crew | shareEstimate | Share estimate link | Compartir enlace de cotización |
| Crew | shareInvoice | Share invoice link | Compartir enlace de factura |
| Crew | linkCopied | Link copied. | Enlace copiado. |
| Crew | copyLink | Copy link | Copiar enlace |
| Crew | emailLink | Open email draft | Abrir borrador de correo |
| Crew | textLink | Open text draft | Abrir borrador de mensaje |
| Crew | shareHint | Send this private link only to the homeowner. | Envía este enlace privado solo al dueño de casa. |
| Crew | privateLink | Private status link | Enlace privado de seguimiento |
| Crew | estimateNote | Your HandHop estimate is ready to review:  | Tu cotización de HandHop está lista para revisar:  |
| Crew | invoiceNote | Your HandHop invoice is ready:  | Tu factura de HandHop está lista:  |
| Crew | finish | Mark finished | Marcar como terminado |
| Crew | makeInvoice | Create invoice | Crear factura |
| Crew | invoice | Invoice | Factura |
| Crew | paid | Paid | Pagada |
| Crew | unpaid | Unpaid | Sin pagar |
| Crew | markPaid | Mark paid | Marcar como pagada |
| Crew | confirmPaid | Mark paid only after the crew receives the money. Confirm? | Marca la factura como pagada solo cuando la cuadrilla reciba el dinero. ¿Confirmas? |
| Crew | noLink | Save your crew's payment link before creating the invoice. | Guarda el enlace de pago de tu cuadrilla antes de crear la factura. |
| Crew | paymentLink | Crew payment link | Enlace de pago de la cuadrilla |
| Crew | manageLink | Manage payment link | Gestionar enlace de pago |
| Crew | linkHint | Paste your crew's HTTPS payment link. Homeowners pay your crew directly. HandHop does not hold the money. | Pega el enlace HTTPS de pago de tu cuadrilla. Los dueños de casa le pagan directamente a tu cuadrilla. HandHop no recibe el dinero. |
| Crew | saveLink | Save payment link | Guardar enlace de pago |
| Crew | linkSaved | Payment link saved. | Se guardó el enlace de pago. |
| Crew | invalidLink | Enter a valid HTTPS payment link. | Ingresa un enlace de pago HTTPS válido. |
| Crew | noManage | Your crew owner or admin manages estimates, invoices and the payment link. | El dueño o administrador de tu cuadrilla gestiona las cotizaciones, facturas y el enlace de pago. |
| Crew | legacy | Existing crew jobs | Trabajos existentes de la cuadrilla |
| Crew | settings | Crew settings | Configuración de la cuadrilla |
| Crew | signOut | Sign out | Cerrar sesión |
| Crew | switchWorkspace | Switch workspace | Cambiar de espacio de trabajo |
| Crew | parts | Parts run | Ir por materiales |
| Crew | partsError | Couldn't open Parts run. | No pudimos abrir la búsqueda de materiales. |
| Crew | missingJob | This request isn't available to your crew. | Esta solicitud no está disponible para tu cuadrilla. |
| Crew | language | Language | Idioma |
| Crew | noEstimate | No approved estimate is available for this finished job. | Este trabajo terminado no tiene una cotización aprobada. |
| Crew | waiting | Waiting for the homeowner. Open the job again to check for their decision. | Estamos esperando al dueño de casa. Vuelve a abrir el trabajo para ver su decisión. |
| Crew | refresh | Check for a response | Ver si hay respuesta |
| Crew | signIn | Sign in again to continue. | Vuelve a iniciar sesión para continuar. |
| Crew | inactive | This action is not available for your crew. | Esta acción no está disponible para tu cuadrilla. |
| Crew | payState | Check your payment provider before marking an invoice paid. | Confirma el pago con tu proveedor antes de marcar la factura como pagada. |
| Crew | supportLegacy | Manage your crew's existing work in its current view. | Administra los trabajos existentes de tu cuadrilla en su vista actual. |
| Parts | title | Parts run | Ir por materiales |
| Parts | intro | Find a supply store near you. | Encuentra una tienda de materiales cerca de ti. |
| Parts | back | Back to job | Volver al trabajo |
| Parts | location | Use my location | Usar mi ubicación |
| Parts | choose | Or choose a town | O elige una ciudad |
| Parts | load | Loading stores… | Cargando tiendas… |
| Parts | locating | Getting your location… | Buscando tu ubicación… |
| Parts | denied | Location is unavailable. Choose a town to see nearby stores. | No pudimos obtener tu ubicación. Elige una ciudad para ver tiendas cercanas. |
| Parts | private | Your location stays on this device. | Tu ubicación se queda en este dispositivo. |
| Parts | failed | Couldn’t load stores. | No pudimos cargar las tiendas. |
| Parts | retry | Try again | Intentar de nuevo |
| Parts | none | No listed stores match. Clear the filter or choose another town. | No hay tiendas que coincidan. Quita el filtro o elige otra ciudad. |
| Parts | outside | This list covers Louisville and Southern Indiana. Choose a town in the service area. | La lista cubre Louisville y el sur de Indiana. Elige una ciudad dentro de esta zona. |
| Parts | count | Stores nearby | Tiendas cercanas |
| Parts | all | All stores | Todas las tiendas |
| Parts | now | Open now | Abiertas ahora |
| Parts | late | Open late | Abiertas hasta tarde |
| Parts | rental | Tool rental | Renta de herramientas |
| Parts | hoursUnknown | Hours not listed or too complex to check | Horario no disponible o sin confirmar |
| Parts | open | Open now | Abierta ahora |
| Parts | closed | Closed now | Cerrada ahora |
| Parts | lateYes | Open at 8 p.m. local time | Abierta a las 8 p. m., hora local |
| Parts | rentalYes | Tool rental listed | Ofrece renta de herramientas |
| Parts | rentalNo | No tool rental listed by the store | La tienda indica que no renta herramientas |
| Parts | rentalUnknown | Tool rental not confirmed | Renta de herramientas sin confirmar |
| Parts | directions | Directions | Cómo llegar |
| Parts | map | Open in browser map | Abrir mapa en el navegador |
| Parts | credit | Map data from OpenStreetMap contributors | Datos cartográficos de colaboradores de OpenStreetMap |
| Parts | fine | Distances are straight-line estimates. Hours follow the listed schedule, which may differ on holidays. Confirm hours and rentals with the store. | Las distancias son aproximadas en línea recta. El horario indicado puede cambiar en días festivos. Confirma el horario y la renta con la tienda. |
| Parts | base | Distances from | Distancias desde |
| Parts | device | your location | tu ubicación |
| Parts | supplied | the job area | la zona del trabajo |
| Homeowner | finance | Estimate and invoice | Cotización y factura |
| Homeowner | estimate | Estimate | Cotización |
| Homeowner | invoice | Invoice | Factura |
| Homeowner | waiting | The crew has not shared an estimate yet. | La cuadrilla todavía no ha compartido una cotización. |
| Homeowner | loading | Loading estimate and invoice… | Cargando la cotización y la factura… |
| Homeowner | loadError | We couldn’t load the estimate and invoice. Refresh the status to try again. | No pudimos cargar la cotización y la factura. Actualiza el estado para volver a intentar. |
| Homeowner | decisionError | We couldn’t confirm your choice. Refresh the status before trying again. | No pudimos confirmar tu decisión. Actualiza el estado antes de volver a intentar. |
| Homeowner | waitingInvoice | Your invoice will show here after the crew finishes the job. | Tu factura aparecerá aquí cuando la cuadrilla termine el trabajo. |
| Homeowner | qtyPrice | {qty} × {price} | {qty} × {price} |
| Homeowner | estimateTotal | Estimate total | Total de la cotización |
| Homeowner | invoiceTotal | Invoice total | Total de la factura |
| Homeowner | sent | Awaiting your decision | Pendiente de tu decisión |
| Homeowner | approved | Approved | Aprobada |
| Homeowner | declined | Declined | Rechazada |
| Homeowner | unpaid | Unpaid | Pendiente de pago |
| Homeowner | paid | Paid | Pagada |
| Homeowner | approve | Approve estimate | Aprobar cotización |
| Homeowner | decline | Decline estimate | Rechazar cotización |
| Homeowner | saving | Saving your choice… | Guardando tu decisión… |
| Homeowner | declinedNext | The crew can share an updated estimate here. | La cuadrilla puede compartir una cotización actualizada aquí. |
| Homeowner | paymentNote | You pay the crew directly. The crew updates the invoice after they receive payment. | Le pagas directamente a la cuadrilla. La cuadrilla actualiza la factura cuando recibe el pago. |
| Homeowner | paymentMissing | The crew has not added a payment link. Contact the crew to arrange payment. | La cuadrilla todavía no agregó un enlace de pago. Comunícate con ella para acordar el pago. |
| Homeowner | pay | Pay the crew | Pagar a la cuadrilla |
| Homeowner | receiptLoading | Loading request status… | Cargando el estado de la solicitud… |
| Homeowner | receiptError | We couldn’t load your request status. Refresh to try again. | No pudimos cargar el estado de tu solicitud. Actualiza para volver a intentar. |
