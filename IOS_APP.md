# Getting Show Finder onto an iPhone

This document records the options considered for turning Show Finder into an iPhone app, and the decision made. It's a companion to `DEPLOYMENT.md` (which covers hosting the app on the open web) — this doc is specifically about the native-app layer on top of that.

## Options considered

| Option | Cost | Requires a Mac? | What you get | Main downside |
|---|---|---|---|---|
| **PWA** ("Add to Home Screen") | Free | No | Once the API is hosted, Safari can install the site as a home-screen app: own icon, full-screen, no browser chrome. Zero Apple account needed. | Not a "real" app — no App Store presence, limited native device APIs, iOS is stricter than Android about background/offline behavior for web apps. |
| **Native via Capacitor + free Apple ID** | Free | Only for the build step, and that can run on free-tier cloud CI (no Mac to own) | Wraps the existing React client in a real installable `.app`, bundling the UI locally and calling the hosted API over the network. | Apple's free-tier signing makes installs expire every **7 days** — the app has to be re-sideloaded periodically from a PC. |
| **Native via Capacitor + paid Apple Developer Program** | $99/year | Same as above | Same native app, but distributed via **TestFlight** — builds last 90 days, no weekly resign hassle, and it leaves the door open to a real App Store release later. | Ongoing annual cost. |

## Decision made

**Native via Capacitor, signed with a free Apple ID.**

- Chosen over the PWA option because the goal is a genuinely installable app, not a bookmarked website.
- Chosen over the paid Apple Developer Program to avoid the $99/yr recurring cost, explicitly accepting the 7-day resign cycle as the tradeoff — the app will need to be reconnected to a PC (via Sideloadly) and reinstalled roughly weekly.
- The user is on Windows, so the plan avoids assuming Mac ownership: the one Mac-only step (compiling/signing the iOS build) runs on a free-tier macOS cloud runner (GitHub Actions or Codemagic) rather than local hardware, and the sideload step itself uses Sideloadly, which runs on Windows.

## Why this doc exists

So the tradeoff — free, but with a recurring 7-day resign chore — is written down somewhere durable rather than left in a chat transcript. If this gets annoying later, the fix is a known, cheap pivot: pay for the Apple Developer Program and re-sign the *same* Capacitor project for TestFlight or the App Store. No architectural rework is needed to make that switch; see "Future option" in the implementation plan.

## Architecture note

The iPhone app only needs the **server/API** from the Render + Neon setup in `DEPLOYMENT.md`. Capacitor bundles the built client (`client/dist`) directly inside the native app — TMDB/OMDb keys stay server-side exactly as they do today.

## Project layout

Capacitor is added **inside the existing `client/` workspace** (`client/capacitor.config.ts`, `client/ios/`) rather than a separate `show-finder-ios` project. It wraps the same `client/dist` build the web app already produces, so there's one client codebase, not two kept in sync — the web app's build/deploy path is completely unaffected by this addition.

## Research findings (2026-11-01)

**Status: on hold. None of this has been started** — there's no Capacitor package or `client/ios/` folder yet. Hosting comes first.

### Required code changes

The app runs from `capacitor://localhost`, which is a different origin from the hosted server. Same-origin hosting doesn't help here, and [forum reports](https://forum.ionicframework.com/t/capacitor-ios-cookie-authentication-capacitor-http/237748/10) describe unreliable cookie auth on iOS, with [some suggesting avoiding cookies in Capacitor](https://forum.ionicframework.com/t/cookie-based-authentication-for-ios-for-ionic-react-capacitor/197277). These are anecdotal and haven't been tested against this app.

1. **Token auth** — the website keeps its cookie; the app sends a token instead.
   - `server/src/middleware/requireAuth.ts` only reads the cookie, so it needs to accept an `Authorization` header too.
   - The four places that issue a token (two in `server/src/routes/auth.ts`, two in `server/src/routes/profiles.ts`) must also return it, including on profile switches.
   - `apiFetch` in `client/src/api/client.ts` stores the token and sends it.
2. **CORS** — add `capacitor://localhost` to the allowlist from `DEPLOYMENT.md`.
3. **API address** — the app needs a separate build with the full Render URL as `VITE_API_URL`, while the website keeps an empty one.
4. **Project setup** — add Capacitor inside `client/`, plus the GitHub Actions build. The repo is public, so [macOS runner minutes should be free](https://merginit.com/blog/20062026-free-cicd-comparison).

### Suggested order

1. Host the website and confirm it works in Safari on a phone.
2. Add token auth and test it.
3. Add Capacitor and the cloud build, then install on the phone.

### Render's wake-up delay

The app opens instantly because its screens are on the phone, but data can still take about a minute after the server has been idle. The app needs a clear loading state. A paid Render plan would remove the wait.

### Free vs. paid for a solo pilot

The decision above stands: start free, and pay only if the app is still in use after a couple of weeks. The website, hosting and token auth are the same either way, so no work is lost by waiting.

| | Free Apple ID | Paid + TestFlight |
|---|---|---|
| App keeps working for | 7 days | [90 days per build](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/) |
| Renewing it | Reinstall from a PC with Sideloadly | Upload a new build from CI, update in the TestFlight app |
| PC or cable needed | Yes, every time | No |
| Apple review | None | [None for internal testers](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/) |
| Who sees it | Only you | Only you — not published to the App Store |
| Cost | Free | [$99/year](https://developer.apple.com/programs/enroll/) |

- **Free limits:** free accounts are [reportedly capped at 3 sideloaded apps](https://sideloadly.io/faq), which isn't confirmed by Apple.
- **Paid adds CI signing work:** CI has to sign the app and upload it to TestFlight, using an Apple certificate, a provisioning profile and an App Store Connect API key stored as GitHub secrets. Creating those from Windows with command-line tools is expected to work but is untested. [Paid services](https://capawesome.io/integrations/ios/) can handle signing if that gets painful.
- **Enrollment:** Apple [requires a legal name, two-factor authentication and a street address](https://developer.apple.com/programs/enroll/), not a P.O. box. Paying with someone else's card can delay it. No official approval time was found and forum reports vary widely, so enroll a little before it's needed.
- **Renewal:** membership [can auto-renew](https://developer.apple.com/help/account/membership/program-enrollment/) depending on how you enroll. Apple's pages don't say what happens to TestFlight builds after a lapse; assume the app stops working at some point.

### Shortcut ruled out

Capacitor's `server.url` setting could load the hosted site inside the app, so cookies would work with no auth changes. But [it's meant for live reload, not production](https://forum.ionicframework.com/t/capacitor-server-url/240196), and App Store review is a reported risk. It also gives up the instant-opening screens.
