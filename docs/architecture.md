# Architecture

How the app is built and why. The diagrams are also in [`docs/diagrams`](diagrams) as images.

## 1. Overview

```mermaid
%% overview
flowchart TD
  idb[(IndexedDB<br/>offline copy)] <--> ui[React app<br/>in the browser, from Vercel]
  ui <-->|REST + JWT,<br/>Socket.IO for live updates| api[Express API + Socket.IO<br/>on Render]
  gha[GitHub Actions] -->|starts the daily job| api
  uptime[UptimeRobot] -->|keeps it awake| api
  api <--> db[(MongoDB Atlas)]
  api <--> stripe[Stripe<br/>payments]
  api --> resend[Resend<br/>emails]
  api --> gemini[Google Gemini<br/>receipts]
  api --> spoon[Spoonacular<br/>recipes]
```

- **Client:** React and Vite on Vercel. Installable, a service worker keeps the app files so it opens without a connection.
- **Server:** one Node.js process on Render for the REST API and Socket.IO.
- **GitHub Actions** starts the daily reminder job, so it also runs when the server has just restarted, and every run has a log.
- **UptimeRobot** opens `/api/health` every 5 minutes. Without visitors the free Render server would fall asleep.

## 2. Server layers

```mermaid
%% layers
flowchart TD
  mw["middleware/<br/>sign-in, access, limits, errors"] --> routes
  routes["routes/<br/>reads the request, sends the answer"] --> services
  services["services/<br/>the rules of the app"] --> models["models/<br/>MongoDB schemas"]
  services --> integrations["integrations/<br/>Stripe, Gemini, OCR, Spoonacular, Resend"]
  services --> utils["utils/<br/>pure functions: matching, units, checks"]
  config["config/<br/>limits, plans, diets, partners"] --> services
```

| Rule | Why |
|---|---|
| A route has no business rules | The same rule can be used by another route or a job |
| Only `integrations/` talks to other companies | They can be replaced by fakes in tests, or by another provider |
| `utils/` never uses the database or network | It can be tested in milliseconds |
| Who may do what is in `middleware/access.js` | One place to check permissions |
| An expected error is an `ApiError`, everything else becomes "Something went wrong" | Internal details never reach the user |

This is lighter than a full controller, service and repository split. With about 45 endpoints, a controller would only repeat the route, and Mongoose models already do the work of a repository.

## 3. Data model

```mermaid
%% data-model
erDiagram
  USER ||--o| HOUSEHOLD : "member of"
  USER ||--o| PANTRY : owns
  USER ||--o| SHOPPING_LIST : owns
  USER ||--o{ MEAL_PLAN : owns
  HOUSEHOLD ||--o| PANTRY : shares
  HOUSEHOLD ||--o| SHOPPING_LIST : shares
  HOUSEHOLD ||--o{ MEAL_PLAN : shares
  USER ||--o{ CORRECTION : makes
  STORE_DICTIONARY ||--|{ CORRECTION : contains
  USER {
    string email
    string password "bcrypt hash"
    int tokenVersion
    string subscriptionStatus
    date graceUntil
    object preferences
    object usage
  }
  HOUSEHOLD {
    string name
    ObjectId ownerId
    string inviteCode
    array members "up to 6"
  }
  PANTRY {
    ObjectId userId "user or household"
    array items "quantity, unit, expiry"
  }
  SHOPPING_LIST {
    ObjectId userId "user or household"
    string weekStart
    array items
  }
  MEAL_PLAN {
    ObjectId userId "user or household"
    string weekStart
    array entries
  }
  STORE_DICTIONARY {
    string store
    string text "receipt line"
  }
  CORRECTION {
    ObjectId userId
    string name
    string category
  }
```

- `userId` in the pantry, list and plan is the **data owner**: a user or a household. Joining a household changes which data is loaded, so no other code needs to know about households.
- Items are stored inside their pantry, list or plan because they are always read together.
- Two more collections: `ProcessedEvent` (handled Stripe events) and `PromoStat` (daily view and click totals without users).

## 4. Recipe matching

Each ingredient gets a coverage from 0 to 1: what the pantry has divided by what the recipe needs.

1. **Same product?** Names are compared by the product word and its details. "Skim milk" is milk, "coconut milk" is not.
2. **Same unit?** Amounts are converted through mass, using densities and average piece weights: 100 g of egg is 2 eggs. If they can't be compared, the coverage is 0.75.
3. **Score:** the average coverage in percent, plus 25 points for every pantry item that expires within 3 days. Expired food counts as missing.

After a pantry change, the last search is scored again instead of searching again. It is instant and saves the limited Spoonacular points.

## 5. Receipt scanning

```mermaid
%% receipt
sequenceDiagram
  actor User
  participant App
  participant API
  participant Gemini
  participant OCR as Tesseract.js
  participant DB as Corrections
  User->>App: photo
  App->>App: make it smaller
  App->>API: photo
  alt AI scans left
    API->>Gemini: photo + expected JSON
    Gemini-->>API: products, prices, total
  end
  opt no AI scan left, or the AI failed
    API->>OCR: black and white photo
    OCR-->>API: text lines
  end
  API->>DB: known lines of this store?
  DB-->>API: corrected names
  API->>API: do the prices add up to the total?
  API-->>App: products with warnings
  User->>App: checks and corrects
  App->>API: confirmed products
  API->>DB: save corrections
```

A correction applies to the person who made it and their household. Everyone else gets it only after two people agree, so one person can't spoil it for others.

## 6. Shopping list offline

```mermaid
%% offline-sync
sequenceDiagram
  actor User
  participant App
  participant IDB as IndexedDB
  participant API
  User->>App: ticks milk (no signal)
  App->>IDB: change the list and add to the outbox
  App-->>User: ticked
  Note over App,API: the connection is back
  App->>API: all changes from the outbox
  API->>API: apply in order, save if nobody saved in between
  API-->>App: the new list
  App->>IDB: save it, then apply changes made meanwhile
```

- The page always reads from the device, so it looks the same online and offline.
- Every change can be applied twice without harm: "ticked = yes" instead of "switch the tick", and new items get their ID on the device.
- If two people save at once, the second save fails, loads the new list and applies its changes again. The pantry is protected in the same way.

## 7. Payments

```mermaid
%% subscription
stateDiagram-v2
  [*] --> Free
  Free --> Premium: paid in Stripe Checkout
  Premium --> Grace: payment failed
  Grace --> Premium: card updated
  Grace --> Free: 3 days passed
  Premium --> Free: cancelled and the paid period ended
```

- Only Stripe events change Premium. The page after payment just waits for the event.
- The signature of every event is checked. An event is saved as done after it is handled, so Stripe repeats it if the server stops halfway.
- Checkout asks Stripe for an existing subscription first. If a second one still appears, the webhook cancels it.

## 8. Security

| Risk | Protection |
|---|---|
| Stolen database | bcrypt for passwords, SHA-256 for the tokens in email links |
| Guessed password | Limit per account, whatever the IP address |
| New endpoint without a sign-in check | A test goes through all endpoints and fails if one is open |
| Flood of requests | 300 a minute per user, lower limits for sign-in, emails and scans |
| Stolen session | Changing the password makes all older tokens invalid |
| Finding out who has an account | "Forgot password" always gives the same answer |
| Wrong or harmful input | Types, lengths and allowed values are checked on the server |
| Injected script | Content-Security-Policy: scripts only from our site, connections only to our API |
| Wrong settings after a deploy | The server refuses to start and names the missing ones |
| Fake Stripe or job requests | Signature check, secret in the header |

Registration does tell when an email is already used. It is a trade-off for a clear error message.

## 9. Decisions

| Decision | Instead of | Because |
|---|---|---|
| Socket.IO sends only "something changed" | Sending the data | The REST API stays the only source, with one set of permission checks |
| JWT in `localStorage` | Cookie | Client and server are on different domains. The risk is a script injected into the page: React escapes all text and the security policy allows only our own scripts |
| Limits kept in memory | Redis or MongoDB | There is one server. A restart clears them, which is acceptable |
| Recipes cached in memory for an hour | Database cache | Simple, and Spoonacular limits how long its data may be kept |
| Free AI with a fallback | Paid AI | No costs, and the feature still works when the AI is overloaded |

## 10. Known limits

- After a deploy or a restart by Render, the app is not available for about a minute.
- Two servers would need shared limits, a shared cache and a Socket.IO adapter.
- Routes and rules have automated tests, the pages were tested by hand and with temporary browser scripts.
