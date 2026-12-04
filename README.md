# Neighborline

A frontend prototype based on the supplied architecture diagram. Run `npm start`, then open http://localhost:4173. No dependency installation is needed. `npm run check` checks JavaScript syntax.

## What works

Responsive community board; category filters and text search; local need posting; item and time offers; bookmarks; funding pledges; activity history; narrated project explanation. Content labeled illustrative is sample data. Posts, offers, bookmarks and pledges are stored only in this browser. Accounts, real payments, offer acceptance and pickup coordination require the next backend phase. No card details are requested. Demo pledges do not change illustrative funding totals.

## Reading the architecture

The original diagram included a voice AI service. At the user's request, phone calling is removed from the product. The simplified flow is: post a need, offer help or pledge funds, accept an offer, arrange pickup or delivery, and mark complete. The web app handles signup, browsing, posts and status. A small backend manages requests, offers, donations and pickup updates. A database stores those records. Category and location filters are enough to start; automated matching is optional later.

Expand the product with item donations, time and skills, and money for specific needs. Add offer and donation records, payment events, donor history and fulfillment status. A payment redirect is not proof of payment: verify signed provider webhooks on the server, make fulfillment idempotent, and reconcile refunds. Keep pickup details visible only to the relevant authenticated neighbors.

## Recommended production stack

TypeScript for frontend and backend, Next.js/React for the application, Supabase PostgreSQL/Auth/Storage for data and identity, and Stripe Checkout for payment collection. No telephony integration is needed. This quick prototype uses standard HTML, CSS and JavaScript to avoid setup delays; it is not already a Next.js application.

Build the first production release in order: authenticated profiles and access rules; needs and offers; recipient acceptance; pickup or delivery coordination; hosted checkout and verified payment webhooks; fulfillment and donor status. Real payments require a configured payment account, credentials and backend implementation. A complete production system is beyond a ten minute frontend build. The audio overview is an accessibility feature, not a calling service.

References: https://nextjs.org/docs/pages/api-reference/config/typescript ; https://supabase.com/docs/guides/database/overview ; https://docs.stripe.com/checkout/fulfillment
