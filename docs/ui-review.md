# Reactlyve UI review

The critical moment is opening a surprise. A recipient needs to know who will receive the recording, when it starts and whether it sends automatically. A sender needs to know which link to share and where the reaction will appear.

![Reactlyve homepage on desktop](ui/homepage.webp)

[Mobile homepage](ui/homepage-mobile.webp) · [Mobile dashboard with sample messages](ui/dashboard-mobile.webp)

## What changed

| Journey | Revision |
| --- | --- |
| First visit | A birthday example demonstrates the message and the reaction without signing in or requesting device access. |
| Sign-in | Create returns to the editor after Google sign-in when session storage is available. Only recognised app destinations are accepted. |
| Create and share | Content and recording settings sit side by side on larger screens and stack on phones. Passcodes travel separately from shared links. Reusable and one-time links are labelled. |
| Open a surprise | The recipient can decline before enabling the camera and microphone. They see the duration, automatic delivery notice, preview and countdown. A failed upload can be retried while the page stays open. |
| Manage messages | The dashboard distinguishes a failed load from an empty inbox. Message actions, QR codes, playback controls and confirmation dialogs work in the smaller layout. |
| Shared interface | One responsive header replaces overlapping navigation. Light and dark themes share the same typography, controls, focus treatment and status colours. |

## Recording and link rules

- Choose **One-time only** when a genuine first reaction matters. Send a separate URL to each person and send any passcode separately. The first successful start uses that URL, including during the countdown. A link preview, passcode prompt or camera preview leaves it available.
- **Reusable** is still the default. The browser remembers when the recipient starts. Another browser, device or cleared storage can look like a new visitor. Anonymous reusable links cannot enforce a limit per person across devices.
- The recorder sends the first clip automatically. The recipient can replay it in the original tab and retry that same clip if delivery fails. The server refuses a replacement. Closing the tab before upload completes can lose the clip. The sender retains deletion controls.
- **Opened** means a recording session began. **Processing** means a video arrived and is awaiting review. **Ready to watch** means it can be played. **Video unavailable** indicates a rejected recording. A reply without a video is counted separately. Refresh the dashboard to check progress.

## Policy and Google signup checks

See **Create account** on [desktop](ui/google-signup.png) and the
[mobile panel with keyboard focus](ui/google-signup-mobile.png). The screenshots
use sample versions from local tests. The running app reads the current versions
from the backend.

Local Chromium checks used the production build with simulated provider and API
responses. At 390 pixels, opening a linked edition with Enter preserved the
original tab and its checked box. Both Google paths returned to the selected
paid plan. A new user could cancel or leave all optional emails off. A returning
user with current receipts skipped signup. Confirming the Subscription Terms
only made an email draft available.

At 320 pixels, all six policy pages fit without horizontal scrolling. Checks
covered an unavailable edition, both signed-out privacy actions, and opening
Cookie choices with the keyboard after the manager became available. A guest
could preview simulated camera and microphone input, select the separate
recording agreement, turn off both tracks and decline without an upload.

## Remaining device checks

Use a staging account, Safari on a physical iPhone and Chrome on a physical Android device. On each phone, open a passcode-protected one-time link through a messaging app. Deny permission, retry, cancel the preview, then consent and start. Check that the surprise appears only after the countdown. Interrupt the connection during upload and retry in the same tab. Confirm playback with sound and exactly one complete reaction in the dashboard. Open the same URL on the other phone and verify it has expired. Check that native sharing omits the passcode.

## Verification scope

I checked the interface in Chromium at widths from 320 to 1360 pixels in light and dark modes. I used local API responses and a simulated Google redirect. The recording check used Chromium’s simulated camera and microphone, including cancelling the preview, restarting it, confirming consent and completing the countdown. At 390 pixels wide the production bundle showed playback after a simulated HTTP 503. The retry sent the same video bytes. Reloading prevented another recording.

Production authentication, email and native sharing, real media processing, consent management scripts and cross-device delivery still need a staging check. No production messages or recordings were sent.

## Visual assets

The [new vector mark](../public/reactlyve.svg) follows the camera and smile in the [original logo](../public/vite.svg). The raspberry palette is a proposed change. Confirm the colour against any existing brand guidelines and the video watermark before release. DM Sans is served locally with its [licence](../public/fonts/DM-Sans-LICENSE.txt).

The two illustrative portraits were created with the built-in image generation tool and exported as WebP. Both are examples. Neither depicts a user submission.

<details>
<summary>Image generation prompts</summary>

**[Recipient portrait](../public/reaction.webp)**

Candid editorial lifestyle photograph, portrait orientation 4:5. Frame from a loved one's video message reaction. A joyful 27-year-old woman with light brown skin, dark curly hair in a messy high bun with loose curls, small gold hoop earrings, in a soft cream knitted sweater, reacts with the most genuinely delighted wide open smile, laughing in disbelief at wonderful surprise news, both palms lightly touching the sides of her cheeks. She's looking into the lens, expressive brown eyes, smile lines. Head and shoulders medium close-up with breathing room, centered, both hands visible. Sunlit cozy modern apartment, soft focus warm beige wall, blurred houseplant and wooden shelf behind her. Beautiful soft natural window light from left. Warm analog film colors, realistic skin and hands, spontaneous, full bleed high quality photograph. No phone or laptop in shot, no graphics, text, borders, or UI.

**[Birthday message](../public/birthday.webp)**

Square full-bleed candid photo from a joyful homemade birthday video. A smiling, handsome young adult man with tousled wavy dark hair and a short beard, wearing a slightly crooked blue striped cone party hat and a pale blue denim shirt over a white tee. He holds out a small round white frosted birthday cake with a few lit colorful candles, looking directly into the camera, exuberant grin. Face in upper middle, cake just below his chin in lower middle of frame. Centered chest-up portrait. Festive muted teal-blue wall with colorful out of focus party bunting behind him. Natural afternoon light. Warm highlights, realistic candid editorial photography with authentic human expression. No text, numbers, graphics, borders, screens, or watermark.

</details>
