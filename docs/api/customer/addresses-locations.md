# Customer: addresses and locations



## 9.4 Addresses

A customer sees and changes only their own addresses; any other id returns `404 RESOURCE_NOT_FOUND`. The first address is the default automatically. Address object:

```json
{ "id": "665f...", "label": "Home", "recipientName": "Omar Haddad", "phone": "+962791234567", "countryCode": "JO",
  "cityId": "665f...", "areaId": "665f...", "street": "Wasfi Al-Tal St.", "building": "12", "apartment": "4",
  "deliveryNotes": null, "isDefault": true, "createdAt": "2026-01-01T10:00:00.000Z" }
```

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/customer/addresses` | List, default first. Not paginated (the count is capped). |
| GET | `/customer/addresses/:id` | One address. |
| POST | `/customer/addresses` | Create -> `201`. `cityId`, `areaId`, `street` required; `label`, `recipientName`, `phone`, `building`, `apartment`, `deliveryNotes`, `isDefault` optional. |
| PATCH | `/customer/addresses/:id` | Partial update, same fields. `isDefault: true` makes it the default. |
| POST | `/customer/addresses/:id/default` | Make it the default. |
| DELETE | `/customer/addresses/:id` | Delete. If it was the default, the newest remaining address becomes the default. |

Errors: `404 RESOURCE_NOT_FOUND`, `422 LOCATION_INVALID`, `422 ADDRESS_LIMIT_REACHED`, `422 VALIDATION_FAILED`. `data` is the address, the list, or `{ "deleted": true }`.

Cities and areas for the `cityId`/`areaId` pickers come from 9.5 below.

## 9.5 Locations

Public (no token). Lists are paginated; only active entries are returned.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/customer/locations/cities` | `data`: `[{ "id", "name": { "ar", "en" } }]`. |
| GET | `/customer/locations/cities/:cityId/areas` | `data`: `[{ "id", "cityId", "name": { "ar", "en" }, "deliveryFee": 2000 }]`. `deliveryFee` is in fils and is what checkout charges for that area. |

Errors: `404 RESOURCE_NOT_FOUND` (unknown or inactive city), `422 VALIDATION_FAILED`.
