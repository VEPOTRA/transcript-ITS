# Transcript ITS Student

Expo React Native app for students. The Next.js application in the repository
remains the only backend and database; this app communicates with its
`/api/mobile/*` routes using a student-specific Bearer token.
Navigation uses Expo Router routes in `src/app`, with login and account setup
separate from the protected results, support, transcript, and profile tabs.

## Run locally

1. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL`.
2. From the repository root, run `pnpm mobile:start`.
3. Use Expo Go or a simulator. For local Android emulators, the API origin is
   usually `http://10.0.2.2:3000`; iOS simulators can use
   `http://localhost:3000`.

The app stores its 8-hour session token in Expo SecureStore. Do not put backend
secrets in Expo configuration or `EXPO_PUBLIC_*` variables.

## First student account

1. A staff member with student-management access opens the student profile in
   the admin app and creates a 24-hour activation code.
2. Staff shares that code directly with the student.
3. The student enters their student number, the activation code, and their
   current phone number. An OTP is sent by SMS or WhatsApp, as selected.
4. After verifying the OTP, the student sets a password. The verified phone
   number is stored on the student record.

Students use their student number and password for sign-in. Password recovery
is available only to accounts with a verified phone. Phone-number changes are
also verified before the student record is updated.

## OTP delivery gateway

SMS and WhatsApp credentials stay on the Next.js server. Configure
`OTP_DELIVERY_URL` and `OTP_DELIVERY_TOKEN` in the server environment. The
configured HTTPS endpoint must accept a `POST` with JSON
`{ "channel": "SMS" | "WHATSAPP", "to": "+233...", "message": "..." }` and a
Bearer authorization header; return 2xx after accepting the message. There is
no vendor integration configured in this repository yet. OTP flows return a
clear unavailable response until the gateway is configured.

Also configure distinct random `STUDENT_JWT_SECRET` and `STUDENT_OTP_SECRET`
values for production. The development fallback is not appropriate for
production.

## Results and staff workflow

- Results are visible only for semesters marked **Publish** on the staff
  Semesters page. New semesters default to hidden.
- Students can create issues, reply in the thread, and see staff replies and
  resolution status in the app.
- A student with an open issue must wait for staff to resolve it before
  submitting a transcript request. Students without an open issue can request
  one directly.
- Staff with student-management access can reply/resolve issues and review
  requests in **Student support** in the admin app.
- Transcript requests are queued for staff review. Staff status changes and
  messages appear in the student's Transcript tab; this does not generate an
  official transcript automatically.

## Backend schema

Generate and review the Drizzle migration after changing the schema:

```sh
pnpm db:generate
pnpm db:migrate
```

Apply migrations only after reviewing the generated SQL and confirming the
target database. Existing semesters remain unpublished until staff explicitly
release their results.
