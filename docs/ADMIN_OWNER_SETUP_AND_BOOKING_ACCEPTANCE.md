# FixBari — Admin, Customer and Technician authentication

## Owner Admin identity
The designated owner Admin email is `emonhossain5081@gmail.com`. Public signup cannot claim this address or grant the `ADMIN` role.

The first owner account is provisioned once through `POST /api/auth/owner/initialize` (the public `/owner-setup` page). The backend requires a private `OWNER_SETUP_SECRET` with at least 32 characters. Generate one with:

```bash
openssl rand -hex 32
```

Set that value only in the authentication service's private environment (Render), never in GitHub, Vercel client variables, browser code or a public issue. The setup form lets the owner choose their password. If the reserved owner email already exists as a Customer/Technician, the one-time bootstrap promotes that same record, revokes old sessions and sets the new Admin password. It refuses to run after an Admin already exists.

## Normal login rules
- **Admin:** owner/admin email + password only. No email OTP or authenticator code is requested. Server-side role checks still require the account to be active and have role `ADMIN`.
- **Customer:** customer email + password. Public registration creates a `CUSTOMER` account; email OTP is not part of the password signup/login flow.
- **Technician:** technicians created by Admin can sign in immediately with their email/password. Their profile starts as `PENDING` and cannot receive jobs until Admin verifies it. Public technician signup creates a Customer account plus a pending application; after Admin approval, the role becomes `TECHNICIAN` and the applicant signs in again through the Technician Portal.
- **Admin-created accounts:** the Admin Users page can create Customer or Technician accounts. It cannot create another Admin; only the one-time owner bootstrap can create the first Admin.

Login throttling remains enabled to reduce password-guessing attempts. Removing OTP does not remove password checks, HTTPS, account-active checks or server-side role authorization.

## Deployment notes
The three Vercel applications use the shared authentication backend through their server-side `AUTH_SERVICE_ORIGIN`. The backend is hosted separately on Render. A successful frontend deployment does not prove that Render or its database is healthy. Verify `GET /api/auth/health` through each Vercel application after backend deployment. A `429` indicates an upstream rate limit; a `502` indicates the upstream did not return the expected JSON API response.

## Customer-to-booking acceptance test
1. Create a Customer using the public registration form; verify a persisted account is returned.
2. Sign in with that Customer email/password, reload, refresh the session and sign out.
3. Submit a Technician application from public signup; verify it remains pending in the Customer account.
4. Approve the application in Admin. Confirm the role changes to `TECHNICIAN`, old sessions are revoked and the applicant can sign in to the Technician Portal.
5. Create a Technician from Admin Users; confirm the technician can sign in but cannot accept jobs while verification is pending.
6. Verify Admin can mark a technician `VERIFIED`; only verified and available technicians may accept new jobs.
7. Confirm Customer and Technician accounts receive 401/403 from Admin-only pages and APIs.
8. Create a booking, verify the persistent booking ID, assign only a verified technician, and test status changes, cancellation and payment reconciliation.

## Security and operational caveats
- Never commit owner passwords, password hashes, setup secrets, reset tokens or backend credentials.
- Admin, Customer and Technician role checks must be tested at the API boundary, not only by hiding navigation.
- Email delivery, password-reset delivery, OAuth and payment settlement require separate provider configuration. They are not required for normal email/password login.
- Browser-readable token storage is a known hardening item; production should move to HttpOnly/Secure/SameSite sessions with appropriate CSRF protection, expiry, rotation and revocation.
