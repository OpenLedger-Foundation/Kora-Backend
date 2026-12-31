# API Reference — Kora Backend

> **Live docs:** Run the server and visit `http://localhost:3001/api/docs` for interactive Swagger UI.
> This file is a static reference for offline use and code review.

Base URL: `https://your-api.com/api/v1` (production) or `http://localhost:3001/api/v1` (local)

All responses follow the envelope format:
```json
{
  "success": true,
  "data": { ... },
  "timestamp": "2025-01-01T00:00:00.000Z"
}
```

Error responses:
```json
{
  "success": false,
  "statusCode": 400,
  "message": "Validation failed",
  "timestamp": "2025-01-01T00:00:00.000Z"
}
```

---

## Authentication

Kora uses wallet-based auth. All protected endpoints require:
```
Authorization: Bearer <jwt>
```

### POST /auth/challenge

Request a sign challenge for a Stellar wallet.

**Request body:**
```json
{ "walletAddress": "GXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX" }
```

**Response:**
```json
{
  "nonce": "a3f2...hex",
  "message": "Sign this nonce to authenticate with Kora Protocol: a3f2..."
}
```

---

### POST /auth/verify

Verify a wallet signature and receive a JWT.

**Request body:**
```json
{
  "walletAddress": "GXXXXXXX...",
  "nonce": "a3f2...hex",
  "signature": "signed-hex-string"
}
```

**Response:**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
  "walletAddress": "GXXXXXXX..."
}
```

---

### GET /auth/me

Returns the authenticated wallet profile.

**Auth:** Required

**Response:**
```json
{ "walletAddress": "GXXXXXXX..." }
```

---

## Invoices

### GET /invoices

List all invoices (paginated).

**Query params:**
- `page` (default: 1)
- `limit` (default: 20)

**Response:**
```json
{
  "data": [ ...Invoice[] ],
  "total": 42,
  "page": 1,
  "limit": 20
}
```

---

### GET /invoices/my

**Auth:** Required. Returns invoices created by the authenticated wallet.

---

### GET /invoices/:id

**Response:** Single Invoice object.

---

### POST /invoices

**Auth:** Required. Create an invoice (off-chain record).

**Request body:**
```json
{
  "invoiceNumber": "INV-001",
  "issuerName": "Acme Ltd",
  "debtorName": "BigCorp Inc",
  "debtorAddress": "123 Main St, Lagos",
  "amount": 50000,
  "currency": "USD",
  "issueDate": "2025-01-01",
  "dueDate": "2025-04-01",
  "description": "Software development services",
  "category": "technology",
  "jurisdiction": "NG",
  "discountRate": 8,
  "minimumInvestment": 500
}
```

---

### PATCH /invoices/:id

**Auth:** Required. Owner only. Partial update.

---

### POST /invoices/mint

**Auth:** Required. Records a successful Soroban mint and transitions invoice to `listed`.

**Request body:**
```json
{
  "invoiceId": "uuid",
  "pdfCid": "QmXxx...",
  "metadataCid": "QmYyy..."
}
```

---

## Marketplace

### GET /marketplace

Browse listed invoices with filters.

**Query params:**
- `riskTier`: `low | medium | high`
- `category`: `goods | services | construction | technology | agriculture | other`
- `jurisdiction`: country code (e.g. `NG`, `KE`, `IN`)
- `minApr`: minimum discount rate
- `maxApr`: maximum discount rate
- `page`, `limit`

---

### POST /marketplace/fund

**Auth:** Required. Fund an invoice.

**Request body:**
```json
{
  "invoiceId": "uuid",
  "amount": 5000
}
```

**Response:** Updated Invoice object.

---

### GET /marketplace/positions

**Auth:** Required. Get all investor positions for the authenticated wallet.

**Response:**
```json
[
  {
    "invoiceId": "uuid",
    "invested": 5000,
    "expectedYield": 400,
    "invoice": { ...Invoice }
  }
]
```

---

## IPFS

### POST /ipfs/upload

**Auth:** Required. Upload invoice PDF (multipart/form-data).

**Form field:** `file` — PDF, max 10MB

**Response:**
```json
{
  "cid": "QmXxx...",
  "url": "https://gateway.pinata.cloud/ipfs/QmXxx..."
}
```

---

### POST /ipfs/metadata

**Auth:** Required. Upload JSON metadata to IPFS.

**Request body:** Any JSON object (invoice metadata)

**Response:**
```json
{
  "cid": "QmYyy...",
  "url": "https://gateway.pinata.cloud/ipfs/QmYyy..."
}
```

---

## Stellar

### POST /stellar/build/mint

**Auth:** Required. Builds an unsigned `mint_invoice` Soroban transaction.

**Request body:**
```json
{
  "walletAddress": "GXXXXXXX...",
  "ipfsCid": "QmXxx...",
  "amount": "50000",
  "financingAmount": "46000",
  "discountRate": "8",
  "dueDate": "2025-04-01"
}
```

**Response:** `{ "xdr": "AAAAAgAAAA..." }` — unsigned transaction XDR.

---

### POST /stellar/build/fund

**Auth:** Required. Builds an unsigned `fund_invoice` transaction.

**Request body:**
```json
{
  "walletAddress": "GXXXXXXX...",
  "tokenId": "42",
  "amount": "5000"
}
```

---

### GET /stellar/invoice/:tokenId

**Auth:** Required. Read invoice state directly from Soroban.

---

## Analytics

### GET /analytics/protocol

Protocol-wide statistics. No auth required.

**Response:**
```json
{
  "totalInvoices": 150,
  "totalVolume": 7500000,
  "totalFunded": 4200000,
  "activeInvoices": 42,
  "repaidInvoices": 98,
  "defaultedInvoices": 2
}
```

---

### GET /analytics/risk

Risk tier distribution of invoices.

**Response:**
```json
[
  { "tier": "low", "count": 80 },
  { "tier": "medium", "count": 55 },
  { "tier": "high", "count": 15 }
]
```

---

## KYC / KYB

Identity documents stay with the provider. Kora stores only the outcome.
When `KYC_REQUIRED=true`, creating or funding an invoice, or trading a position, returns `403` until the wallet is approved.

### POST /kyc/start

**Auth:** Required. Starts verification. Repeating the call while one is pending returns the same record.

**Request body:** `{ "subjectType": "individual" }` — or `business` for KYB.

**Response:** the record, including the `referenceId` to pass to the provider. Returns `409` if the wallet is already approved.

---

### GET /kyc/status

**Auth:** Required. `status` is `unverified | pending | approved | rejected | expired`.

```json
{ "walletAddress": "GXXXXXXX...", "status": "approved", "record": { ...KycRecord } }
```

---

### POST /kyc/webhook

Called by the provider, not by clients. Requires `KYC_WEBHOOK_SECRET` to be set.

**Headers:**
- `x-kyc-timestamp`: Unix time in seconds, at most 5 minutes from server time
- `x-kyc-signature`: hex HMAC-SHA256 of `<timestamp>.<raw body>`

**Request body:**
```json
{
  "eventId": "evt_123",
  "referenceId": "uuid",
  "status": "approved",
  "occurredAt": "2026-01-01T00:00:00Z",
  "expiresAt": "2027-01-01T00:00:00Z"
}
```

`status` is `pending | approved | rejected`. `reason` and `expiresAt` are optional.

**Response:** `{ "applied": true, "status": "approved" }`. Repeated or out-of-order events return `applied: false`.

---

## Secondary Market

Investors can sell part or all of a funded position before the invoice is repaid.

```
open ── buy ──► pending_settlement ── confirm ──► sold
 │ ▲                    │
 │ └────── reject ──────┘
 └── cancel ──► cancelled
```

The payment is **not verified on-chain**. The buyer pays the seller, reports the transaction hash, and the position moves only once the seller confirms. Only invoices that are `partially_funded` or `fully_funded` can be traded. With `KYC_REQUIRED=true`, listing and buying need a verified wallet.

### GET /secondary-market/listings

Browse open listings. No auth required.

**Query params:**
- `invoiceId`, `riskTier`
- `maxPrice`: highest ask price in USDC
- `minYield`: lowest buyer yield in %
- `sortBy`: `askPrice | principal | yieldPercent | createdAt` (default `createdAt`)
- `sortOrder`: `asc | desc` (default `desc`)
- `page`, `limit` (max 100)

Each listing includes `expectedPayout` (principal plus yield), `yieldPercent` (buyer return on the ask price) and the `invoice`.

---

### GET /secondary-market/listings/:id

A single listing in any status.

---

### GET /secondary-market/listings/my

**Auth:** Required. Returns `{ "selling": [...], "buying": [...] }`.

---

### POST /secondary-market/listings

**Auth:** Required. `principal` cannot exceed the position minus what is already on offer.

```json
{ "invoiceId": "uuid", "principal": 1000, "askPrice": 950 }
```

---

### POST /secondary-market/listings/:id/buy

**Auth:** Required. Reserves the listing. A transaction hash can settle only one listing.

```json
{ "settlementTxHash": "64 hex characters" }
```

---

### POST /secondary-market/listings/:id/confirm

**Auth:** Required, seller only. Transfers the position to the buyer.

---

### POST /secondary-market/listings/:id/reject

**Auth:** Required, seller only. Reopens the listing when the payment did not arrive.

---

### DELETE /secondary-market/listings/:id

**Auth:** Required, seller only. Cancels an open listing.

---

## Watchlist

**Auth:** Required for every endpoint. Each wallet has its own list of up to 200 invoices.

### GET /watchlist

**Query params:**
- `status`, `riskTier`
- `sortBy`: `addedAt | daysUntilDue | discountRate | percentFunded` (default `addedAt`)
- `sortOrder`: `asc | desc` (default `desc`)
- `page`, `limit` (max 100)

Each item contains the `invoice` plus live values:
```json
{
  "invoiceId": "uuid",
  "note": "Check debtor history",
  "statusWhenAdded": "listed",
  "remainingAmount": 4500,
  "percentFunded": 50,
  "daysUntilDue": 60,
  "statusChanged": true,
  "invoice": { ...Invoice }
}
```

---

### GET /watchlist/summary

```json
{
  "total": 12,
  "openForFunding": 7,
  "remainingToFund": 82000,
  "averageDiscountRate": 9.5,
  "dueSoon": 2,
  "statusChanged": 3
}
```

`dueSoon` counts unsettled invoices due within 14 days.

---

### POST /watchlist

**Request body:** `{ "invoiceId": "uuid", "note": "optional" }`. Returns `409` if already watched.

---

### PATCH /watchlist/:invoiceId

**Request body:** `{ "note": "new note" }`. An empty string clears the note.

---

### DELETE /watchlist/:invoiceId

Returns `204`.

---

## Invoice History

Public. Investor wallets are never included.

### GET /invoices/:id/history

**Query params:**
- `type`: `created | updated | listed | funded | repaid | defaulted`
- `from`, `to`: ISO 8601 dates
- `sortOrder`: `asc | desc` (default `asc`, oldest first)
- `page`, `limit` (max 100)

Each entry:
```json
{
  "id": "uuid",
  "type": "funded",
  "status": "partially_funded",
  "amount": 5000,
  "occurredAt": "2026-01-01T00:00:00.000Z"
}
```

`amount` is present on `funded` entries and is the USDC credited. `changedFields` is present on `updated` entries.

---

### GET /invoices/:id/history/milestones

```json
{
  "invoiceId": "uuid",
  "status": "fully_funded",
  "createdAt": "2026-01-01T00:00:00.000Z",
  "listedAt": "2026-01-02T00:00:00.000Z",
  "firstFundedAt": "2026-01-03T00:00:00.000Z",
  "fullyFundedAt": "2026-01-05T00:00:00.000Z",
  "settledAt": null,
  "fundingCount": 4,
  "daysToFund": 3
}
```

`settledAt` is when the invoice was repaid or defaulted. Stages not reached yet are `null`.

---

## Notifications

**Auth:** Required for every endpoint. Each wallet keeps its latest 500 notifications.

| Type | Sent to | When |
|---|---|---|
| `invoice_funded` | Issuer | An investor funds the invoice |
| `invoice_fully_funded` | Issuer and investors | Funding is complete |
| `invoice_repaid` | Investors | The invoice is repaid |
| `invoice_defaulted` | Issuer and investors | The invoice is marked as defaulted |
| `sale_payment_reported` | Seller | A buyer reports paying for a listing |
| `sale_confirmed` | Buyer | The seller confirms the payment |
| `sale_rejected` | Buyer | The seller reports the payment did not arrive |

### GET /notifications

**Query params:** `type`, `unread` (`true` for only unread), `page`, `limit` (max 100). Newest first.

```json
{
  "id": "uuid",
  "type": "invoice_funded",
  "message": "Invoice INV-001 received 5000 USDC",
  "invoiceId": "uuid",
  "readAt": null,
  "createdAt": "2026-01-01T00:00:00.000Z"
}
```

Sale notifications also include `listingId`.

---

### GET /notifications/unread-count

**Response:** `{ "unread": 3 }`

---

### PATCH /notifications/:id/read

Marks one notification as read.

---

### POST /notifications/read-all

**Response:** `{ "updated": 3 }`

---

### DELETE /notifications/:id

Returns `204`.

---

### GET /notifications/preferences, PUT /notifications/preferences

**Body and response:** `{ "mutedTypes": ["invoice_funded"] }`. Muted types are not stored at all, so unmuting does not bring back missed ones.

---

## Portfolio

**Auth:** Required for every endpoint. Covers the positions the wallet holds now.

Amounts are based on invoice principal, not on the price paid. For positions bought on the secondary market, the buyer's actual return depends on the ask price, and gains or losses from selling a position are not included.

### GET /portfolio

```json
{
  "holdings": 4,
  "totalPrincipal": 800,
  "activePrincipal": 400,
  "repaidPrincipal": 300,
  "defaultedPrincipal": 100,
  "expectedYield": 36,
  "earnedYield": 30,
  "averageRate": 9,
  "defaultRate": 25,
  "overdue": 1
}
```

- `averageRate`: rate of active holdings weighted by principal, in %
- `defaultRate`: share of settled principal that defaulted, in %
- `overdue`: active holdings past their due date

---

### GET /portfolio/holdings

Every holding with its `state` (`active | repaid | defaulted`), principal, rate, expected yield and due date.

---

### GET /portfolio/holdings/export

The same holdings as a CSV download.

---

### GET /portfolio/allocation

Spread of active principal. `byCategory` and `byJurisdiction` have the same shape as `byRiskTier`.

```json
{
  "byRiskTier": [{ "name": "low", "principal": 300, "percent": 75 }],
  "byCategory": [],
  "byJurisdiction": [],
  "warnings": [{ "kind": "invoice", "name": "uuid", "percent": 75, "threshold": 25 }]
}
```

Warnings appear when one invoice exceeds 25% of active principal, or one jurisdiction exceeds 50%.

---

### GET /portfolio/maturities

Expected payouts of active holdings by due month (UTC), soonest first.

```json
[{ "month": "2026-04", "holdings": 2, "principal": 300, "expectedPayout": 330 }]
```

`month` is `unknown` for invoices whose due date cannot be parsed.
