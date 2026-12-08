// Content and structure tests for legal pages, cookie consent, and accessibility.
// These are pure source-level tests that verify the components export the correct
// content, links, placeholders, and semantic structure — matching what appears in
// the browser without requiring a DOM rendering library.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const LEGAL_DIR = resolve(import.meta.dirname);

function readSource(file: string) {
  return readFileSync(resolve(LEGAL_DIR, file), "utf-8");
}

// ---------------------------------------------------------------- Draft status (shared layout)
describe("legal pages are labelled as academic-pilot drafts", () => {
  const layout = readSource("LegalPageLayout.tsx");
  it("the shared layout shows an academic-pilot draft notice on every legal page", () => {
    expect(layout).toContain('role="note"');
    expect(layout).toContain("Academic pilot draft.");
    expect(layout.replace(/\s+/g, " ")).toContain("not a finalised legal policy of any organisation");
    expect(layout.replace(/\s+/g, " ")).toContain("still to be confirmed");
  });
  it.each(["PrivacyPolicyPage.tsx", "TermsOfServicePage.tsx", "CookiePolicyPage.tsx"])("%s renders through the shared layout", (file) => {
    expect(readSource(file)).toContain("<LegalPageLayout");
  });
});

// ---------------------------------------------------------------- Privacy Policy
describe("PrivacyPolicyPage content", () => {
  const src = readSource("PrivacyPolicyPage.tsx");

  it("contains all 11 sections", () => {
    for (let i = 1; i <= 11; i++) {
      expect(src).toContain(`title="${i}.`);
    }
  });

  it("documents the jrp_session cookie details", () => {
    expect(src).toContain("httpOnly");
    expect(src).toContain("SameSite");
  });

  it("documents password hashing as bcrypt", () => {
    expect(src).toContain("bcrypt");
  });

  it("documents JWT session tokens", () => {
    expect(src).toContain("HMAC-SHA256");
    expect(src).toContain("JWT");
  });

  it("documents Google Fonts as the only third-party service", () => {
    expect(src).toContain("Google Fonts");
    expect(src).toContain("fonts.googleapis.com");
    expect(src).toContain("No analytics");
  });

  it("documents SMTP provider without inventing a name", () => {
    expect(src).toContain("[SMTP_PROVIDER_NAME]");
  });

  it("lists all user rights (access, rectification, deletion, objection, portability)", () => {
    expect(src).toContain("Access");
    expect(src).toContain("Rectification");
    expect(src).toContain("Deletion");
    expect(src).toContain("Objection");
    expect(src).toContain("Portability");
  });

  it("clarifies that requests are manually processed, not automated", () => {
    expect(src).toContain("reviewed and processed manually");
    expect(src).toContain("does not perform automated data deletion or export");
  });

  it("links to the Privacy & Data section in account settings", () => {
    expect(src).toContain("Account → Privacy &amp; Data");
  });

  it("keeps unresolved organisational details as visible placeholders", () => {
    for (const ph of [
      "[REGISTERED_ENTITY_NAME]",
      "[COMPANY_ADDRESS]",
      "[DPO_NAME]",
      "[HOSTING_DESCRIPTION]",
      "[SMTP_PROVIDER_NAME]",
    ]) {
      expect(src, `missing placeholder ${ph}`).toContain(ph);
    }
  });

  it("uses the confirmed organisation, privacy contact and effective date", () => {
    expect(src).toContain("HICOM Engineering");
    expect(src).toContain("alazabmohammed00@gmail.com");
    expect(src).toContain('lastUpdated="December 9, 2026"');
    for (const resolved of ["[COMPANY_LEGAL_NAME]", "[DPO_EMAIL]", "[EFFECTIVE_DATE]", "[RETENTION_PERIOD]"]) {
      expect(src, `${resolved} should be resolved`).not.toContain(resolved);
    }
  });

  it("does not assert HICOM Engineering as the data controller; responsible organisation is pending confirmation", () => {
    expect(src).toMatch(/pending\s+confirmation/);
    expect(src).toMatch(/no\s+legal\s+data-controller\s+role\s+is\s+asserted\s+for\s+HICOM\s+Engineering/);
    expect(src).not.toMatch(/describes how\s+<strong>HICOM/);
    expect(src).not.toMatch(/<strong>HICOM Engineering<\/strong><br/);
    expect(src).toMatch(/academic\s+pilot\s+project\s+developed\s+for\s+HICOM\s+Engineering/);
  });

  it("section 4 asserts no employment contract, legal obligation or established controller role", () => {
    expect(src).not.toMatch(/employer-employee/i);
    expect(src).not.toMatch(/Contractual necessity/i);
    expect(src).not.toMatch(/<strong>Legal obligation<\/strong>/);
    expect(src).not.toMatch(/<strong>Legitimate interest<\/strong>/);
    expect(src).not.toMatch(/based on legitimate interest/i);
    expect(src).toMatch(/legal\s+basis\s+for\s+that\s+processing\s+has\s+not\s+been\s+formally\s+determined/);
    expect(src).toContain("This policy does not assert an");
  });

  it("uses a qualified retention statement without a fixed or indefinite period", () => {
    expect(src).toContain("only for as long as it is needed");
    expect(src).toContain("applicable legal obligations");
    expect(src).toContain("not retained indefinitely");
    expect(src).not.toMatch(/\b\d+\s+(days|months|years)\b.*after account deactivation/i);
  });

  it("does not claim a registered legal identity or invent company details", () => {
    expect(src).not.toMatch(/Acme|Example Corp|123 Main St|john@|Sdn\.?\s*Bhd|Berhad|registered in Malaysia/i);
  });
});

// ---------------------------------------------------------------- Terms of Service
describe("TermsOfServicePage content", () => {
  const src = readSource("TermsOfServicePage.tsx");

  it("contains all 12 sections", () => {
    for (let i = 1; i <= 12; i++) {
      expect(src).toContain(`title="${i}.`);
    }
  });

  it("describes all three user roles", () => {
    expect(src).toContain("Administrator");
    expect(src).toContain("Supervisor");
    expect(src).toContain("Employee");
  });

  it("includes acceptable use terms", () => {
    expect(src).toContain("Acceptable use");
    expect(src).toContain("circumvent access controls");
  });

  it("includes IP, liability, termination, and governing law sections", () => {
    expect(src).toContain("Intellectual property");
    expect(src).toContain("Limitation of liability");
    expect(src).toContain("Account termination");
    expect(src).toContain("Governing law");
  });

  it("links to the Privacy Policy page", () => {
    expect(src).toContain('href="/privacy"');
  });

  it("uses the confirmed organisation, jurisdiction, contact and effective date", () => {
    expect(src).toContain("HICOM Engineering");
    expect(src).toContain("laws of Malaysia");
    expect(src).toContain("courts of Malaysia");
    expect(src).toContain("alazabmohammed00@gmail.com");
    expect(src).toContain('lastUpdated="December 9, 2026"');
    for (const resolved of ["[COMPANY_LEGAL_NAME]", "[GOVERNING_JURISDICTION]", "[DPO_EMAIL]", "[EFFECTIVE_DATE]"]) {
      expect(src, `${resolved} should be resolved`).not.toContain(resolved);
    }
  });

  it("describes the Platform as an academic pilot developed for HICOM Engineering, not operated by it", () => {
    expect(src).toMatch(/academic\s+pilot\s+developed\s+for/);
    expect(src).not.toMatch(/operated\s+by/i);
  });

  it("makes no unsupported ownership claims and states the pilot position neutrally", () => {
    expect(src).not.toMatch(/belongs to/i);
    expect(src).not.toMatch(/are the intellectual property/i);
    expect(src).toContain("have not been formally established");
    expect(src).toContain("synthetic demonstration data");
  });

  it("makes no blanket liability exclusion or invented warranty disclaimer", () => {
    expect(src).not.toMatch(/shall not be liable/i);
    expect(src).not.toMatch(/fullest extent permitted/i);
    expect(src).not.toMatch(/without warranties of any kind/i);
    expect(src).toContain("academic pilot prototype");
    expect(src).toMatch(/cannot\s+be\s+excluded\s+or\s+limited\s+under\s+applicable\s+law/);
  });

  it("does not refer to a retention schedule that no longer exists", () => {
    expect(src).not.toContain("retention\n            schedule");
    expect(src).not.toMatch(/retention\s+schedule/);
  });

  it("does not claim a registered legal identity or any other jurisdiction", () => {
    expect(src).not.toMatch(/Sdn\.?\s*Bhd|Berhad|United States|England|Delaware/i);
  });
});

// ---------------------------------------------------------------- Cookie Policy
describe("CookiePolicyPage content", () => {
  const src = readSource("CookiePolicyPage.tsx");

  it("contains all 7 sections", () => {
    for (let i = 1; i <= 7; i++) {
      expect(src).toContain(`title="${i}.`);
    }
  });

  it("documents the single jrp_session cookie with correct details", () => {
    expect(src).toContain("jrp_session");
    expect(src).toContain("httpOnly");
    expect(src).toContain("8 hours");
  });

  it("documents localStorage uses (cooldown, consent)", () => {
    expect(src).toContain("cooldown");
    expect(src).toContain("cookie-consent");
  });

  it("documents sessionStorage uses (recovery, login-ID change)", () => {
    expect(src).toContain("password-recovery");
    expect(src).toContain("Login ID change");
  });

  it("documents Google Fonts as the only third-party request", () => {
    expect(src).toContain("Google Fonts");
    expect(src).toContain("Libre Baskerville");
    expect(src).toContain("DM Sans");
    expect(src).toContain("Manrope");
  });

  it("states no analytics or tracking", () => {
    expect(src).toContain("No other third-party scripts, analytics, or advertising");
  });

  it("links to the Privacy Policy", () => {
    expect(src).toContain('href="/privacy"');
  });

  it("uses the confirmed privacy contact and effective date", () => {
    expect(src).toContain("alazabmohammed00@gmail.com");
    expect(src).toContain('lastUpdated="December 9, 2026"');
    expect(src).not.toContain("[DPO_EMAIL]");
    expect(src).not.toContain("[EFFECTIVE_DATE]");
  });
});

// ---------------------------------------------------------------- Legal page layout
describe("LegalPageLayout structure", () => {
  const src = readSource("LegalPageLayout.tsx");

  it("uses semantic HTML (header, main, footer, nav, h1, h2)", () => {
    expect(src).toContain("<header");
    expect(src).toContain("<main");
    expect(src).toContain("<footer");
    expect(src).toContain("<h1");
    expect(src).toContain("<h2");
  });

  it("displays 'Last updated' date", () => {
    expect(src).toContain("Last updated");
  });

  it("includes footer navigation to all three legal pages", () => {
    expect(src).toContain('to="/privacy"');
    expect(src).toContain('to="/terms"');
    expect(src).toContain('to="/cookies"');
  });

  it("includes a back link to the app", () => {
    expect(src).toContain('to="/"');
  });

  it("uses the Section component with h2 headings", () => {
    expect(src).toContain("Section");
    expect(src).toMatch(/<h2/);
  });

  it("has focus-visible styles on the back link", () => {
    expect(src).toContain("focus-visible:");
  });
});

// ---------------------------------------------------------------- Cookie consent
describe("CookieConsent component", () => {
  const src = readFileSync(resolve(LEGAL_DIR, "..", "..", "components", "CookieConsent.tsx"), "utf-8");

  it("has role=dialog and aria-label for accessibility", () => {
    expect(src).toContain('role="dialog"');
    expect(src).toContain('aria-label="Cookie consent"');
  });

  it('marks the icon as aria-hidden', () => {
    expect(src).toContain("aria-hidden");
  });

  it("offers both 'Essential only' and 'Accept all' choices", () => {
    expect(src).toContain("Essential only");
    expect(src).toContain("Accept all");
  });

  it("links to the cookie policy", () => {
    expect(src).toContain('href="/cookies"');
  });

  it("hides from print", () => {
    expect(src).toContain("print:hidden");
  });

  it("mentions that no analytics or tracking cookies are used", () => {
    expect(src).toContain("No analytics or tracking");
  });
});

// ---------------------------------------------------------------- Cookie consent utility
describe("cookie-consent utility", () => {
  const src = readFileSync(resolve(LEGAL_DIR, "..", "..", "lib", "cookie-consent.ts"), "utf-8");

  it("uses the jrp_cookie_consent storage key", () => {
    expect(src).toContain("jrp_cookie_consent");
  });

  it("wraps localStorage access in try/catch for private browsing", () => {
    expect(src.match(/try\s*\{/g)!.length).toBeGreaterThanOrEqual(3);
  });

  it("stores choice and timestamp", () => {
    expect(src).toContain("choice");
    expect(src).toContain("timestamp");
    expect(src).toContain("toISOString");
  });

  it("validates the parsed choice before returning", () => {
    expect(src).toContain('"accepted"');
    expect(src).toContain('"essential-only"');
  });

  it("exports getConsent, setConsent, and clearConsent", () => {
    expect(src).toContain("export function getConsent");
    expect(src).toContain("export function setConsent");
    expect(src).toContain("export function clearConsent");
  });
});

// ---------------------------------------------------------------- AppLayout accessibility
describe("AppLayout accessibility (source-level)", () => {
  const src = readFileSync(resolve(LEGAL_DIR, "..", "..", "components", "layout", "AppLayout.tsx"), "utf-8");

  it("has a skip-to-content link", () => {
    expect(src).toContain("#main-content");
    expect(src).toContain("Skip to main content");
  });

  it("skip link is sr-only but visible on focus", () => {
    expect(src).toContain("sr-only");
    expect(src).toContain("focus:not-sr-only");
  });

  it("main element has id=main-content", () => {
    expect(src).toContain('id="main-content"');
  });

  it("footer has legal navigation with aria-label", () => {
    expect(src).toContain('aria-label="Legal"');
  });

  it("footer links to all three legal pages", () => {
    expect(src).toContain('to="/privacy"');
    expect(src).toContain('to="/terms"');
    expect(src).toContain('to="/cookies"');
  });
});

// ---------------------------------------------------------------- Login page legal links
describe("LoginPage legal links", () => {
  const src = readFileSync(resolve(LEGAL_DIR, "..", "LoginPage.tsx"), "utf-8");

  it("has a legal nav section", () => {
    expect(src).toContain('aria-label="Legal"');
  });

  it("links to all three legal pages", () => {
    expect(src).toContain('to="/privacy"');
    expect(src).toContain('to="/terms"');
    expect(src).toContain('to="/cookies"');
  });
});

// ---------------------------------------------------------------- Register page consent notice
describe("RegisterPage terms notice", () => {
  const src = readFileSync(resolve(LEGAL_DIR, "..", "RegisterPage.tsx"), "utf-8");

  it("includes terms agreement text", () => {
    expect(src).toContain("you agree to the");
  });

  it("links to Terms of Service", () => {
    expect(src).toContain('to="/terms"');
  });

  it("links to Privacy Policy", () => {
    expect(src).toContain('to="/privacy"');
  });

  it("opens legal links in new tabs", () => {
    expect(src).toContain('target="_blank"');
    expect(src).toContain('rel="noopener noreferrer"');
  });
});
