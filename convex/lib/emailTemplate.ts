export interface DementhaEmailOptions {
  /** Short inbox preview snippet shown next to the subject line. */
  preheader?: string;
  /** Monospace uppercase kicker above the heading (e.g. "ACCESS // MAGIC LINK"). */
  eyebrow: string;
  /** Primary display heading. */
  heading: string;
  /** Body paragraphs (plain strings, HTML-escaped automatically). */
  paragraphs: string[];
  /** Primary CTA button label. */
  ctaLabel: string;
  /** Primary CTA destination URL. */
  ctaUrl: string;
  /** Secondary monospace/callout note below the button (e.g. expiration). */
  note?: string;
  /** Subtle footer disclaimer below the card. */
  footerNote?: string;
  /** Optional public SITE_URL used to load /logo.png when publicly reachable. */
  siteUrl?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getPublicLogoUrl(siteUrl?: string): string | null {
  if (!siteUrl) return null;
  try {
    const parsed = new URL(siteUrl);
    if (parsed.protocol !== "https:") return null;
    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname.endsWith(".local")
    ) {
      return null;
    }
    return `${parsed.origin}/logo.png`;
  } catch {
    return null;
  }
}

/**
 * Renders a matte military-olive + DeMentha leaf-green (#339936) HTML email
 * matching the Camp HQ site aesthetic with table-based layout and inline styles
 * for broad email client compatibility (Gmail, Apple Mail, iOS, Outlook).
 */
export function renderDementhaEmail(options: DementhaEmailOptions): string {
  const logoUrl = getPublicLogoUrl(options.siteUrl);
  const safeEyebrow = escapeHtml(options.eyebrow);
  const safeHeading = escapeHtml(options.heading);
  const safeCtaLabel = escapeHtml(options.ctaLabel);
  const safeCtaUrl = escapeHtml(options.ctaUrl);
  const safePreheader = options.preheader ? escapeHtml(options.preheader) : "";
  const safeNote = options.note ? escapeHtml(options.note) : null;
  const safeFooterNote = options.footerNote
    ? escapeHtml(options.footerNote)
    : null;

  const paragraphHtml = options.paragraphs
    .map(
      (paragraph) =>
        `<p style="margin: 0 0 16px 0; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 15px; line-height: 24px; color: #b2bca9;">${escapeHtml(paragraph)}</p>`
    )
    .join("\n");

  const logoBlock = logoUrl
    ? `<tr>
        <td style="padding: 28px 32px 0 32px;">
          <img src="${escapeHtml(logoUrl)}" alt="DeMentha" width="118" style="display: block; width: 118px; max-width: 118px; height: auto; border: 0;" />
        </td>
      </tr>`
    : "";

  const noteBlock = safeNote
    ? `<p style="margin: 22px 0 0 0; font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12px; line-height: 18px; color: #909d87;">${safeNote}</p>`
    : "";

  const footerNoteBlock = safeFooterNote
    ? `<p style="margin: 0 0 10px 0; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 12px; line-height: 18px; color: #6d7966;">${safeFooterNote}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="dark" />
    <meta name="supported-color-schemes" content="dark" />
    <title>${safeHeading}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600;700&family=IBM+Plex+Mono:wght@500;600&family=Plus+Jakarta+Sans:wght@400;600&display=swap" rel="stylesheet" />
  </head>
  <body style="margin: 0; padding: 0; background-color: #0d110d; color: #edf0e8; -webkit-font-smoothing: antialiased;">
    ${
      safePreheader
        ? `<div style="display: none; max-height: 0; overflow: hidden; mso-hide: all; font-size: 1px; line-height: 1px; color: #0d110d;">${safePreheader}</div>`
        : ""
    }
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; background-color: #0d110d; margin: 0; padding: 0;">
      <tr>
        <td align="center" style="padding: 36px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 540px; width: 100%; background-color: #141a13; border: 1px solid #283226; border-radius: 8px; overflow: hidden;">
            <!-- Top tactical header strip -->
            <tr>
              <td style="padding: 14px 24px; background-color: #101510; border-bottom: 1px solid #232c21;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td align="left" style="font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 11px; font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; color: #cfd7c7;">
                      <span style="display: inline-block; width: 7px; height: 7px; border-radius: 50%; background-color: #59be5c; vertical-align: middle; margin-right: 8px;"></span>DEMENTHA <span style="color: #5c6756;">//</span> <span style="color: #8a9682;">CAMP HQ</span>
                    </td>
                    <td align="right" style="font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; color: #6d7966; white-space: nowrap;">
                      40&#176;46.6&#39;N 119&#176;12.0&#39;W
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            ${logoBlock}
            <!-- Main content -->
            <tr>
              <td style="padding: 32px 32px 36px 32px;">
                <p style="margin: 0 0 12px 0; font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 11px; font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; color: #59be5c;">
                  ${safeEyebrow}
                </p>
                <h1 style="margin: 0 0 18px 0; font-family: 'Chakra Petch', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 28px; font-weight: 700; line-height: 34px; letter-spacing: -0.01em; color: #f1f4ec;">
                  ${safeHeading}
                </h1>
                ${paragraphHtml}
                <!-- Exact DeMentha logo-green (#339936) CTA button -->
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top: 26px;">
                  <tr>
                    <td align="center" style="border-radius: 6px; background-color: #339936;">
                      <a href="${safeCtaUrl}" target="_blank" style="display: inline-block; padding: 13px 28px; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 15px; font-weight: 600; line-height: 20px; color: #ffffff; text-decoration: none; border-radius: 6px; background-color: #339936;">
                        ${safeCtaLabel}
                      </a>
                    </td>
                  </tr>
                </table>
                ${noteBlock}
                <!-- Fallback copyable URL -->
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top: 28px; border-top: 1px solid #232c21;">
                  <tr>
                    <td style="padding-top: 18px;">
                      <p style="margin: 0 0 6px 0; font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; color: #6d7966;">
                        Direct Link
                      </p>
                      <p style="margin: 0; font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 11px; line-height: 17px; word-break: break-all; color: #8a9682;">
                        <a href="${safeCtaUrl}" style="color: #82d184; text-decoration: underline;">${safeCtaUrl}</a>
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
          <!-- Footer -->
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 540px; width: 100%; margin-top: 18px;">
            <tr>
              <td align="center" style="padding: 0 16px;">
                ${footerNoteBlock}
                <p style="margin: 0; font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; color: #4c5646;">
                  DEMENTHA &#183; BLACK ROCK CITY, NEVADA
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
