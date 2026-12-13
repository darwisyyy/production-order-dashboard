# Production Order Dashboard

A Vue dashboard for manufacturing managers to create production orders, track due dates, and update order status. After signing in, managers can jump to overdue or upcoming work, search by product name or order ID, and sort the queue by deadline or suggested priority. Each order has a timestamped history of creation and status changes.

## Demo

[Open the live dashboard](https://production-control-dashboard.mdarwisyyy.workers.dev/) · [See the architecture](#architecture)

Watch the 43-second walkthrough to see how to create an order, clear overdue work, and verify a status change in History.

https://github.com/user-attachments/assets/791553a7-a923-46c1-8f1c-98b0ce66444c

## Run locally

Use **Node.js 24.x** with npm. Run these commands from the project directory.

```sh
npm ci
npm run seed
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Choose **Create account** for an empty workspace, or sign in as `manager` using the local password printed in the API terminal. Vite forwards API requests to Express on port 3000. The optional seed command fills the manager workspace up to 32 orders, preserving any existing orders. SQLite creates the database at `data/orders.sqlite` on first run. Set `DB_PATH` to use a different file.

To set your own manager password, save `MANAGER_PASSWORD="your-chosen-password"` in the ignored `.env` file at the project root. The next sign-in or protected API request picks up the change and ends existing manager sessions. A missing or empty value keeps the last working password for the running process. A non-empty `MANAGER_PASSWORD` set in the shell takes precedence over the file. Other server settings are read at startup. [Node.js environment file parser](https://nodejs.org/api/util.html#utilparseenvcontent)

The following commands serve the built application from Express. Stop the development server first.

```sh
npm run build
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

The theme switch is available on the sign-in screen and dashboard. Drag the thumb to Light (left), Default (monitor icon in the center), or Dark (right). A click from Light or Dark returns to Default, and clicks from Default alternate between Light and Dark. Default follows your device setting. The mode name appears briefly under the switch after each change, and manual choices are saved in that browser.

### Review the planning workflow

1. Select **Overdue** to see open orders past their due date.
2. Use the **Due date** calendar filter to find orders on one day or within an inclusive date range.
3. Search for a product or enter an order ID like `#0004`. Choose **Priority** under **Sort by** to rank matches across the full queue. Use the direction button to reverse the sort.
4. Open **Edit** on an order to correct its ID, product name, quantity, status, or due date. If you complete an overdue order, it leaves the overdue queue and the status change appears in **History**.
5. Select **Help** beside **New order** on desktop or in the top bar on mobile to open the dashboard manual.

For a short demo, sign in to the seeded manager workspace, choose **Overdue**, change an order to **Completed** using its status badge, then open its history from the **Completed** tab.

The dashboard loads 10 matching orders per page at every screen size. Narrow screens stack the order details, so fewer rows may fit in view before scrolling.

## Cloudflare demo

[API health check](https://production-control-dashboard.mdarwisyyy.workers.dev/health)

Cloudflare Workers serves the built Vue app and routes API requests to the same Express handlers used locally. A SQLite-backed Durable Object stores cloud orders, accounts, history, and sessions. It seeds the manager workspace once from the sample orders, using UTC unless `PLANT_TIME_ZONE` is set in the Worker configuration. Cloudflare uses a separate database from the local app. [Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/)

To deploy to your own Cloudflare account, sign in with `npx wrangler login` and run `npm run deploy:cloudflare`. Add `MANAGER_PASSWORD` as a Worker secret using `npx wrangler secret put MANAGER_PASSWORD`. The API returns a readiness error until the secret is configured. Open `/health` on the deployed URL to confirm the API and SQLite are ready. Reviewers can register for an empty workspace or use the seeded manager account with credentials supplied separately.

## Architecture

![Architecture diagram. The Vue and Pinia dashboard uses the same Express API and order repository locally and on Cloudflare. Node.js writes to a local SQLite file, and the Cloudflare Worker sends API requests to a Durable Object with its own SQLite database.](docs/architecture.png)

Vue renders the form and register. Pinia holds the current page, request state and feedback so the components share a consistent view of orders. Express owns the HTTP contract, the validation module defines accepted order data, and the repository uses bound SQL parameters to read and write SQLite. SQLite provides durable local persistence and Node's built-in driver keeps setup to npm dependencies plus one database file. The schema and demo seed are in [server/schema.sql](server/schema.sql) and [server/seed.js](server/seed.js).

### Authentication

The built-in `manager` account owns demo orders and orders created before registration was added. Each registered account has its own order list, counts, and history. Registered usernames are case-insensitive, and SQLite stores a randomly salted scrypt hash for each password. [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt)

Express issues a random session token in an HTTP-only, SameSite Strict cookie and checks the account on every order request. Sessions expire after eight hours, and sign-out revokes the token immediately. Sign-in failures and account creation attempts are throttled. Local sessions live in memory and expire on restart. The hosted version stores token hashes in SQLite and sets the cookie's Secure flag. State-changing requests require JSON and the app uses one browser origin. [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) · [OWASP CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

Authentication requests are throttled per client address. Express uses the socket address locally, and the Worker uses the visitor address from Cloudflare. The app uses a same-origin Content Security Policy, blocks framing, and rejects state-changing browser requests that report a different site. Cloudflare also sends Strict-Transport-Security. [OWASP HTTP security headers](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html)

### API

| Method and path | Input | Success |
| --- | --- | --- |
| `POST /api/session/register` | `{ username, password }` | `201` with the new username and session cookie |
| `POST /api/session` | `{ username, password }` | `200` with the username and session cookie |
| `GET /api/session` | Session cookie | `200` with the signed-in username |
| `POST /api/session/logout` | Empty JSON object | `200` and clears the session |
| `GET /api/orders` | Optional `limit` (1–100, default 10), `before`, `status`, `q`, `window`, `dueFrom`, `dueTo`, `sort`, and `direction` | `200` with `{ orders, nextCursor }` |
| `GET /api/orders/summary` | Session cookie | `200` with open, overdue, and upcoming counts and the plant date and time zone |
| `GET /api/orders/:id/history` | Session cookie | `200` with the latest 50 events and a `hasMore` flag |
| `POST /api/orders` | `{ productName, quantity, dueDate }` | `201` with a new Pending order |
| `PATCH /api/orders/:id` | One or more of `orderNumber`, `productName`, `quantity`, `status`, and `dueDate` | `200` with the updated order |
| `DELETE /api/orders/:id` | Session cookie | `200` with `{ deleted, orderNumber }` |

Authenticated order responses include `priorityScore` and `priorityDetails`, with the points from urgency and quantity. Use the previous response's `nextCursor` as `before` to load the next page. A null cursor marks the last page. Validation failures return `400` with an `error` message. Unauthenticated order requests return `401`, and updates to a missing order return `404`.

The API's `id` is the stable identifier in edit and history URLs. The dashboard displays and searches the editable `orderNumber`, labeled **Order ID**. Order numbers must be unique within an account. Attempting to save an in-use number returns `409`.

Delete requires confirmation in the dashboard and permanently removes the order and its history in one database transaction. A deleted database ID is never reused.

- `q` matches a case-insensitive product substring or an order ID. Prefix an ID with `#` for an exact ID lookup.
- `window` accepts `any`, `open`, `overdue`, or `upcoming`. Overdue means a due date before the current plant date. Upcoming covers today through seven days ahead. Both due date windows apply to open orders.
- `dueFrom` and `dueTo` accept calendar dates in `YYYY-MM-DD` format. Passing either one matches that exact day. Passing both matches the two dates and all days between them.
- `sort` accepts `newest` (the displayed Order ID), `priority`, or `due`. The optional `direction` is `asc` or `desc`. Due date defaults to ascending, and ID and priority default to descending. Keep the sort, direction, and filters the same when reusing a cursor. Equal scores or due dates are ordered by descending database ID. Completed orders appear after scored orders in either priority direction.

### Priority score

The mock AI feature is a two-factor heuristic. Orders due today or overdue get 70 urgency points. Subtract 5 points for each remaining calendar day, down to zero. Add 1 point per 10 units, rounded up and capped at 30. For example, 120 units due in two days score 72 out of 100. Completed orders return a null score. The queue shows both contributions beneath each desktop score and under **Score details** on mobile. The API recalculates them from the plant calendar when requests arrive.

Set `PLANT_TIME_ZONE` to an IANA time zone such as `Asia/Irkutsk` in `.env` and restart the backend. The default is `UTC`. This setting controls overdue dates, workload counts, and priority scoring across every browser.

### Assumptions

- The prototype gives each account one private workspace. The manager password is configured locally, and registered accounts use passwords selected during registration.
- Quantities are whole units. Product names are free text. Two orders can share a product name.
- Due dates are calendar dates in `YYYY-MM-DD` format with no time of day. Past dates are allowed for entering existing work.
- A manager can change an order to any supported status, including reopening a completed order. Concurrent status updates use the last saved value.
- History records events from the point when the history schema is installed. Existing orders keep their original IDs and data. SQLite triggers write each event in the same statement as the order change, and repeated updates to the same status create no duplicate event.

## Scaling the module

SQLite applies search and filters before pagination. Indexes support status, due-date, and history lookups. Priority sorting uses the same scoring function as the API and carries the plant scoring date in its cursor so paging stays consistent across midnight. Priority ranking and substring search can scan the matching rows. If measurements show those queries becoming a bottleneck, consider a refreshed daily ranking table and an indexed product search in PostgreSQL.

For multiple application instances, move order persistence to PostgreSQL, back sessions and throttling with shared storage or an identity provider, and run Express behind a load balancer. Use a version field for status changes if multiple managers need protection against overwriting each other's work. Cache shared summaries only if measurements show repeated reads are expensive, and invalidate them on writes.

For a shared factory pilot, add workspace membership with operator and viewer roles and move ownership from individual accounts to workspaces. Archive orders and retain actor-attributed history. Require an order version on writes and return `409` when it has changed since the editor loaded. Start with these changes in the existing Express service.

When production orders need their own release cycle or integrations with inventory and scheduling, give the order service ownership of its database and keep the REST contract behind a gateway. Publish status changes with stable event IDs via a transactional outbox. Inventory and notification consumers can then process retries idempotently without blocking the manager's update.

## Testing

Run `npm test` with Node's test runner. Backend tests cover account isolation, legacy database migration, order persistence, validation, score boundaries, session lifetime and throttling, sorted pagination, workload counts, and history. The Playwright test starts the built app with an in-memory database and checks sign-in, searching, mobile status editing, history, and switching between a fresh account and the manager workspace.

```sh
npx playwright install chromium
npm run test:browser
```

## Value for manufacturing teams

Managers can record work once, see its current status in one place, and update it as the shop floor progresses. That reduces spreadsheet reconciliation and routine requests for status. The order records also give SuDu AI a foundation for automating follow-up work such as due-date reminders, team notifications, and reporting, contributing to its goal of automating 80% of routine operations.

## AI Usage Log

ChatGPT via Codex helped improve the dashboard and review its security. Each entry includes the prompt and the relevant implementation output.

### App improvements

#### Apply the usability review

<details>
<summary>Exact review supplied in the prompt</summary>

```text
### What works well

- The design suits an operations tool. The desktop table is easy to scan, New order stands out, and overdue dates have a text label as well as a color. The mobile layout stacks order details without horizontal scrolling at 390 px.
- The workload cards are useful. Clicking Overdue takes me straight to work that needs attention. When I completed an order, it left that view and the status change appeared in history.
- The architecture fits the assessment. Vue components, Pinia, the Express API, and the SQLite repository have clear responsibilities. Filtering and sorting happen before pagination, so a priority sort applies to the whole matching queue. Order repository (server/orders.js:42)

### What I’d improve first

| Priority | Finding | Improvement |
|---|---|---|
| 1. Make active filters visible | I clicked Overdue, then searched for an existing order. The Overdue card stopped looking selected, but the search still excluded orders that weren’t overdue. I reproduced this in the browser. | Show removable chips such as Overdue × and Gear shaft × above the results. Keep the workload card visibly selected while its filter applies. Dashboard filters (src/OrderDashboard.vue:45) |
| 2. Speed up status changes | A routine status update requires opening the full Edit dialog. On mobile, the first order starts about 477 px down, and History and Delete are small icon-only actions. | Make the status badge open a labeled Change status menu. On mobile, keep search visible, put date and sort under Filters, and group secondary actions in a menu. |
| 3. Explain priority where people use it | The default sort is Order ID, and a score like 85/100 gives me little context while planning. The calculation uses due date and quantity, with a UTC day boundary. | Default the Open orders view to earliest due date. Show a short score explanation beside the value and use the plant’s time zone for overdue dates. Priority logic (server/priority.js:3) |
| 4. Plan for a shared factory workspace | Each account has its own orders. History records status changes, and deleting an order also deletes its history. That limits how a team can investigate changes. | For a pilot, add shared workspaces with roles, archive orders while retaining who changed what, and use a version check to prevent one manager’s save from overwriting another’s. Keep the current service structure for the assessment. History schema (server/schema.sql:34) · Delete behavior (server/orders.js:201) |

Before submitting, I’d fix the hidden filter and simplify status updates. In the demo, show the evaluator how to enter the seeded workspace, find an overdue order, complete it, and confirm the change in History. That short workflow shows the product’s value more clearly than a tour of every feature.
```

</details>

Codex made active filters removable and kept workload cards selected while their filters apply. It added direct status changes, grouped the mobile controls, and exposed the two score contributions using a configurable plant calendar. The README documents a shared-workspace pilot and the short demo workflow.

#### Improve visual hierarchy

<details>
<summary>Exact review supplied in the prompt</summary>

```text
The dashboard feels professional, but it’s visually a little flat. I’d keep the clean table and simple layout. The design would improve most if overdue work, the selected queue, and primary actions were easier to spot at a glance.

I checked the latest build at 127.0.0.1:3000 in light and dark mode on desktop and mobile, using test orders in an isolated database. Clear all is now visible beside the filter chips on mobile and works correctly. All 17 backend tests and the Playwright workflow passed.

| Area | What I’d change |
|---|---|
| Dark mode | The canvas, cards, and table are similar shades of charcoal. Try a blue-slate canvas #111820, panels #1C2632, and table headers #263342. Keep teal #82D4C7 for actions and coral #FFAA92 for overdue warnings. |
| Light mode | Keep the warm background. Give the selected workload card a tinted border and the Overdue count more emphasis. The three cards currently carry almost equal visual weight. |
| Icons | Change Open orders from a cube to a clipboard list. Keep the calendar and warning icons. The theme slider looks like an unlabeled switch in System mode, so add a monitor icon or use a labeled System / Light / Dark menu. |
| Filter labels | Rename All orders to All statuses. In the mobile view, All orders appears selected even while Overdue limits the queue. The new chips help, and the label can make the distinction clearer. |
| Priority display | Keep the breakdown, but give it more breathing room on mobile. 70 due date · 18 quantity wraps in a narrow column. A labeled Score details disclosure would keep the total easy to scan and the explanation accessible. |

My order of changes: clarify the filter label, strengthen the selected-card styling, then refine the dark palette and icons. These are focused UI changes that fit the existing Vue components and CSS variables. As a buyer, I’d be comfortable with this for the assessment demo. For a factory pilot, shared workspaces and retained order history would still matter more than another round of visual polish.
```

</details>

Codex renamed the status tab to **All statuses**, made the selected workload card and overdue count easier to spot, applied the supplied dark palette, and drew clipboard and monitor icons. On mobile, it placed the score contributions behind **Score details** so the total stays visible.

#### Make mobile score details easier to tap

> If you make one more polish change, give “Score details” a larger tap area and use “Due date: 70 points” and “Quantity: 18 points” in the expanded view. That’s the smallest text and least obvious control I noticed on mobile.
>
> I matched the running build at 127.0.0.1:3000 to the build I tested with isolated data. All 17 backend tests and the Playwright workflow passed, and I saw no horizontal scrolling at 390 px.

Codex increased the mobile text size and gave the disclosure a minimum height of 44 pixels. It labeled each contribution with its calculated point value and updated the browser check to cover the tap target and expanded view.

#### Make the dashboard manual easier to find and use

<details>
<summary>Exact review supplied in the prompt</summary>

```text
### What I’d change in the manual

1. Make it easy to find. Put a labeled Help button beside New order on desktop and in the top bar on mobile. This is the highest-value change.
2. Keep Close visible while scrolling. The two-column desktop layout reads well. On a narrow phone, the manual stacks correctly, but Close scrolls out of view by the time you reach the priority example. A sticky dialog header would solve that.
3. Lead with the workflow. Put Quick start before the icon glossary. Use the actual labels people see: Overdue → change the status → Completed → History. Add one sentence for mobile: “Open Filters for date and sort options, and More actions for History and Delete.”
4. Make the score example easier to scan. Show 60 due-date points + 12 quantity points = 72/100 on its own line. Keep the warning that deleting an order also removes its history.

I’d prioritize the visible Help button and sticky Close. The manual already explains the main features accurately. Dashboard manual source (src/OrderGuide.vue)
```

</details>

Codex moved the manual trigger to labeled Help buttons in the desktop page heading and mobile top bar. It kept Close available during scrolling, put Quick start first, and set the priority calculation on its own line. The browser workflow verifies responsive access, scrolling, and focus return.

### Security review

> you use this https://github.com/Katoru-Cattor/pre-production-webapp-security or find other github repo related to security checking to secure our webapp and local webapp

The supplied repository returned a 404. Codex used [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/) and the Codex Security source review to check dependency advisories, authentication, browser protections, and account-scoped queries. It added per-client authentication limits, a content security policy and related response headers, and same-origin checks for changes initiated by browsers.
