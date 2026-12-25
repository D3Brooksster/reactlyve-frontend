import MainLayout from '../layouts/MainLayout';

export default function CookiePolicyPage() {
  return (
    <MainLayout>
      <article className="policy">
        <h1>Cookie Policy</h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Last updated 25 December 2026
        </p>
        <p id="what-are-cookies">
          Cookies are small pieces of information your browser saves and sends back to a website.
          Reactlyve needs cookies for sign-in. With your permission, we also use a cookie to
          remember your display preference. We use browser storage to remember where to take you
          after sign-in and whether you’ve started a reaction.
        </p>

        <h2 id="why-do-we-use-cookies">Which cookies does Reactlyve use?</h2>
        <dl className="space-y-5">
          <div>
            <dt className="font-semibold">
              Display preference (<code>theme</code>)
            </dt>
            <dd>
              If you allow functional cookies, we remember your choice of light or dark mode for
              five minutes. Without permission, we start with your device’s setting. You can still
              switch modes, but your choice only lasts until you reload or close the page.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">
              Google sign-in check (<code>oauth_state</code>)
            </dt>
            <dd>
              This cookie matches the response from Google to the sign-in request you started. It
              expires after ten minutes or is cleared when the check succeeds.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">
              Signed-in account (<code>token</code>)
            </dt>
            <dd>
              This cookie identifies your account when you use signed-in features. It lasts up to
              seven days and is cleared when you sign out.
            </dd>
          </div>
        </dl>

        <h2 id="browser-storage">What else does my browser remember?</h2>
        <p>
          <strong>Cookie choices.</strong> AcceptThis uses local storage in this browser to
          remember your choices for up to 13 months. The record includes a random receipt ID,
          the policy version, your region, the date you made your choices and the expiry date.
        </p>
        <p>
          <strong>After sign-in.</strong> We use session storage in this tab to remember which
          Reactlyve page you requested. We remove that entry when we read it after sign-in.
        </p>
        <p>
          <strong>When you start a reaction.</strong> We use local storage to save a session ID and
          whether you’ve started a reaction for that message and link. This helps us recognise
          retries and limit you to one take. This entry has no set expiry. It contains no video or
          audio.
        </p>
        <p>
          You can replay your recording while the original page stays open. Reactlyve automatically
          uploads the recording to share it with the sender. Clearing browser data won’t remove a
          recording that’s already been uploaded.
        </p>

        <h2 id="other-services">Which other services are involved?</h2>
        <p>
          AcceptThis displays the cookie banner and records a receipt when you make or change
          your choices. The receipt includes your choices, any withdrawal of consent, the receipt
          ID, your region and language, and the policy version.
        </p>
        <p>
          If you sign in, you also visit Google. Google may use its own cookies or browser storage.
        </p>

        <h2 id="how-can-i-control-cookies">How can I manage my browser data?</h2>
        <p>
          Select <strong>Cookie settings</strong> in the footer at any time to change your choices.
          If you turn off functional cookies, we delete the theme cookie.
        </p>
        <p id="how-can-i-control-cookies-on-my-browser">
          Use your browser’s privacy settings to block or clear cookies and site data. Blocking
          cookies may prevent sign-in or reset your display preference. If local storage is
          unavailable, you won’t be able to start a reaction.
        </p>
        <p>
          You can find instructions for{' '}
          <a href="https://support.google.com/chrome/answer/95647?hl=en">Chrome</a>,{' '}
          <a href="https://support.microsoft.com/en-us/microsoft-edge/delete-cookies-in-microsoft-edge-63947406-40ac-c3b8-57b9-2a946a29ae09">
            Edge
          </a>
          ,{' '}
          <a href="https://support.mozilla.org/en-US/kb/enhanced-tracking-protection-firefox-desktop">
            Firefox
          </a>
          , <a href="https://help.opera.com/en/latest/web-preferences/">Opera</a> and{' '}
          <a href="https://support.apple.com/guide/safari/manage-cookies-and-website-data-sfri11471/mac">
            Safari
          </a>
          .
        </p>

        <h2 id="where-can-i-get-further-information">Updates and questions</h2>
        <p id="how-often-will-you-update-this-cookie-policy">
          We may update this policy when our use of cookies or browser storage changes. We’ll
          communicate changes that materially affect your rights or the purpose of a cookie on our
          website.
        </p>
        <p>
          Read our <a href="/privacy">Privacy Policy</a> or contact{' '}
          <a href="mailto:support@reactlyve.com">support@reactlyve.com</a> with questions.
        </p>
      </article>
    </MainLayout>
  );
}
