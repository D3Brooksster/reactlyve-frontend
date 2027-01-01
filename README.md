# Reactlyve Frontend

## Recipient readiness

See the [device checklist and five-pair birthday pilot](docs/recipient-pilot.md) for the consent flow, browser checks, failure cases, test commands and staged rollout. A disposable local audio/video check runs after explicit consent during the countdown. The real recorder must start before the app requests a one-time reaction. The message opens only on server confirmation. Keep the original tab open to recover an interrupted upload.

## Overview

Reactlyve is a modern web application that allows users to create and share surprise messages (video, image, or text) and, **with recipient consent**, record their authentic reactions via webcam. Built with React, TypeScript, and Tailwind CSS, it offers a seamless user experience with a focus on capturing genuine moments and respecting user privacy.

## Features

- **Create surprise messages** with optional images and passcode protection
- **Generate unique shareable links** to send to recipients
- **Record reactions** via webcam when recipients view messages
- **Dashboard** for managing messages and viewing reactions
- **Google OAuth authentication** for quick and secure sign in
- **Share links via QR codes** for easy access on any device
- **Download reaction videos** to save or repost later
- **Admin portal** for user management and content moderation
- **Automatic media moderation** using AWS Rekognition
- **Profile page** to review usage limits or delete your account and data
- **Responsive design** for desktop and mobile devices
- **Dark/light mode** support with persistent theme preference
- Comprehensive and up-to-date legal documentation (Terms of Service, Privacy Policy, Cookie Policy) ensuring transparency and user rights.

## Tech Stack

- **Framework**: React.js with TypeScript
- **Build Tool**: Vite
- **Styling**: Tailwind CSS
- **Routing**: React Router
- **Form Handling**: React Hook Form with Zod validation
- **API Communication**: Axios
- **UI Components**: Custom components built on Headless UI
- **Notifications**: React Hot Toast
- **Media Handling**: Native Web APIs (MediaStream, MediaRecorder)

## Project Structure

```
reactlyve-frontend/
├── public/            # Public assets
├── src/               # Source code
│   ├── components/    # Reusable components
│   │   ├── auth/      # Authentication components
│   │   ├── common/    # Common UI components
│   │   ├── dashboard/ # Dashboard components
│   │   ├── recipient/ # Recipient facing components
│   │   └── sender/    # Sender facing components
│   ├── context/       # Context providers
│   ├── hooks/         # Custom hooks
│   ├── layouts/       # Page layouts
│   ├── pages/         # Page components
│   ├── services/      # API services
│   ├── styles/        # Global styles
│   ├── types/         # TypeScript type definitions
│   ├── utils/         # Utility functions
│   ├── constants/     # Constants
│   ├── App.tsx        # Main app component
│   └── main.tsx       # Entry point
├── index.html         # HTML template
├── tailwind.config.js # Tailwind CSS configuration
└── package.json       # Project dependencies
```

## Getting Started

### Prerequisites

- Node.js 22.24.0 with its bundled npm matches CI. See `engines` in
  `package.json` for the supported Node versions.

### Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/spacecode-library/reactlyve-frontend.git
   cd reactlyve-frontend
   ```

2. Install dependencies:

   ```bash
   npm ci --include=dev
   ```

3. Create a `.env` file in the root directory with the following variables:

   ```
   VITE_API_URL=http://localhost:8000/api
   VITE_CLOUDINARY_LOGO_ID=Reactlyve_Logo_bi78md
  VITE_CLOUDINARY_LOGO_SCALE=0.3
   ```

   If `VITE_API_URL` is omitted, the app defaults to `https://api.reactlyve.com/api`.
   `VITE_CLOUDINARY_LOGO_ID` controls the Cloudinary overlay used in generated media.
  `VITE_CLOUDINARY_LOGO_SCALE` sets the watermark width relative to the asset (default: 0.3).

4. Start the development server:

   ```bash
   npm run dev
   ```

5. Visit `http://localhost:5173` in your browser

### Build for Production

Install dependencies (including dev dependencies) and run the production build. Even for production builds the TypeScript compiler relies on dev packages such as `@types/jest` and `@types/node`, so avoid using `--omit=dev` when installing:

```bash
npm ci --include=dev
npm run build
node scripts/check-serving.mjs
```

To serve the built app locally:

```bash
npm start
```

`npm start` runs the Node server that serves the built site and relays the
signed AcceptThis rotation POST to the API before static file handling.
Follow the [Render routing and verification steps](docs/acceptthis-routing.md)
before enabling automatic rotation. No AcceptThis credentials belong in this repo
or the frontend service's environment.

### Public campaign links and pricing

The [six-month launch guide](docs/organic-launch.md) contains the first post, captions, public links and a plan for recruiting testers without an advertising budget.

- `/occasions` lists message ideas from [occasions.ts](src/marketing/occasions.ts). Only the predefined idea ID travels through sign-in. Personal edits stay in the message editor.
- `/pricing` and the home page use [plans.ts](src/marketing/plans.ts). Free is self-service. Other options are assigned manually. Prices are indicative. Plan and billing enquiries go to billing@reactlyve.com, set in [contact.ts](src/components/constants/contact.ts). General support goes to support@reactlyve.com. Enquiries do not change an account or take payment.
- In **Admin → select a user → Manage plan**, confirm Free, Plus or Creator to set the base allowance, or choose Special Occasion to add one extra credit. Plan changes preserve current usage, role, older messages and unused credits. The separate limits editor creates a Custom plan. A monthly plan continues until an admin changes it.
- See the [admin plan picker](docs/ui/manage-plan.png) and [mobile one-off credit confirmation](docs/ui/grant-mobile.png) with a sample account.
- A sender with a credit can choose **Use a Special Occasion credit** on the Create page. It gives that one message 10 reaction starts, independently of the ordinary allowance. Retrying the same draft after an interrupted response reuses its request ID. Credits are never used automatically.
- [metadata.json](src/marketing/metadata.json) controls public page titles, descriptions and sitemap entries. Add an entry when adding an occasion.

After Vite builds, [the metadata script](scripts/generate-marketing-pages.mjs) writes HTML previews and routing rules to `dist`. Use `npm start` to serve the build. On other hosts, serve matching public HTML files before the SPA fallback. Check the raw HTML for `/occasions/birthday` contains its own title and canonical URL, and that `/view/example` has a generic preview with no canonical or private data.

### Running Tests

Execute the test suite using:

```bash
npm test -- --runInBand
npm run test:routing
npm run lint
npm audit
```

Jest sets `NODE_ENV=test` automatically when no environment is specified.
The custom test environment uses the installed jsdom directly so its HTML
parser can receive security updates independently of Jest.

## Key Components

### Authentication

Reactlyve uses Google OAuth through `/api/auth/google`. On `/login`, both
**Sign in with Google** and **Create account** explain the 18+ requirement and link
to the Privacy Notice before Google opens. The combined path identifies the user
first. New users go to `/signup`. Returning users go to `/auth/success`, which
restores a recognised destination from session storage when available.

After authentication and any required signup, the backend sets an **HTTP-only**
`token` cookie with `SameSite=Lax` and the `Secure` flag in production. The cookie is sent with
`fetch`/`axios` requests when `withCredentials` or `credentials: 'include'` is
enabled and is not accessible to client JavaScript. Use the `/auth/logout`
endpoint to clear this session cookie when signing out.

### Media Handling

The application uses native Web APIs to access the user's webcam and record video:

- `navigator.mediaDevices.getUserMedia()` - To access the webcam
- `MediaRecorder` - To record video

These are abstracted into custom hooks:

- `useWebcam` - Manages webcam access and permissions
- `useMediaRecorder` - Manages video recording

Vite bundles the installed FFmpeg core and WebAssembly binary as fingerprinted
assets. The sender and recipient load them from the frontend origin.
Update the FFmpeg packages together and verify a video conversion after upgrades.

The browser retains a retry ID and first-take marker per reaction link for
up to 30 days from the first attempt. The next app load removes expired
records. Existing records without a timestamp get a single 30-day window on
upgrade. The API remains responsible for enforcing link and reaction limits.

### Form Validation

All forms are validated using Zod schemas through React Hook Form:

```typescript
// Example validation schema
const messageSchema = z.object({
  message: z
    .string()
    .min(1, 'Message is required')
    .max(500, 'Message cannot exceed 500 characters'),
  hasPasscode: z.boolean().default(false),
  passcode: z.string().optional(),
});
```

## Development Guidelines

### Coding Standards

- Use TypeScript for all new code
- Follow the existing project structure
- Use functional components with hooks
- Keep components small and focused on a single responsibility
- Use custom hooks to abstract complex logic

### Commit Guidelines

- Use conventional commit messages: `feat:`, `fix:`, `chore:`, etc.
- Keep commits focused on a single change
- Reference issue numbers in commit messages when applicable

### Pull Request Process

1. Ensure your code passes all tests and linting
2. Update documentation to reflect any changes
3. Include screenshots for UI changes
4. Request review from at least one team member

## Common Issues and Troubleshooting

### Webcam Access

If you're having issues with webcam access during development:

- Ensure you're running the app over HTTPS or localhost
- Check browser permissions
- Try using an incognito/private window

### TypeScript Errors

Some common TypeScript errors and solutions:

1. **RefObject Type Errors**: For refs that start as null but will be populated later, use type assertion:

   ```typescript
   const videoRef = useRef<HTMLVideoElement>(null) as React.RefObject<HTMLVideoElement>;
   ```

2. **Event Handling**: When handling native events that TypeScript doesn't have complete types for:

   ```typescript
   const handleError = (event: Event) => {
     const errorEvent = event as any;
     console.error(errorEvent.error);
   };
   ```

3. **Missing Jest/Node Types**: If you encounter errors like `Cannot find type definition file for 'jest'` or `'node'`, ensure you've installed dependencies first. Use:
   ```bash
    npm ci --include=dev
   ```
   This installs all dev dependencies such as `@types/jest` and `@types/node` required for the TypeScript build. Avoid passing `--omit=dev` or `--production` when installing.

### API Integration

The application expects a backend API at `http://localhost:8000/api`. Ensure the backend server is running and accessible.

### Content Security Policy

Use `npm start` for production. The build writes security headers into
`dist/serve.json`, which the Node server applies to public pages, private
routes and the media worker. Other hosting setups must apply the same
headers. Vite preview does not exercise the production server.

HTML pages block framing and allow scripts only from this origin and the
AcceptThis SDK path. The media worker can compile WebAssembly without enabling
JavaScript string evaluation. Set `VITE_API_URL` at build time, using HTTPS
unless developing on loopback. Review the allowlist in
`scripts/generate-marketing-pages.mjs` when changing media or consent providers.

### AcceptThis

The synchronous guard in `index.html` runs before the embed and the React bundle.
Keep sign-in, reaction sessions and camera consent independent of optional cookies.
`ThemeProvider` uses the five-minute theme cookie only after AcceptThis reports a
saved, unexpired Functional choice. The cookie cannot outlast that choice.
Without it the toggle works in memory. To test withdrawal,
open **Cookie choices** in the footer, profile or policy navigation and turn off
Functional. The AcceptThis manager handles rejection and withdrawal directly.
If it cannot open, Reactlyve leaves choices untouched and offers browser guidance.

The managed site covers `reactlyve.com` and `www.reactlyve.com`. Its Analytics
switch allows AcceptThis to check the cookie inventory. When discovery is due,
the SDK reports cookie names and recognised service names only. Global Privacy
Control disables Analytics. Reactlyve has no separate visitor analytics tag.

After an AcceptThis change, copy the latest **Installation guide** into
`index.html`. Keep the embed revision separate from published document versions.
Update the expected installation in `scripts/check-serving.mjs` and run
`npm run build` then `node scripts/check-serving.mjs`. Check the rendered banner,
requests and storage in a clean browser as well. HTML checks cannot exercise
the hosted SDK, a withdrawal or an unavailable consent service.

#### Privacy requests and contact permissions

**Privacy requests** in the footer goes to `/privacy#privacy-requests`. Visitors
can email support or open Reactlyve’s [AcceptThis preference centre](https://acceptthis.co.uk/#preferences/3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb).
The link contains only the public site ID. Visitors enter their email on
AcceptThis and verify it with a one-time link. The request options remain
available if the published notice fails to load.

Keep the DNS verification in place. Even with new choices paused, verified
visitors can withdraw contact permissions and submit privacy requests. Review
and respond in **Privacy requests** in AcceptThis. Handle any corresponding
account or data changes in Reactlyve.

#### Optional signup emails

Deploy the backend first. Follow its [AcceptThis activation guide](https://github.com/D3Brooksster/reactlyve-backend/blob/main/docs/acceptthis.md)
and the [public receiver routing guide](docs/acceptthis-routing.md). All signup
credentials and the encryption key belong exclusively to the backend.
The frontend uses its existing Reactlyve API origin.

On a new signup, a separate credentialed `GET /api/auth/signup/preferences`
loads the current AcceptThis wording and versions. If unavailable, the boxes
stay hidden and signup continues. Email marketing, product updates and personalised
reminders (`reminders`) start unchecked when offered. Only an explicit selection adds `preferences: {form, privacy, choices}`
to the existing signup POST. Other configured purposes stay false. No browser
code supplies an email address or asserts email ownership.

The backend submits choices after account creation. Verified Gmail and Google
Workspace customers can continue immediately. Other customers confirm choices
via a one-time link within 15 minutes. A pending or failed confirmation leaves
the account usable. **Profile → Manage contact preferences** opens AcceptThis.
The backend checks the current reminders choice before each activity-based suggestion.
Email footer opt-outs and Brevo suppressions are enforced independently.

The optional **Email me when a reaction is ready to watch** setting applies to
all the sender’s messages. It appears in Profile and after creating a share link
when delivery is enabled. The setting uses authenticated GET and PUT requests to
`/api/auth/email-preferences`. It does not change marketing permissions.
See the [backend setup and verification guide](https://github.com/D3Brooksster/reactlyve-backend/blob/main/docs/engagement-email.md)
before enabling delivery. Keep all sending credentials on the backend.

#### Published policies and agreements

Edit the six English global policies in the [AcceptThis policy library](https://acceptthis.co.uk/#account/3b7e89a8-3c94-4bbd-a228-fb6d2475bdfb/library).
Publish Markdown there to update the hosted copies and the Reactlyve pages.
There are no policy bodies in the app bundle. The public API reads the published
article, version and date and caches the response for up to one minute. The
frontend sanitises the article and can display a labelled in-memory copy for up
to five minutes during a temporary outage. A 404 clears it. Exact edition links
such as `/terms?v=3` use a separate cache entry. Unavailable editions offer retry,
the matching AcceptThis source and support. A successful read stays on Reactlyve.
The external cookie manager controls its own policy links.

| Page | AcceptThis kind | Email matching |
| --- | --- | --- |
| /terms | terms | Signup and later reviews |
| /acceptable-use | acceptable | Signup and later reviews |
| /privacy | privacy | Off |
| /cookie-policy | cookies | Off |
| /ai-use | ai | Off |
| /subscription-terms | subscription | Paid plan and credit requests only |

The optional profile controls appear only when required agreement checks are
disabled. Viewing a policy never confirms it.

For a paid plan or credit, use the request link on `/pricing`. The signed-in
routes `/pricing/request/plus`, `/pricing/request/creator` and
`/pricing/request/special-occasion` check the current Subscription Terms via
`/api/auth/subscription-agreement`. The customer confirms the terms once per
edition and email matching setting. The backend saves the AcceptThis receipt
on their account. A standalone hosted confirmation cannot update that account.

The next step opens an email draft for the customer to send. Agree the order
separately in writing before activation in **Manage plan**. A paid activation,
upgrade or one-off credit requires a current receipt. If a receipt is missing,
send the customer the relevant request link and retry once they confirm.
Downgrades and billing questions do not require new confirmations.

**Create account** on the login page loads a challenge and the published versions
from `GET /api/auth/signup/prepare`. Both agreement boxes start empty. A POST
checks the selections and issues a short-lived launch ID. Only this ID goes on
the Google launch URL. A signed HTTP-only cookie binds the choices first to this
launch, then to OAuth state and finally to the pending signup. An ordinary sign-in
never inherits a previous attempt's choices.

For a new user `GET /api/auth/signup` returns outstanding versions and, when
applicable, a summary of choices already made. The user can cancel, choose
optional emails, or finish with **Create account**. Only the outstanding
agreements are submitted. The server checks the challenge and current versions
again and keeps each successful AcceptThis receipt before issuing a session.
For protected features the backend checks existing receipts and asks only for
missing or updated agreements. Changing email matching also prompts review. When required,
the backend supplies the account email to AcceptThis after the user explicitly
agrees. Profile access and sign-out remain available. Recording
and optional cookies remain separate.

At release, verify `ACCEPTTHIS_SIGNUP_POLICIES=terms,acceptable` on the backend
and check that both global English documents are published for Reactlyve.
Missing or incomplete production configuration, unavailable documents or missing
receipts prevent new accounts. Only explicit development and test environments
support a single Terms document or disabling the gate.

Before release, review the Cookie Policy and Privacy Notice in AcceptThis.
The published instructions refer to **Cookie settings**. The app uses
**Cookie choices** and **Privacy requests**. The new **Create account** flow
uses two additional short-lived HTTP-only cookies under `/api/auth`.
`signup_challenge` matches the form to the browser for up to ten minutes.
`signup_approval` carries signed policy choices for up to ten minutes per
stage. Neither signs the user in. Check the descriptions of the Google
handoff and agreement timing, and review the SDK's own policy links in the
hosted cookie manager and preference centre. These are controlled by
AcceptThis. The reader only displays the published article.

## Key Custom Hooks

### `useAuth`

Manages authentication state and provides login/logout functionality.

```typescript
const { user, isAuthenticated, login, logout } = useAuth();
```

### `useWebcam`

Manages webcam access, permissions, and streams.

```typescript
const { stream, videoRef, isLoading, error, startWebcam, stopWebcam, permissionState } =
  useWebcam();
```

### `useMediaRecorder`

Handles video recording from a MediaStream.

```typescript
const {
  status,
  recordedBlob,
  duration,
  startRecording,
  stopRecording,
  pauseRecording,
  resumeRecording,
} = useMediaRecorder({ stream });
```

### `useLocalStorage`

Persists state in localStorage with automatic syncing across tabs.

```typescript
const [theme, setTheme, removeTheme] = useLocalStorage('theme', 'light');
```

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the project
2. Create your feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add some amazing feature'`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

## Acknowledgments

- [Headless UI](https://headlessui.dev/) for accessible UI components
- [Tailwind CSS](https://tailwindcss.com/) for styling
- [React Hook Form](https://react-hook-form.com/) for form handling
- [Zod](https://github.com/colinhacks/zod) for validation
- [React Router](https://reactrouter.com/) for routing
- [Heroicons](https://heroicons.com/) for icons

---

© 2025 Reactlyve Team. All rights reserved.
