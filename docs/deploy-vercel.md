# Deploy Ayllo on Vercel with Supabase

This guide takes you from the repository to a working public address. You need a Supabase project and a Vercel account. Count about 30 minutes. Nothing here requires the command line.

The order matters: database first, then Vercel, then the sign-in settings (they need the public address Vercel gives you).

## 1. Create the tables in Supabase

1. Open the Supabase dashboard and your project.
2. Go to **SQL Editor**, choose **New query**.
3. Open `supabase/migrations/20261205000000_init.sql` from this repository, copy all of it, paste it in the editor and press **Run**.
4. Go to **Table Editor**: you should see twelve tables (`listings`, `needs`, `requests`, `profiles`, `photo_blobs` and others).

Run this file once. For a later schema change, a new file is added to `supabase/migrations/` and you run only that new file.

Every table has Row Level Security turned on with no policy, and the public roles have no rights on them. That is on purpose: only the Ayllo server reads and writes the data, through the connection string of step 2. If the dashboard shows "RLS enabled, no policies", that is the expected state.

## 2. Collect four values from Supabase

| Variable | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | **Project Settings > Data API** (or the **Connect** button): the Project URL, `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **Project Settings > API Keys**: the publishable key, it starts with `sb_publishable_` |
| `DATABASE_URL` | **Connect** button at the top of the dashboard, **Connection string**, **Transaction pooler**. The address ends with port **6543**. Replace `[YOUR-PASSWORD]` with the database password (**Project Settings > Database > Reset database password** if you no longer have it) |
| `SUPABASE_SECRET_KEY` (optional) | **Project Settings > API Keys**: a secret key, it starts with `sb_secret_`. Only if you want photos in Supabase Storage, see step 7 |

Use the **Transaction pooler** (port 6543), not the direct connection and not the session pooler (port 5432). Vercel runs many short-lived server instances, and the transaction pooler is the one made for that.

If the database password contains characters such as `@`, `#`, `/` or `:`, the connection string breaks. The simplest fix is to reset the password to one made of letters and digits only.

`DATABASE_URL` and `SUPABASE_SECRET_KEY` give full access to the data. Never put them in a file that is committed, in a chat or in a screenshot.

## 3. Create the Vercel project

1. On vercel.com choose **Add New > Project** and import the GitHub repository.
2. Vercel detects Next.js. Keep the default build settings (`npm run build`). Node.js 22 is required: check **Settings > Build and Deployment > Node.js Version**.
3. Before the first deployment, open **Environment Variables** and add:

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | from step 2 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | from step 2 |
| `DATABASE_URL` | from step 2, mark it **Sensitive** |
| `APP_URL` | the public address of the app, without a slash at the end, for example `https://ayllo.vercel.app`. If you do not know it yet, deploy once, copy the address Vercel gives you, set `APP_URL`, then redeploy |

Optional, add them only when you need them:

| Variable | Purpose |
| --- | --- |
| `SUPABASE_SECRET_KEY` | photos in Supabase Storage (step 7), mark it **Sensitive** |
| `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`, `AI_PROVIDER`, `AI_MODEL`, `AI_ENABLED` | the AI features, see [AI providers](ai-providers.md) |
| `VOICE_*`, `VAPI_*`, `TWILIO_*`, `PHONE_ENCRYPTION_KEY` | phone introductions, see [Voice setup](voice-setup.md). Leave them out to keep calls and texts off |

Do **not** set `AYLLO_DEV_AUTH` on Vercel. It is for local tests, and the app ignores it on Vercel anyway.

4. Press **Deploy**. A variable changed later only takes effect after a new deployment (**Deployments > ... > Redeploy**).

`APP_URL` must be the address people really use. Use the production address, not the address of one particular deployment. If you add a custom domain later, change `APP_URL` and the Supabase settings of step 4 together.

## 4. Tell Supabase where the app lives

In the Supabase dashboard, **Authentication > URL Configuration**:

- **Site URL**: your `APP_URL`, for example `https://ayllo.vercel.app`.
- **Redirect URLs**: add `https://ayllo.vercel.app/auth/confirm` (your `APP_URL` followed by `/auth/confirm`). For local work with real sign-in, also add `http://localhost:3000/auth/confirm`.

Without the redirect URL, the links in sign-in emails send people to the wrong place.

## 5. Choose how accounts are confirmed

In **Authentication > Sign In / Providers > Email**:

- **Email** provider: enabled.
- **Confirm email**: **turn it off** for the hackathon and the demo. With it off, a person who creates an account with a password is signed in at once, and no email is needed. With it on, every new account must click a link in an email first, which runs into the limit below.

"Email me a link" always sends an email, whatever this setting is.

### The built-in email limit

Supabase sends sign-in emails itself until you connect your own email service, with two strong limits:

- about **2 emails per hour** for the whole project;
- emails are only delivered to the **members of your Supabase organization**. Other addresses are refused.

So with the built-in service, "Email me a link" works for the team only, and only a couple of times per hour. Password sign-in does not use email and is not affected, which is why turning **Confirm email** off matters. When that limit is reached, Ayllo tells the person to try again later or to use a password.

To open email links to everyone, connect an email service in **Authentication > Emails > SMTP Settings** (Resend, Postmark, SendGrid and others have a free tier), then raise the limit in **Authentication > Rate Limits**.

## 6. Email templates

Ayllo's `/auth/confirm` page accepts the two kinds of links Supabase can send, so **the default templates work and this step can be skipped**.

The recommended setup, when your project allows editing templates (**Authentication > Emails > Templates**), is to make the links carry a `token_hash`. Such a link works even when it is opened in another browser or on another device than the one that asked for it, which the default links do not. Change the link in these two templates:

**Confirm signup**

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next={{ .RedirectTo }}">Confirm my email</a>
```

**Magic Link**

```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next={{ .RedirectTo }}">Sign in to Ayllo</a>
```

Recent free projects that use the built-in email service cannot edit templates. In that case keep the defaults: the link then comes back to `/auth/confirm?code=...`, which Ayllo also handles, as long as the person opens it in the same browser where they asked for it.

## 7. Photos (optional)

By default photos are stored in the database (table `photo_blobs`). That is fine for a demo.

To use Supabase Storage instead, set `SUPABASE_SECRET_KEY` on Vercel and redeploy. Ayllo creates a **private** bucket named `photos` on the first upload; you can also create it yourself in **Storage > New bucket** (name `photos`, public **off**). Photos are still served by Ayllo at `/api/photos/...`, so nothing changes for visitors. Photos uploaded before the switch stay in the database and are no longer found, so choose before real use.

## 8. Phone calls (optional)

Calls and verification texts stay off unless you configure them. If you do, follow [Voice setup](voice-setup.md). The address to give Vapi as the server (webhook) URL is your `APP_URL` followed by `/api/voice/webhook`, for example `https://ayllo.vercel.app/api/voice/webhook`. `scripts/configure-voice.mjs` sets it for you from `APP_URL`.

## 9. Check that it works

1. Open your `APP_URL`: the board appears, without signing in.
2. Open `/login`, choose **Create account**, enter a first name, an email and a password of at least 8 characters. You should land back on the board, signed in.
3. Set your neighborhood in **My corner > Settings**, then post an ask or give an item with a photo.
4. In Supabase, **Table Editor > listings**: your post is there. **Authentication > Users**: your account is there.
5. Sign out in **My corner > Settings**, then sign in again with the password.

## If something goes wrong

| What you see | Likely cause |
| --- | --- |
| "Shared storage is being prepared" | `DATABASE_URL` is missing on Vercel, or you did not redeploy after adding it |
| "We could not save that change" on every action | wrong database password in `DATABASE_URL`, the direct connection was used instead of the transaction pooler, or step 1 was not run. **Vercel > Logs** shows the error code |
| "Sign-in is not connected yet" on `/login` | `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is missing, or no redeploy after adding them |
| The email link opens the wrong site or an error page | **Site URL** or **Redirect URLs** (step 4) do not match `APP_URL` |
| "That sign-in link has expired or was already used" | the link was already used, is older than an hour, or (default templates) was opened in another browser. Ask for a new one |
| No email arrives, or "Email delivery is not set up for this address yet" | the built-in email limit of step 5: the address is not a member of the Supabase organization, or two emails were already sent this hour |
| "Too many attempts" | Supabase limits sign-in attempts. All visitors count together because requests come from the Ayllo server. Wait a few minutes; the limits are in **Authentication > Rate Limits** |
