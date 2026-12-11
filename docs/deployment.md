# Deploy EventFlow

Both EventFlow services are deployed to Vercel. The production services use a
dedicated database named `eventflow_vercel`.

- [Production frontend](https://eventflow-frontend-pi.vercel.app)
- [Production API health check](https://eventflow-backend-two.vercel.app/api/health)
- [Vercel workspace](https://vercel.com/himanshujangid7252-5257s-projects)

## Vercel project settings

Both Vercel projects build the `main` branch from GitHub. Set each project's
**Root Directory** to the folder that contains its `package.json` and
`vercel.json`.

| Vercel project | Root directory |
| --- | --- |
| `eventflow-frontend` | `client` |
| `eventflow-backend` | `server` |

## Deploy both services to Vercel from the terminal

1. Sign in with `npx vercel login` and confirm the account using
   `npx vercel whoami`. Run the deployment commands from the repository root.
   Each command selects its project explicitly.
2. In the backend project's production environment, set `MONGO_URI`,
   `MONGO_DB_NAME`, `JWT_SECRET`, `CLIENT_URL`, and `TRUST_PROXY_HOPS=1`.
   Use a dedicated hosted database and a fresh signing secret. Set `CLIENT_URL`
   to the frontend's full production origin. Atlas needs to accept connections
   from the Vercel function, and the database must be a replica set.
3. Add the Cloudinary and SMTP values from `server/.env.example` as backend
   environment variables. Mailtrap Sandbox captures demo confirmations.
   Configure a live SMTP provider for delivery to participant inboxes.
4. Deploy the backend with
   `npx vercel deploy --prod --project eventflow-backend --scope himanshujangid7252-5257s-projects`
   and verify that `/api/health` returns HTTP 200. The Vercel function uses `server/index.js`
   and keeps confirmation mail running after returning a registration receipt.
5. Set the frontend's production `VITE_API_URL` to the backend URL followed by
   `/api`, and `VITE_IMAGE_UPLOAD_LIMIT_MB` to `4`. Vercel limits function
   payloads to 4.5 MB, including multipart overhead. Deploy the frontend with
   `npx vercel deploy --prod --project eventflow-frontend --scope himanshujangid7252-5257s-projects`.
   Check the system status page, refresh a deep link, and run the organizer
   and public registration flow.

[Vercel CLI deployment](https://vercel.com/docs/projects/deploy-from-cli) ·
[Express on Vercel](https://vercel.com/docs/frameworks/backend/express) ·
[Vercel function limits](https://vercel.com/docs/functions/limitations)

## Express API on Render

1. Create a Blueprint from this GitHub repository. The root `render.yaml`
   builds from `server` and checks `/api/health`. Allow Render to generate
   the JWT signing secret.
2. Set `CLIENT_URL` to the full HTTPS origin of the Vercel frontend, without
   a path. The API uses this value for browser CORS and confirmation links.
   Use the one-hop proxy setting when Render is directly in front of the
   service. Check it before adding another proxy.
3. Add the Atlas connection URI and a database name for the deployment.
   Give the database user read and write access and allow Render’s outbound
   addresses in the Atlas network access list. Atlas provides the replica set
   required for atomic bookings.
4. Set the Cloudinary settings and the Mailtrap sandbox username, password,
   and sender address in Render. The blueprint uses Mailtrap on port 2525.
   Render's free services block outbound SMTP on 25, 465, and 587.
5. Open the deployed API’s `/api/health` and check for HTTP 200.

[Render Blueprint format](https://render.com/docs/blueprint-spec) · [Render outbound IPs](https://render.com/docs/outbound-ip-addresses) · [Render free service limits](https://render.com/docs/free) · [Mailtrap SMTP settings](https://docs.mailtrap.io/email-sandbox/setup)

## Vite frontend on Vercel

1. Import the repository as a Vite project with `client` as its root and Node
   22 as its runtime. The checked-in configuration builds to `dist`
   and routes browser deep links through `index.html`.
2. Set `VITE_API_URL` to the Render HTTPS API URL followed by `/api`. This
   value is public. Keep all database, SMTP, and Cloudinary secrets in the
   API service settings.
3. Deploy the frontend and verify that its exact origin matches the API’s
   `CLIENT_URL`. Rebuild Vercel after changing its API URL.
4. Check sign-up and sign-in, publish a disposable event, and register for
   it in a separate browser session. Refresh its public and confirmation
   URLs. Verify email in the sandbox and download the organizer’s CSV.

[Vercel SPA rewrites](https://vercel.com/kb/guide/why-is-my-deployed-project-giving-404)
