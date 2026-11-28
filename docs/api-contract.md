# WanderLust API Contract (v1)

> **Total Endpoints**: 22 endpoints  
> **Base URL**: `/api/v1`  
> **Format**: JSON  
> **Auth**: `httpOnly` cookies (`access_token` for 15 minutes, `refresh_token` for 7 days, `SameSite=Lax`). The frontend sends requests with credentials (`include`) and never reads the tokens directly.

---

## Conventions

- **Success Envelope**: `{ "data": <object|array>, "meta": <only on lists> }`
- **Error Envelope**: `{ "error": { "code": "STRING_CODE", "message": "Human readable message", "details": [ { "field": "email", "message": "..." } ] } }`
- **Dates**: `"YYYY-MM-DD"` strings. Ranges are **INCLUSIVE** (e.g., 10th to 12th = 3 days; calculation formula: `days = (endDate - startDate) + 1`).
- **Money**: Integers in **paise** (1 Rupee = 100 paise). Field names end with `"Paise"`.
- **Lists & Pagination**: `?page=1&pageSize=12` returns response with `meta: { page, pageSize, total, totalPages }`.
- **Authentication**: Handled via browser `httpOnly` cookies:
  - `access_token` (15 minutes expiry)
  - `refresh_token` (7 days expiry)
  - Both cookies configured with `httpOnly: true`, `SameSite: 'Lax'`, and `secure: true` in production.

---

## Enums

| Enum Type       | Allowed Values                                              |
| --------------- | ----------------------------------------------------------- |
| `role`          | `CUSTOMER`, `ADMIN`                                         |
| `category`      | `HATCHBACK`, `SEDAN`, `SUV`, `MUV`, `BIKE`, `SCOOTER`       |
| `fuel`          | `PETROL`, `DIESEL`, `CNG`, `ELECTRIC`                       |
| `transmission`  | `MANUAL`, `AUTOMATIC`                                       |
| `vehicleStatus` | `AVAILABLE`, `MAINTENANCE`                                  |
| `bookingStatus` | `PENDING`, `CONFIRMED`, `ACTIVE`, `COMPLETED`, `CANCELLED`  |
| `paymentStatus` | `UNPAID` _(additional statuses reserved for future phases)_ |

---

## Data Shapes

### User

```typescript
interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: 'CUSTOMER' | 'ADMIN';
}
```

### Image

```typescript
interface Image {
  id: string;
  url: string;
  publicId: string;
  position: number;
}
```

### Vehicle

```typescript
interface Vehicle {
  id: string;
  brand: string;
  model: string;
  category: 'HATCHBACK' | 'SEDAN' | 'SUV' | 'MUV' | 'BIKE' | 'SCOOTER';
  fuel: 'PETROL' | 'DIESEL' | 'CNG' | 'ELECTRIC';
  transmission: 'MANUAL' | 'AUTOMATIC';
  seats: number;
  modelYear: number;
  pricePerDayPaise: number;
  status: 'AVAILABLE' | 'MAINTENANCE';
  images: Image[];
  regNo?: string; // Included in ADMIN responses ONLY
}
```

### Booking

```typescript
interface Booking {
  id: string;
  vehicleId: string;
  vehicle: {
    id: string;
    brand: string;
    model: string;
    category: string;
    image: string | null;
  };
  startDate: string; // "YYYY-MM-DD"
  endDate: string; // "YYYY-MM-DD"
  days: number;
  totalAmountPaise: number;
  status: 'PENDING' | 'CONFIRMED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  paymentStatus: 'UNPAID';
  createdAt: string; // ISO 8601 timestamp
  user?: {
    // Included in ADMIN responses ONLY
    id: string;
    name: string;
    email: string;
  };
}
```

---

## Booking Status Transition Rules

State machine defining who is permitted to transition a booking:

```
[ PENDING ]   ──( admin )──────────────> [ CONFIRMED ]
     │                                         │
     └──( owner or admin )──┐                  ├──( admin )──> [ ACTIVE ]
                            │                  │                   │
                            ▼                  ▼                   └──( admin )──> [ COMPLETED ]
                    [ CANCELLED ] <────────────┘
```

- **Transitions**:
  - `PENDING` &rarr; `CONFIRMED` _(Admin)_ or `CANCELLED` _(Owner or Admin)_
  - `CONFIRMED` &rarr; `ACTIVE` _(Admin)_ or `CANCELLED` _(Owner or Admin)_
  - `ACTIVE` &rarr; `COMPLETED` _(Admin)_
- `COMPLETED` and `CANCELLED` are terminal/final states.
- Any transition not explicitly listed above must be rejected with HTTP `409 INVALID_STATUS_TRANSITION`.
- **Availability Block**: Bookings with status `PENDING`, `CONFIRMED`, and `ACTIVE` block the vehicle for their entire inclusive date range.

---

## Endpoints (22 Total)

| #   | HTTP Verb | Path (after `/api/v1`)          | Access / Who             | Request Body / Query Params                                                                                                                              | Expected Success Response                                                                                                                                     | Known Error Codes                                                                                                             |
| --- | --------- | ------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1   | `GET`     | `/health`                       | Public                   | None                                                                                                                                                     | `200` `{ status: 'ok', db: 'up' }`                                                                                                                            | `500 INTERNAL`                                                                                                                |
| 2   | `POST`    | `/auth/register`                | Public                   | Body: `{ name, email, password, phone? }`                                                                                                                | `201` `{ data: User }` + sets auth cookies                                                                                                                    | `400 VALIDATION_ERROR`<br>`409 EMAIL_TAKEN`                                                                                   |
| 3   | `POST`    | `/auth/login`                   | Public                   | Body: `{ email, password }`                                                                                                                              | `200` `{ data: User }` + sets auth cookies                                                                                                                    | `400 VALIDATION_ERROR`<br>`401 INVALID_CREDENTIALS`                                                                           |
| 4   | `POST`    | `/auth/refresh`                 | Cookie (`refresh_token`) | None                                                                                                                                                     | `200` `{ data: User }` + rotates auth cookies                                                                                                                 | `401 UNAUTHENTICATED`                                                                                                         |
| 5   | `POST`    | `/auth/logout`                  | Any                      | None                                                                                                                                                     | `204 No Content` + clears cookies                                                                                                                             | None                                                                                                                          |
| 6   | `GET`     | `/auth/me`                      | Authenticated            | None                                                                                                                                                     | `200` `{ data: User }`                                                                                                                                        | `401 UNAUTHENTICATED`                                                                                                         |
| 7   | `GET`     | `/vehicles`                     | Public                   | Query: `?startDate&endDate&category&fuel&transmission&seats&minPrice&maxPrice&q&sort&page&pageSize`<br>_(sort: `price_asc` \| `price_desc` \| `newest`)_ | `200` `{ data: Vehicle[], meta: { page, pageSize, total, totalPages } }`<br>_(When dates provided: only vehicles free for whole inclusive range)_             | `400 VALIDATION_ERROR`                                                                                                        |
| 8   | `GET`     | `/vehicles/:id`                 | Public                   | URL Param: `id`                                                                                                                                          | `200` `{ data: Vehicle }`                                                                                                                                     | `404 NOT_FOUND`                                                                                                               |
| 9   | `GET`     | `/vehicles/:id/availability`    | Public                   | URL Param: `id`<br>Query: `?startDate&endDate`                                                                                                           | `200` `{ data: { available: boolean, days: number, totalAmountPaise: number } }`                                                                              | `400 VALIDATION_ERROR`<br>`404 NOT_FOUND`                                                                                     |
| 10  | `POST`    | `/vehicles`                     | Admin                    | Body: Vehicle fields (excluding `id`, `images`)                                                                                                          | `201` `{ data: Vehicle }`                                                                                                                                     | `400 VALIDATION_ERROR`<br>`401 UNAUTHENTICATED`<br>`403 FORBIDDEN`<br>`409 REG_NO_TAKEN`                                      |
| 11  | `PATCH`   | `/vehicles/:id`                 | Admin                    | URL Param: `id`<br>Body: Any partial Vehicle fields                                                                                                      | `200` `{ data: Vehicle }`                                                                                                                                     | `400 VALIDATION_ERROR`<br>`401 UNAUTHENTICATED`<br>`403 FORBIDDEN`<br>`404 NOT_FOUND`<br>`409 REG_NO_TAKEN`                   |
| 12  | `DELETE`  | `/vehicles/:id`                 | Admin                    | URL Param: `id`                                                                                                                                          | `204 No Content`                                                                                                                                              | `401 UNAUTHENTICATED`<br>`403 FORBIDDEN`<br>`404 NOT_FOUND`<br>`409 VEHICLE_HAS_BOOKINGS` _(Must set to MAINTENANCE instead)_ |
| 13  | `POST`    | `/vehicles/:id/images`          | Admin                    | URL Param: `id`<br>Body: `{ publicId: string, url: string }`                                                                                             | `201` `{ data: Image }`                                                                                                                                       | `400 VALIDATION_ERROR`<br>`401 UNAUTHENTICATED`<br>`403 FORBIDDEN`<br>`404 NOT_FOUND`                                         |
| 14  | `DELETE`  | `/vehicles/:id/images/:imageId` | Admin                    | URL Params: `id`, `imageId`                                                                                                                              | `204 No Content`                                                                                                                                              | `401 UNAUTHENTICATED`<br>`403 FORBIDDEN`<br>`404 NOT_FOUND`                                                                   |
| 15  | `POST`    | `/uploads/sign`                 | Admin                    | None                                                                                                                                                     | `200` `{ data: { cloudName, apiKey, timestamp, signature, folder } }`                                                                                         | `401 UNAUTHENTICATED`<br>`403 FORBIDDEN`                                                                                      |
| 16  | `POST`    | `/bookings`                     | Authenticated            | Body: `{ vehicleId, startDate, endDate }`                                                                                                                | `201` `{ data: Booking }` _(status: `PENDING`)_                                                                                                               | `400 VALIDATION_ERROR`<br>`401 UNAUTHENTICATED`<br>`404 NOT_FOUND`<br>`409 VEHICLE_UNAVAILABLE`                               |
| 17  | `GET`     | `/bookings/me`                  | Authenticated            | Query: `?status&page&pageSize`                                                                                                                           | `200` `{ data: Booking[], meta: { page, pageSize, total, totalPages } }`                                                                                      | `401 UNAUTHENTICATED`                                                                                                         |
| 18  | `GET`     | `/bookings/:id`                 | Owner or Admin           | URL Param: `id`                                                                                                                                          | `200` `{ data: Booking }`                                                                                                                                     | `401 UNAUTHENTICATED`<br>`404 NOT_FOUND` _(Returns 404 if booking belongs to another user)_                                   |
| 19  | `PATCH`   | `/bookings/:id/cancel`          | Owner or Admin           | URL Param: `id`                                                                                                                                          | `200` `{ data: Booking }` _(status: `CANCELLED`)_                                                                                                             | `401 UNAUTHENTICATED`<br>`404 NOT_FOUND`<br>`409 INVALID_STATUS_TRANSITION`                                                   |
| 20  | `GET`     | `/admin/bookings`               | Admin                    | Query: `?status&vehicleId&from&to&page&pageSize`                                                                                                         | `200` `{ data: Booking[], meta: { page, pageSize, total, totalPages } }`                                                                                      | `401 UNAUTHENTICATED`<br>`403 FORBIDDEN`                                                                                      |
| 21  | `PATCH`   | `/admin/bookings/:id/status`    | Admin                    | URL Param: `id`<br>Body: `{ status: 'CONFIRMED' \| 'ACTIVE' \| 'COMPLETED' \| 'CANCELLED' }`                                                             | `200` `{ data: Booking }`                                                                                                                                     | `400 VALIDATION_ERROR`<br>`401 UNAUTHENTICATED`<br>`403 FORBIDDEN`<br>`404 NOT_FOUND`<br>`409 INVALID_STATUS_TRANSITION`      |
| 22  | `GET`     | `/admin/stats`                  | Admin                    | None                                                                                                                                                     | `200` `{ data: { vehicles: { total, available, maintenance }, bookings: { pending, confirmed, active, completed, cancelled }, upcomingPickups: Booking[] } }` | `401 UNAUTHENTICATED`<br>`403 FORBIDDEN`                                                                                      |

---

## Error Codes

| Error Code                  | HTTP Status                 | Meaning / Trigger Condition                                                                                                    |
| --------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `VALIDATION_ERROR`          | `400 Bad Request`           | Request payload, query parameter, or route parameter failed schema validation (Zod). Includes field-level errors in `details`. |
| `UNAUTHENTICATED`           | `401 Unauthorized`          | Auth cookie missing, invalid, or expired.                                                                                      |
| `INVALID_CREDENTIALS`       | `401 Unauthorized`          | Email or password incorrect during login.                                                                                      |
| `FORBIDDEN`                 | `403 Forbidden`             | Authenticated user lacks sufficient permissions (e.g., customer attempting admin route).                                       |
| `NOT_FOUND`                 | `404 Not Found`             | The requested entity does not exist, or a customer attempted to access a booking belonging to someone else.                    |
| `EMAIL_TAKEN`               | `409 Conflict`              | Attempted registration with an email that is already in use.                                                                   |
| `REG_NO_TAKEN`              | `409 Conflict`              | Attempted vehicle creation or update with a license plate registration number that already exists.                             |
| `VEHICLE_UNAVAILABLE`       | `409 Conflict`              | Vehicle is marked `MAINTENANCE` or already booked with overlapping dates (`PENDING`, `CONFIRMED`, or `ACTIVE`).                |
| `VEHICLE_HAS_BOOKINGS`      | `409 Conflict`              | Attempting to delete a vehicle that has existing bookings. Admin must set status to `MAINTENANCE` instead.                     |
| `INVALID_STATUS_TRANSITION` | `409 Conflict`              | The requested booking status change is disallowed by the booking state machine.                                                |
| `RATE_LIMITED`              | `429 Too Many Requests`     | Too many requests submitted in a given time window.                                                                            |
| `INTERNAL`                  | `500 Internal Server Error` | Unexpected server failure.                                                                                                     |

---

## Change Process

Any modification to this API contract represents a binding architectural change for both the frontend and backend teams. Therefore, every change must strictly follow this protocol:

1. **Pull Request Requirement**: Any proposed change to paths, request payloads, response envelopes, enums, status transitions, or error codes must be submitted via a GitHub Pull Request modifying this file (`docs/api-contract.md`).
2. **Dual-Signoff Approval**: The PR must be reviewed and approved by:
   - The **Backend Owner**, and
   - At least **one Frontend Team Member**.
3. **Changelog Requirement**: Every PR that touches this file must append a concise entry to the [Changelog](#changelog) section below detailing the date, author, and specific changes made.

---

## Changelog

- **2026-11-09**: Initial baseline v1 contract documenting all 22 REST endpoints, enums, data shapes, cookie authentication, state transitions, and standardized error codes.
