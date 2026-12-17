import { convexAuth } from "@convex-dev/auth/server";
import { Email } from "@convex-dev/auth/providers/Email";
import { Resend } from "resend";
import { renderDementhaEmail } from "./lib/emailTemplate";

/**
 * Dementha authentication configuration
 * Uses magic link via email for passwordless authentication
 */
export const { auth, signIn, signOut, store } = convexAuth({
  providers: [
    Email({
      id: "resend",
      apiKey: process.env.AUTH_RESEND_KEY,
      maxAge: 60 * 15, // 15 minutes
      // Magic link behavior - only the token/link is needed, no email re-verification
      authorize: undefined,
      async sendVerificationRequest({ identifier: email, url }) {
        const resendApiKey = process.env.AUTH_RESEND_KEY;
        
        if (!resendApiKey) {
          // In development without Resend, log the magic link
          console.log("======================================");
          console.log("MAGIC LINK (dev mode - click or copy this URL):");
          console.log(url);
          console.log("======================================");
          return;
        }

        const resend = new Resend(resendApiKey);
        const fromEmail = process.env.AUTH_EMAIL_FROM ?? "DeMentha via Resend <onboarding@resend.dev>";

        console.log("[Auth] Attempting to send magic link email", {
          to: email,
          from: fromEmail,
          apiKeyPrefix: resendApiKey.substring(0, 10) + "...",
        });

        try {
          const { data, error } = await resend.emails.send({
            from: fromEmail,
            to: email,
            subject: "Sign in to DeMentha",
            text: [
              "DeMentha // Camp HQ",
              "",
              "Use the link below to sign in to your DeMentha account:",
              url,
              "",
              "This link expires in 15 minutes.",
              "If you didn't request this email, you can safely ignore it.",
            ].join("\n"),
            html: renderDementhaEmail({
              preheader: "Your one-time sign-in link for DeMentha Camp HQ (expires in 15 minutes).",
              eyebrow: "Access // Magic Link",
              heading: "Sign in to DeMentha",
              paragraphs: [
                "Use the button below to access your DeMentha Camp HQ account.",
              ],
              ctaLabel: "Sign In to DeMentha",
              ctaUrl: url,
              note: "Link expires in 15 minutes.",
              footerNote:
                "If you didn't request this email, you can safely ignore it.",
              siteUrl: process.env.SITE_URL,
            }),
          });

          if (error) {
            console.error("[Auth] Resend API returned error:", {
              error,
              to: email,
              from: fromEmail,
            });
            throw new Error(`Failed to send verification email: ${error.message}`);
          }

          console.log("[Auth] Magic link email sent successfully", {
            emailId: data?.id,
            to: email,
          });
        } catch (err) {
          console.error("[Auth] Exception while sending email:", {
            error: err instanceof Error ? err.message : err,
            stack: err instanceof Error ? err.stack : undefined,
            to: email,
          });
          throw err;
        }
      },
    }),
  ],
});
