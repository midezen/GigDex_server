# GigDex API

Express and MongoDB API for GigDex student accounts, seller profiles and portfolios, services, buyer jobs, proposals, and conversations.

## Setup

1. Copy `.env.example` to `.env` and set `MONGO_URI`.
2. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` for image uploads. Image routes return `503` until these are configured.
3. Set `CLIENT_ORIGIN` to a comma-separated list of frontend origins when deploying. Local Vite origins on ports 8080, 8081, and 5173 are allowed by default.
4. Run `npm install`, `npm run dev`, and `npm test`.

The API listens on `PORT` (5000 by default). JSON bodies are limited to 1 MB. Image uploads use in-memory multipart parsing and accept JPEG, PNG, WebP, or AVIF up to 8 MB; Cloudinary stores the transformed image and returns its secure URL and public ID. The API secret remains server-side.

## Authentication

Registration and login return `{ token, expiresAt, user }`. `token` is a signed HS256 JWT with issuer `gigdex-api`, audience `gigdex-client`, a 30-day expiration, subject user ID, and a unique `jti`. Send it on protected routes:

```http
Authorization: Bearer <token>
```

Passwords are hashed with bcrypt. Only OAU-issued addresses ending in `@oauife.edu.ng` or `@student.oauife.edu.ng` can register. MongoDB stores a hash of each JWT's `jti` as a revocable session record; every request validates both the signature/claims and the active session record. Logout deletes that record, immediately revoking the JWT. Set `JWT_SECRET` to a unique random value of at least 32 characters; the server refuses to start without it.

## Routes

All routes are under `/api`. Successful responses are JSON except for `204` deletes. Errors use `{ "error": "..." }`.

### Auth

| Method | Path             | Auth | Purpose                          |
| ------ | ---------------- | ---- | -------------------------------- |
| POST   | `/auth/register` | No   | Create a buyer or seller account |
| POST   | `/auth/login`    | No   | Create a session                 |
| POST   | `/auth/logout`   | Yes  | Revoke the current session       |

Registration body:

```json
{
  "fullName": "Ada Oluwaseun",
  "email": "ada@oauife.edu.ng",
  "department": "Fine Arts",
  "password": "use-a-strong-password",
  "role": "seller",
  "sellerProfile": {
    "kind": "service",
    "title": "Brand identity design",
    "category": "Graphics & UI/UX Design",
    "description": "Visual identities for growing student businesses.",
    "startingPrice": 15000,
    "portfolioUrl": "https://example.com/portfolio"
  }
}
```

For physical-item sellers, `sellerProfile.kind` is `items`, with `shopName`, `category`, `description`, and `pickupPoint`. Buyer accounts do not send a seller profile.

### Profiles and portfolios

| Method | Path                               | Auth | Purpose                                                                                    |
| ------ | ---------------------------------- | ---- | ------------------------------------------------------------------------------------------ |
| GET    | `/profile/me`                      | Yes  | Read own profile                                                                           |
| PATCH  | `/profile/me`                      | Yes  | Edit `fullName` and/or `department`                                                        |
| PATCH  | `/profile/me/role`                 | Yes  | Switch buyer/seller role; seller switch requires `sellerProfile`                           |
| PATCH  | `/profile/me/availability`         | Yes  | Set `{ "isAvailable": true }`                                                              |
| PUT    | `/profile/me/seller-profile`       | Yes  | Replace seller setup details                                                               |
| POST   | `/profile/me/avatar`               | Yes  | Upload multipart field `image` to Cloudinary                                               |
| DELETE | `/profile/me/avatar`               | Yes  | Remove avatar from profile and Cloudinary                                                  |
| POST   | `/profile/me/portfolio`            | Yes  | Add project; multipart fields `image`, `title`, `description`, optional JSON `tools` array |
| PATCH  | `/profile/me/portfolio/:projectId` | Yes  | Edit project fields; optional replacement `image`                                          |
| DELETE | `/profile/me/portfolio/:projectId` | Yes  | Delete owned project and Cloudinary image                                                  |
| GET    | `/profile/:userId`                 | No   | Read public profile and seller pending/accepted jobs                                       |

Profile and project image records contain `url` and `publicId`. The public ID is retained for cleanup when an image is replaced or deleted.

### Services

| Method | Path                                       | Auth   | Purpose                                                |
| ------ | ------------------------------------------ | ------ | ------------------------------------------------------ |
| GET    | `/services?category=&search=&page=&limit=` | No     | Search active services                                 |
| GET    | `/services/:serviceId`                     | No     | Read active service and provider                       |
| POST   | `/services`                                | Seller | Create service; optional multipart image field `image` |
| PATCH  | `/services/:serviceId`                     | Owner  | Edit service, pause/activate, optionally replace image |
| DELETE | `/services/:serviceId`                     | Owner  | Delete service and its Cloudinary image                |

### Products

| Method | Path                                          | Auth        | Purpose                                                                                                                    |
| ------ | --------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/products?page=&limit=&category=&condition=` | No          | List active physical-item listings                                                                                         |
| GET    | `/products/:productId`                        | No          | Read active product and owner                                                                                              |
| POST   | `/products`                                   | Item seller | Create a product with required multipart `image`, `title`, `category`, `price`, `condition`, `location`, and `description` |
| PATCH  | `/products/:productId`                        | Owner       | Edit listing or replace image; status may be `active`, `paused`, or `sold`                                                 |
| DELETE | `/products/:productId`                        | Owner       | Delete product and Cloudinary image                                                                                        |

### Jobs and proposals

| Method | Path                                 | Auth         | Purpose                                                                       |
| ------ | ------------------------------------ | ------------ | ----------------------------------------------------------------------------- |
| GET    | `/jobs?page=&limit=&category=`       | No           | List open jobs                                                                |
| GET    | `/jobs/:jobId`                       | Optional     | Read job; owner receives its proposals                                        |
| POST   | `/jobs`                              | Buyer        | Post a job with title, category, description, and budget                      |
| GET    | `/jobs/mine`                         | Buyer        | List own jobs                                                                 |
| GET    | `/jobs/proposals/mine`               | Seller       | List own proposals and jobs                                                   |
| POST   | `/jobs/:jobId/proposals`             | Seller       | Submit or revise amount, timeline, and pitch; creates a proposal conversation |
| PATCH  | `/jobs/:jobId/proposals/:proposalId` | Owning buyer | Accept or decline a pending proposal                                          |

Accepting a proposal atomically claims an open job. Other pending proposals on that job are declined. A seller can have one proposal per job.

### Conversations

| Method | Path                                          | Auth        | Purpose                                             |
| ------ | --------------------------------------------- | ----------- | --------------------------------------------------- |
| GET    | `/conversations?kind=message\|proposal\|hire` | Yes         | List own conversations, optionally filtered by kind |
| POST   | `/conversations/services/:serviceId`          | Yes         | Start or continue a `message` or `hire` thread      |
| GET    | `/conversations/:conversationId`              | Participant | Read thread                                         |
| POST   | `/conversations/:conversationId/messages`     | Participant | Reply to thread                                     |

Proposal conversations are created by the proposal endpoint and include references to their job and proposal. Payment is not implemented; the frontend payment control is a placeholder and no Novac API is called.

## Status

`GET /api/health` reports API and Mongo connection status. Media upload operations require Cloudinary credentials; account, listing, job, and conversation APIs require MongoDB.
