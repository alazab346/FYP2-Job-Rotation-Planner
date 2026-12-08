import { LegalPageLayout, Section } from "./LegalPageLayout";

export function TermsOfServicePage() {
  return (
    <LegalPageLayout title="Terms of Service" lastUpdated="December 9, 2026">
      <p>
        These Terms of Service ("Terms") govern your use of the Job Rotation &amp; Multi-Skill
        Development Planner (the "Platform"), an academic pilot developed for{" "}
        <strong>HICOM Engineering</strong> by the FYP2 (CCC3013 Group 12) project team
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
            The Platform is available to authorised personnel of HICOM Engineering who have been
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
          The Platform was developed by the FYP2 (CCC3013 Group 12) project team as an academic
          pilot for HICOM Engineering. Ownership and licensing of the Platform software, design
          and documentation have not been formally established in these Terms and are to be
          confirmed between the parties involved. Please do not copy or redistribute the
          Platform outside the pilot without the permission of the project team.
        </p>
        <p>
          The pilot uses synthetic demonstration data. Ownership of any workforce data entered
          into the Platform has not been formally established in these Terms; arrangements for
          any real organisational data are to be agreed separately before such data is used.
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
        <ul className="list-disc space-y-1 pl-5">
          <li>
            The Platform is an academic pilot prototype provided for evaluation. It may contain
            errors, and its accuracy and availability are not guaranteed.
          </li>
          <li>
            Planning recommendations generated by the Platform are decision-support tools, not
            binding instructions. Final workforce decisions rest with authorised personnel.
          </li>
          <li>
            Responsibility between HICOM Engineering, the project team and the university for any
            loss arising from use of the Platform has not been established in these Terms and is
            to be confirmed. Nothing in these Terms excludes or limits any liability that cannot
            be excluded or limited under applicable law.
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
            <a href="/privacy" className="text-primary underline">Privacy Policy</a> data
            retention section.
          </li>
        </ul>
      </Section>

      <Section title="10. Governing law">
        <p>
          These Terms are governed by the laws of Malaysia. Any disputes arising
          from or in connection with these Terms shall be subject to the exclusive jurisdiction
          of the courts of Malaysia.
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
          <a href="mailto:alazabmohammed00@gmail.com" className="text-primary underline">alazabmohammed00@gmail.com</a>.
        </p>
      </Section>
    </LegalPageLayout>
  );
}
