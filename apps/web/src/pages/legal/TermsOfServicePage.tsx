import { LegalPageLayout, Section } from "./LegalPageLayout";

export function TermsOfServicePage() {
  return (
    <LegalPageLayout title="Terms of Service" lastUpdated="[EFFECTIVE_DATE]">
      <p>
        These Terms of Service ("Terms") govern your use of the Job Rotation &amp; Multi-Skill
        Development Planner (the "Platform") operated by <strong>[COMPANY_LEGAL_NAME]</strong>{" "}
        ("we", "us", "our"). By accessing or using the Platform, you agree to be bound by these Terms.
      </p>

      <Section title="1. Platform description">
        <p>
          The Platform is an internal workforce-planning tool designed for HICOM Engineering. It supports
          competency assessment, gap analysis, training and job-rotation planning, supervisor review,
          and execution tracking. This deployment is an academic pilot project (FYP2, CCC3013 Group 12).
        </p>
      </Section>

      <Section title="2. Eligibility and accounts">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            The Platform is available to authorised personnel of [COMPANY_LEGAL_NAME] who have been
            assigned an account by an Administrator, or who have self-registered through the approved
            registration process.
          </li>
          <li>
            You are responsible for maintaining the confidentiality of your login credentials. Do not
            share your password or allow others to access the Platform under your identity.
          </li>
          <li>
            Notify an Administrator immediately if you suspect unauthorised access to your account.
          </li>
        </ul>
      </Section>

      <Section title="3. User roles and responsibilities">
        <p>The Platform assigns one of three roles, each with distinct permissions:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Administrator</strong> — Manages users, roles, permissions, master data,
            system configuration, and privacy requests. Administrators are trusted with full
            system access and must handle personal data responsibly.
          </li>
          <li>
            <strong>Supervisor</strong> — Reviews and decides on training and rotation
            recommendations, manages assessments, and oversees execution. Supervisors may access
            workforce data within their scope of responsibility.
          </li>
          <li>
            <strong>Employee</strong> — Views their own competency profile, assigned actions,
            and personal progress. Employees can update their account profile and submit privacy
            requests.
          </li>
        </ul>
      </Section>

      <Section title="4. Acceptable use">
        <p>When using the Platform, you agree to:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Use the Platform only for its intended workforce-planning purposes.</li>
          <li>Provide accurate information in assessments, decisions, and profile details.</li>
          <li>Respect the confidentiality of other employees' competency and performance data.</li>
          <li>Not attempt to circumvent access controls or permissions.</li>
          <li>Not use automated tools, scripts, or bots to access the Platform without authorisation.</li>
          <li>Not attempt to extract, scrape, or bulk-download data from the Platform.</li>
          <li>Report security vulnerabilities or data breaches to an Administrator promptly.</li>
        </ul>
      </Section>

      <Section title="5. Intellectual property">
        <p>
          The Platform software, design, branding, and documentation are the intellectual property
          of [COMPANY_LEGAL_NAME] and the development team (FYP2, CCC3013 Group 12). You may not
          copy, modify, distribute, or create derivative works of the Platform without written
          permission.
        </p>
        <p>
          Workforce data entered into the Platform (competency records, assessments, decisions)
          belongs to [COMPANY_LEGAL_NAME]. Individual users retain no intellectual property
          rights over aggregate planning data.
        </p>
      </Section>

      <Section title="6. Data and privacy">
        <p>
          Your use of the Platform is also governed by our{" "}
          <a href="/privacy" className="text-primary underline">Privacy Policy</a>, which
          describes how we collect, use, store, and protect your personal data. By using the
          Platform, you acknowledge that you have read and understood the Privacy Policy.
        </p>
      </Section>

      <Section title="7. Availability and modifications">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            We aim to keep the Platform available but do not guarantee uninterrupted access.
            Maintenance, updates, or unforeseen circumstances may cause temporary downtime.
          </li>
          <li>
            We reserve the right to modify, suspend, or discontinue any part of the Platform
            with reasonable notice where practicable.
          </li>
          <li>
            As an academic pilot, the Platform is provided on an "as-is" basis and may undergo
            changes during the pilot period.
          </li>
        </ul>
      </Section>

      <Section title="8. Limitation of liability">
        <p>
          To the fullest extent permitted by applicable law:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            The Platform is provided "as is" and "as available" without warranties of any kind,
            whether express or implied, including fitness for a particular purpose.
          </li>
          <li>
            [COMPANY_LEGAL_NAME] shall not be liable for any indirect, incidental, special, or
            consequential damages arising from your use of the Platform.
          </li>
          <li>
            Planning recommendations generated by the Platform are decision-support tools, not
            binding instructions. Final workforce decisions rest with authorised personnel.
          </li>
        </ul>
      </Section>

      <Section title="9. Account termination">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Administrators may deactivate accounts at any time for operational reasons or policy
            violations. Deactivation immediately revokes all active sessions.
          </li>
          <li>
            Upon account deactivation, your personal data is handled in accordance with the{" "}
            <a href="/privacy" className="text-primary underline">Privacy Policy</a> retention
            schedule.
          </li>
        </ul>
      </Section>

      <Section title="10. Governing law">
        <p>
          These Terms are governed by the laws of [GOVERNING_JURISDICTION]. Any disputes arising
          from or in connection with these Terms shall be subject to the exclusive jurisdiction
          of the courts of [GOVERNING_JURISDICTION].
        </p>
      </Section>

      <Section title="11. Changes to these terms">
        <p>
          We may update these Terms from time to time. Significant changes will be communicated
          through the Platform. Continued use of the Platform after changes constitutes acceptance
          of the revised Terms.
        </p>
      </Section>

      <Section title="12. Contact">
        <p>
          For questions about these Terms, contact:{" "}
          <a href="mailto:[DPO_EMAIL]" className="text-primary underline">[DPO_EMAIL]</a>.
        </p>
      </Section>
    </LegalPageLayout>
  );
}
