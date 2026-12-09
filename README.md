# EventFlow

EventFlow is a MERN platform for organizations to publish events, accept free
registrations, and manage their participant lists. The project is being built
in small, tested commits for the hiring assignment.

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

## Verify

    npm test --prefix server
    npm run lint --prefix client
    npm run build --prefix client

The server tests cover API health, CORS, model validation, and authentication.
Authentication tests launch an isolated MongoDB process and can run without
Atlas credentials. Their first run may download a MongoDB test binary.
The server connects to MongoDB and ensures the model indexes exist before
listening. The health endpoint returns 200 while connected and 503 if the
connection drops after startup.

Keep credentials in local environment files. Commit only example files with
placeholder values. The VITE_API_URL value is public frontend configuration.


## Database design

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
| POST /api/auth/register | JSON name, email, phone, and password. Logo URL and description are optional | 201 with token and organization |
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
