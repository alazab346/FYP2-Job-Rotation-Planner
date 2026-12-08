import { LegalPageLayout, Section } from "./LegalPageLayout";

export function CookiePolicyPage() {
  return (
    <LegalPageLayout title="Cookie Policy" lastUpdated="December 9, 2026">
      <p>
        This Cookie Policy explains how the Job Rotation &amp; Multi-Skill Development Planner
        (the "Platform") uses cookies and similar browser storage technologies. This policy
        should be read alongside our <a href="/privacy" className="text-primary underline">Privacy Policy</a>.
      </p>

      <Section title="1. What are cookies?">
        <p>
          Cookies are small data files stored on your device by your web browser. They enable
          the Platform to maintain your session and remember certain preferences. This Platform
          also uses browser storage APIs (localStorage and sessionStorage) for specific functional
          purposes described below.
        </p>
      </Section>

      <Section title="2. Cookies used by this Platform">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="py-2 pr-4 font-semibold">Name</th>
                <th className="py-2 pr-4 font-semibold">Type</th>
                <th className="py-2 pr-4 font-semibold">Purpose</th>
                <th className="py-2 pr-4 font-semibold">Duration</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b">
                <td className="py-2 pr-4 font-mono text-xs">jrp_session</td>
                <td className="py-2 pr-4">Essential (httpOnly)</td>
                <td className="py-2 pr-4">
                  Authenticates your sign-in session. Contains a signed JWT token with your user ID
                  and session version. Cannot be read by JavaScript (httpOnly flag).
                </td>
                <td className="py-2 pr-4">8 hours</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3">
          <strong>This Platform uses only one cookie</strong>, and it is strictly essential for
          authentication. No analytics, advertising, tracking, or third-party cookies are set.
        </p>
      </Section>

      <Section title="3. Browser storage (localStorage and sessionStorage)">
        <p>
          In addition to the session cookie, the Platform uses browser storage for the following
          functional purposes:
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="py-2 pr-4 font-semibold">Storage</th>
                <th className="py-2 pr-4 font-semibold">Purpose</th>
                <th className="py-2 pr-4 font-semibold">Scope</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b">
                <td className="py-2 pr-4">localStorage</td>
                <td className="py-2 pr-4">
                  Stores sign-in rate-limit cooldown timers (per Login ID) so the countdown
                  persists across page refreshes and tabs.
                </td>
                <td className="py-2 pr-4">Per browser, persistent until cleared</td>
              </tr>
              <tr className="border-b">
                <td className="py-2 pr-4">localStorage</td>
                <td className="py-2 pr-4">
                  Records your cookie-consent choice so the banner is not shown again.
                </td>
                <td className="py-2 pr-4">Per browser, persistent until cleared</td>
              </tr>
              <tr className="border-b">
                <td className="py-2 pr-4">sessionStorage</td>
                <td className="py-2 pr-4">
                  Holds temporary password-recovery state (Login ID, email address, code
                  request timestamps) during the forgot-password flow. Cleared when the tab closes.
                </td>
                <td className="py-2 pr-4">Current tab only, cleared on close</td>
              </tr>
              <tr className="border-b">
                <td className="py-2 pr-4">sessionStorage</td>
                <td className="py-2 pr-4">
                  Stores a one-time Login ID change notice when an Administrator renames
                  their own Login ID.
                </td>
                <td className="py-2 pr-4">Current tab only, cleared on close</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3">
          None of this stored data is transmitted to third parties. All items are used exclusively
          for Platform functionality.
        </p>
      </Section>

      <Section title="4. Third-party requests">
        <p>
          The Platform makes one external request to a third-party service:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Google Fonts</strong> (<code>fonts.googleapis.com</code>) — Loads the
            Libre Baskerville, DM Sans, and Manrope typefaces for the interface. Google may
            receive your IP address and browser metadata through this request. Google states
            that font requests are not logged or used for tracking. See{" "}
            <a
              href="https://developers.google.com/fonts/faq/privacy"
              className="text-primary underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google Fonts Privacy
            </a>.
          </li>
        </ul>
        <p>
          No other third-party scripts, analytics, or advertising services are loaded by the Platform.
        </p>
      </Section>

      <Section title="5. Managing cookies and storage">
        <p>You can manage cookies and browser storage through the following methods:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Cookie consent banner</strong> — When you first visit the Platform, a
            banner lets you accept all cookies or choose essential-only. Your choice is
            remembered in your browser. To reset it, clear the site data for this Platform
            in your browser settings; the banner will reappear on your next visit.
          </li>
          <li>
            <strong>Browser settings</strong> — Most browsers allow you to block or delete
            cookies and clear storage through their privacy settings.
          </li>
        </ul>
        <p>
          Note: Blocking the essential session cookie (<code>jrp_session</code>) will prevent
          you from signing in to the Platform.
        </p>
      </Section>

      <Section title="6. Changes to this policy">
        <p>
          We may update this Cookie Policy to reflect changes in our use of cookies or
          applicable law. The "Last updated" date at the top indicates the most recent revision.
        </p>
      </Section>

      <Section title="7. Contact">
        <p>
          For questions about this Cookie Policy, contact:{" "}
          <a href="mailto:alazabmohammed00@gmail.com" className="text-primary underline">alazabmohammed00@gmail.com</a>.
        </p>
      </Section>
    </LegalPageLayout>
  );
}
