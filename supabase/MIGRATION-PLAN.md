# VKL Supabase migration (preparation)

This branch is a safe preparation branch. The production `main` branch and deployed site are unchanged.

## Migration strategy

1. Keep Firebase Auth temporarily so existing customer accounts and sign-in continue working.
2. Introduce Supabase PostgreSQL as the new data store behind authenticated server endpoints.
3. Verify Firebase ID tokens on the server; never trust a UID supplied by the browser.
4. Move Firestore collections in controlled batches and reconcile row counts, wallet balances, order totals, inventory counts, and event claims.
5. Migrate Cloudflare Worker and Firebase Functions logic only after the database layer is verified.
6. Move authentication only as a separate project, because password-hash compatibility and UID preservation must be verified before switching providers.
7. Keep Firebase read-only as rollback until production smoke tests pass.

## Collections identified in the current site

- wallets
- orders (including deliveredAccounts subcollections)
- orderTracking
- coinTransactions
- topupRequests
- accInventory
- deliveredAccounts / order deliveredAccounts subcollections
- reviews
- eventProgress
- referralProfiles
- referralCodes
- referralRequests
- mailboxMessages
- supportMessages
- siteSettings
- siteStats
- luckyWheelSpins

## Required Supabase project configuration

Create a Supabase project and provide only:
- Project URL
- Publishable/anon key

Do not paste the service-role/secret key into chat or commit it to GitHub. Add that secret directly to Vercel environment variables (and Cloudflare Worker secrets if/when required).

## Important

No production Firebase calls, Firebase data, authentication, or website UI are changed by this preparation commit. Do not remove Firebase until the migration and rollback checks are complete.
