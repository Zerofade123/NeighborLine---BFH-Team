# Twilio Verify: teammate setup and test

## Current status

The backend uses environment-selected Verify services; it does not require a service named Ayllo. A built-in trial service uses the same send/check endpoints. The supplied configuration is stored as encrypted Site runtime secrets, but a read-only service lookup returned **HTTP 401 / Twilio error 20003**. Verification therefore remains disabled until a correct Account SID/Auth Token combination is supplied. This check sent no SMS and consumed no successful verification.

The Auth Token must be copied completely from the same Twilio account as the Service SID. Replace or rotate a token shared in chat using Twilio's dashboard, and update the encrypted runtime value. Do not commit it or paste it into another public channel. An ignored `.dev.vars` file in this checkout provides a private local place to enter the corrected value for deployment.

## Exact settings

| Variable | Where and purpose |
| --- | --- |
| `TWILIO_ACCOUNT_SID` | Encrypted Site runtime secret; backend Basic authentication username |
| `TWILIO_AUTH_TOKEN` | Encrypted Site runtime secret; backend Basic authentication password |
| `TWILIO_VERIFY_SERVICE_SID` | Encrypted Site runtime secret; trial service now, replacement service after upgrade |
| `PHONE_ENCRYPTION_KEY` | Stable, base64 32-byte server secret; generated for this Site; preserve it |
| `VOICE_TEST_NUMBERS` | Private comma-separated E.164 allowlist; configured for the team's two approved phones |
| `VOICE_MODE` | `test` |
| `TWILIO_TRIAL_MODE` | `true` while using the trial service |
| `VOICE_VERIFICATION_ENABLED` | `false` until valid credentials are confirmed, then `true` to allow user-triggered tests |
| `VOICE_CALLS_ENABLED` | **`false`**; SMS verification does not need or enable calls |

A local `.dev.vars` can contain the same variables. It is read only by the local Worker. Setting a value there does **not** automatically update the hosted Site. After changing hosted runtime variables, redeploy the saved version to apply them.

## Backend flow

1. The signed-in user enters a first name and E.164 phone number and explicitly agrees to one verification text. The browser posts to `/api/voice/verification`.
2. The backend checks the test allowlist before calling Twilio. It encrypts the pending number and enforces a one-minute resend cooldown and five sends per account per UTC day.
3. The backend sends URL-encoded `To` and `Channel=sms` to `/v2/Services/{SERVICE_SID}/Verifications` using Basic authentication. Only provider status `pending` confirms the send request was accepted; delivery is not guaranteed.
4. The user enters the code at `/api/voice/verification-check`. The backend sends URL-encoded `To` and `Code` to `/VerificationCheck`. **Only `status=approved` verifies the phone**. Codes expire locally after ten minutes and have at most five check attempts.
5. The saved number remains encrypted and masked in the UI. Calls remain paused and the global call switch remains off.

Provider errors are translated into safe messages: non-verified trial recipient, invalid number/code, expired verification, attempt limit, account configuration problem, or temporary delivery/check failure. Raw provider responses can contain personal details and are never sent to the browser or logged. A failed/uncertain send is not automatically retried; if a text arrives, the pending code can still be checked.

## Manual two-phone test

1. Confirm both phones are verified recipients in the Twilio account and accessible to the consenting testers. No SMS has been sent automatically by the implementation.
2. Validate the corrected credentials with a **GET service lookup**, which sends no SMS. Enable only `VOICE_VERIFICATION_ENABLED=true`, keep trial mode and calls off, and redeploy.
3. Open the public app, sign in, choose **Phone introductions** in the footer, and enter a tester's first name and approved number with `+1`.
4. Check the SMS consent box, then click **Send verification code** once. The trial text may use Twilio's test template rather than Ayllo branding.
5. Enter a wrong code once: the phone must stay unverified. Enter the received code: the app should show a masked verified number and say calls are still off.
6. Repeat with the second account/phone if needed. Each successful verification may consume one of the account's remaining trial units; check the live balance in Twilio rather than relying on a hard-coded count in the app.
7. Try a number outside the private allowlist: the app must reject it before any provider request. Never test delivery to strangers.
8. Confirm immediate resends are blocked, an expired code asks for a fresh one, and public listings contain no raw phone numbers or credentials.

The team reported 39 trial verifications remaining and a 30-day trial window at handoff; those are account-state observations, not app guarantees or a calculated expiration date.

## After upgrade

For the same two-phone test, replacing `TWILIO_VERIFY_SERVICE_SID` and redeploying changes the service without code changes. Before opening verification to everyone, also set `TWILIO_TRIAL_MODE=false`, deliberately change `VOICE_MODE` to `live`, and complete the provider account requirements. **Leave `VOICE_CALLS_ENABLED=false`** unless calls have separately passed their acceptance tests. Changing the trial service alone does not remove Ayllo's own test-number restrictions.

References: [Verify send](https://www.twilio.com/docs/verify/api/verification), [Verify check](https://www.twilio.com/docs/verify/api/verification-check), [trial recipients](https://www.twilio.com/docs/usage/trials), [authentication error 20003](https://www.twilio.com/docs/api/errors/20003), [trial recipient error 21608](https://www.twilio.com/docs/api/errors/21608).
