# Customer: authentication and profile

Auth flow with cookies, OTP endpoints, refresh and logout, profile. Headers and shapes: [../common.md](../common.md).

## 9.1 Authentication flow

Customers sign in with a phone number and a one-time code (OTP). There are no passwords.

```
POST /customer/auth/otp/request {phone}
POST /customer/auth/otp/verify  {phone, code}
   |- existing customer -> { isNewUser:false, customer, accessToken }  + refresh cookie
   '- new customer      -> { isNewUser:true, registrationToken }
        POST /customer/auth/register/complete {registrationToken, firstName, lastName, address}
                        -> { customer, accessToken } + refresh cookie
```

- Send the access token as `Authorization: Bearer <accessToken>`. It lives `expiresIn` seconds (default 15 minutes); keep it in memory, not in localStorage.
- The **refresh token is never in a response body.** It is an httpOnly cookie named `customer_rt` (Secure outside local dev, SameSite from server config, path `/api/v1/customer/auth`, lifetime 90 days). JavaScript cannot read it.
- Every request must use `credentials: 'include'` (fetch) or `withCredentials: true` (axios) so the cookie travels, and the page origin must be listed in the server's `CORS_ORIGINS`.
- **Restoring a session on page load:** call `POST /customer/auth/refresh` with no body. `200` gives a new `accessToken` and rotates the cookie; `401 INVALID_REFRESH_TOKEN` means the customer must sign in again.
- **Rotation:** each refresh token works once and the response sets a new cookie (sliding 90 days). Concurrent refreshes with the same cookie (two tabs, retries) are tolerated for a few seconds; after that, reuse of an old cookie ends the whole session as suspected theft. Serialize refresh calls in the client when possible.
- On a `401 UNAUTHENTICATED` from a normal call: refresh once, retry the original request once, otherwise show the sign-in screen.
- `403 ACCOUNT_BLOCKED` on any call means the account was blocked: sign out locally.
- OTP rules: 6 digits, valid 5 minutes, 5 wrong tries block the phone for 15 minutes, a new code can be requested after 60 seconds, and hourly caps apply per phone and per IP. In development the code is always `123456` and nothing is sent.
- Phone numbers are accepted as `0791234567`, `791234567`, `+962791234567` or `00962791234567` and always returned as E.164 (`+962791234567`).

## 9.2 Auth endpoints

| Method | Path | Auth | Rate limit |
| --- | --- | --- | --- |
| POST | `/customer/auth/otp/request` | none | OTP profile |
| POST | `/customer/auth/otp/verify` | none | AUTH profile |
| POST | `/customer/auth/register/complete` | registration token | AUTH profile |
| POST | `/customer/auth/refresh` | refresh cookie | AUTH profile |
| POST | `/customer/auth/logout` | refresh cookie | default |
| POST | `/customer/auth/logout-all` | Bearer | default |

### `POST /customer/auth/otp/request`

Request `{ "phone": "0791234567" }` -> `200`

```json
{ "success": true, "data": { "resendAfterSeconds": 60, "expiresInSeconds": 300 }, "meta": {}, "message": "" }
```

Errors: `422 VALIDATION_FAILED` (invalid phone), `429 OTP_RESEND_TOO_SOON`, `429 OTP_HOURLY_LIMIT_REACHED`, `429 OTP_BLOCKED`, `403 ACCOUNT_BLOCKED`, `503 OTP_DELIVERY_FAILED`, `429 RATE_LIMITED`.

### `POST /customer/auth/otp/verify`

Request `{ "phone": "0791234567", "code": "123456" }` -> `200`. Existing customer (sets the `customer_rt` cookie):

```json
{ "success": true, "data": {
  "isNewUser": false,
  "customer": { "id": "665f...", "phone": "+962791234567", "firstName": "Omar", "lastName": "Haddad", "createdAt": "2026-01-01T10:00:00.000Z" },
  "accessToken": "eyJ...", "tokenType": "Bearer", "expiresIn": 900
}, "meta": {}, "message": "" }
```

New customer (no cookie yet):

```json
{ "success": true, "data": { "isNewUser": true, "registrationToken": "eyJ...", "registrationExpiresIn": 900 }, "meta": {}, "message": "" }
```

Errors: `400 OTP_INVALID`, `400 OTP_EXPIRED`, `429 OTP_BLOCKED`, `403 ACCOUNT_BLOCKED`, `422 VALIDATION_FAILED`.

### `POST /customer/auth/register/complete`

Request (`recipientName` and `phone` are optional and default to the customer's):

```json
{ "registrationToken": "eyJ...", "firstName": "Omar", "lastName": "Haddad",
  "address": { "cityId": "665f...", "areaId": "665f...", "street": "Wasfi Al-Tal St.", "building": "12", "apartment": "4", "deliveryNotes": "Call on arrival" } }
```

-> `201` with the same data shape as a successful verify (`customer`, `accessToken`, `tokenType`, `expiresIn`) plus the refresh cookie. The account and its first address are created together or not at all.

Errors: `400 REGISTRATION_TOKEN_INVALID`, `409 PHONE_ALREADY_REGISTERED`, `422 LOCATION_INVALID`, `422 VALIDATION_FAILED`.

### `POST /customer/auth/refresh`

No body; needs the cookie. -> `200` `{ "data": { "accessToken": "eyJ...", "tokenType": "Bearer", "expiresIn": 900 } }` and a new cookie.
Errors: `401 INVALID_REFRESH_TOKEN` (the cookie is also cleared), `403 FORBIDDEN` (the `Origin` header is not an allowed origin).

### `POST /customer/auth/logout`

No body. Revokes this session and clears the cookie -> `200 { "data": { "loggedOut": true } }`. Always succeeds.

### `POST /customer/auth/logout-all`

Bearer required. Revokes every session on every device -> `200 { "data": { "loggedOut": true } }`. Errors: `401 UNAUTHENTICATED`.

## 9.3 Profile

Endpoints below need `Authorization: Bearer <accessToken>` and return `401 UNAUTHENTICATED` / `403 ACCOUNT_BLOCKED` otherwise.

### `GET /customer/me` -> `200`

```json
{ "success": true, "data": { "id": "665f...", "phone": "+962791234567", "firstName": "Omar", "lastName": "Haddad", "createdAt": "2026-01-01T10:00:00.000Z" }, "meta": {}, "message": "" }
```

### `PATCH /customer/me`

Request (all optional): `{ "firstName": "Omar", "lastName": "Haddad" }` -> `200`, same shape as `GET /customer/me`. The phone cannot be changed. Errors: `422 VALIDATION_FAILED`.
