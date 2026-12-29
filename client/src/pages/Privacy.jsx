import { Link } from 'react-router-dom';

const CONTACT = 'https://github.com/MykytaDanets/Engineering-Project/issues';

const SERVICES = [
  ['MongoDB Atlas', 'stores everything listed under “What we store”'],
  ['Render and Vercel', 'run the server and the website, so your IP address passes through them'],
  [
    'Google Gemini',
    'gets the photo of a receipt when you use an AI scan. On the free version of this service, Google may use it to improve its products, so don’t photograph anything private',
  ],
  ['Spoonacular', 'gets the names of your pantry items, your diet and intolerances to find recipes, but not who you are'],
  ['Stripe', 'gets your name, email and card when you subscribe. We never see the card number'],
  ['Resend', 'gets your name and email address, and the content of the emails we send you'],
];

function Section({ title, children }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold text-gray-100">{title}</h2>
      {children}
    </section>
  );
}

export default function Privacy() {
  return (
    <div className="min-h-screen bg-gray-950 px-4 py-8 sm:px-6">
      <main className="mx-auto flex max-w-2xl flex-col gap-7 text-sm leading-relaxed text-gray-400">
        <div>
          <Link to="/pantry" className="text-green-600 hover:underline">
            ← Smart Grocery Planner
          </Link>
          <h1 className="mt-3 text-2xl font-bold text-gray-100">Privacy</h1>
          <p className="mt-1 text-gray-500">Last changed on 28 December 2026. This is a student engineering project.</p>
        </div>

        <Section title="What we store">
          <ul className="list-disc space-y-1 pl-5">
            <li>your name, email and an encrypted form of your password that can’t be turned back</li>
            <li>your pantry, meal plans, shopping list, diet and intolerances</li>
            <li>corrections you make to receipts, but never the photos</li>
            <li>your household and its members</li>
            <li>the state of your subscription, and how many free searches and scans you have used</li>
          </ul>
          <p>We use it only to run the app. We don’t sell it, and the ad space in the app is an empty placeholder.</p>
        </Section>

        <Section title="Who else gets data">
          <ul className="list-disc space-y-1 pl-5">
            {SERVICES.map(([name, text]) => (
              <li key={name}>
                <strong className="font-semibold text-gray-300">{name}</strong> {text}.
              </li>
            ))}
          </ul>
          <p>
            Members of your household see your name, email and everything in the shared pantry, plan and list. When two people
            correct the same receipt line in the same way, others get that product name too, without knowing who suggested it.
          </p>
        </Section>

        <Section title="On your device">
          <p>
            We don’t use cookies. Your browser keeps your sign-in, your theme, and a copy of your pantry and shopping list so they
            work offline. Logging out deletes that copy.
          </p>
        </Section>

        <Section title="Links to shops">
          <p>We count how often links to partner shops and sponsors are clicked, without saving who clicked.</p>
        </Section>

        <Section title="Your choices">
          <p>
            In{' '}
            <Link to="/settings" className="text-green-600 hover:underline">
              Settings
            </Link>{' '}
            you can download your data, switch off reminder emails and delete your account. Deleting removes your data at once and
            cancels the subscription. What you shared with a household stays with its other members, and Stripe may keep payment
            records as the law requires.
          </p>
          <p>
            Questions?{' '}
            <a href={CONTACT} target="_blank" rel="noopener noreferrer" className="text-green-600 hover:underline">
              Open an issue on GitHub
            </a>
            . Issues are public, so don’t write personal details there.
          </p>
        </Section>
      </main>
    </div>
  );
}
