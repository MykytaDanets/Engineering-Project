# Requirements

What the app has to do, where it comes from and how it is checked. Sources: the System Request (SR) and the project brief (B).

**Checked by:** *unit* = `server/test/unit`, *route* = `server/test/api`, *hand* = tried by hand in the browser.

## Users

| Role | Who | Can do |
|---|---|---|
| Guest | Not signed in | Register, sign in, reset a password, read the privacy page |
| Free | Has an account | Pantry, 10 recipe searches a day, 3 AI receipt scans a month and unlimited basic scans, "Cook this", join a household |
| Premium | Pays €3.99 a month, or is in a household where someone does | Everything in Free without limits, planner, shopping list, offline mode, expiry emails, start a household, no ads |
| Household owner | Started a household, or took over when the owner left | Remove members, change the invite code |

A user who has not confirmed their email can use the app, but gets no expiry emails and can't send invite emails.

## Functional requirements

| ID | Requirement | Source | Checked by |
|---|---|---|---|
| F1 | Register, sign in, confirm the email, reset and change the password | SR, extended | route |
| F2 | Add, edit and remove pantry items with quantity, category and expiry date | SR, B | route |
| F3 | Rank recipes by the quantities in the pantry and by what expires soon, show what is missing | SR, B | unit, route |
| F4 | "Cook this" subtracts the used ingredients, the oldest first | SR, B | unit, route |
| F5 | Add products from a photo of a receipt, check and correct them first | SR, B | unit, route, hand |
| F6 | Remember corrections per store | B | unit, route |
| F7 | Plan meals for a week by hand (drag and drop) or automatically, with servings and diet | SR, B | route, hand |
| F8 | Make a shopping list from the plan, without what the pantry already has | SR, B | unit, route |
| F9 | Use the list in a shop without internet, sync later without duplicates | SR, B | route, hand |
| F10 | Share the pantry, plan and list with up to 6 people, with live updates | SR, B | route, hand |
| F11 | Email before food expires, with recipes that use it | SR, B | route |
| F12 | Buy, manage and cancel Premium, 3 more days after a failed payment | SR, B | route, hand |
| F13 | Free limits, enforced on the server | B | route |
| F14 | Links to order missing ingredients, with click counting | SR, B | route |
| F15 | Labelled sponsored recipes, only for Free | SR, B | route |
| F16 | Download personal data, delete the account | SR | route |
| F17 | Light and dark theme, usable on a phone | B | hand |

## Non-functional requirements

| ID | Requirement | How it is met |
|---|---|---|
| N1 | Passwords can't be read from the database | bcrypt hash |
| N2 | Card data never reaches the server | Stripe Checkout and Customer Portal |
| N3 | API keys stay on the server | The browser never calls Gemini, Spoonacular or Resend |
| N4 | Guessing passwords is slowed down | 10 wrong passwords per account in 15 minutes |
| N5 | Repeating a request does no harm | Shopping changes, Stripe events and reminders can all run twice |
| N6 | The app works when a service fails | Tesseract.js replaces Gemini, emails go out without recipes, saved data opens offline |
| N7 | No running costs during the project | Free plans of every service, Stripe in test mode |

## Differences from the brief

| Brief | Built | Why |
|---|---|---|
| Consent banner, ads after consent | A static "Your ad could be here" for Free users | It uses no cookies, no other company and no personal data. A real ad network would need the banner |
| Every list item has a version number | The whole list has one | A sync changes several items at once. A conflict reloads the list and applies the changes again |
| Known receipt lines skip the AI | The AI reads every photo, then corrections replace its names | A photo can't be split into known and unknown lines before it is read |
| 3 receipt scans a month in Free | 3 AI scans, then unlimited basic ones | Basic reading runs on our own server and costs nothing |
