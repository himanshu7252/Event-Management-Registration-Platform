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

Start Express and Vite in separate terminals from the repository root.

    npm run dev --prefix server
    npm run dev --prefix client

Open [EventFlow](http://localhost:5173). The starter page checks the [Express
health endpoint](http://localhost:5000/api/health) through Axios.

If port 5173 is occupied, set DEV_PORT=5174 in client/.env.local and
CLIENT_URL=http://localhost:5174 in server/.env. Restart both processes and
open http://localhost:5174. If you change the API port, update PORT in
server/.env and VITE_API_URL in client/.env.local to match.

## Verify

    npm test --prefix server
    npm run lint --prefix client
    npm run build --prefix client

The server tests cover the health response, the allowed browser origin,
malformed JSON, and unknown routes. The health endpoint checks that Express
is responding. MongoDB and authentication are scheduled for later steps.

Keep credentials in local environment files. Commit only example files with
placeholder values. The VITE_API_URL value is public frontend configuration.
