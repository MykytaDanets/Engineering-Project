# Smart Grocery Planner

My engineering project: a web app that keeps track of what is in your kitchen and builds everything else on top of it. It suggests recipes for the food you already have, plans the week, writes the shopping list and warns you before food expires.

**Live demo:** https://engineering-project-sigma.vercel.app

| Pantry | Recipes |
|---|---|
| ![Pantry](docs/screenshots/pantry.png) | ![Recipes](docs/screenshots/recipes.png) |

| Meal planner | Shopping list on a phone |
|---|---|
| ![Meal planner](docs/screenshots/planner.png) | <img src="docs/screenshots/shopping-mobile.png" alt="Shopping list on a phone" width="260"> |

---

## Features

- **Pantry** - ingredients with quantities, categories and expiry dates
- **Receipt scanning** - photograph a receipt, check the recognised products and add them all at once. Your corrections are remembered per store
- **Recipe matching** - recipes ranked by the quantities you have and by what expires soon. "Cook this" subtracts the ingredients from the pantry
- **Meal planner** - drag recipes onto days or let the app fill the week, with diets and intolerances
- **Shopping list** - made from the plan, minus what is already in the pantry, grouped by aisle
- **In-store mode** - installable app, the list works offline and syncs when the connection is back
- **Households** - up to 6 people share a pantry, plan and list with live updates. Invite by email, link or code
- **Emails** - expiry reminders with recipes, failed payments, household invites, password reset
- **Account** - email confirmation, password reset, light and dark theme, data export, account deletion

### Free and Premium

| | Free | Premium (€3.99/month) |
|---|---|---|
| Pantry and recipe details | ✓ | ✓ |
| Receipt scanning | 3 AI scans a month, then unlimited basic scans | Unlimited AI scans |
| Recipe search | 10 a day | Unlimited |
| Planner, shopping list, offline mode | – | ✓ |
| Starting a household, expiry emails | – | ✓ |
| Ads and sponsored recipes | Yes | None |

Payments run in Stripe test mode, so no real money is taken. To try Premium, use the test card `4242 4242 4242 4242` with any future date and any CVC. The ad and the sponsored recipes are placeholders.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS 4, React Router 7, TanStack Query, dnd-kit |
| Offline | vite-plugin-pwa (Workbox), Dexie (IndexedDB) |
| Backend | Node.js, Express 5, Socket.IO |
| Database | MongoDB Atlas (Mongoose) |
| Auth and security | JWT, bcrypt, helmet, express-rate-limit |
| Payments | Stripe Checkout, Customer Portal, webhooks |
| Receipts | Google Gemini, Tesseract.js as a fallback |
| Recipes | Spoonacular API |
| Email and jobs | Resend, GitHub Actions |
| Hosting | Vercel (frontend), Render (backend) |

---

## Local setup

You need Node.js 22.12 or newer, a [MongoDB Atlas](https://mongodb.com/atlas) cluster and a [Spoonacular](https://spoonacular.com/food-api) API key. The other keys are only needed for their own features.

### 1. Install

```bash
git clone https://github.com/MykytaDanets/Engineering-Project
cd Engineering-Project/server && npm install
cd ../client && npm install
```

### 2. Create `server/.env`

```
MONGO_URI=your_mongodb_link
JWT_SECRET=any_long_random_string
SPOONACULAR_API_KEY=your_key
CLIENT_URL=http://localhost:5173
PORT=5000
```

| Optional variable | Used for |
|---|---|
| `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` | Premium. Only test keys (`sk_test_`) are accepted |
| `GEMINI_API_KEY` | AI receipt scanning. Without it Tesseract.js is used |
| `RESEND_API_KEY`, `EMAIL_FROM` | Emails. Without a verified domain Resend only delivers to your own address |
| `JOB_SECRET` | Expiry reminder job and promo statistics |
| `AMAZON_TAG` | Commission on partner links |

### 3. Run

```bash
cd server && npm run dev   # first terminal
cd client && npm run dev   # second terminal
```

Open http://localhost:5173

To receive Stripe webhooks locally, install the [Stripe CLI](https://docs.stripe.com/stripe-cli) and forward the events to `localhost:5000/api/billing/webhook`:

```bash
stripe listen --forward-to localhost:5000/api/billing/webhook --events checkout.session.completed,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,invoice.payment_failed,invoice.paid
```

### 4. Tests

```bash
cd server && npm test
```

They need no database or API keys. `npm run lint` and `npm run format` work in both folders. The route tests use an in-memory MongoDB, which is downloaded on the first run. GitHub runs the tests, the client lint and the build on every push.

---

## Deployment

- **Vercel:** root directory `client`, variable `VITE_API_URL` set to the backend address. The same address has to be in `connect-src` in `client/vercel.json` (once with `https://`, once with `wss://`), otherwise the browser blocks the API
- **Render:** root directory `server`, start command `npm start`, the variables above with `CLIENT_URL` set to the frontend address
- **Stripe:** a webhook for the events above to `https://<backend>/api/billing/webhook`
- **GitHub Actions:** secrets `API_URL` (backend address) and `JOB_SECRET` (same value as on Render). [The workflow](.github/workflows/expiry-reminders.yml) sends the expiry reminders every day at 06:00 UTC
- **UptimeRobot:** opens `https://<backend>/api/health` every 5 minutes, otherwise the free Render server falls asleep and the next visit takes about a minute

---

## Documentation

- [Requirements](docs/requirements.md) - what the app does, how each part is checked, differences from the brief
- [Architecture](docs/architecture.md) - structure, data model, main flows, security and decisions, with [diagrams](docs/diagrams)

---

## License

MIT, see [LICENSE](LICENSE).
