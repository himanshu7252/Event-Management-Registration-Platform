# EventFlow

EventFlow is a MERN platform for organizations to publish events, accept free
registrations, and manage their participant lists. It implements the nine
core modules in the Addon Shareware hiring assignment.

[Live EventFlow](https://eventflow-frontend-pi.vercel.app) ·
[API health](https://eventflow-backend-two.vercel.app/api/health)

[Local setup](#run-locally) · [Demo credentials](#reviewer-demo-account) ·
[Database model](#database-design) · [API reference](docs/api.md) ·
[Acceptance tests](docs/test-cases.md) · [Deployment](docs/deployment.md) ·
[Demo walkthrough](docs/demo-walkthrough.md)

## Stack and architecture

| Tool | Why it is used |
| --- | --- |
| React, Vite, React Router, Bootstrap | Component-based editors, fast builds, direct routes, and responsive layouts |
| Node.js and Express | A single JSON API with route-level validation, ownership checks, and streaming CSV export |
| MongoDB Atlas and Mongoose | Embedded variable event configuration, indexed registration records, and transactions for booking |
| Zod, bcrypt, JWT, Helmet | Request validation, password hashing, short-lived organizer sessions, and defensive HTTP headers |
| Cloudinary, Nodemailer, Mailtrap Sandbox | Managed media storage and testable confirmation delivery |

The browser calls Express through Axios. Organizer routes verify the bearer
token and scope records to the active organization. The public API returns
published page data and processes sign-up without requiring a participant
account. The booking service atomically reserves inventory and stores answers
in MongoDB. Email is attempted after the commit, and uploaded images live in
Cloudinary.

## Environment

- Node.js 22 LTS, version 22.13 or later for the frontend lint tooling
- npm and Git
- Ubuntu 24.04 LTS and Visual Studio Code for local development

With nvm installed, run these commands from the repository root:

    nvm install
    nvm use
    node --version
    npm --version

## Run locally

From the repository root, install the dependencies for both packages and create
the local environment files on first setup.

    npm ci --prefix server
    npm ci --prefix client
    cp server/.env.example server/.env
    cp client/.env.example client/.env.local

Set MONGO_URI in server/.env to your MongoDB Atlas connection string. The
default database is eventflow. Set MONGO_DB_NAME to select another database.
Add your current network IP to the Atlas project IP access list and use a
database user with read/write access to the selected database.

Set JWT_SECRET in server/.env to a separate, cryptographically random value
generated from at least 32 bytes. Keep it in the backend environment. JWT_EXPIRES_IN
defaults to 1h and also accepts durations such as 30m or a number of seconds.

Start Express and Vite in separate terminals from the repository root.

    npm run dev --prefix server
    npm run dev --prefix client

Open [EventFlow](http://localhost:5173) to create an account or sign in. The
System status page checks [Express health](http://localhost:5000/api/health).

If port 5173 is occupied, set DEV_PORT=5174 in client/.env.local and
CLIENT_URL=http://localhost:5174 in server/.env. Restart both processes and
open http://localhost:5174. If you change the API port, update PORT in
server/.env and VITE_API_URL in client/.env.local to match.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `MONGO_URI` | MongoDB Atlas or a local replica-set URI |
| `MONGO_DB_NAME` | Database name, default `eventflow` |
| `JWT_SECRET` | Private signing secret with at least 32 random bytes |
| `JWT_EXPIRES_IN` | Session lifetime, default `1h` |
| `CLIENT_URL` | Exact frontend origin for CORS and confirmation links |
| `NODE_ENV`, `PORT` | Server mode and listener port |
| `TRUST_PROXY_HOPS` | Number of trusted reverse-proxy hops, default `0` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Server-side image upload settings |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Server-side confirmation email settings |
| `VITE_API_URL` | Public API base URL including `/api` |
| `DEV_PORT` | Vite development port |

## Reviewer demo account

With the API stopped, seed a separate demo database on your configured local
replica set or Atlas cluster. The seed is repeatable and includes one published
event, one draft, and two test registrations. It is available in development
with an isolated database name ending in `_demo`.

```bash
MONGO_DB_NAME=eventflow_demo npm run seed:demo --prefix server
MONGO_DB_NAME=eventflow_demo npm run dev --prefix server
```

Use `organizer@example.test` with password `DemoFlow!2026` in this local
demo database. Start the client with the usual command, then open
**Events → Manage → Participants** to see the sample records. These are
disposable demo credentials.

## Verify

    npm test --prefix server
    npm test --prefix client
    npm run lint --prefix client
    npm run build --prefix client

The server tests cover API health, CORS, model validation, authentication,
event access, and dashboard statistics. Integration tests launch isolated MongoDB processes and run without
Atlas credentials. Registration tests launch an isolated replica set. The first
run may download a MongoDB test binary.
The server connects to MongoDB and ensures the model indexes exist before
listening. The health endpoint returns 200 while connected and 503 if the
connection drops after startup.

Keep credentials in local environment files. Commit only example files with
placeholder values. The VITE_API_URL value is public frontend configuration.


## Database design

```mermaid
erDiagram
    ORGANIZATION ||--o{ EVENT : owns
    ORGANIZATION ||--o{ REGISTRATION : manages
    EVENT ||--o{ REGISTRATION : receives
    EVENT ||--o{ TICKET_CATEGORY : embeds
    EVENT ||--o{ FORM_FIELD : embeds
    EVENT ||--|| LANDING_PAGE : embeds
    TICKET_CATEGORY ||--o{ REGISTRATION : selected_as
    REGISTRATION ||--o{ ANSWER : stores
    ORGANIZATION {
        ObjectId id PK
        string email UK
        string passwordHash
        boolean isActive
    }
    EVENT {
        ObjectId id PK
        ObjectId organizationId FK
        string slug UK
        string status
        int maxRegistrations
        int registeredCount
    }
    REGISTRATION {
        ObjectId id PK
        ObjectId eventId FK
        ObjectId organizationId FK
        string registrationId UK
        string ticketCategoryId
        string emailStatus
        object formSnapshot
    }
```


- **Organizations** use a unique, normalized email for login. Mongoose excludes
  the bcrypt password hash from normal queries and model serialization.
- **Events** reference their owning organization and use a unique public slug.
  Each event embeds its landing page, form fields, and ticket categories so the
  editor can load the configuration together. Stable IDs connect edits and
  submissions to the same item. Event timestamps are stored as UTC instants;
  the calendar date and IANA timezone record the organizer's intended date.
- **Registrations** reference their event and owning organization and have a
  unique registration ID. Each keeps the submitted answers, the ticket category
  name, and the original form configuration so later edits preserve historical
  labels. Indexes support organization and event lists, date and ticket
  filters, and lookups by attendee name, email, and phone.

MongoDB stores each event's variable configuration alongside the event while
keeping registrations in a separate collection for search and pagination.


## Organization authentication API

| Endpoint | Request | Success |
| --- | --- | --- |
| POST /api/auth/register | JSON or multipart name, email, phone, and password. Logo and description are optional | 201 with token and organization |
| POST /api/auth/login | JSON email and password | 200 with token and organization |
| GET /api/auth/me | Authorization header with the Bearer token | 200 with the current organization |

Signup requires at least 10 password characters within bcrypt's 72-byte limit.
Duplicate normalized emails return 409 and invalid fields return 400 with a
field error map. Incorrect credentials and invalid or expired tokens return
401. Signup and login share a limit of 25 requests per client IP per 15 minutes.

Tokens carry the organization ID as their subject. Protected requests verify
the signature, issuer, audience, and expiry, then load the active organization
from MongoDB. New tokens expire after one hour by default.

The browser routes are /register, /login, and /dashboard. The app keeps the
access token in session storage for the current tab. On refresh, the protected
route waits for GET /api/auth/me before showing organization data. An invalid
or expired token returns the user to sign-in. A temporary API failure lets
the user retry the session check.

Sign out clears the token for the current tab and returns to sign-in.
An issued token remains valid until it expires, provided the organization
stays active.


## Organizer event API

All routes in this table require an Authorization header with a Bearer token.
The API uses the organization in the token to scope database queries.

| Endpoint | Result |
| --- | --- |
| POST /api/events | Creates a draft and returns 201 with its event details |
| GET /api/events | Returns summaries of the current organization's events, ordered by start time |
| GET /api/events/:id | Returns one event and its configuration |
| PATCH /api/events/:id | Updates submitted event details and returns the updated event |
| DELETE /api/events/:id | Deletes an unregistered draft and returns 204 |

Creating an event requires name, description, category, date, startTime,
endTime, eventMode, organizerDetails.name, and contactInformation.email.
Provide venue for an offline event or onlineMeetingUrl for an online event.
Banner and logo URLs are optional HTTPS links. Set timeZone to an IANA timezone
such as Asia/Kolkata. It defaults to UTC. Send date as YYYY-MM-DD and both
timestamps in ISO 8601 format with an explicit offset or Z. The event date
must match the start date in the event timezone. Events can end the next day.

PATCH accepts partial details, including individual organizer and contact
fields. Slugs stay stable after a rename. Only the server assigns the event's
owner, slug, publication status, and registration counts.

Malformed IDs and invalid details return 400. Unknown events and events owned
by another organization return 404. Concurrent edits can return 409. Refresh
the event and retry the edit in that case. Deleting a published, cancelled, or
registered event returns 409 so existing registration data is preserved.


## Workspace dashboard and event editor

The dashboard at /dashboard requests GET /api/dashboard/stats with the
organization's bearer token. An active event is published and has not ended.
Upcoming events include unfinished drafts and published events. The endpoint
returns up to five upcoming events, five past events, and five recent
registrations, each scoped to the organization.

Open Events to see the full event list or select Create event to open the
three-step wizard. The wizard collects event details, scheduling information,
and organizer and media details. Date and time inputs are interpreted in the
selected timezone and saved as UTC instants. During a daylight saving
transition, choose a local time that occurs once. Only the location field for
the selected event format is saved. Banner and logo fields accept uploads
or HTTPS links.

Saving creates a draft and opens its editor. Draft and published events can
be edited. Cancelled events open in review mode.


## Image uploads

Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in
the backend environment or the ignored server/.env file. Find them in
Cloudinary Console settings under API Keys. Restart Express after changing
the local environment. The browser only receives the uploaded HTTPS URL.

Upload one JPG, PNG, or WebP file up to 5 MB. Express checks the declared MIME
type and the uploaded bytes before sending the file to Cloudinary. Other
formats, including SVG, are rejected. The server generates storage paths
from the authenticated organization and a random image ID.

- Signup accepts an optional logoImage file in a multipart form submission.
  JSON signup with an optional HTTPS logo URL also works.
- POST /api/uploads/image requires a bearer token and multipart field image.
  The optional purpose field accepts event-banner, event-logo, or landing-page.
  A successful upload returns 201 with a URL. Save that URL through the event
  editor. Existing logos and banners display when the saved record is reopened.
- Missing Cloudinary configuration returns 503 for valid file uploads. HTTPS
  image URLs can still be saved. A failed provider request returns 502.


## Landing page editor

Open an event in the dashboard and choose **Landing page**. Set the primary,
background, and text colors with the color pickers or six-digit hex values.
Choose a font and customize the page heading, description, and highlights.
Use one line per highlight. A blank page heading falls back to the hero
section heading or event name. New events start with the EventFlow dark theme.
Upload a **Landing page banner** or paste an
HTTPS image URL. Removing the banner restores the first hero section image
or the event banner.

Add, edit, remove, or reorder sections. Available sections include Hero,
About, Event Schedule, Speakers and Guests, Sponsors, Venue Details, FAQs,
and Contact Information. Each section supports an image and structured items.

**Live preview** shows unsaved changes. Its Desktop, Tablet, and Mobile
presets use layouts at 960, 720, and 390 pixels and scale to fit the editor.
Choose **Save landing page** to persist the changes. The organizer preview
and the public event page share the `LandingPageRenderer` component.

`PATCH /api/events/:id/landing-page` accepts the revision from
`GET /api/events/:id` and one or more of `heading`, `description`,
`highlights`, `banner`, `theme`, and `sections`. Theme updates can include any of
`accent`, `background`, `text`, and `font` (`sans`, `serif`, or `mono`).
The API validates and saves the changes together, preserving settings outside
the request. Reload the event if a newer revision causes a 409 response.
Section and item IDs stay stable across edits. Descriptions and highlights
are displayed as plain text.

## Registration form builder

Open an event and choose **Registration form**. Add a short text, long text,
email, phone, number, dropdown, radio, checkbox, or date field. Edit its label,
select whether it is required, and add a placeholder where the control supports
one. For dropdowns and radio groups, participants select one option. Checkbox
groups allow multiple selections, and a required group needs at least one.
Add up to 40 custom fields with up to 30 options per choice field.

Every form includes a required confirmation email for future registration
receipts. Custom email fields can collect a separate address. Use **Live
preview** and **Test answers** to try saved or unsaved settings with sample data.
Choose **Save registration form** to persist field settings. Preview tests
validate the input on the server without storing answers or reserving seats.

The owner-only `PATCH /api/events/:id/registration-form` accepts the event
`revision` and the ordered `formFields` array. Existing field IDs remain
stable when edited, and a stale revision returns 409. The owner-only
`POST /api/events/:id/registration-form/preview` accepts `participantEmail`
and an `answers` array of `{ fieldId, value }` objects. It uses the saved form
unless a validated draft `formFields` array is included. It returns 204 on
success or 400 with validation errors. Numbers use JSON numbers, checkbox
values use arrays of option strings, and dates use `YYYY-MM-DD`.

The organizer preview uses `DynamicFormRenderer`. The same renderer will
serve the attendee form once publishing is added, and the registration
endpoint will validate answers using the event's stored configuration.

## Tickets and capacity

Open an event and choose **Tickets & capacity**. Add free ticket categories,
set each quantity, and set a maximum registration count for the event.
Categories share the event limit, so their quantities can add up to more than
that limit. The saved capacity summary caps the remaining seats by both the
event limit and the tickets left across categories.

The registration window uses the event timezone. Each date is optional.
Registrations can open at the start time and close at the end time, or when
either the event limit or available ticket inventory is exhausted. The server
evaluates this availability on every event detail request. Publishing and
organizer closure still control whether the window can accept registrations.

`PATCH /api/events/:id/tickets` accepts the current `revision`,
`maxRegistrations`, `ticketCategories` with stable IDs, names and quantities,
and the two date fields as ISO timestamps or `null`. The server owns booking
counts, rejects reductions below existing registrations, and rejects removing
a category that already has registrations. A stale revision or a booking
during an edit requires reloading the latest settings.

## Publishing an event

Complete the event details and add at least one ticket category. In
**Publishing**, choose **Publish event**. **Copy public URL** copies the link
using the frontend's current origin. Open it in a private browser window to
view the saved landing page, registration form, ticket categories, and remaining
seats as an attendee. Each event keeps its original slug when it is renamed.

**Close registrations** keeps the event page public and closes its form.
**Unpublish event** returns it to draft and removes public access. The
registration schedule and seat limits also determine availability.
The public form accepts submissions while registrations are open and seats are available.

Use `GET /api/public/events/:slug` for the anonymous read API.
The owner-only endpoints `POST /api/events/:id/publish`, `/unpublish`, and
`/close-registrations` accept the current event `revision`. The public response
includes contact details when the landing page has a Contact section.
Online meeting URLs stay in the organizer workspace.

When deploying the frontend, configure the static host to serve
`index.html` for client-side routes such as `/event/:slug`.

## Participant registration

On a published event page, select a ticket, enter a confirmation email,
complete the organizer’s required fields, and choose **Register**. A successful
submission shows the registration ID and ticket category. Registration closes
at the registration deadline, when the event ends, or when seats run out.

The public `POST /api/public/events/:slug/register` endpoint accepts
`ticketCategoryId`, `participantEmail`, and `answers` as an array of
`{ fieldId, value }` objects. It validates answers against the current event
form. The optional UUID `requestId` lets clients retry the same payload without
booking a second seat. A new registration returns 201 and a successful replay
returns 200. The response contains the registration ID, event name, and ticket
category. The browser reuses the request ID when retrying the same submission
on the current page.

The server updates the event and category counts and inserts the registration
in one MongoDB transaction. Use Atlas or a local replica set for registration.
Each registration stores the form configuration and ticket label it used.
Confirmation email is searchable, along with a configured name field such as
**Full name** and the first answered phone field.
[MongoDB transaction setup and behavior](https://www.mongodb.com/docs/drivers/node/current/crud/transactions/)


## Registration confirmation and email

After registration, EventFlow opens `/event/:slug/confirmation/:registrationId`.
The page shows the registration ID, ticket category, event details, and email
status. The confirmation link can be opened again without an account and
contains no participant answers or contact details. Keep the link private.

Set `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM` in `server/.env` to enable
confirmation emails. Copy the username and password from the SMTP integration
tab in your Mailtrap Email Sandbox, and use a sender address such as
`tickets@example.test` for sandbox testing. `SMTP_HOST` defaults to
`sandbox.smtp.mailtrap.io`, and `SMTP_PORT` defaults to `2525`. Restart the API,
register for an open published event, and check the sandbox inbox.
[Mailtrap sandbox SMTP setup](https://docs.mailtrap.io/email-sandbox/setup/sandbox-smtp-integration)

EventFlow attempts delivery after the booking commits. It records `pending`,
`sent`, or `failed` in MongoDB. A failed send leaves the booking and its
confirmation link available. When SMTP is unconfigured, delivery stays pending.
A registration retry reuses the original booking and skips an email that was
already attempted.

## Event management

From **Dashboard → Events**, choose **Manage** to open an event’s overview.
The overview shows the event status, total registrations, seats left, and
registration counts per ticket category. Use the event tabs to edit its
details, landing page, registration form, and ticket configuration.

Registration totals come from saved registration records and include bookings
for any earlier ticket categories. Remaining seats respect both category
stock and the shared event limit. When an older event’s counters and saved
records differ, the larger reserved count protects seats from being offered
twice.

**Event actions** provides publishing, unpublishing, and registration closure.
**Cancel event** closes registrations and hides the public page while
retaining existing registrations and confirmation links. Only unregistered
drafts can be permanently deleted. Cancellation and deletion both ask for
confirmation.

The owner-only `GET /api/events/:id/management` returns the event summary and
statistics. `POST /api/events/:id/cancel` accepts the current `revision`.
`DELETE /api/events/:id` accepts an optional `revision` and checks both stored
counts and saved bookings before deleting the draft. The dashboard supplies
the revision for both actions.

## Participants and CSV export

Open an event and choose **Participants**. Search by participant name,
confirmation email, or phone number, and apply optional ticket and date
filters. Date filters use the event timezone and include both selected
calendar dates. Select **View** to see a participant’s registration details
and answers under the labels saved at registration time.

**Export CSV** downloads all participants that match the applied filters,
across every page. Renamed or removed fields keep their historical columns.
Checkbox answers are encoded as JSON arrays inside cells, and exported
timestamps use UTC. The export quotes CSV cells and prefixes formula-like
text with an apostrophe to protect spreadsheet openings.
[OWASP CSV injection guidance](https://community.owasp.org/attacks/CSV_Injection)

The participant list, detail page, and export are available only to the
event’s organization. The owner-only `GET /api/events/:id/participants`
endpoint supports `search`, `ticketCategoryId`, `from` and `before` as timestamp
bounds, plus `page` and `limit`. The detail endpoint appends the participant
record ID, and `/export` uses the same filters without pagination.


## Completion and assumptions

- Completed the organization account and dashboard, event wizard and media,
  landing builder, dynamic form builder, tickets and capacity, publishing,
  participant registration and confirmation, event management, participant
  search, and CSV export.
- Registrations are free. The confirmation email is required, and participants
  register without accounts. The overall cap is shared across ticket categories.
- Cancellation preserves bookings. Permanent deletion is limited to
  unregistered drafts. Dates on organizer pages use the event timezone.
- Bonus features were skipped, including the platform admin panel, QR tickets,
  drag-and-drop, extra templates, file-upload fields, and charts.

## Known limitations

- Mailtrap Sandbox captures emails for review. Without SMTP settings, email
  status remains pending and the registration receipt remains available.
- Rate limits are held in memory by each API process. A multi-instance
  deployment needs a shared rate-limit store.
- Vercel-hosted image uploads use a 4 MB limit. See the
  [deployment guide](docs/deployment.md).
