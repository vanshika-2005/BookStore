# Admin inventory dashboard

## Inventory features

- The `/admin` route calls the backend-only `/api/admin/session` check and requires the current database role to be `admin`. The middleware role cookie is not used as authorization.
- Admin book operations use `GET/POST /api/admin/books`, `PATCH/DELETE /api/admin/books/:id`, and `POST /api/admin/books/upload`.
- The existing public `GET /api/books` route remains public for storefront browsing. Its create/update/delete operations also use the strict admin authorization check.
- Inventory listing uses server-side search, stock filtering, sorting, and pagination. Page size is capped at 100; the dashboard defaults to 25 rows.
- Stock is shown as out of stock at 0, low stock from 1 through 5, and in stock above 5.
- Cover images can be uploaded as JPEG, PNG, or WebP up to 5 MB. The backend checks the image signature and stores the bytes in the MongoDB `coverassets` collection. Book records contain a `/api/covers/:id` URL; that endpoint serves only bytes read from MongoDB. The catalog and cover display do not make runtime requests to Gutendex or other cover APIs.

### Move existing covers into MongoDB

After deploying the MongoDB-backed cover changes, migrate existing external and local cover URLs once:

```powershell
cd D:\BookStore\BookStore\backend
npm run books:migrate-covers
```

The migration reads existing Gutenberg/Open Library cover links and local uploads, stores valid image bytes in MongoDB, and updates each book with its MongoDB cover URL. It reports covers that could not be fetched; those books show a generated placeholder rather than retrying an external image URL. If legacy covers were stored behind an S3/CDN URL, set `COVER_S3_PUBLIC_BASE_URL` to that old public base before running the migration. New cover uploads do not need S3 settings.

## Access the dashboard locally

1. Register a normal account in the bookstore and verify its email.
2. From PowerShell, promote that registered account using the backend CLI:

   ```powershell
   cd D:\BookStore\BookStore\backend
   npm run admin:promote -- your-email@example.com
   ```

3. Sign out and sign back in so the session reflects the new database role.
4. Open `http://localhost:3000/admin`.

The CLI updates an existing MongoDB account; it does not create an account or expose an admin-promotion API. The demo fallback account has no database identity and is intentionally not accepted for admin access.

## RBAC attack scenario and defense

Try direct API requests rather than relying on whether a button is hidden:

```text
GET http://localhost:3001/api/admin/books
Cookie: bookstore_session=some-user; bookstore_role=admin
```

Expected result without a valid backend JWT: `401 Authentication required.` A role-hint cookie by itself does not authenticate a request. A valid customer JWT receives `403 Admin privileges required.` The request handler looks up the user’s current role in MongoDB for every admin operation; a missing user returns `401`, and a database failure returns `503` (fail closed). Cookie-authenticated writes also require an allowed request origin. The frontend middleware uses the same server-side check for `/admin`; if the backend cannot verify the role, the route is denied rather than trusting a browser cookie.

JWT tampering scenario: decode a customer token, change its `role` claim to `admin`, and send it unchanged. The payload no longer matches the JWT signature, so verification fails and the API returns `401`. A valid token with a customer role is still checked against the database and returns `403`. Do not authorize from Redux state, `bookstore_role`, or a client-supplied role field.

These scenarios are covered by `backend/src/__tests__/adminAuthorization.test.ts`. Route-level tests also cover inventory CRUD authorization, book validation, and image upload validation/storage errors. Requests to the public catalog GET endpoint are intentionally not admin-only; it does not expose admin operations.

For deployments with frontend and backend on different subdomains, set backend `AUTH_COOKIE_DOMAIN` to their shared parent domain (for example, `.example.com`) so the HTTP-only session cookie is available to the route middleware. Localhost development does not need this setting.

## Pagination and profiler evidence

The local catalog had 1,278 records during validation. With a 25-row page, the inventory table displayed `1-25 of 1278 books`; the backend returned only the requested page, not all 1,278 rows.

`AdminInventoryTable` and its repeated book identity, stock indicator, and action cells use `React.memo`. A React `Profiler` wraps the table and writes `[admin-profiler]` measurements to the browser console in development. For the local browser profile, the admin session/list response was intercepted for a test-only UI session, and the 25 displayed book rows came from the local catalog API. The catalog reported 1,278 total records. On a repeated update with the same 25-row page, a captured commit reported `actual=0.10ms` and `base=88.10ms` (other repeated commits were 0.10-0.30ms actual, approximately 88ms base). `actualDuration` is the work actually performed for that commit; `baseDuration` estimates the full subtree render without memoization. These are local development measurements, not a production latency guarantee.

To reproduce:

1. Sign in as a database-backed admin and open `/admin`.
2. Open browser DevTools Console and filter for `[admin-profiler]`.
3. Use a page with 25 rows and make an unrelated dashboard update; compare the table’s `actual` and `base` durations.
4. Change the page, sort, search, or stock filter and verify the resulting network request includes the corresponding query parameters and returns no more than 100 rows.
