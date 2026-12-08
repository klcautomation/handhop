# HandHop by KLC Crew App, Release 1

**Draft. Do not merge, deploy, or apply migrations to production without Jacob's yes on each go-live step.** Rebased onto current `main` on Dec 8, 2026. All workflow fixtures are fictional. The store directory is public map data, not customer data.

## What is in this release

- Four opt-in crew tabs: Today, Leads, Jobs, and Account / Mi cuenta (ES: Hoy, Prospectos, Trabajos, Mi cuenta). A lead stays under Leads until claimed and scheduled; a scheduled marketplace request appears under Jobs. Account settings still link to the existing view for privately booked crew work.
- A scheduled marketplace request can get a line-item estimate. Publish it to the homeowner’s existing private status page and send the link using the crew member’s Messages or Mail app, or copy it. The app does not send those messages automatically. The same page handles approve or decline and shows the latest estimate. A decline allows a new version; the approved estimate is locked. An owner or admin can **withdraw** a sent or approved estimate before the job is finished (no invoice yet), then send a new one or return the lead to the board, so a crew is never stuck waiting on a quiet homeowner. The homeowner sees "Withdrawn by the crew".
- A completed marketplace request with an approved estimate creates one invoice with identical lines. The crew’s saved HTTPS payment link is copied to the invoice; later profile changes do not silently replace an issued link. The homeowner pays the crew directly. The crew checks the receipt with its provider and then marks the invoice paid. The app never receives or moves funds, and a Pay click does not mark it paid.
- Parts run sorts a bounded Louisville / Southern Indiana OpenStreetMap snapshot by straight-line distance. It uses the device location only after a deliberate tap and computes rankings on-device. A town selection works when location is off. Links open maps through OS-specific links and include a browser map fallback. No scraping, external calls on each tap for data, or price comparison.

- **Homeowner accounts (email + password, Supabase Auth)** at `/account/`: sign up, log in, log out and reset password, EN/ES. A logged-in homeowner sees only the requests posted with their **verified** email (Supabase Auth `email_confirmed_at`; email match ignores case and spaces), with estimates and invoices from enabled crews. They can approve or decline the current estimate and open the crew's pay link. Crew logins (any workspace membership) get no homeowner data, and homeowner logins have no crew access (no membership). The private status link keeps working for homeowners who never sign up. One global switch, `hh_r1_settings('homeowner_accounts')`, is off by default; while off, `/account/` says accounts are not turned on and no page links to it.
- Crews may put any HTTPS payment link of their own on invoices, including their own Stripe payment links (Jacob, Dec 8, 2026).

## Flags, migration and isolation

`supabase-migrations/20261208_hh_release_1.sql` creates three tables for the workspace opt-in and payment link, estimate revisions and invoice snapshots. It adds scoped authenticated RPCs (including `hh_r1_withdraw_estimate`, `hh_r1_home_requests`, `hh_r1_home_decide`), anonymous status-token RPCs plus `hh_r1_home_enabled`, a global settings table, a token lookup index and a trigger guarding marketplace completion/release. New tables have RLS and no direct access for browser roles. Server RPCs recheck membership, the opt-in flag, ownership, state and amounts. The trigger only requires an approved estimate for an enabled workspace and protects estimates attached to the same claim. The workspace flag is false by default, including when no row exists. A missing RPC or flag yields the legacy app. No writes to `public.jobs`, no change to `app/config.js`, and no Stripe webhook changes.

Only on a **disposable test database** with the prerequisite marketplace schema, enable a fake workspace after applying the migration:

```sql
insert into public.hh_r1_workspaces(workspace_id, enabled)
values ('<fake-workspace-uuid>', true)
on conflict (workspace_id) do update set enabled = excluded.enabled;
```

**Rollback:** `supabase-migrations/20261208_hh_release_1_down.sql` drops the trigger first, then every Release 1 function, the index and the four tables, which restores the existing behavior for every crew. Export `hh_r1_estimates`, `hh_r1_invoices` and `hh_r1_workspaces` first if any crew has used it. Tested on staging: up, down (zero `hh_r1` objects left, schema identical to before), up again.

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
- Images supplied with the brief were visual references. No fifth tab, price scraping, shopping list or receipt handling was included.
- Homeowner accounts rely on the hosted project's Auth settings: email confirmation must stay on, and `https://handhop.klcautomation.net/account/` must be in the Auth redirect allow list before the switch is turned on. Auth emails use the project's existing email sender.

## Files changed

- `README-release-1.md`: review instructions and complete copy inventory.
- `account/index.html`, `account/account.js`, `account/account.css`: homeowner account page (off by default).
- `supabase-migrations/20261208_hh_release_1_down.sql`: full rollback.
- `app/js/i18n.js`: crew app Spanish uses "cuadrilla" for crew everywhere and "prospecto" for lead.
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
| Crew | leads | Leads | Prospectos |
| Crew | jobs | Jobs | Trabajos |
| Crew | me | Account | Mi cuenta |
| Crew | nav | Crew navigation | Navegación de la cuadrilla |
| Crew | loading | Loading… | Cargando… |
| Crew | tryAgain | Try again | Intentar de nuevo |
| Crew | fetchError | Couldn't load this screen. Check your connection and try again. | No pudimos cargar esta pantalla. Revisa tu conexión e inténtalo de nuevo. |
| Crew | saveError | Couldn't save this change. Check your connection and try again. | No pudimos guardar el cambio. Revisa tu conexión e inténtalo de nuevo. |
| Crew | changed | This item changed. Refresh before trying again. | Este elemento cambió. Actualiza la pantalla antes de intentarlo de nuevo. |
| Crew | cardRequired | A card is required for your crew account before claiming a lead. There are no lead fees. | Tu cuadrilla debe tener una tarjeta en su cuenta antes de tomar un prospecto. No hay cargos por contacto. |
| Crew | accountPlan | Crew account and plan | Cuenta y plan de la cuadrilla |
| Crew | todo | Next step | Siguiente paso |
| Crew | lookLeads | See leads | Ver prospectos |
| Crew | seeJobs | See jobs | Ver trabajos |
| Crew | todaysJobs | Today's jobs | Trabajos de hoy |
| Crew | noToday | No jobs scheduled for today. | No hay trabajos programados para hoy. |
| Crew | noLeads | No unscheduled leads to show. | No hay prospectos sin programar. |
| Crew | noJobs | No scheduled or finished jobs to show. | No hay trabajos programados ni terminados. |
| Crew | leadIntro | Unscheduled requests. Claim a lead, then pick a date and time. | Prospectos sin programar. Toma uno y elige la fecha y la hora. |
| Crew | jobsIntro | Scheduled and finished work. | Trabajos programados y terminados. |
| Crew | claim | Claim lead | Tomar prospecto |
| Crew | schedule | Schedule job | Programar trabajo |
| Crew | reviewJob | Open job | Abrir trabajo |
| Crew | available | Available | Disponible |
| Crew | claimed | Claimed | Tomada |
| Crew | scheduled | Scheduled | Programado |
| Crew | done | Finished | Terminado |
| Crew | reschedule | Reschedule | Cambiar horario |
| Crew | release | Return lead to the board | Devolver prospecto al tablón |
| Crew | confirmRelease | Return this lead to the board so another crew can claim it? | ¿Devolver este prospecto al tablón para que otra cuadrilla pueda tomarlo? |
| Crew | back | Back | Volver |
| Crew | date | Date | Fecha |
| Crew | time | Time | Hora |
| Crew | setSchedule | Save schedule | Guardar horario |
| Crew | scheduleZone | Times are Eastern. | Hora del Este. |
| Crew | past | Choose today or a future date and time. | Elige hoy o una fecha y hora futuras. |
| Crew | scheduleHint | Agree on a time with the homeowner before scheduling. | Acuerda un horario con el dueño de casa antes de programar el trabajo. |
| Crew | estimate | Estimate | Cotización |
| Crew | createEstimate | Write estimate | Preparar cotización |
| Crew | reviseEstimate | Revise estimate | Modificar cotización |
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
| Crew | unpaid | Unpaid | Pendiente de pago |
| Crew | markPaid | Mark paid | Marcar como pagada |
| Crew | confirmPaid | Mark paid only after the crew receives the money. Confirm? | Marca la factura como pagada solo cuando la cuadrilla reciba el dinero. ¿Confirmas? |
| Crew | noLink | Save your crew's payment link before creating the invoice. | Guarda el enlace de pago de tu cuadrilla antes de crear la factura. |
| Crew | paymentLink | Crew payment link | Enlace de pago de la cuadrilla |
| Crew | manageLink | Manage payment link | Administrar enlace de pago |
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
| Crew | partsError | Couldn't open Parts run. | No pudimos abrir Ir por materiales. |
| Crew | missingJob | This request isn't available to your crew. | Esta solicitud no está disponible para tu cuadrilla. |
| Crew | language | Language | Idioma |
| Crew | noEstimate | No approved estimate is available for this finished job. | Este trabajo terminado no tiene una cotización aprobada. |
| Crew | waiting | Waiting for the homeowner. Open the job again to check for their decision. | Estamos esperando al dueño de casa. Vuelve a abrir el trabajo para ver su decisión. |
| Crew | refresh | Check for a response | Ver si hay respuesta |
| Crew | signIn | Sign in again to continue. | Vuelve a iniciar sesión para continuar. |
| Crew | inactive | This action is not available for your crew. | Esta acción no está disponible para tu cuadrilla. |
| Crew | payState | Check your payment provider before marking an invoice paid. | Confirma el pago con tu proveedor antes de marcar la factura como pagada. |
| Crew | supportLegacy | Manage your crew's existing work in its current view. | Administra los trabajos existentes de tu cuadrilla en su vista actual. |
| Crew | withdrawn | Withdrawn | Retirada |
| Crew | withdraw | Withdraw estimate | Retirar cotización |
| Crew | confirmWithdraw | Withdraw this estimate? The homeowner can no longer approve it. You can send a new one or return the lead to the board. | ¿Retirar esta cotización? El dueño de casa ya no podrá aprobarla. Puedes enviar una nueva o devolver el prospecto al tablón. |
| Crew | withdrawnHint | Estimate withdrawn. Send a new one or return the lead to the board. | Cotización retirada. Envía una nueva o devuelve el prospecto al tablón. |
| Crew | call | Call homeowner | Llamar al dueño de casa |
| Crew | errScheduleFirst | Schedule the job before writing an estimate. | Programa el trabajo antes de preparar la cotización. |
| Crew | errAlreadySent | An estimate is already waiting for the homeowner. Withdraw it to send a different one. | Ya hay una cotización esperando al dueño de casa. Retírala para enviar otra. |
| Crew | errApproveFirst | The homeowner has to approve the estimate first. If plans changed, withdraw the estimate. | El dueño de casa tiene que aprobar la cotización primero. Si los planes cambiaron, retira la cotización. |
| Crew | errCannotRelease | Withdraw the estimate before returning this lead to the board. | Retira la cotización antes de devolver el prospecto al tablón. |
| Crew | errFinishFirst | Mark the job finished before creating the invoice. | Marca el trabajo como terminado antes de crear la factura. |
| Crew | errNothingToWithdraw | There is no open estimate to withdraw. | No hay una cotización abierta para retirar. |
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
| Parts | credit | Map data © OpenStreetMap contributors | Datos del mapa © colaboradores de OpenStreetMap |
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
| Homeowner | withdrawn | Withdrawn by the crew | Retirada por la cuadrilla |
| Homeowner | withdrawnNext | The crew withdrew this estimate. They can share an updated one here. | La cuadrilla retiró esta cotización. Puede compartir una actualizada aquí. |
| Homeowner | account | See all your requests in your HandHop account | Ve todas tus solicitudes en tu cuenta de HandHop |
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
| Account | title | Your HandHop account | Tu cuenta de HandHop |
| Account | intro | Log in to see your requests, estimates and invoices in one place. Use the same email you used to post your job. | Inicia sesión para ver tus solicitudes, cotizaciones y facturas en un solo lugar. Usa el mismo correo con el que publicaste tu trabajo. |
| Account | login | Log in | Iniciar sesión |
| Account | signup | Create account | Crear cuenta |
| Account | email | Email | Correo electrónico |
| Account | password | Password | Contraseña |
| Account | newPassword | New password | Nueva contraseña |
| Account | show | Show password | Mostrar contraseña |
| Account | forgot | Forgot your password? | ¿Olvidaste tu contraseña? |
| Account | sendReset | Email me a reset link | Envíame un enlace para restablecerla |
| Account | backLogin | Back to log in | Volver a iniciar sesión |
| Account | pwRule | At least 8 characters. | Mínimo 8 caracteres. |
| Account | savePw | Save new password | Guardar nueva contraseña |
| Account | logout | Log out | Cerrar sesión |
| Account | signedAs | Logged in as {email} | Sesión iniciada como {email} |
| Account | working | One moment… | Un momento… |
| Account | loading | Loading your requests… | Cargando tus solicitudes… |
| Account | checkEmail | Check your email for a link to confirm your account. Then come back here and log in. | Revisa tu correo para confirmar tu cuenta con el enlace que te enviamos. Luego vuelve aquí e inicia sesión. |
| Account | resetSent | If that email has a HandHop account, we sent a link to reset your password. | Si ese correo tiene una cuenta de HandHop, te enviamos un enlace para restablecer tu contraseña. |
| Account | resetTitle | Set a new password | Crea una nueva contraseña |
| Account | pwSaved | Password saved. You're logged in. | Contraseña guardada. Ya iniciaste sesión. |
| Account | confirmed | Email confirmed. You're logged in. | Correo confirmado. Ya iniciaste sesión. |
| Account | badLogin | That email and password don't match. Try again or reset your password. | El correo y la contraseña no coinciden. Inténtalo de nuevo o restablece tu contraseña. |
| Account | notConfirmed | Confirm your email first. Check your inbox for the link we sent. | Primero confirma tu correo. Busca en tu bandeja de entrada el enlace que te enviamos. |
| Account | weakPw | Use at least 8 characters for your password. | Tu contraseña debe tener al menos 8 caracteres. |
| Account | badEmail | Enter a valid email address. | Escribe un correo electrónico válido. |
| Account | exists | That email already has an account. Log in or reset your password. | Ese correo ya tiene una cuenta. Inicia sesión o restablece tu contraseña. |
| Account | linkBad | That link expired or was already used. Request a new one below. | Ese enlace venció o ya se usó. Pide uno nuevo aquí abajo. |
| Account | rate | Too many tries. Wait a minute and try again. | Demasiados intentos. Espera un minuto y vuelve a intentarlo. |
| Account | net | We couldn't reach HandHop. Check your connection and try again. | No pudimos conectar con HandHop. Revisa tu conexión e inténtalo de nuevo. |
| Account | off | Homeowner accounts are not turned on right now. Use the private status link your crew sent you. | Las cuentas para dueños de casa no están activas por ahora. Usa el enlace privado de seguimiento que te envió tu cuadrilla. |
| Account | crew | This is a crew login. Crews use the crew app. To follow your own home projects, create a separate homeowner account. | Esta es una cuenta de cuadrilla. Las cuadrillas usan la app de cuadrillas. Para seguir los proyectos de tu casa, crea una cuenta aparte de dueño de casa. |
| Account | verify | Confirm your email to see your requests. | Confirma tu correo para ver tus solicitudes. |
| Account | none | No requests yet for this email. Post a job and it will show up here. | Todavía no hay solicitudes con este correo. Publica un trabajo y aparecerá aquí. |
| Account | post | Post a job | Publicar un trabajo |
| Account | requests | Your requests | Tus solicitudes |
| Account | refresh | Refresh | Actualizar |
| Account | waiting | Waiting for a crew | Esperando una cuadrilla |
| Account | claimed | Claimed by a local crew | Tomada por una cuadrilla local |
| Account | completed | Job completed | Trabajo terminado |
| Account | closed | Closed | Cerrada |
| Account | posted | Posted {date} | Publicada el {date} |
| Account | estimate | Estimate | Cotización |
| Account | invoice | Invoice | Factura |
| Account | estimateTotal | Estimate total | Total de la cotización |
| Account | invoiceTotal | Invoice total | Total de la factura |
| Account | sent | Awaiting your decision | Pendiente de tu decisión |
| Account | approved | Approved | Aprobada |
| Account | declined | Declined | Rechazada |
| Account | withdrawn | Withdrawn by the crew | Retirada por la cuadrilla |
| Account | unpaid | Unpaid | Pendiente de pago |
| Account | paid | Paid | Pagada |
| Account | approve | Approve estimate | Aprobar cotización |
| Account | decline | Decline estimate | Rechazar cotización |
| Account | pay | Pay the crew | Pagar a la cuadrilla |
| Account | noEstimate | The crew has not shared an estimate yet. | La cuadrilla todavía no ha compartido una cotización. |
| Account | paymentNote | You pay the crew directly. The crew updates the invoice after they receive payment. | Le pagas directamente a la cuadrilla. La cuadrilla actualiza la factura cuando recibe el pago. |
| Account | paymentMissing | The crew has not added a payment link. Contact the crew to arrange payment. | La cuadrilla todavía no agregó un enlace de pago. Comunícate con ella para acordar el pago. |
| Account | decisionError | We couldn't confirm your choice. Refresh and try again. | No pudimos confirmar tu decisión. Actualiza e inténtalo de nuevo. |
| Account | qtyPrice | {qty} × {price} | {qty} × {price} |
