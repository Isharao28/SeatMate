# SeatMate — Real-Time Event Seat Reservation System

> **"Your seat. Your event. Your experience."**

SeatMate is a full-stack MERN (MongoDB Atlas, Express.js, React, Node.js) real-time event seat reservation platform. Users can discover events across seven categories, inspect live interactive seating layouts, lock seats with atomic 5-minute temporary holds, confirm bookings inside MongoDB ACID transactions, manage their booking history, and observe real-time seat updates across connected clients via Socket.IO.

---

## Table of Contents

- [Problem Statement](#problem-statement)
- [Features & User Roles](#features--user-roles)
- [Technology Stack](#technology-stack)
- [Application Architecture](#application-architecture)
- [Folder Structure](#folder-structure)
- [Database Design](#database-design)
- [API Endpoint Documentation](#api-endpoint-documentation)
- [Real-Time Socket.IO Events](#real-time-socketio-events)
- [Installation & Environment Setup](#installation--environment-setup)
- [Running the Application](#running-the-application)
- [Demo Instructions & Seed Accounts](#demo-instructions--seed-accounts)
- [Screenshots](#screenshots)
- [Testing Instructions & Actual Results](#testing-instructions--actual-results)
- [Known Limitations & Future Enhancements](#known-limitations--future-enhancements)
- [AI Development Experience (Code0)](#ai-development-experience-code0)

---

## Problem Statement

Traditional event ticketing interfaces often suffer from race conditions, stale seat maps, and inconsistent multi-step checkout states where two users attempt to reserve the same seat simultaneously or abandon seats mid-checkout without releasing inventory. SeatMate solves this by combining:

1. **Atomic MongoDB document-level seat locking** with automatic 5-minute hold expiration and partial-hold rollback.
2. **MongoDB multi-document ACID transactions** for booking confirmation and cancellation.
3. **Event-scoped Socket.IO rooms** so every connected viewer sees seat holds, releases, bookings, and cancellations immediately without page refreshes.
4. **Server-derived security guarantees** where user identity, roles, seat prices, and totals are always resolved on the backend.

---

## Features & User Roles

### Supported Event Categories
- Cinema screenings
- College events
- Workshops
- Seminars
- Conferences
- Concerts
- General events

### Customer Capabilities
- Register and log in securely with JWT authentication and bcrypt password hashing.
- Browse, search (title/venue), filter (category/date), sort, and paginate events.
- View full event details, pricing tiers (`VIP`, `Premium`, `Standard`), and live seat counts.
- Interact with color-coded seat maps:
  - **Green**: Available
  - **Blue**: Selected / Held by current user
  - **Orange**: Temporarily held by another user
  - **Red**: Booked
- Hold up to 10 available seats for 5 minutes with a live countdown timer, release holds manually, or confirm bookings.
- View booking confirmation details (including unique `SM-YYYYMMDD-XXXXXX` booking reference), browse Upcoming vs. Previous/Cancelled history, and cancel eligible upcoming bookings.

### Admin Capabilities
- Access a protected Admin Dashboard (enforced on both backend `requireAdmin` middleware and frontend `ProtectedRoute`).
- Monitor KPIs: Total Events, Total/Confirmed Bookings, Available Seats, and Occupancy Rate.
- Create events with configurable seating layouts (rows, seats per row, VIP/Premium row counts, custom tier prices, and stage label).
- Edit event details and delete eligible events (guarded against invalidating confirmed bookings or active holds).
- View all customer bookings and cancel eligible bookings if needed.

---

## Technology Stack

### Frontend (`client/`)
- **React 18** + **Vite 6** (with `@rollup/wasm-node` override for Windows Application Control compatibility)
- **React Router DOM v7**
- **Axios** (interceptors for JWT attachment and `401` handling)
- **Socket.IO Client**
- **Lucide React**
- **CSS** (responsive custom design system with Purple primary, Teal and Orange accents)

### Backend (`server/`)
- **Node.js** + **Express.js** (MVC architecture)
- **MongoDB Atlas** + **Mongoose** (schemas, compound unique indexes, ACID transactions)
- **Socket.IO** (event-specific rooms)
- **JWT (`jsonwebtoken`)** + **bcryptjs**
- **CORS** + **dotenv**

---

## Application Architecture

```
+-----------------------+        REST (Axios + JWT)       +------------------------+
|  React + Vite Client  | <-----------------------------> |  Express.js API (MVC)  |
|  (Pages, Components,  |                                 |  Auth, Events, Seats,  |
|   AuthContext, CSS)   | <======== Socket.IO ==========> |  Bookings, Middleware  |
+-----------------------+   join-event / seat-* events    +-----------+------------+
                                                                      |
                                                            Mongoose (Atomic Ops &
                                                             ACID Transactions)
                                                                      v
                                                          +------------------------+
                                                          |   MongoDB Atlas        |
                                                          |   (Replica Set)        |
                                                          +------------------------+
```

---

## Folder Structure

```text
SeatMate/
├── .gitignore
├── README.md
├── client/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── main.jsx
│       ├── assets/
│       │   └── styles/
│       │       └── global.css
│       ├── components/
│       │   ├── BookingSummary.jsx
│       │   ├── EventCard.jsx
│       │   ├── Footer.jsx
│       │   ├── Navbar.jsx
│       │   ├── ProtectedRoute.jsx
│       │   ├── Seat.jsx
│       │   ├── SeatGrid.jsx
│       │   └── StateFeedback.jsx
│       ├── context/
│       │   └── AuthContext.jsx
│       ├── pages/
│       │   ├── AdminDashboardPage.jsx
│       │   ├── BookingConfirmationPage.jsx
│       │   ├── EventDetailsPage.jsx
│       │   ├── EventsPage.jsx
│       │   ├── HomePage.jsx
│       │   ├── LoginPage.jsx
│       │   ├── MyBookingsPage.jsx
│       │   ├── RegisterPage.jsx
│       │   └── SeatSelectionPage.jsx
│       ├── services/
│       │   ├── api.js
│       │   ├── authService.js
│       │   ├── bookingService.js
│       │   ├── eventService.js
│       │   ├── seatService.js
│       │   └── socket.js
│       └── utils/
│           └── formatters.js
└── server/
    ├── .env.example
    ├── app.js
    ├── package.json
    ├── server.js
    ├── config/
    │   ├── db.js
    │   └── env.js
    ├── controllers/
    │   ├── authController.js
    │   ├── bookingController.js
    │   ├── eventController.js
    │   └── seatController.js
    ├── middleware/
    │   ├── authMiddleware.js
    │   └── errorMiddleware.js
    ├── models/
    │   ├── Booking.js
    │   ├── Event.js
    │   ├── Seat.js
    │   └── User.js
    ├── routes/
    │   ├── authRoutes.js
    │   ├── bookingRoutes.js
    │   ├── eventRoutes.js
    │   └── seatRoutes.js
    ├── socket/
    │   ├── index.js
    │   └── seatEvents.js
    ├── tests/
    │   ├── auth.unit.test.js
    │   ├── booking.unit.test.js
    │   ├── event.unit.test.js
    │   └── socket.unit.test.js
    └── utils/
        ├── AppError.js
        ├── asyncHandler.js
        ├── jwt.js
        ├── seatLayout.js
        ├── seed.js
        └── transaction.js
```

---

## Database Design

### Models & Relationships
1. **User** (`server/models/User.js`): `name`, `email` (unique), `password` (`select: false`, bcrypt-hashed), `role` (`customer` | `admin`), `createdAt`.
2. **Event** (`server/models/Event.js`): `title`, `description`, `category`, `venue`, `address`, `date`, `startTime`, `image`, `totalSeats`, `price`, `status`, `featured`, `layoutConfig` (`rows`, `seatsPerRow`, `screenLabel`).
3. **Seat** (`server/models/Seat.js`): `eventId` (ref `Event`), `seatNumber`, `row`, `category` (`standard` | `premium` | `vip`), `price`, `status` (`available` | `held` | `booked`), `heldBy` (ref `User`), `holdToken`, `holdExpiresAt`.
   - **Unique Compound Index**: `{ eventId: 1, seatNumber: 1 }` prevents duplicate seat numbers within the same event.
4. **Booking** (`server/models/Booking.js`): `userId` (ref `User`), `eventId` (ref `Event`), `seats` (snapshot array with `seatId` ref `Seat`, `seatNumber`, `row`, `category`, `price`), `totalAmount`, `bookingReference` (unique), `status` (`confirmed` | `cancelled`), `cancelledAt`, `createdAt`.

---

## API Endpoint Documentation

### Authentication (`/api/auth`)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register a customer account (always enforces `customer` role) |
| `POST` | `/api/auth/login` | Public | Verify credentials and issue JWT |
| `GET` | `/api/auth/me` | Protected | Return authenticated user profile |

### Events (`/api/events`)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/events` | Public | List events with `search`, `category`, `date`, `featured`, `status`, `sort`, `page`, `limit` |
| `GET` | `/api/events/:id` | Public | Get event details and live seat availability summary |
| `POST` | `/api/events` | Admin | Create event and generate seat layout atomically inside a transaction |
| `PUT` | `/api/events/:id` | Admin | Update event (guards against invalidating confirmed bookings/active holds) |
| `DELETE` | `/api/events/:id` | Admin | Delete eligible event and seats atomically inside a transaction |

### Seats & Holds (`/api/events/:id/...`)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/events/:id/seats` | Public / Optional JWT | Release expired holds and return ordered seats + summary |
| `POST` | `/api/events/:id/holds` | Protected | Atomically hold selected seats for 5 minutes (rolls back on partial failure) |
| `DELETE` | `/api/events/:id/holds/:token` | Protected | Release caller's own active seat hold |

### Bookings (`/api/bookings`)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/bookings` | Protected | Confirm booking for active unexpired holds inside a MongoDB transaction |
| `GET` | `/api/bookings/my` | Protected | List authenticated customer's bookings |
| `GET` | `/api/bookings` | Admin | List all bookings for Admin Dashboard |
| `GET` | `/api/bookings/:id` | Owner / Admin | View single booking details |
| `PATCH` | `/api/bookings/:id/cancel` | Owner / Admin | Cancel eligible booking and release seats inside a MongoDB transaction |

### Health Check
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Service health status |

---

## Real-Time Socket.IO Events

| Event | Direction | Description |
| --- | --- | --- |
| `join-event` | Client → Server | Joins room `event:<eventId>` for live updates |
| `leave-event` | Client → Server | Leaves room `event:<eventId>` on unmount |
| `seat-held` | Server → Room | Broadcast after atomic seat hold succeeds in DB |
| `seat-released` | Server → Room | Broadcast after hold release or expired hold cleanup |
| `seat-booked` | Server → Room | Broadcast after booking transaction commits |
| `seat-cancelled` | Server → Room | Broadcast after cancellation transaction commits |

---

## Installation & Environment Setup

### Prerequisites
- **Node.js LTS** (`v26.15.0` verified locally) and **npm** (`11.21.3`)
- **MongoDB Atlas** cluster (replica-set-compatible for multi-document ACID transactions)

### 1. Install Dependencies
> Note on Windows PowerShell: if `npm` script execution is restricted by PowerShell execution policy, use `npm.cmd`.

```powershell
cd server
npm.cmd install

cd ../client
npm.cmd install
```

### 2. Configure Environment Variables
Create `server/.env` from `server/.env.example`:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/seatmate?retryWrites=true&w=majority
JWT_SECRET=replace_with_a_long_random_secret_at_least_32_chars
JWT_EXPIRES_IN=7d
CLIENT_ORIGIN=http://localhost:5173
SEAT_HOLD_DURATION_MINUTES=5
```

Optionally create `client/.env` from `client/.env.example` (in local dev, `client/vite.config.js` already proxies `/api` and `/socket.io` to `http://localhost:5000`):

```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
```

### 3. Seed Sample Data
```powershell
cd server
npm.cmd run seed
```
Pass `--force` to reset non-production demo data cleanly (`node utils/seed.js --force`).

---

## Running the Application

Start the backend API & Socket.IO server:
```powershell
cd server
npm.cmd run dev
```

In a second terminal, start the React frontend:
```powershell
cd client
npm.cmd run dev
```

Open `http://localhost:5173` in your browser.

---

## Demo Instructions & Seed Accounts

When `server/utils/seed.js` runs in non-production mode (`NODE_ENV !== 'production'`), it creates 7 sample events across all 7 categories, generated seat layouts, 1 sample booking, and 2 demo accounts:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@seatmate.demo` | `AdminDemo!2026` |
| Customer | `customer@seatmate.demo` | `CustomerDemo!2026` |

> These accounts are strictly for local/assessment demonstration and are refused when `NODE_ENV=production` unless explicitly overridden.

---

## Screenshots

> Add screenshots after starting the application with your configured MongoDB Atlas database:
> - `docs/screenshots/home.png` — Home Page (Hero, Categories, Featured Events)
> - `docs/screenshots/seat-selection.png` — Interactive Seat Grid & 5-Minute Hold Timer
> - `docs/screenshots/realtime-two-sessions.png` — Two Browser Sessions Showing Live Socket.IO Seat Updates
> - `docs/screenshots/admin-dashboard.png` — Admin Dashboard & Event Management

---

## Testing Instructions & Actual Results

### Automated Unit & Route Tests (Mocked DB / Session)
Run all automated backend test suites (requires no external database):
```powershell
cd server
node --test tests/auth.unit.test.js tests/event.unit.test.js tests/booking.unit.test.js tests/socket.unit.test.js
```

### Frontend Production Build Verification
```powershell
cd client
node ./node_modules/vite/bin/vite.js build
```

### Observed Test Results

| Check / Suite | Scope | Status | Observed Result |
| --- | --- | --- | --- |
| Backend Syntax Check (`node --check`) | All `.js` files in `server/` (excluding `node_modules`) | **Passed** | Exit code `0` |
| `tests/auth.unit.test.js` | Registration validation, role escalation guard, duplicate email (`409`), bcrypt login, `/api/auth/me`, `requireAdmin` (`403`) — *mocked `User` queries* | **Passed** | **7/7** passed (`0` failed, `0` skipped) |
| `tests/event.unit.test.js` | Seat layout validation/generation, admin auth, CRUD, search/filter/sort/pagination, booking-protection guards — *mocked DB & session* | **Passed** | **8/8** passed (`0` failed, `0` skipped) |
| `tests/booking.unit.test.js` | Seat fetching, partial-hold rollback, concurrent hold competition, hold expiration, hold release, transactional booking & rollback, user isolation, cancellation — *mocked DB & session* | **Passed** | **8/8** passed (`0` failed, `0` skipped) |
| `tests/socket.unit.test.js` | Real local `http` + Socket.IO server with `socket.io-client` rooms (`join-event`, `seat-held`, `seat-released`, `seat-booked`, `seat-cancelled`, room isolation, failure silence) — *mocked DB* | **Passed** | **3/3** passed (`0` failed, `0` skipped) |
| Vite Production Build (`vite build`) | Complete React client (`App`, 9 pages, components, services, CSS) | **Passed** | `✓ 1702 modules transformed`, built in `3.31s` (`dist/assets/index-ChUqPBfn.css`, `dist/assets/index-CoMQtnOq.js`), exit code `0` |
| Live MongoDB Atlas & Two-Browser E2E Tests | Atlas connectivity, `npm.cmd run seed`, live API persistence, real Atlas transactions, and two-browser Socket.IO UI sync | **Not Yet Run** | Blocked because `server/.env` (`MONGODB_URI` & `JWT_SECRET`) is not yet configured in this workspace |

---

## Known Limitations & Future Enhancements

### Known Limitations
1. **Live Atlas E2E verification pending**: Automated backend tests currently mock Mongoose queries and `mongoose.startSession`; live MongoDB Atlas persistence, compound index enforcement, and multi-document transaction commits must be executed once `server/.env` is populated.
2. **Rollup WASM fallback on Windows**: `client/package.json` uses `"overrides": { "rollup": "npm:@rollup/wasm-node@^4.23.0" }` because Windows Application Control blocked Rollup's native `.node` binary (`rollup.win32-x64-msvc.node`). Production builds run cleanly using Rollup's official WebAssembly package.
3. **Expired-hold socket notifications**: Expired holds are automatically cleaned up on seat/hold/booking requests (emitting `seat-released` when triggered) rather than running an independent background cron worker.
4. **Payment gateway**: SeatMate implements atomic holds and transaction-backed booking confirmation without an external payment processor (Stripe/Razorpay).

### Future Enhancements
- Background hold-expiration sweeper emitting `seat-released` proactively to active event rooms.
- Payment gateway integration (Stripe/Razorpay) tied to the 5-minute hold token.
- QR code ticket generation and email confirmations.
- Custom row-by-row visual seat map designer for irregularly shaped venues.

---

## AI Development Experience (Code0)

> **Important**: Replace the placeholder entries below with the exact prompts, assistance received, independent verification steps, and outcomes from your genuine **Code0 VS Code extension** sessions during this assessment.

### Activity 1: Application Understanding
- **Actual Code0 Prompt**: `[Insert your actual Code0 prompt here]`
- **Assistance Received**: `[Describe the explanation/analysis provided by Code0]`
- **Independent Verification**: `[Explain how you verified it in the codebase]`
- **Final Outcome**: `[Summarize the outcome]`

### Activity 2: React Component Development
- **Actual Code0 Prompt**: `[Insert your actual Code0 prompt here]`
- **Assistance Received**: `[Describe the component code/suggestions received]`
- **Independent Verification**: `[Explain how you tested/built and inspected the component]`
- **Final Outcome**: `[Summarize the outcome]`

### Activity 3: API Development
- **Actual Code0 Prompt**: `[Insert your actual Code0 prompt here]`
- **Assistance Received**: `[Describe the controller/route/validation guidance received]`
- **Independent Verification**: `[Explain Postman/automated tests run against the endpoint]`
- **Final Outcome**: `[Summarize the outcome]`

### Activity 4: Database Integration
- **Actual Code0 Prompt**: `[Insert your actual Code0 prompt here]`
- **Assistance Received**: `[Describe schema/index/transaction assistance received]`
- **Independent Verification**: `[Explain how you verified schemas, indexes, and queries]`
- **Final Outcome**: `[Summarize the outcome]`

### Activity 5: Debugging and Testing
- **Actual Code0 Prompt**: `[Insert your actual Code0 prompt here]`
- **Assistance Received**: `[Describe debugging/test assistance received]`
- **Independent Verification**: `[Explain the reproduction and re-test results]`
- **Final Outcome**: `[Summarize the outcome]`

1. Application Screenshots – screenshots of your actual SeatMate application.
2. CodeZero Evidence – screenshots showing your five CodeZero activities.



SeatMate/
├── client/
├── server/
├── screenshots/
│   ├── home-page.png
│   ├── events-page.png
│   ├── event-details.png
│   ├── seat-selection.png
│   ├── booking-confirmation.png
│   ├── my-bookings.png
│   └── admin-dashboard.png
│
├── CodeZero Evidence/
│   ├── 01-architecture-analysis.png
│   ├── 02-backend-code-review.png
│   ├── 03-security-review.png
│   ├── 04-test-coverage-analysis.png
│   └── 05-github-readiness-review.png
│
└── README.md

## CodeZero Usage and Evidence

CodeZero was used during the development and review of SeatMate to understand the codebase, analyse its architecture, review security practices, evaluate test coverage, and assess GitHub submission readiness.

### Documented CodeZero Activities

| No. | Activity | Purpose |
|---|---|---|
| 1 | Architecture Analysis | Understand frontend, backend, database and real-time communication. |
| 2 | Backend Code Review | Examine routes, controllers, models and middleware. |
| 3 | Security Review | Review authentication, authorization and data protection. |
| 4 | Test Coverage Analysis | Identify existing test coverage and missing edge cases. |
| 5 | GitHub Readiness Review | Evaluate documentation, folder structure and repository readiness. |

### Evidence

Screenshots of the CodeZero activities are available in the [`CodeZero Evidence`](CodeZero%20Evidence/) folder.

- [Architecture Analysis](CodeZero%20Evidence/01-architecture-analysis.png)
- [Backend Code Review](CodeZero%20Evidence/02-backend-code-review.png)
- [Security Review](CodeZero%20Evidence/03-security-review.png)
- [Test Coverage Analysis](CodeZero%20Evidence/04-test-coverage-analysis.png)
- [GitHub Readiness Review](CodeZero%20Evidence/05-github-readiness-review.png)
