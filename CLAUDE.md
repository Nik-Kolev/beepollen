@AGENTS.md

# beepollen

Online shop for bee products — Пчелни продукти Д & Н Димитрови.
Next.js App Router, TypeScript, Tailwind v4.

## Language

**Site content is Bulgarian. Everything else is English** — code, identifiers,
comments, documentation, commit messages, PR descriptions. A Bulgarian string in
the codebase should be user-facing copy and nothing else.

Code carries no comments. The exceptions are the cart glyph's licence
attribution, an `eslint-disable` line's stated reason, and the `# vX.Y.Z` after
a workflow action's commit SHA; a reason worth keeping goes in this file
instead.

Route segments follow that rule — `/products`, not `/produkti`. A product slug is
the exception: it is the Bulgarian name transliterated into latin letters
(`pchelen-prashets-500g`), because the slug is the keyword a Bulgarian buyer
searches for, and Cyrillic in a URL percent-encodes into garbage when shared.

## UI conventions

One light theme: no dark mode, and no extra light shades invented alongside it.

Lorem ipsum stands in for undecided copy, and an explicit `TODO:` string stands
in for a fact the owner still owes — a VAT number, a food-information field.
The seed and the product pages render them on purpose: they are page content, not
unfinished code. Never replace one with plausible Bulgarian filler, and never
invent an origin, certificate or review — plausible text survives to launch
unnoticed, and Lorem ipsum and `TODO:` cannot. Since the launch no page the
sitemap lists may carry Lorem ipsum — `e2e/seo.spec.ts` fails on one — so copy
still undecided there is asked for, not stood in for.

The owner's phone is a real fact he supplied and lives once, as `OWNER_PHONE` in
`src/lib/site.ts`; every page that shows it reads it from there. The shop's
contact address, `CONTACT_EMAIL`, lives beside it the same way, and so does
`SELLER` — the name, address and ЕИК that `/terms`, `/privacy` and the order
confirmation print, the name and address of the product pages' „Производител“
row, and the legal status `/terms` prints.

On a withdrawal the refund covers the goods only: the delivery, paid to the
courier, is not refunded. The owner chose
that on 18 Nov 2026, told that ЗЗП чл. 54, ал. 1 likely requires the cheapest
standard delivery back. That, the withdrawal terms the confirmation repeats,
the dispute bodies and the model withdrawal form are constants in
`src/lib/withdrawal-terms.ts`, which `/terms` and the order confirmation both
render, since ЗЗП чл. 49, ал. 8 has the confirmation repeat all that чл. 47,
ал. 1 lists. The home page's JSON-LD repeats the 14 days, the buyer-paid return
and the unopened-only rule by hand, so a change to them changes it too.

Prices belong to the owner, set in the admin: the seed creates a product at
zero and never changes an existing row's price. A product priced at zero is
not on sale, whatever `isPublished` says: every shop query filters with
`PUBLISHED` from `src/lib/published.ts`, so a new product appears only once its
price is set, and no page has a missing-price state. The tests need prices, so
`scripts/seed-test-fixtures.ts` sets `TEST_PRICES` in the unit, e2e and
Lighthouse databases after seeding, together with the unpublished zero-price
draft, so neither reaches a database anyone reviews; `build:demo`, which the
Dockerfile runs, never calls it. The test prices differ from one another on
purpose, since equal prices hide a quantity or subtotal bug. Ask before
inventing a number anywhere else.

`ABOUT_TEXT` in `src/lib/producers.ts`, the home page's „За нас“, is the
owner's own text with its spelling and punctuation fixed. Its last two
sentences replace his „Пчелите са напълно независими“, which he explained
meant his own apiary (3 Dec 2026). It is never reworded unasked, and a
sentence he has not explained stays as he wrote it.

`LAUNCH_TODOS` in `src/lib/launch-todos.ts` lists every `TODO` still to be
filled at launch — empty since the launch on 3 Dec 2026 — each item
naming its files and the exact `TODO` text it stands for.
`tests/launch-todos.test.ts` fails when a `TODO` under `src/` or in
`prisma/seed.ts` is covered by no item, or when an item's text is gone from its
files — so a new `TODO:` joins that list in the same change, and a filled one
leaves it. Markers are whole phrases compared for equality: a `TODO:` in page
prose must be wrapped in `<Todo>` — the test refuses one outside it — and its
phrase ends at `</Todo>`; one in a string ends at the closing quote; a `TODO_*`
name is matched as a whole word — so no identifier may start with `TODO_`
unless it is a placeholder.

The catalogue is pollen only. Honey and comb were seeded early against borrowed
free-licensed photographs and removed once the catalogue settled on pollen alone
— which also retired the Wikimedia attribution and share-alike obligation those
two carried. Every photograph now in `public/` is the owner's own, so a new
product needs a real photograph before it can be seeded, not a stand-in.

Error boundaries take `retry`, not the `reset` most training data reaches for.
An `error.tsx` never covers the layout of its own segment, so a throw in the
header — rendered by `(shop)/layout.tsx` — fails past `(shop)/error.tsx` into
`global-error.tsx`.

The root layout renders no chrome: the header, `<main>` and footer are
`ShopFrame`, rendered by `(shop)/layout.tsx`, and the admin has its own bare
layout. `not-found.tsx` stays at the root as the one 404 for every unknown URL,
`/admin/*` included, and draws `ShopFrame` itself, because it renders under the
root layout alone. Two root layouts would need the experimental `globalNotFound`
flag for that 404. A `notFound()` thrown inside a `(shop)` page renders
`(shop)/not-found.tsx` instead, which is bare: resolving to the root one there
drew the frame a second time inside the group's own.

`--color-wood` is the hive's timber and stays its own token, apart from the
`--color-nav*` header and `--color-footer*` footer surfaces — while one token
served both, recolouring the surfaces repainted the hive's roof.

The `Bee` draws its linework in `currentColor`, so every instance sets a text
colour — `text-bee-dark` on light grounds. `outline` strokes the silhouette in
`--color-halo` before the linework is drawn; the header bees pass it. On a dark
ground it is the only correct option: recolouring the linework light instead
produces a bee with white stripes, which reads as a different insect.

`OwnerEmblem` is the owner's own mark, redrawn from his business card and bag
label. The header shows variant `b`; the others are kept on purpose for
comparing at small sizes. Its link is `tabIndex={-1}` and `aria-hidden`, so the
wordmark stays the one home link keyboard and screen-reader users meet — a single
link spanning both put the mobile focus ring over the cart's bee.

`CartLink`'s `pl-[25px]` reserves the cart bee's `-left-[25px]` overhang, so the
wordmark centres beside the bee rather than under it; the two change together.
At 320 px the wordmark then fits only with the emblem at `w-10` and the
subtitle's tracking at `0.15em`, which is why both shrink below 360 px — with
less spare width, CI's Linux font rendering wraps the subtitle.

The footer's hive offset and the grid's `pr-*` reserve are one setting in two
places. The hive is absolute against the footer while the text is inset inside a
container that stops growing at `max-w-6xl`, so past that width the page margin
is the only thing absorbing the difference — size both for the narrowest width in
each tier, where that margin is zero, or the artwork lands on the last column.

The sticky header's height is written into three other places: `scroll-pt-24
sm:scroll-pt-20` on `<html>`, which keeps anchor targets and focused fields out
from under it, and the checkout summary's `lg:top-20`. A taller header needs all
three raised with it, or a focused field hides beneath it with no warning.
The floating back-to-top button does the same at the bottom: while it shows it
sets `scroll-padding-bottom: 5rem` on `<html>`, its size and offset plus a
margin, so a bigger or higher button raises it too. It is not a class on
`<html>` because a permanent bottom padding moved the catalogue's restored
scroll position.

Back-to-top scrolls and focuses `#top` in its click handler rather than
following `href="#top"`: a fragment navigation pushes a history entry with no
state, which Next's router ignores on `popstate`, so Back from the next page
changed the URL and left that page on screen. The „Към началото“ link is placed
by hand at the end of `/terms`, `/privacy` and `/cookies`, the pages long on
every screen: shown by measuring the page in the browser, it arrived after
hydration and pushed the footer down.

Every font family must ship a `cyrillic` subset, checked in
`node_modules/next/dist/compiled/@next/font/dist/google/font-data.json` before
use — a family without one renders the whole site in a substituted system font
with no warning. Lato, Poppins, DM Sans, Plus Jakarta Sans, Figtree and Outfit
all fail this, which rules out much of any "best web fonts" list.

Roboto is the default face; Alegreya is opt-in through `font-head`, never a
global heading rule. The font calls live in `src/app/fonts.ts` because
`global-error.tsx` renders its own `<html>` and needs the same variables. Any
element rule in `globals.css` goes inside `@layer base`: unlayered CSS beats every
utility regardless of specificity, which is how a field's `focus-visible:outline-1`
and a heading's `font-sans` once silently lost.

A button that switches from disabled to enabled on hydration carries no
`transition-colors` — axe catches the checkout submit mid-transition at 1.06:1.

The cart lives in `localStorage` alone, under one versioned key parsed with Zod;
anything unreadable or of another version is discarded rather than migrated.
`/cart` is a server component that hands its client half the whole published
catalogue — at this catalogue size that is cheaper than an API route and it keeps
the page prerendered, so a fetch added there would cost the prerender for nothing.
Quantities come from the visitor's browser and prices from the catalogue the
build saw; the order service reprices every line from the database regardless.
Each line also stores the product's name, only so a withdrawn product can still
be named: the catalogue's name wins while the product exists, and the checkout
sends the order service slug and quantity alone.

Until the cart is read, `/cart` shows a placeholder whose inline script counts
the stored lines into `--cart-lines`, and the placeholder's row heights turn that
into the height the read cart will take. Those heights are measured, not
derived: a change to a cart row or to the empty state moves them, and the
reserve tests in `e2e/cart.spec.ts` are what notice. The script writes a
`<style>` into `<head>` because an attribute it set would be a hydration
mismatch, and it sits inside the placeholder so React never creates it on a
client navigation, where the cart is already read. A withdrawn line or one at
the 99 limit is shorter or taller than the reserve and still shifts a little.

Google Analytics is mounted by `Analytics` in `ShopFrame` only once the stored
choice is „Приемам“ and `NEXT_PUBLIC_GA_MEASUREMENT_ID` is set — not merely
hidden, never loaded before. The ID is inlined at build time, so a host without
it sends nothing. „Отказвам“ on a page where the tag already runs sets GA's
`ga-disable-<ID>` flag and sends `consent update` with `analytics_storage`
denied, then deletes the `_ga*` cookies on the host and each parent domain; a
returning visitor who refused has strays deleted on load. The e2e build sets a
fake ID and the consent spec aborts the tag's script, so no hit is ever sent —
which also means the real tag's reaction to a refusal is untested until a real
property exists. Turning on Google Signals or ads features in that property makes
the tag send to `*.g.doubleclick.net` and `www.google.com` as well, which the
Content Security Policy blocks until they join `img-src` and `connect-src`.

The admin's „Статистика“ reads GA4's Data API on the server, in
`src/lib/ga4.ts`, through `GA_PROPERTY_ID` and `GA_SERVICE_ACCOUNT_KEY`; without
them the page says GA is not connected, which is what the e2e suite sees, so the
real read is covered only by the unit tests' fake `runReport`. Every range
starts no earlier than `LAUNCH_DATE` in `src/lib/site.ts`, the launch day,
3 Dec 2026, which hides earlier test traffic without deleting anything in GA;
while it was `null` the numbers were labelled pre-launch test traffic.
`serverExternalPackages` keeps `@google-analytics/data` and
`google-auth-library` out of the bundle: bundled, the client fails to encode
every request ("toProto3JSON: don't know how to convert value"), which only a
configured server shows, since unconfigured it never loads them.

`/legal-guarantee` shows the EU's harmonised notice on the legal guarantee,
which ЗЗП чл. 47, ал. 1, т. 12 requires since 27 Sep 2026.
The order confirmation carries it too, as `public/email/legal-guarantee-notice-bg.png`.
Both files are the Commission's own, unedited: its guidelines forbid changing
any element or converting one format into another, so a replacement comes from
their download page — which answers `curl` with a bot-wall page, so fetch it in
a browser.

Every product page shows the EU organic logo, the control body's code and
„Земеделие от България“, and a link to the owner's certificate in TRACES,
from `ORGANIC` in `src/lib/organic.ts` (Reg. (EU) 2018/848, art. 32). The
Commission's logo manual fixes the layout: the code under the logo and the
place under the code, both aligned with the logo's edge; a clear space of a
tenth of the logo's height around it, which is the figure's padding; and no
less than 13.5×9 mm, about 51×34 px. It is on every product because the certificate covers bee
pollen and honey, and the catalogue is pollen only: a product it does not list
must not show it. `public/eu-organic-logo.gif` is the Commission's own colour
file, unedited, from the same kind of bot-walled download page. The
certificate runs to 30 Oct 2027, and its renewal changes the link.

`/cookies` lists every key the shop writes to a visitor's browser, cookies and
`localStorage` alike, and says nothing else is stored without consent. That
claim holds only while the list is complete, so a new key joins the page in the
same change. `/privacy` is held to the same rule for personal data: a new field
collected or stored, a new recipient, or a changed retention is written into it
in the same change.

`/complaint` writes the register of complaints ЗПЦСЦУ чл. 47 requires, through
`fileComplaint` in `src/lib/complaints.ts`: a row's id is its register number,
and the product's catalogue name is kept as `goods`. The buyer's document, on
the page and by email, repeats only the number, the date, that name and the
seller — never what was typed, since the address is unverified. A complaint
made in time must be accepted, so `COMPLAINT_EMAIL_CAPS` stop only the emails,
never the write; only the per-address limit and the honeypot refuse.
The public form takes only products on sale; a complaint about one no longer
sold, or one made by phone or email, is entered on `/admin/complaints` by
`recordComplaint`, which stores its `channel` for the document's „Приел“ line
and may have no email — then `/admin/complaints/[id]` prints the document and
the act for the buyer, since чл. 47 wants both handed over, not read out. `/admin/complaints` decides each one once — the write
matches both timestamps still empty — and emails the buyer's copy of the act
or the refusal with its reason. Complaints are kept 5 years under that legal
obligation, so `eraseCustomer` leaves them. Both forms offer only
`OFFERED_REMEDIES`, replacement or a refund: the owner dropped a price
reduction on 3 Dec 2026, told the buyer may ask for one when replacement
fails. `REMEDY_LABEL` keeps its label for complaints filed before.

The header bee buzzes on a counter only `add` bumps, so a stepper change or
another tab's write never sets it off. The add button's green window is locked by
its timer ref rather than its state, which clicks landing in one tick read stale,
and marked `aria-disabled` rather than `disabled`, which would grey it and drop
focus. The same holds at the 99 limit, for that button and the cart's „+“.
Such a control dims its border and glyph, never the whole button: `opacity` dims
the focus ring with it, which measured 2.42:1 on the ground.

The cart glyph is a modified Material Symbols path. Its attribution comment is a
condition of the Apache 2.0 licence, not a note.

Preflight strips the marker from every `ul`, and Safari and VoiceOver drop the
implicit `list` and `listitem` roles once a list has none, so a list used as a
grouping sets `role="list"` explicitly. Chromium keeps the roles either way,
which is why both Playwright projects pass whether or not the attribute is
there — `e2e/accessibility.spec.ts` asserts no rendered list is left without an
explicit role instead. A list that is only a layout wrapper says so with
`role="presentation"` rather than going bare.

A product's photo morphs from its card into the product page through React's
`ViewTransition`, imported from `react` with no `types` entry in `tsconfig.json`:
`next-env.d.ts` references Next's types, which pull in React's canary
declarations. A back navigation never starts a view transition, so the return to
the grid is deliberately unanimated — animating it means pushing `/`, which
breaks the back button that follows.

## Git process

Branches are `<type>/<lowercase-kebab-summary>`, where the type says what the
branch changes: `feature/` (new user-facing capability), `fix/` (a bug in
existing behaviour), `chore/` (tooling, config, dependencies, CI, docs — nothing
the app does changes), `refactor/` (structure changes, behaviour identical).

`develop` is the default branch and the base for every PR but the promotion.
`main` is promoted from `develop`, through a PR from `develop` itself, once a
meaningful chunk of work is finished, and is never the target of a feature PR.

Every PR runs `.github/workflows/ci.yml`. The `ci` job installs, then runs the
`format:check`, `lint`, `typecheck`, `test:unit`, `db:setup` and `build` npm
scripts; `npm run ci` runs the same six locally. An `e2e` job and a `lighthouse` job both
need `ci`, so browser tests never delay that fast feedback — `npm run test:e2e`
and `npm run test:perf` are their local equivalents, kept out of `npm run ci` so
a local check stays quick. All three together are what a green PR means. `typecheck` regenerates route types before `tsc` because
`LayoutProps` and friends live in `.next/types`, which a clean checkout does not
have.

The `e2e` job runs inside Playwright's own image, so Chromium and its system
packages come preinstalled. The image tag names the Playwright version and
`@playwright/test` is pinned exactly to match it, so **bump both together**: a
mismatched browser build fails every spec at launch. `--user 1001` matches the
runner user that owns the mounted workspace and HOME, so nothing the job writes
there ends up owned by root.

Prettier is a pinned devDependency rather than an `npx` fetch, and `format:check`
runs in CI. Prettier 3 reads `.gitignore` by default, so generated output needs
no `.prettierignore`.

All three checks are required on `develop` and `main`, so a failing run blocks the
merge. The workflow file says what is checked; the branch ruleset is what makes passing
mandatory, and it lives in GitHub's settings so a PR cannot remove the rule
judging it.

PRs into `develop` land by **rebase merge**. Commits are replayed onto
`develop` with new hashes, so each one stays independently revertable and no
merge commits appear. A branch is dead once its PR merges — its commits no
longer exist under those hashes, so pull `develop` and branch again rather than
reusing it.

The promotion PR, `develop` into `main`, lands by **merge commit** — the
ruleset allows both methods on both branches, so nothing stops the wrong one.
A rebase would give `main` copies of `develop`'s commits under new hashes, and
the next promotion then conflicts with them.

**Installing a package is not a unit of work.** A dependency carries no
revertable meaning on its own, so it belongs in the branch and commit of whatever
needed it — the same goes for a config change that exists only to make a feature
run. A commit is something that can be reverted on its own without breaking
anything else.

## Security headers

`headers()` in `next.config.ts` sets the security headers, a Content Security Policy
among them. It allows `'unsafe-inline'` scripts: every prerendered page carries
Next's own inline payload scripts, different per page, so no hash list can
cover them, and nonces would render every page on request and lose the
prerendering. A new external host — a script, an image, a fetch — is added to
the policy in the same change, or the browser blocks it;
`e2e/security-headers.spec.ts` walks the pages and fails on any violation. The
browser's Zod modules — `cart.ts` and `checkout-draft.ts` — import `z` from
`src/lib/zod-mini.ts`, and the server's from `src/lib/zod.ts`; both set
`jitless`: otherwise Zod probes `new Function` on its first parse, and the
policy reports that as a blocked `eval`. The browser's are `zod/mini` because
the header's cart reads the cart on every page, and full Zod added 89 kB gzip
to each; a module the browser loads never imports `src/lib/zod.ts`.

`SITE_URL` in `src/lib/site.ts` is `https://beepollen.bg`, the production
host, and `metadataBase` resolves every canonical and Open Graph URL against it.

## Metadata

Metadata inheritance is shallow and per top-level key: a page that omits
`alternates` inherits its parent's canonical and so declares itself a duplicate
of it. Every page-level `generateMetadata` sets its own.

`OPEN_GRAPH` in `src/lib/site.ts` is the root layout's `openGraph`, and a page
that sets its own spreads it first: the key replaces the parent's whole object,
share image and site name included. `public/og-image.jpg` carries the emblem
and wordmark over the owner's photo, so a redrawn emblem means a new image.

`src/app/favicon.ico` and `icon.svg` are the header's `Bee` with its halo,
tilted 12° up, and `apple-icon.png` is `OwnerEmblem` on the header's ground —
rendered from those components, so a redrawn bee or emblem means new icons.

`app/sitemap.ts` lists `/`, every published product, `/terms`, `/privacy`,
`/cookies` and `/legal-guarantee`, and `app/robots.ts` keeps crawlers out of
`/admin` only. `/cart` and `/checkout`
stay crawlable on purpose: their `noindex` meta is what keeps them out of search,
and a crawler barred by `robots.txt` never reads it. Both
build their URLs from `SITE_URL`. A new public page joins the sitemap's list in
the same change. It carries no `lastmod`: the seed rewrites every product on
every deploy, so `updatedAt` dates the deploy, not a change.

The JSON-LD lives in `src/lib/structured-data.ts`. The home page's is a
`WebSite` naming the shop, for Google's site name, and an `OnlineStore` holding
only facts the site prints — name, phone, email, street, the emblem as logo and
the withdrawal terms as return policy, whose `NewCondition` stands for the
unopened-only rule schema.org has no value for. A product's `seoTitle` and
`seoDescription` are its tab title and search snippet, falling back to its name
and summary, while its share preview keeps the name and summary on purpose; the
seed's snippets name the carriers and cash on delivery, so they change with
`CHECKOUT_CARRIERS` or the payment method. Products sharing a `productGroup` are
sizes of one product. That value is the group's ID, written like a slug, since
Google's Rich Results Test flags „Пчелен прашец“ as an invalid `productGroupID`;
`productGroupName` is the group's name. Each page repeats the whole
`ProductGroup`, its own pack in full and the other published sizes by URL
alone, as Google's format for variants on separate pages requires, and a
product with no other size on sale, or no group name, is a plain `Product`.
Each pack's offer carries the price the database holds
today, a promotion's included. Production's prices are the owner's own, set in
the admin.

## Email

The order emails are HTML strings built in `src/lib/email/` — tables and
inline styles, because mail clients drop stylesheets — with a plain-text twin
for each. Every value that came from a buyer goes through `escapeHtml`, and an
email to the buyer never repeats the name they typed: the address is
unverified, so a name like „влезте на evil.example“ would reach a stranger
under the shop's domain. The
palette is the site's tokens converted to hex, since mail clients do not read
`oklch`, so a token change is copied by hand into `EMAIL_COLOR`. The emblem
and the hive are PNG screenshots of the header's `OwnerEmblem` and the footer's
hive, in `public/email/` and loaded from `SITE_URL`, since Gmail drops SVG: a
redrawn emblem or hive needs them shot again, and an email sent before a deploy
shows the old ones.

`sendEmail` answers `SENT`, `FAILED` or `SKIPPED` and never throws. With no
`RESEND_API_KEY` it skips, so dev and the tests send nothing; with a key it
refuses to send without `EMAIL_REPLY_TO`. Resend reports a rejected email as
`{ error }` rather than a throw, which is why the result is checked.
Without a verified domain, the default test sender delivers only to the Resend
account's own address. Every send that reaches Resend writes an `EmailSend`
row, outcome and time only, never the recipient, so the daily count for
`deploy/email-check.sh` covers the owner's and the campaign emails as well as the
buyer's; a failure to write it is logged and never fails the send.

Sending runs in `after()` from the checkout, withdrawal and admin step actions,
so a slow or failed send never delays or fails what the buyer or owner did, and
the outcome is written onto that step's `OrderEvent`. `src/lib/order-emails.ts`
swallows and logs every error, since nothing awaits it. A replayed order
resends the buyer's confirmation under the same idempotency key, so Resend
delivers it only if the first attempt never went through; a step email is
keyed on its event, so sending again after an undo is a new email. The owner
hears only about new orders and withdrawals, at `OWNER_EMAIL`, and about the
first withdrawal on an order whose phone or email did not match — the first
whose owner email was `SENT`, so one the cap held back or that failed leaves
the next attempt to tell him; the status of an email attempted is written on
the event and labelled as the seller's on the card, and with no `OWNER_EMAIL`
the event keeps none, so every attempt spends the cap. Each such withdrawal writes a
`WITHDRAWAL_UNMATCHED` event holding the typed name, phone and email as
`changes` entries, the shape `eraseCustomer` already strips, and the action
answers it through `publicWithdrawalResult` with the same `NOT_FOUND` as an
unknown reference. Those owner emails share `UNMATCHED_OWNER_CAP` across the
shop, since a guessed reference would otherwise spend Resend's daily quota,
and none is sent for a cancelled or withdrawn order; an erased order is
answered as unknown and keeps nothing, since no later erasure could reach a
stranger's data stored on it. A buyer's acknowledgement that fails is retried
in-process after the owner's notice has gone, so a restart loses only the
retries and the „обадете се“ email that follows them. „Изпратена“ and „Откажи“ always
open the dialog, whose email box starts ticked; only a withdrawal warning in it
passes `confirmed`, so an ordinary send can never wave a withdrawal through.
The email after an order edit shows the order as it now stands rather than
the changes, so a misspelled address it replaced is never mailed to the new
one.

The offers list is single opt-in on purpose: a ticked box writes
an `OFFERS` consent, and any consent with no `withdrawnAt` makes its customer a
subscriber at once — there is no confirmation email. `countSubscribers` counts
each subscriber from their earliest such consent. A subscriber's order email
and order-edit email — the order that subscribed them included — say
„Абонирани сте“ with an unsubscribe link and the RFC 8058 `List-Unsubscribe`
headers, so an address corrected by an edit learns it was subscribed. Unsubscribing
withdraws every offers consent of that customer; ticking the box on a later
order subscribes them again. The checkout answers the same whatever address is
typed, so no page reveals whether an address is subscribed. The link carries an
HMAC token signed with `EMAIL_TOKEN_SECRET`. Every host links to `SITE_URL`, so
a token minted on any other host reaches beepollen.bg naming that host's row
ids: no other host may share production's secret. Opening
`/subscription/unsubscribe` changes nothing: mail scanners fetch every link, so
only the page's button, a form post, acts. The one-click header points at
`POST /api/unsubscribe`, which mail clients call themselves.

A campaign (`src/lib/campaigns.ts`) is an email to every subscriber, addressed
when it is made: `createCampaign` writes one `CampaignRecipient` per subscriber,
the longest since their last order first, and `sendCampaignBatch` sends in that
order. One batch spends at most `EMAIL_WARNING_LIMIT` minus the last 24 hours'
`EmailSend` count, so about 20 of Resend's 100 a day stay for orders; the rest
stay `PENDING` for a later batch, and a `FAILED` one is tried again under the
same idempotency key, `campaign-<id>-customer-<id>`. Subscription is re-read
before each send, and `eraseCustomer` marks the customer's waiting rows
`UNSUBSCRIBED`. With no `RESEND_API_KEY` the batch stops and leaves everything
pending.

`/admin/campaigns` makes a campaign through `startCampaign` and sends its first
batch in `after()`, since one batch can take longer than a proxy waits for a
response. When a campaign was made in the last 14 Sofia days, inclusive, the
server refuses a new one with `RECENT` until the admin confirms it, so the
warning cannot be skipped by a crafted request. „Изпрати на
останалите“ on a campaign in the history sends its next batch under the same
daily limit, and is refused once its promotion has ended or all its products
are off sale, since the email would then advertise a price or a product no
longer sold. The preview rewrites
photo URLs to the page's own origin, because `img-src` allows only `'self'`.

Resend reports back to `POST /api/webhooks/resend`, verified by the SDK's
`webhooks.verify` against `RESEND_WEBHOOK_SECRET`; with that or
`RESEND_API_KEY` unset every call is refused. Each buyer email's event keeps
Resend's id, so `email.bounced` marks that event, or that campaign recipient,
`BOUNCED`; owner emails keep none and their bounces match nothing. Each bounce
to a known customer is recorded once per Resend id in `EmailBounce`: a
`Permanent` one withdraws their offers consents at once, any other type on the
second. Resend's docs name the soft type both „Temporary“ and „Transient“,
which is why only `Permanent` is matched. `email.complained` withdraws every
offers consent of the customer with that address. A replayed order's
confirmation never overwrites `BOUNCED` with `SENT`.

The campaign emails live in `src/lib/email/campaign-templates.ts`. „Ново
зареждане“ shows each product as a card with a large photo, picked over a
compact list since a restock names one or two products. The owner's
text is escaped and split into paragraphs on blank lines, and a product photo is
the product's first image loaded from `SITE_URL`, like the emblem.

## Error reporting

`@sentry/nextjs` runs on the server only, and only while `SENTRY_DSN` is set,
so dev and the tests send nothing. It captures every `console.error` with its
arguments, so a new one that logs personal data goes into `/privacy` in the
same change. Auth.js's logger drops the errors any visitor can cause — an
unknown action or provider, a forged session cookie — since each would spend
the free plan's quota; a new such type joins `VISITOR_AUTH_ERRORS`. Source maps
are not uploaded, so a stack in Sentry points at minified chunks and the real
line is read in the container's log.

## Orders

`placeOrder` in `src/lib/orders.ts` is the trust boundary. Only a slug and a
quantity survive validation; the name, price and availability of every line are
read back from the database, and Zod strips anything else the caller sends. A
product that is unpublished, out of stock or priced at zero is refused rather
than sold. A slug sent twice is summed, as the cart does, rather than refused.

`OrderItem`'s product relation is `SetNull`, not `Cascade`: the seed deletes a
product dropped from its list, and a past order has to survive that.

The idempotency key is a check-then-act: the pre-read cannot stop a concurrent
submission, so the unique index is what does, and the P2002 it raises is caught
and answered with the committed order. On `@prisma/adapter-libsql` that error
leaves the documented `meta.target` undefined and reports the violated fields at
`meta.driverAdapterError.cause.constraint.fields` — code matching only on
`target` silently treats the conflict as an unrelated failure and rethrows.

An order's `reference` is `BP`, the day, month and two-digit year in
`Europe/Sofia`, then its number within that day — `BP2409261`. The year is what
keeps the prefix lookup from continuing the same day's numbering a year later.
It is stored rather than derived, because a per-day counter cannot be recomputed
from a row id, and the lookup that finds the day's last one orders by `id`, never
by `reference`: `BP24092610` sorts before `BP2409269`. A number lost to a concurrent order is retried five times and then
refused, since a throw would reach the error boundary and take the buyer's
filled-in form with it.

The chosen office is read back from `DeliveryOffice` by carrier and code rather
than trusted, and a code the table does not hold is answered with
`UNKNOWN_OFFICE` — the page is prerendered, so the snapshot can move after the
build that shipped it. Its carrier, code, name, city and street are then
snapshotted onto the order rather than referenced, because `econt:sync` can drop
an office.

An office delivery is `deliveryMethod: OFFICE`, and the carrier lives only in
`officeCarrier`, which checkout sends with the office code. The checkout accepts
only the carriers in `CHECKOUT_CARRIERS` (`src/lib/offices.ts`), so a crafted
request cannot order to a carrier whose offices the page does not list; a
carrier joins it in the change that lists its offices. The admin edit takes any
carrier. Renaming an enum value needs a hand-written `UPDATE` migration: SQLite
stores enums as text, so `prisma migrate diff` writes nothing for it.

The email is trimmed and lowercased before it keys `Customer`, and the phone is
accepted only as a Bulgarian number and stored as `+359…`, because Econt
delivers only in Bulgaria.

`Order` snapshots `contactName` and `contactPhone` the same way `OrderItem`
snapshots a product: `Customer` is the latest-known contact, never the record of
what an order was placed with. A `Consent` row stores the wording exactly as it
was shown, so editing `CONSENT_WORDING` never rewrites what someone agreed to.

`eraseCustomer` in `src/lib/customer-erasure.ts`, run by `npm run
customer:erase`, is the deletion `/privacy` promises. It anonymises rather than
deletes: the orders stay as sales, while every field that names a person is
blanked, and an edit event keeps its item and price entries but loses its
name, email and phone ones. A new personal field on `Customer`, `Order`,
`Consent` or `OrderEvent`, or a new personal `changes` field, joins it in the
same change. It refuses while an order is open, because that order still needs
the buyer's name and phone, and it reads and writes in one transaction, so an
order placed meanwhile fails the write rather than escaping it. Undo still
works on an erased order and reopens it with no name or phone; that is left to
the owner. The customer's email becomes
`erased-<id>@invalid`, which keeps the unique index and lets the address order
again as a new customer.

The honeypot field is named `extra_info`, a name no common autofill heuristic matches —
`website` risked a real buyer's autofill filling it and the order being refused.
It is checked after parsing rather than in the schema, so its rejection is
byte-identical to the rate limiter's — a validation error naming the field would
tell a bot which check caught it. The rate limiter is in-process and resets on
deploy, which suits one Node process on one host and would count per instance on
any other.

`ORDER_CAPS` adds three more in-process limits, taken together by `takeTokens`
once an order has passed every other check and just before it is written: 30
orders an hour across every address, and 3 a day per phone and per inbox, where
`inboxOf` drops a `+tag` and Gmail's dots so one mailbox cannot be reached under
many spellings. A replayed submission is answered before them and never refused
by them, and a refused one — unknown office, unavailable product — spends
nothing, so a request that writes no order cannot close the shop. A request that
took them and then wrote no new order — every reference taken, a thrown write, a
concurrent twin answered with the committed order — gives them back through
`returnTokens`. They keep their own store, each
entry expiring by its own window, so a flood of per-address keys cannot evict a
day-long count. They apply only when an IP is passed, like the limiter, so a
unit test that passes one gives each order its own contact with
`distinctBuyer()`. A browser checkout always carries an IP, so an e2e helper
that places more than three orders gives each its own phone and email.

The shop never charges for delivery: the buyer pays the courier at the office,
at the courier's tariff, and Попово is free, so `placeOrder` writes
`deliveryCents` 0 and never reads it from the caller. No carrier publishes a
price that can be read exactly without an account (decided 1 Dec 2026).
`totalCents` is the items and nothing else: the shop charges no
cash-on-delivery fee or any other surcharge (decided 21 Nov 2026). The column
stays because orders placed before carry a price; `deliveryText` in
`src/lib/delivery.ts` shows that price when it is above zero and otherwise
„Безплатна“ or the courier's tariff by method, everywhere delivery is shown
but the checkout, which has no delivery row and says `DELIVERY_SENTENCE`
under the total instead.

A `Promotion` lowers one product's price, as a percentage or a fixed price, from
`startsOn` to `endsOn` inclusive — calendar days in `Europe/Sofia`, stored as
`YYYY-MM-DD` strings so they compare as text. Every catalogue and order query
passes its product through `withPromotion`, so `priceCents` is the price being
charged today and `regularPriceCents` is the undiscounted one, or `null` when no
promotion applies; code that wants the regular price reads the second field.
`promotionEndsOn` comes with them, since ЗЗП чл. 63, т. 3 has every shown
reduction state until when it holds. Prerendered pages only change on a revalidation, which is why a date taking
effect needs one. The struck-through price shown beside a promotion is always the
regular price — the owner's decision, made knowing that the Omnibus rule in ЗЗП
asks for the lowest price of the previous 30 days, so a promotion repeated within
30 days strictly needs the earlier promotion's price instead. `ProductPrice`
draws every product price in the shop, the struck price, the percentage and
the end date with it, so a new place that shows one renders it too. Given the
net weight it adds the price per kilogram, which ЗЗП чл. 21 wants beside every
advertised price, the campaign emails included; the kilogram pack is exempt
(чл. 20, ал. 3), so `pricePerKiloCents` returns none for it.

Promotions are added, edited and ended under each product on
`/admin/products`, by `savePromotion` and `endPromotion` in
`src/lib/admin-promotions.ts`. A product has at most one open promotion,
running or upcoming, and a new one cannot start in the past; the check reads then writes inside one
transaction, which suits a single admin and would let two simultaneous saves
through. A promotion lasts at most a month, ЗЗП чл. 66, ал. 1's cap:
`lastPromotionDay` is the day before its start's date next month, clamped to
that month's length. An ended or finished promotion stays as history and is never edited;
ending one takes effect at once. Any change of the regular price ends the
product's open promotions: `editProduct` answers `PROMOTION_OPEN` with them
until the save names every one of them, so one added on another screen is never
ended unseen. A save that keeps the price never touches them.

Each regular-price change writes a `PriceChange` row in the same transaction,
with the admin who made it. `priceHistory` merges those with the promotions,
newest first by `createdAt`; `/admin/products` shows ten per product and every
entry for the product named by `?history=<slug>`. The history starts at the
first change made in the admin, so a price set by the seed has none.

## Checkout

`/checkout` is one page — contact fields, the office picker, consents and the
line summary.

The submit button must name the obligation to pay (ЗЗП чл. 49 ал. 2): with a
label such as „Завърши поръчката“ the buyer is not bound by the order. The terms
checkbox only accepts the terms; the privacy policy is linked beside it, never
accepted. Its label is written by hand around a link, so `e2e/checkout.spec.ts`
asserts its accessible name equals `CONSENT_WORDING.TERMS`, the text `Consent`
stores.

The form submits from `onSubmit` inside `startTransition`, never through the
`action` prop. React resets a form once its action returns, wiping the fields a
buyer got right; controlling the inputs rescues the text values but not a
checkbox, because the reset changes the DOM while the state React diffs against
is unchanged. Calling the action outside a transition logs that `isPending` will
not update.

The answers, and the set of fields corrected since the last refusal, live in
`CheckoutForm`, which never unmounts — `FilledCheckout` is swapped out whenever
the cart empties, and state kept there dies with it.

The contact fields, the Попово box, the city and the office are also kept in
`sessionStorage` under `beepollen.checkout`, so leaving for the cart and coming
back loses nothing. The consents are never kept: each order is agreed to afresh.
The draft is restored during the first render after the cart is read, never in
an effect, which `react-hooks/set-state-in-effect` refuses, and the office
picker is keyed on that restore, since its city and office are its own state
seeded from props. Only an accepted order clears it.

A reload must not let the browser restore the scroll position itself: it
restores as soon as the prerendered page is tall enough, and the restored draft
then grows the office panel above the visitor's view (CLS 0.4). `pagehide`
sets `history.scrollRestoration` to `manual` and keeps the position under
`beepollen.checkout-scroll` with its URL; after the restore the form scrolls
back two frames later — in the same frame, the growth itself counts as the
shift — unless the visitor has scrolled already, and hands restoration back to
the browser a task after `load`, since releasing it inside `load` lets the
browser restore over it. The position is used once per document, only when the
document itself was loaded at that URL by a reload or Back/Forward; a back-forward-cache restore keeps
its own scroll, so `pageshow` drops the position and releases the mode.

The form is in the prerendered HTML inside a `fieldset` that stays disabled
until the cart has been read; only the lines and the total wait for the browser.
Rendered after the read instead, the page stayed empty until hydration and the
form's arrival shoved the footer down, which fails the Lighthouse layout-shift
budget. The cost moves to an empty cart, whose form collapses into the empty
state. The idempotency key is minted on the first submit and held in a ref,
never rendered, since markup on a static page is identical for every visitor.

`FormData` becomes the order payload in `src/lib/checkout-payload.ts`, not in the
action. A `"use server"` module can export only async functions, so a mapper left
there is unreachable from a unit test, and driving the action over HTTP needs the
build-generated action id.

The rate limiter is keyed on `x-real-ip`, falling back to the **last**
`x-forwarded-for` hop. The first hop is whatever the caller wrote, and a fresh
value per request would hand itself a fresh bucket. `rateLimitSubject` turns
the address into the bucket's key: an IPv6 address counts as its /64, since one
client holds the whole block, and an IPv4-mapped one as its IPv4. `Consent`
still stores the address as it arrived.

The catalogue the page hands the browser is the one the build saw, since the
route is prerendered. A product unpublished, sold out or zeroed after that build
still looks buyable, so `UNAVAILABLE_ITEMS` from the order service is an expected
answer rather than a race — the page's own withdrawn and sold-out guards only
catch what the build already knew.

A price changed the same way is caught by `shownTotalCents`, the total the
form displayed: `placeOrder` answers `TOTAL_CHANGED` when it differs, before
the order caps, so the refusal spends nothing. It is optional because only the
browser sends it. The form matches that answer against the local total its
press started from, not against `shownTotalCents`, since a press after a
refusal sends the server's total and a second change must still be reported.

## Delivery

The office picker is a section of `/checkout`, between the contact fields and
the consents. Its choice reaches the action as a hidden `officeCode` and is held
in `CheckoutForm`, which never unmounts, so a refused submission keeps it like
every other answer.

The buyer picks „Еконт“ or „Спиди“ first, neither chosen at the start, and the
picker mounts only then, keyed on the carrier so a switch clears city and
office. It is handed that carrier's offices through a `useMemo`: the map is
rebuilt whenever its `offices` array changes identity, and a fresh filter per
render rebuilt it on every refused submit, throwing in a production build.

An order for Попово is delivered by hand and arranged by phone: its checkbox
folds the picker away and the order is stored as `LOCAL` with every office column
null. The picker stays mounted, hidden and `inert`, so the fold can animate; it
is keyed on a counter bumped on untick, because the checkbox clears the city and
office the picker otherwise still holds. The dispatch note sits below the
checkbox so that folding it never moves the box under the visitor's finger.
Попово's own Econt offices are left out of the list and refused by `placeOrder`,
since a parcel cannot be sent from the town to itself. The match is the exact
city string, so the villages around it, each under its own name, stay listed.

City then office: a city with three or fewer offices lists them outright, and
from four up a search narrows the list instead. The map draws pins for whatever
the list currently shows rather than for the whole city, because София's
hundred-odd overlap into one blob; pins outside that set are dimmed and ignore clicks. It
fits to the middle 80% of the points, since a handful of far-flung offices
otherwise drag Бургас's view out to Поморие.

The map is not mounted, and Leaflet's chunk not loaded, until a city is chosen.
Drawing every office's pin at country zoom on load cost the checkout about 130 ms of
Total Blocking Time and failed the Lighthouse performance gate, for pins that
were all dimmed and unclickable anyway.

The city list hangs over the sections below the picker. `Reveal`, which folds
the picker away for Попово, clips its content only while it animates and turns
its overflow visible once open, or the list is cut off at the picker's edge. A
city typed out in full is chosen when focus leaves the field, or on Enter,
without moving focus: left unchosen, it showed no office field and an error
asking for an office.

The city field is a combobox: its suggestions are `li role="option"` rather than
buttons, since a button inside an option is not valid, and the active one is
tracked with `aria-activedescendant` so the keyboard never tabs through
hundreds of entries. Where a step replaces the control that opened it, focus is moved by
hand — to the office search or the first office after a city, back to the city
field when it is cleared — through a ref read in an effect keyed on the choices,
because setting state in an effect is what `react-hooks/set-state-in-effect`
refuses. Choosing an office moves nothing: that radio stays mounted, and taking
focus off it would break the arrow keys that walk the list. The `aria-live` line
names the chosen office instead of emptying. That line and the add-to-cart
status are rendered while still empty, because a polite region mounted together
with its text is not reliably announced; the checkout's `role="alert"` summary
mounts with its text, which an alert is announced on.

The picker sits inside the order form, so every one of its text fields swallows
Enter. Without that, a search term and a press of Enter submit the order and
spend one of the attempts the rate limiter allows. Asserting that the
refusal never appeared does not catch it — the assertion passes while the answer
is still in flight, so `e2e/delivery.spec.ts` counts the page's POSTs instead.

An office's `name` is not its heading. The heading is „Офис“ and
`officeName`, which drops the city the buyer already chose — a name that is
only the city keeps it — and recases Speedy's all-caps names: first word
capitalised, common nouns and titles lower case, everything else kept as a
proper name. Its word lists are hand-made from the snapshot, so a sync can
bring a name they read wrongly. Speedy names two towns „Бяла“ alike and tells
them apart only in the office name, so `speedyCity` appends the area from
`TOWN_AREAS`, as Econt's `Бяла, Русенско` does; a new such pair joins it. Econt reports no settlement type — there is no
way to write `гр.` or `с.` correctly, and the list holds villages. The directions link omits `origin` so Google Maps starts from the
visitor's own location. An office with no coordinates is listed but not
mapped, and its directions link uses the address.

`preferCanvas` is deliberate: hundreds of SVG nodes stall a phone at country zoom. Its
cost is that Leaflet throws `clearRect` on teardown under React Strict Mode —
once per load in `next dev`, never against `npm start`. Check the production
build before treating it as a regression, and note that Playwright cannot select
canvas pins, so `e2e/delivery.spec.ts` covers the list and leaves the map alone.

Econt's office nomenclature is the one service of theirs that takes no
credentials — `Nomenclatures/NomenclaturesService.getOffices.json` answers an
unauthenticated POST on `ee.econt.com`, and sending the published demo account's
credentials is what makes that call fail. Everything else, prices included,
needs a shop registered at `delivery.econt.com`. Speedy's API,
`api.speedy.bg/v1/location/office`, refuses without a login, so
`src/lib/speedy-nomenclature.ts` reads the undocumented endpoints behind
Speedy's public office map instead, which can change without notice. Its
`searchOffices.php` returns only the offices matching a query, so it is asked
once per letter and digit and the ids are unioned — no single letter reaches
them all — and never for `0`, which it answers as an empty query. Then
`getOfficeDetails.php` is asked once per office for the address and hours.

Automated stations — Еконтомат, Speedymat, BoxNow — are filtered out of the
office list, because an order is paid at a counter and a locker takes card only.
The filter is Econt's `isAPS`, and Speedy's „Автомат“ type in the search and
`OFFICE` type in the details.

Nothing in the running app calls a carrier. `prisma/data/econt-offices.json`
and `speedy-offices.json` are committed snapshots of every office, the seed fills
`DeliveryOffice` from each under its own carrier, and `listOffices` reads
the Econt rows. `npm run econt:sync` and `npm run speedy:sync`, both
`scripts/office-sync.ts`, are the only callers of the two nomenclature modules:
each refetches, rewrites its snapshot and reports
what was added, removed and changed, so a refresh arrives as a reviewable diff.
A malformed record is dropped rather than failing the list, and a sudden
collapse in the count is refused, since a truncated response parses like a good
one.
`.github/workflows/office-sync.yml` runs `econt:sync` and `speedy:sync` on the
first of each month and opens one PR from `chore/office-sync`, force-pushed
each run, so that branch is the workflow's and never holds hand-made work. A
carrier whose refresh fails keeps its snapshot, the other is still refreshed,
and the run then ends as failed so the failure is seen. When the bot opens a
PR or force-pushes to an open one, CI's run for it waits as `action_required`
until someone approves it, and
a dispatched `ci.yml` run on the same commit is never counted toward the PR's
required checks, which kept every refresh PR blocked until 1 Dec. So the job
approves its PR's own run through the API, waits for it, and merges once it
passes; the promotion PR it opens to `main` is checked the same way, and an
already open promotion is left for whoever opened it. A merge made with
`GITHUB_TOKEN` starts no `push` workflows, so `image.yml` is dispatched by
hand. Whether `GITHUB_TOKEN` may approve was not yet seen on a real run. The
ruleset requires the branch to be up to date
with `develop`, so when the merge is refused because `develop` moved during
the checks, the job rebases the snapshot commit onto it, checks again and
retries, three times at most. It promotes to `main`, then dispatches
`image.yml`, which deploys, only when `develop` differs from `main` in nothing
but the snapshots, and every merge is pinned to the commit that was checked,
so work landing mid-run is never shipped with it. A refresh that reaches
`develop` but fails to promote goes out with the next manual promotion.
The 2.45 MB response is over Next's 2 MB data-cache limit, which is why
fetching it during a build was never cached and made every build depend on
Econt being up.

`src/lib/offices.ts` is client-safe — the type, the label and the sort, nothing
more — because the picker's client components import from it. The sort is there
because SQLite orders Cyrillic by code point. The remote call,
its Zod schema and its mapping live in `econt-nomenclature.ts`, and the Prisma
read in `delivery-offices.ts`.

The map draws on free OpenStreetMap tiles. Their usage policy, re-read on
24 Sep 2026, permits normal interactive viewing by a human on three conditions:
visible attribution on the map, a clear User-Agent naming the caller, and no
preloading of regions or zoom stacks. The tile layer carries the attribution and
the sync script sets the User-Agent; a browser sends its own. The service is
best-effort and can be withdrawn without notice.

## Admin

Auth.js v5 with Google as the only provider. `next-auth` is a beta pinned to an
exact version, since betas break their API between releases.

`ADMIN_EMAILS` is re-read on every admin request by `requireAdmin()`, not only at
sign-in, so removing an address revokes a session that is still valid. Every
admin page and every admin server action calls it itself — a layout does not
re-render on client navigation, and there is no `proxy.ts` to lean on. The
sign-in callback also requires Google's `email_verified`. A session lasts 12
hours from sign-in, however busy: `auth()` called with no arguments never
writes the refreshed cookie, so the expiry is never pushed forward. A page passes its own
path, `requireAdmin("/admin/products")`, so a link to it survives the sign-in;
`adminReturnPath` accepts only a path under `/admin` and is applied both when
the login page reads `next` and when the sign-in action does, since the action
is a public endpoint.

Auth.js reads `AUTH_SECRET`, `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` by name,
which is why `Google()` takes no keys. A production server refuses its own host
unless `AUTH_URL` or `AUTH_TRUST_HOST` is set. With none of
them, `auth()` logs and returns no session, so `/admin` falls back to the login
page instead of failing. Outside production the host is trusted by default, but
Auth.js takes the first of `AUTH_URL`, `AUTH_TRUST_HOST` and the platform
variables that is not nullish and then applies `!!`, so an empty
`AUTH_TRUST_HOST=""` or `AUTH_URL=""` switches that default off —
`.env.example` sets `AUTH_TRUST_HOST` to `"true"` rather than leaving it blank
like its neighbours.

An unknown `/products/[slug]` returns `notFoundMetadata` from
`generateMetadata`: a title built from the param would name the missing product
on the 404, and `{}` falls back to the root title. Orders have no page of their
own; their details expand in place on `/admin/orders`, which lists at most
`ORDERS_MAX`: past roughly a thousand orders the nested items, consents and events queries
exceed SQLite's bound-parameter limit. An older order is reached through the
search, `?q=`, which `parseOrderSearch` reads as an exact reference, a phone
normalised as checkout stores it, or an email, and which ignores the filters.

An order's state is four nullable timestamps — `sentAt`, `paidAt`,
`cancelledAt`, `collectedAt` — and its status is derived from them by
`orderStatus`, never stored. The admin takes named steps rather than toggling
marks: the action sends the step and the status the card showed, the server
refuses a step that status does not allow and answers `stale` when the row has
moved on, and the write matches all four timestamps and `withdrawnAt` as read,
so two screens cannot both apply one and a withdrawal landing mid-step makes it
`stale`. A returned parcel is `sentAt` plus `cancelledAt` until
`collectedAt` records that the owner fetched it back. A Попово hand-over writes
`sentAt` and `paidAt` together. Undo clears the latest timestamp at any age.
Each step, an undo included, also writes an `OrderEvent` with the admin's
email, inside the same transaction and only when the compare-and-set wrote, so
a stale or doubled step leaves no trace; placing and withdrawing write one too.
The events are the card's history, never its status, which still comes from
the timestamps. An edit's or an unmatched withdrawal's `changes` read as one
sentence each, through `editSentence` and `mismatchSentence` in
`src/lib/order-change.ts`; the stored entries keep their from/to shape.

A withdrawal on an order not yet sent also sets `cancelledAt`, in the same
transaction, so the order closes on its own; undo reopens it, and a dispatch
step is then refused as `withdrawn` until confirmed. That refusal is checked
before the stale one, so a card still showing the order as new names the
withdrawal. A withdrawal after dispatch leaves the order open for its return.
Cancel, return and undo open a native `<dialog>` naming the order, the buyer and
the status it will move to, with the cancel button focused; `undoTarget` is the
single source for that destination, so the dialog and the server cannot disagree. A failed step does not refresh the page, so the card stays
on screen with its message even when the step would have moved it out of the
current filter. The list sets `overflow-anchor: none`, because a card that
changes height after a step otherwise scrolls the page under the owner's finger.

A new order's contact and delivery are edited by `editOrderContact` in
`src/lib/order-edit.ts`. The caller sends the values its form started from as
`original`; the server answers `stale` when the order no longer holds them, and
the write matches them as read. The email lives on `Customer`, so a corrected
one moves the order to the customer with that address, writes only the fields
that changed onto it, and deletes the old customer once it has no orders.
Delivery is repriced only when the method changes, and an unchanged office is
never re-read, so a phone fix can neither reprice an order nor fail on an
office `econt:sync` dropped. The edit's `OrderEvent` keeps the old and new
values in `changes`, which `/privacy` declares. The admin form asks
`previewOrderEdit`, the same function without the write, for the changes its
dialog lists, and fetches the offices only when it opens, so the order list
never carries them once per card.

The same edit changes an order's lines. A kept line keeps the price it was
sold at; an added or swapped product takes today's catalogue price and must
pass checkout's rules, and so must a kept line whose quantity grows — a product
no longer sold may stay on the order or shrink, never grow. The lines are
re-read inside the transaction before they are rewritten, because two swaps at
an equal total pass the `itemsCents` compare-and-set alike.

The admin bar above the shop header is fetched from `/api/admin-status` in the
browser after load. Asking the session while rendering would make every
prerendered shop page dynamic, so do not move that check to the server.

`/admin/products` edits price and stock only. A save revalidates `/`, `/cart`,
`/checkout` and that product's page, since all four are prerendered with the
catalogue. The product route must not set `dynamicParams = false`: with it, a
revalidated page answers 404 with `NoFallbackError` in a production build.

The e2e suite signs in by minting the session cookie with `next-auth/jwt`'s
`encode`, salted with the cookie's own name — Playwright cannot click through
Google. Its secret reaches the server through `webServer.env`, so a reused local
server started without it fails every admin spec.

## Docker

`compose.yaml` syncs source into the container rather than bind-mounting it. A
bind mount never delivers an edit on Windows — file events do not cross the
Windows→WSL2→container boundary, and `WATCHPACK_POLLING` cannot rescue it,
because `next dev` runs Turbopack, whose watcher never reads that variable.

`output: "standalone"` is set only when `BUILD_STANDALONE` is, which the builder
stage exports: `next start`, which `npm start` and Playwright run, does not
support standalone output and warns at startup.

The standalone `server.js` does **not** serve `public/` or `.next/static`. The
Dockerfile copies both in explicitly — drop either and the site still returns
200, with no styling. Standalone output also drops most server source maps, so
the runner copies `.next/server` whole over it: with `serverSourceMaps` and
`NODE_OPTIONS=--enable-source-maps`, that is what puts the real file and line
in the container's log.

`compose.prod.yaml` starts the `runner` image only after a one-off `migrate`
service, built from `builder` because the standalone output has no Prisma CLI,
has migrated and seeded the shared volume. Both run as uid 1001 and both images
create `/app/data` owned by it: an empty named volume takes the ownership of
whichever image mounts it first, and the builder's own `/app/data` is root's.
`prisma db seed` spawns `tsx` without npm's `PATH`, which is why the `migrate`
stage puts `node_modules/.bin` on it. `env_file` reaches only the running
container, so `NEXT_PUBLIC_GA_MEASUREMENT_ID` is passed to the build as an arg
interpolated from the same `.env`.

`.github/workflows/image.yml` publishes both images to GHCR on a push to
`main`, and on a manual run from any branch, which tags the commit only —
`latest` is `main`'s alone. The image names are written out in lowercase
because GHCR refuses capitals and `github.repository` is `Nik-Kolev/beepollen`.
The `org.opencontainers.image.source` label is what links each package to the
repository. Its `deploy` job then runs the host's `deploy.sh` over SSH, from
`main` only, so a manual run on another branch publishes a tag and deploys
nothing. It passes `$GITHUB_SHA` as the SSH command, and `deploy.sh` deploys
that tag, so two promotions close together each deploy their own build. The
key's forced command hands that string to the script unchecked, which is why the
script accepts only a 40-character hex sha there.

The image prerenders the shop pages from the builder's own seeded database, not
the volume's, so after every start they show seed prices and default stock
until `POST /api/revalidate` re-renders them. It answers only a `Bearer`
matching `REVALIDATE_SECRET` and refuses everything while that is unset or
under 32 characters. A route handler only marks pages stale, and each
re-renders on its next visit — so a page left unvisited since an earlier
revalidation already reads the database, which a test must visit first to see.

## Testing

Two layers. `npm run test:unit` runs `node:test` through tsx over `tests/**`,
for logic reachable without a browser — the order service above all, where the
rules being tested are the ones that stop a crafted request. It has no mocking
library on purpose: `scripts/test-unit.mjs` points `DATABASE_URL` at its own
`data/test.db`, deletes it, migrates and seeds it on every run, so the real
constraints fire and nothing can touch `data/dev.db`. Files run one at a time,
since they share that database. It runs npm through a fixed shell string because
Node 24 will not spawn Windows' `npm.cmd` without a shell. On Windows libsql
can crash a file's process at teardown with `0xC0000005` after every test in it
passed (tursodatabase/libsql-js#231); when that crash is the run's only failure,
the script reads the TAP report it writes to `data/test-unit.tap`, rebuilds the
database and re-runs just those files once. The last test in
`tests/orders/reference.test.ts` blocks the day's numbering until its own
cleanup, so it stays last.

Playwright is the other layer. It starts the app with a production build and
`npm start`, not `next dev` — but `reuseExistingServer` is
on outside CI, so a local run silently attaches to whatever already holds the
port. With `npm run dev` up, the whole suite tests Turbopack dev instead of the
build and can fail on differences that do not exist in what ships. Stop the dev
server before a local suite run, or point the suite at a free port with
`E2E_PORT`, which it hands `next start` as `PORT`. A reused server also keeps
the order caps it has counted for up to a day, so a second run against it can
see a fixed-contact checkout refused.
Dev runs Turbopack and is not what ships, so a smoke test against it proves less
than the seconds it saves. The suite runs twice, mobile project first, because
mobile is the priority everything else here is built around.

The server Playwright starts reads `data/e2e.db`, deleted before every build,
because re-seeding no longer resets an edited price. The test draft and the
test offices are added after the seed, which deletes every product and office
missing from its own lists, and before the build, which prerenders the
checkout's office list. The picker specs and the unit tests' office live in
`tests/support/fixture-offices.ts`, in made-up cities, so the monthly
office sync never moves what they assert. Checkout specs assert
seeded totals, so the spec that edits a published product is its own
`catalogue-edit` project, run after both others and restoring the seeded values.
`catalogue-fixtures` runs after that one and publishes throwaway products —
one photo, none, no food information — then deletes them; run beside the edit
spec, its revalidations would bake the throwaways into the prerendered pages. A
published fixture in the shared seed would instead show in the admin's product
list and break the unit test asserting the published set. A product page
rendered on request stays cached after its row is deleted, so changing a
fixture needs a fresh server.

Every Playwright context starts with the cookie choice stored as `rejected`,
through `use.storageState` in `playwright.config.ts`, and the Lighthouse script
stores the same before each URL — otherwise the bar covers the controls a spec
clicks and the page a run measures. A spec about the bar opts out with an empty
`storageState`, as `e2e/cookie-consent.spec.ts` does.

`@axe-core/playwright` scans each page against WCAG A and AA and fails on any
violation. It runs inside the existing suite rather than as its own job, because
the suite already builds the app and drives a browser. Add a scan for every new
page — the gate only covers routes a spec actually visits.

`error.tsx` is reached by a failed order submission: `useActionState` rethrows
whatever `placeOrder` throws into the nearest boundary. The spec reaches it by
answering the action's POST with a 500. `global-error.tsx` stays outside the
gate because nothing reaches it in a browser: it catches only a throw in the root
layout, which is static. `/admin` renders at request time, but below that layout.

Lighthouse CI runs as its own `lighthouse` job and cannot run on Windows.
Lighthouse's CLI never passes Chrome a profile directory, so `chrome-launcher`
creates a temporary one and fails with `EPERM` deleting it after every run — no
config setting reaches it. The `filesystem` upload target is what writes the
reports the job attaches; `temporary-public-storage` publishes them at a public
URL.

It throttles with `devtools`, not Lighthouse's default simulation. The simulation
estimated the home page's LCP unchanged when its first photo started loading
eagerly, while a real throttled load fell from 3.8 s to 2.7 s — a limit on
simulated LCP cannot see that kind of regression.

`/checkout` is measured with a filled cart: `scripts/lighthouse-seed-cart.cjs`
writes one into `localStorage` first and throws if the form never renders, so a
changed cart format fails the job instead of quietly measuring the empty page.
OpenStreetMap tiles are blocked in every run, so the gate measures this app and
not a best-effort third-party server. `puppeteer-core` is a direct devDependency
because lhci resolves it from the project root, which a transitive copy reaches
only by chance. The job sets `CHROME_PATH` because, with a script configured,
lhci asks `puppeteer-core` for a browser it never downloaded, and that throws.

## Database

SQLite through Prisma 7 and `@prisma/adapter-libsql`, reached through
`DATABASE_URL`.

`src/lib/prisma.ts` gives the adapter a 5 s busy timeout. libsql's default is
none, so a write that met another process's lock — an e2e helper, the seed —
failed at once with `SQLITE_BUSY`, which Prisma reports as "Operation has timed
out". The wait blocks the whole process, so a lock held by a second client in
the same process can never be released during it; `tests/busy-timeout.test.ts`
holds its lock from a child process for that reason. It also opens every
transaction as `BEGIN IMMEDIATE`, not the adapter's `DEFERRED`: SQLite refuses a
deferred transaction's first write at once, timeout or not, when another process
began writing after it read, since waiting would deadlock.

**Migrations are authored on the host and applied in the container.** Compose
syncs one way, host→container, so a migration created inside the container writes
its SQL to a filesystem that dies with the container and never reaches git. Run
`prisma migrate dev` on the host, then
`docker compose exec web npx prisma migrate deploy`. The two dev databases are
separate — host `data/dev.db`, container `/app/data/dev.db` on a named volume that
`docker compose down` keeps and `down -v` destroys.

The seed deletes a product dropped from its list rather than leaving it
published in an existing database, and replaces image rows inside one
transaction, since they have no natural key and it is their only writer. It
owns a product's content but sets the price only on create and never the stock:
those belong to the admin, and every build re-seeds.

The home page queries the catalogue during `next build`, so every path that
builds the app seeds first — CI as its own step, Playwright's `webServer` and
the Dockerfile's builder stage all reach `db:setup`. It
generates the client itself rather than trusting an earlier step to have done
it, because the generated client is gitignored and only CI's `ci` job happens to
run `typecheck` beforehand. A migrated but unseeded database is the dangerous
case: the query returns no rows, the empty state renders and the build goes
green with an empty shop.

`prisma.config.ts` reads `.env` only when `DATABASE_URL` is unset, because compose
injects it into a container that has no `.env` file and `loadEnvFile` throws rather
than no-opping when one is absent.

The generator is `prisma-client`, not the `prisma-client-js` most training data
reaches for. It emits `.ts` with no `index.ts`, so the import is
`@/generated/prisma/client`. That output is gitignored, which is why `prisma
generate` runs explicitly in `dev`, `build` and `typecheck` rather than from a
postinstall hook — a hook would fire in the Dockerfile's `deps` stage, which copies
only the manifests and has no schema to generate from. The Dockerfile passes
`DATABASE_URL` as `ARG`, so the build-time placeholder cannot survive as a runtime
default.

`db:studio` passes `--url file://./data/dev.db`: Studio reads the protocol as
`url.split("://")[0]`, so a normal SQLite URL is taken whole as the protocol name
and rejected, while that doubled slash fails the migration engine with `P1003`.
The path is duplicated on purpose. Studio also cannot run in the container — it
binds loopback there with no flag to change it, so `compose.yaml` publishes only
3000 and Studio stays on the host.

`scripts/db-backup.ts` copies with `VACUUM INTO`, never a file copy, which
would miss what is still in the WAL. It checks the copy through `ATTACH` on the
source connection rather than a client of its own: on Windows libsql keeps a
file open after `$disconnect`, so renaming the checked copy into place fails
with `EBUSY`. Retention in `src/lib/backup-retention.ts` counts periods that
have a backup, as restic's `--keep-daily/weekly/monthly` do, rather
than calendar windows, so backups that stopped are never all pruned at once.

The off-host copy is uploaded from the same script, inside the `migrate`
container, because the backups live in its volume and the host has neither the
file nor `jq`. `src/lib/b2-upload.ts` speaks B2's native API v3 with `fetch`:
v3's authorization names the bucket a restricted key is bound to, which is how
the upload finds it, and an unrestricted key is refused rather than guessed at.

The seed runs through `tsx`, not `node`. Node strips the types fine, but the
generated client imports `./enums` and `./internal/class` without extensions and
Node’s ESM resolver cannot follow those. `db:fresh` chains `prisma db seed`
explicitly because `migrate reset` does not run the seed on Prisma 7 — Prisma 6
did, and most documentation still reads that way.

Each pack size is its own `Product` row rather than a variant of one — at this
catalogue size a variant table buys nothing, and net quantity is a per-size legal
label field anyway. `variety` is free text because a batch is a blend, "40%
акация, 60% липа", not a category.

The food-information fields are nullable so a product can be drafted. A
published product needs every field owed before purchase — a whole positive
`netWeightGrams` and non-blank `composition`, `origin`, `storage` and
`allergenInfo` — and `assertPublishable` in `src/lib/food-information.ts` makes
the seed throw before it writes anything otherwise. `bestBefore` is owed only on
delivery, so it is not checked. `TODO:` text counts as filled, because it is on
the page on purpose. Outside the test fixtures, e2e and unit, which publish
products without food information on purpose, the seed is the only writer of `isPublished`; a
future one calls the same check.

The site carries no nutrition declaration, because the package carries none.
Product copy therefore names no nutrient: listing one is a nutrition claim,
which needs the declaration beside it.

## Agent files

`AGENTS.md` is owned by Next.js tooling, not by this project. `next dev` rewrites
the `nextjs-agent-rules` block on every run, so edits inside those markers are
reverted, and deleting the block only re-creates it as an uncommitted change.
Commit it as-is and put project conventions here instead. `CLAUDE.md` imports
`AGENTS.md` on its first line, so both load.

Next 16 differs from most training data. Read `node_modules/next/dist/docs/`
before writing App Router code rather than relying on remembered APIs.

A plain value exported from a `"use client"` module is `undefined` when a server
component reads it at module scope — it type-checks, lints and builds, then ships
a wrong value. Constants shared across that boundary belong in a plain module
neither side marks.

## Dependencies

`allowScripts` in `package.json` lists the dependencies whose
`preinstall`/`postinstall` scripts have been reviewed. Approve one by name
(`npm approve-scripts <pkg>`), which writes a **version-pinned** entry — a
version bump deliberately re-triggers the review. Never approve with a blanket
flag. Approving runs nothing, and a second `npm install` finds the tree up to
date and runs nothing either: `npm rebuild <pkg>` is what executes the approved
script.

CI and the Dockerfile's `deps` stage install with
`npm ci --strict-allow-scripts`, which fails the install when a package's
install script is not covered by `allowScripts`. Without the flag npm runs the
unreviewed script anyway and only prints a notice, so the run stays green.

`overrides` forces `effect` 3.22.6 under `@prisma/config`, which pins 3.20.0
exactly and so carries a ReDoS advisory fixed only after 3.22.0. Prisma's
CLI — generate, migrate, seed — is the only user. **Remove the override once a
Prisma release depends on `effect` above 3.22.0.**

Dependabot watches the `github-actions` ecosystem only. npm version updates stay
off until the lint and test tooling is settled, so the bot cannot reopen a
version decision that was postponed on purpose.

Every action in `.github/workflows/` is pinned to a full commit SHA, since a
tag can be repointed, with its release written after it as `# vX.Y.Z` — the
comment is what Dependabot reads to move the pin. A new action is added the
same way, the SHA read from `git ls-remote` for the release's tag — the peeled
`^{}` line when the tag is annotated, since the plain line is then the tag
object's, not the commit's.
