import { LegalPageLayout, Section } from "./LegalPageLayout";

export function PrivacyPolicyPage() {
  return (
    <LegalPageLayout title="Privacy Policy" lastUpdated="December 9, 2026">
      <p>
        This Privacy Policy describes how the FYP2 (CCC3013 Group 12) project team ("we", "us",
        "our") collects, uses, stores and protects personal data through the Job Rotation &amp;
        Multi-Skill Development Planner (the "Platform"). This Platform is an internal
        workforce-planning tool deployed as an academic pilot project developed for HICOM Engineering.
      </p>

      <Section title="1. Data controller">
        <p>
          This Platform is an academic pilot developed for HICOM Engineering. The organisation
          legally responsible for the personal data processed through it (the data controller) is
          pending confirmation, and no legal data-controller role is asserted for HICOM Engineering
          in this policy. Responsible organisation and contact details:
        </p>
        <address className="not-italic rounded-md border bg-muted/50 px-4 py-3">
          Responsible organisation (pending confirmation): [REGISTERED_ENTITY_NAME]<br />
          Address: [COMPANY_ADDRESS]<br />
          Data Protection Officer: [DPO_NAME]<br />
          Privacy contact: <a href="mailto:alazabmohammed00@gmail.com" className="text-primary underline">alazabmohammed00@gmail.com</a>
        </address>
      </Section>

      <Section title="2. Personal data we collect">
        <p>We collect and process the following categories of personal data:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Account information</strong> — Login ID (username), full name, email address,
            phone number, assigned role (Administrator, Supervisor, or Employee), and account status.
          </li>
          <li>
            <strong>Authentication data</strong> — Password hash (bcrypt, never stored in plain text),
            session tokens (SHA-256 hashed), password-reset tokens (SHA-256 hashed, single-use, 5-minute
            expiry).
          </li>
          <li>
            <strong>Workforce planning data</strong> — Competency levels, skill assessments,
            training recommendations, job-rotation assignments, execution records, and supervisor
            decisions linked to employee records.
          </li>
          <li>
            <strong>Audit data</strong> — Timestamps of account creation, password changes,
            assessment dates, decision timestamps, and execution event logs (who did what, when).
          </li>
        </ul>
      </Section>

      <Section title="3. How we use your data">
        <p>Personal data is processed for the following purposes:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Authentication and access control</strong> — Verifying identity, managing sessions,
            enforcing role-based permissions, and processing password resets.
          </li>
          <li>
            <strong>Workforce planning</strong> — Generating competency gap analyses, recommending
            training and job-rotation plans, tracking execution of approved plans, and producing
            management reports.
          </li>
          <li>
            <strong>Audit and accountability</strong> — Maintaining records of assessments, decisions,
            and status changes for traceability and compliance.
          </li>
          <li>
            <strong>Communication</strong> — Sending password-reset codes to your registered email
            address. No marketing or promotional emails are sent.
          </li>
        </ul>
      </Section>

      <Section title="4. Legal basis for processing">
        <p>
          Personal data is processed only to operate this academic pilot for the purposes
          described in section 3. The legal basis for that processing has not been formally
          determined: it depends on the organisation legally responsible for the data (pending
          confirmation, see section 1) and on applicable law. This policy does not assert an
          employment contract, a legal obligation or an established data-controller role. The
          legal basis will be confirmed once the responsible organisation is identified.
        </p>
      </Section>

      <Section title="5. Data storage and security">
        <ul className="list-disc space-y-1 pl-5">
          <li>Data is stored in a PostgreSQL database on [HOSTING_DESCRIPTION].</li>
          <li>Passwords are hashed with bcrypt and never stored or transmitted in plain text.</li>
          <li>Session tokens are signed with HMAC-SHA256 (JWT) and transmitted only in httpOnly, Secure, SameSite cookies.</li>
          <li>Password-reset tokens are stored as SHA-256 hashes; the original token is never persisted.</li>
          <li>All API endpoints enforce role-based access control; the server is the enforcement point.</li>
          <li>Rate limiting is applied to authentication endpoints to prevent brute-force attacks.</li>
        </ul>
      </Section>

      <Section title="6. Data retention">
        <p>
          Personal data is retained only for as long as it is needed for the legitimate purposes
          described in this policy and to meet applicable legal obligations. No fixed retention
          period has been set for this pilot. Audit records (assessments, decisions, execution
          events) are kept only as long as they are needed to support traceability and
          accountability, and are not retained indefinitely.
        </p>
        <p>
          Expired password-reset tokens and revoked sessions are cleaned up automatically.
        </p>
      </Section>

      <Section title="7. Data sharing and third-party services">
        <p>We do not sell, rent, or share your personal data with third parties for marketing purposes.</p>
        <p>The Platform uses the following third-party services:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Google Fonts</strong> — Font files are loaded from <code>fonts.googleapis.com</code> to
            render the interface typography. Google may receive your IP address and browser metadata
            through this request.{" "}
            <a href="https://developers.google.com/fonts/faq/privacy" className="text-primary underline" target="_blank" rel="noopener noreferrer">
              Google Fonts privacy information
            </a>.
          </li>
          <li>
            <strong>SMTP email provider</strong> — Password-reset codes are delivered through{" "}
            [SMTP_PROVIDER_NAME]. Only your email address and the reset code are transmitted.
          </li>
        </ul>
        <p>
          No analytics, advertising, or tracking services are integrated into this Platform.
        </p>
      </Section>

      <Section title="8. Your rights">
        <p>Subject to applicable law, you have the right to:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Access</strong> — request a summary of the personal data held about you.</li>
          <li><strong>Rectification</strong> — correct inaccurate or incomplete data (via your Account settings or by contacting an Administrator).</li>
          <li><strong>Deletion</strong> — request removal of your personal data, subject to legitimate retention requirements.</li>
          <li><strong>Objection</strong> — object to the processing of your personal data where applicable law gives you that right.</li>
          <li><strong>Portability</strong> — request a copy of your data in a structured format.</li>
        </ul>
        <p>
          To exercise these rights, submit a request through your Account settings
          (Account → Privacy &amp; Data) or contact <a href="mailto:alazabmohammed00@gmail.com" className="text-primary underline">alazabmohammed00@gmail.com</a>.
          All requests are reviewed and processed manually by an Administrator. The Platform
          does not perform automated data deletion or export; each request is handled on a
          case-by-case basis and you will be informed of the outcome.
        </p>
      </Section>

      <Section title="9. Children's privacy">
        <p>
          This Platform is an internal workforce tool and is not intended for use by individuals under
          the age of 18. We do not knowingly collect data from minors.
        </p>
      </Section>

      <Section title="10. Changes to this policy">
        <p>
          We may update this Privacy Policy to reflect changes in our practices or applicable law.
          Significant changes will be communicated through the Platform. The "Last updated" date
          at the top indicates the most recent revision.
        </p>
      </Section>

      <Section title="11. Contact">
        <p>
          For privacy-related questions or concerns, contact us at:{" "}
          <a href="mailto:alazabmohammed00@gmail.com" className="text-primary underline">alazabmohammed00@gmail.com</a>.
        </p>
      </Section>
    </LegalPageLayout>
  );
}
