# Birthday surprise pilot and device test sheet

Prepared 1 January 2027. No physical-device results or participant invitations yet. Use an isolated, approved test environment and disposable clips. No production links, private birthday videos or addresses in the test log.

## How a link is used

Opening a link, entering the passcode and previewing the camera do not start a reaction. The recipient must request the preview, provide their name and choose the separate recording and automatic sharing checkbox. The attachment must load before Start Reaction becomes available. Cookie choices and email permissions are independent.

During the existing five-second countdown a short recording stays in memory. The app requires live, enabled, unmuted video and audio, a completed recorder sample with both track descriptors and media data, and the real recorder's start event. It discards the sample and sends only a readiness flag alongside the normal first-take request. The API requires both flags on new one-time starts and serialises redemption with quota accounting. The browser shows the message only after a successful response. No new prompt or extra confirmation is required.

This tests a browser's ability to encode both tracks. It cannot verify intelligible speech, guarantee subsequent capture or prove device state to the server. An instrumented client can assert readiness. The browser already receives the message for attachment preloading, so visual reveal is a UI boundary. A slow claim consumes part of the recording time. If the server commits and the response is lost, a new start is deliberately refused. Record such cases as pilot failures. A sender may decide to issue a separate link after investigation.

If capture stops while the server is acknowledging a start, the app discards the pre-reveal recording and keeps the surprise hidden. A confirmed claim remains spent. After reveal, hiding the page or losing an input stops capture and preserves any usable partial first take.

An interrupted upload can be retried with the same bytes and reaction ID **in the original tab**. Keep the tab open until confirmation. A closed tab, OS eviction or refresh loses the in-memory recording. Local storage keeps only the existing opaque retry ID, started flag and expiry for up to 30 days. Do not add persistent recordings or clear storage to force another take.

## Browser checks

[WebKit's recording guide](https://webkit.org/blog/11353/mediarecorder-api/) describes MP4 with H.264/AAC. Test actual capabilities, including WebM on newer browsers. [A positive format check](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static) can still precede a recorder failure. [Chunk timing](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/dataavailable_event) can change when Safari pauses capture or Chrome on Android locks the screen. Verify the complete stopped clip. Browser emulation cannot validate permissions, hardware, thermal throttling, interruptions or audible playback.

Use real devices over HTTPS. Start with current and previous supported iOS Safari on two iPhones, current Chrome on a recent Android and an older or lower-memory Android. Add desktop Chrome and Safari as controls. Test portrait first, landscape once, and at least one link opened from a messaging app on each platform. For unsupported in-app browsers copy the complete link into the system browser. Keep the passcode separate.

For each run log only run ID, app revisions, model, OS and browser versions, connection, case, result, time to reveal, time to upload confirmation, and redacted failure stage. Use synthetic names, a moving clock or hand and a spoken number. Never capture a participant's screen, passcode, private URL, network body or face as evidence.

| Case | Action and required outcome |
| --- | --- |
| D1 · Before consent | Open twice, try a wrong then correct passcode and decline cookies. No unsolicited camera prompt, reveal, notification, redemption or allowance use. Test a bad attachment, then retry. No start until ready. |
| D2 · Preview | Deny either input, delay the permission prompt past timeout, close while pending, grant late, try a busy camera, cancel preview, then allow both. Check device indicators turn off on exit. Recover without losing the link. Preview is inline, muted and correctly oriented. Unchecked consent and empty name block start. |
| D3 · Failed check | Simulate missing recorder, unsupported format, missing/muted mic, empty clip, actual start error, blocked storage, screen lock or app switch during countdown. No init, reveal, upload, quota or used marker. Return to the original link and succeed after correction. |
| D4 · Normal take | Use text, image and video messages, a 10-second and 30-second take, passcode on and off. Tap Start twice. Confirm a single countdown, single init, single reveal and recording indicator. Check play and volume controls if video autoplay is blocked. Listen for the spoken number in local review and sender playback. Check orientation, start, end, sync, duration and absence of the test clip. |
| D5 · Connection loss | Drop the connection before init, then separately after the server commits but before response. Pre-commit retry retains the ID. Post-commit has no fresh take. Record surprise lost or recording time lost to latency. Test simultaneous tabs on the same one-time link. Only one may reveal and spend quota. |
| D6 · Upload recovery | Go offline during upload and again after storage before acknowledgement. Keep tab open. Back navigation warns where supported. Play locally, reconnect, tap Retry twice. Verify one stored reaction, same ID and hash, one quota charge, no replacement or retake. Force different bytes in an isolated API test and expect conflict. |
| D7 · Interruptions | On synthetic takes only, rotate, switch apps, lock screen, simulate a call and try low power or low storage. Verify no second claim or silent success on missing output. Test the large-clip compression timeout and original fallback. Verify both devices release after recording or failure. Note any failed or partial take. |
| D8 · Afterward | Reopen used link and try another browser. No second take. Check pending moderation, rejection and approved playback in the sender dashboard. Test opt-out and opt-in with a fake mail transport. Confirm no notification before playable status and at most one eligible alert. Exercise sender deletion, queue retries and the approved media disposal process. |

Require D1–D8 on both mobile families before pilot. Record each outcome as untested, pass or fail. Stop on any privacy breach, premature consumption, duplicate, missing audio/video or failed same-tab recovery. Fix and repeat the affected case and normal flow on both families.

## Five pairs, one birthday surprise each

Recruit five independent pairs of consenting adults. Explain the recording, automatic delivery, one take, local check, decline option, retention and sender's access before participation. Keep only the birthday content a surprise. Use non-sensitive greetings, avoid bystanders, and agree no downloading or onward sharing. Provide an alternative ordinary birthday greeting if anyone declines. Do not pressure anyone to retry or replace a decline with a positive result.

| Pair | Recipient | Message and context | Status |
| --- | --- | --- | --- |
| B1 | Recent iPhone, Safari | Short text over Wi-Fi, direct one-time link | Unsent |
| B2 | Android, Chrome | Photo over mobile data, messaging app handoff | Unsent |
| B3 | Older iPhone, Safari | Short spoken video, passcode shared separately | Unsent |
| B4 | Lower-memory Android, Chrome | Text and passcode, mobile data | Unsent |
| B5 | Another iPhone or Android | Short birthday video, sender on opposite platform | Unsent |

1. The release owner confirms deployment approval, passing device tests, privacy/retention wording, recovery and deletion evidence and a named support contact. Use the dashboard for results. Keep optional email off for pilot accounts until the separate Brevo and AcceptThis checks pass. Avoid unrelated provider or account-wide changes.
2. Start B1 and B2 individually. A sender creates a single-use link and shares it privately at the recipient's chosen time. No group chats, tracking links or public posts. The observer asks for feedback afterward and does not watch or record the reaction. Review each outcome before B3–B5. Use only synthetic trials for forced interruptions.
3. Ask each recipient whether they knew who would see the clip, whether they felt free to decline, where they hesitated and whether they needed help. Ask the sender if exactly one complete playable reaction appeared. Record coded outcomes, retries and time to confirmation. Treat declines separately. Pause immediately for a privacy issue, accidental use, unintended mail, duplication, lost clip or uncertainty about consent.
4. Proposed progression gate: five consenting starts with five unique playable videos, both tracks present, zero accidental uses, unexpected emails or privacy incidents, and at least four unassisted completions. Fewer starts means insufficient evidence. Five successes justify a limited next review only. After review, remove pilot media on the agreed schedule (propose within seven days, sooner on request), confirm cleanup, and retain only anonymous findings.

## Rehearsal and release order

For the optional Chromium smoke test, build locally with `VITE_API_URL=/api`. Set `PLAYWRIGHT_CORE_PATH` to an installed Playwright Core package if it is outside this project and run `node scripts/check-recipient.mjs` with its matching Chromium. All browser requests are intercepted. Rebuild with the intended API base for any release.

After explicit deployment approval, roll out the frontend first. Confirm new clients send readiness after the local check. Then roll out the API guard. Stale tabs must reload before starting. Never refresh a tab holding an unsent take. On a regression pause invitations, retain upload-by-ID access and use a known compatible version. Do not remove the guard or reset consumed links as a workaround.
