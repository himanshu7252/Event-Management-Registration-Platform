# EventFlow API

Use the `/api` prefix. Organizer requests send `Authorization: Bearer <token>`.
Dynamic configurations use stable IDs and an event revision for safe edits.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | API and database health |
| POST | `/auth/register` | Create an organizer with JSON or multipart data |
| POST | `/auth/login` | Create an organizer session |
| GET | `/auth/me` | Read the signed-in organizer |
| GET | `/dashboard/stats` | Organization totals and recent activity |
| GET, POST | `/events` | List scoped events or create a draft |
| GET, PATCH, DELETE | `/events/:id` | Read, edit, or safely delete a draft |
| GET | `/events/:id/management` | Event overview and registration statistics |
| PATCH | `/events/:id/landing-page` | Save text, images, theme, or ordered sections |
| PATCH | `/events/:id/registration-form` | Save the dynamic form |
| POST | `/events/:id/registration-form/preview` | Validate sample answers |
| PATCH | `/events/:id/tickets` | Save categories, capacity, and registration dates |
| POST | `/events/:id/publish` | Make a ready event public |
| POST | `/events/:id/unpublish` | Return a published event to draft |
| POST | `/events/:id/close-registrations` | Close registration while retaining visibility |
| POST | `/events/:id/cancel` | Cancel an event and retain bookings |
| GET | `/events/:id/participants` | Search, filter, and paginate participant records |
| GET | `/events/:id/participants/:participantId` | Read a participant and their original answers |
| GET | `/events/:id/participants/export` | Export all matching participants as CSV |
| POST | `/uploads/image` | Upload a validated image with multipart data |
| GET | `/public/events/:slug` | Read a published event without signing in |
| POST | `/public/events/:slug/register` | Submit answers and reserve a seat |
| GET | `/public/events/:slug/confirmation/:registrationId` | Read a booking receipt through its private link |

Participant queries accept optional `search`, `ticketCategoryId`, `from` and
`before` timestamps. The listing also accepts `page` and `limit`. Registration
accepts `ticketCategoryId`, `participantEmail`, an `answers` array of
`{fieldId,value}` pairs, and an optional UUID `requestId` for retries.

Missing or foreign records return 404. Invalid inputs return 400 with field
errors when applicable. Stale edits and unavailable registration slots
return 409. Requests above the rate limit return 429.
