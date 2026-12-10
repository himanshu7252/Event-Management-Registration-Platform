# Deploy EventFlow

The repository contains a Render Blueprint and a Vercel configuration.
Provider setup and browser checks on the hosted URLs are pending account
access and approval to deploy. Use the local setup in the README to run
the full application before deploying.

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
