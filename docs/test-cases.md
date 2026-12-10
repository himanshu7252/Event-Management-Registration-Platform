# EventFlow acceptance tests

Run the server and client suites, client lint, and the production build from
the repository root. The server suite uses an isolated MongoDB replica set
where transactions are required and a local SMTP inbox for email delivery.

```bash
npm test --prefix server
npm test --prefix client
npm run lint --prefix client
npm run build --prefix client
```

| Area | Check | Expected result |
| --- | --- | --- |
| Authentication | Sign up, sign in, sign out, and try a wrong password | Valid credentials open the dashboard. Invalid credentials are rejected. Protected pages require a session. |
| Organization ownership | Open a second account and try the first account’s event and participant URLs | Event details, edits, statistics, participants, and export are unavailable to the second account. |
| Event wizard | Create an online and an in-person event. Reverse the event times | Valid drafts save. Reversed times and missing location details show errors. |
| Images | Upload a JPEG, PNG, or WebP and try an oversized file or renamed SVG | Valid media previews and saves. Invalid files are blocked. |
| Landing page | Edit the theme, add and reorder sections, and switch the preview width | Preview updates as edits are made. The published page renders the saved configuration. |
| Registration form | Use each of the nine field types. Submit a blank required field, invalid email, and unexpected option | The configured form renders, and validation rejects invalid submissions. |
| Tickets and windows | Add categories, fill the shared limit, reach the deadline, and attempt to reduce capacity below bookings | The event cannot overbook. Closed events and unsafe capacity edits are blocked. |
| Publishing | Publish, open the copied public link in an isolated browser, close registration, and unpublish | Public content opens without sign-in. Closure blocks new registrations. Unpublishing removes public access. |
| Participant registration | Submit valid answers, replay a request, and test competing requests for the last seats | A unique receipt is issued. Replays use the original booking. Concurrent attempts cannot exceed capacity. |
| Transaction rollback | Inject a failure after the registration insert inside the transaction | The registration and both seat counters roll back. |
| Confirmation email | Reload a receipt and simulate both SMTP acceptance and SMTP rejection | Receipt details remain accessible. Email delivery is tracked separately from booking success. |
| Event management | Compare overview totals with registrations, cancel a booked event, and delete an unregistered draft | Counts match records. Cancellation preserves bookings. Deletion is limited to eligible drafts. |
| Participant and CSV | Search by name, email, and phone. Combine date and ticket filters. Open the exported file | Results match the filters. Historical answers remain visible. Formula-like CSV text is escaped. |
| HTTP protections | Test wrong-origin preflight, malformed payloads, and repeated registration attempts | CORS is limited to the frontend origin. Invalid data returns a clear error. Excess attempts receive 429. |
| Accessibility and layout | Tab to the workspace skip link. Check widths around 375, 768, 1024, and 1440 pixels | Keyboard focus remains visible and key workflows fit without horizontal page overflow. |
