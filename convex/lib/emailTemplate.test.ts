import { describe, expect, it } from "vitest";
import { renderDementhaEmail } from "./emailTemplate";

describe("renderDementhaEmail", () => {
  it("renders Camp HQ branding, exact logo-green CTA, and copyable link", () => {
    const html = renderDementhaEmail({
      preheader: "Sign in link inside",
      eyebrow: "Access // Magic Link",
      heading: "Sign in to DeMentha",
      paragraphs: ["Click the button below to sign in to your account."],
      ctaLabel: "Sign In to DeMentha",
      ctaUrl: "https://members.dementha.org/api/auth/callback?token=abc&x=1",
      note: "This link expires in 15 minutes.",
      footerNote: "If you didn't request this email, you can safely ignore it.",
      siteUrl: "https://members.dementha.org",
    });

    expect(html).toContain("CAMP HQ");
    expect(html).toContain("#339936");
    expect(html).toContain("#141a13");
    expect(html).toContain("Chakra Petch");
    expect(html).toContain("Sign In to DeMentha");
    expect(html).toContain("https://members.dementha.org/logo.png");
    expect(html).toContain(
      "https://members.dementha.org/api/auth/callback?token=abc&amp;x=1"
    );
  });

  it("omits remote logo image when siteUrl is localhost or missing", () => {
    const devHtml = renderDementhaEmail({
      eyebrow: "Access // Magic Link",
      heading: "Sign in",
      paragraphs: ["Hello"],
      ctaLabel: "Sign In",
      ctaUrl: "http://localhost:3000/auth",
      siteUrl: "http://localhost:3000",
    });

    expect(devHtml).not.toContain("/logo.png");
    expect(devHtml).not.toContain("<img");
  });

  it("escapes dynamic HTML characters in copy and labels", () => {
    const html = renderDementhaEmail({
      eyebrow: "Invite <Approved>",
      heading: `Welcome "Burner"`,
      paragraphs: [`Sponsored by <script>alert(1)</script> & friends`],
      ctaLabel: "Apply Now",
      ctaUrl: "https://members.dementha.org/apply",
    });

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp; friends");
    expect(html).toContain("Invite &lt;Approved&gt;");
  });
});
