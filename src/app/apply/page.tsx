"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { ApplicationForm } from "@/components/forms";
import { SponsorNewbieForm } from "@/components/forms/SponsorNewbieForm";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AuthModal, UserButton } from "@/components/auth";
import { getLandingContent, AppConfig } from "@/config/content";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Authenticated, Unauthenticated, AuthLoading } from "convex/react";
import { isFlagEnabled } from "@/lib/config/flags";
import { Expectations } from "@/components/marketing";
import { formatDateWithWeekday } from "@/lib/dates/formatDateWithWeekday";
import { MemberSeasonSelector } from "@/components/MemberSeasonSelector";
import { Id } from "../../../convex/_generated/dataModel";

export default function ApplyPage() {
  const [selectedSeasonId, setSelectedSeasonId] = useState<Id<"seasons"> | undefined>(undefined);
  const config = useQuery(
    api.config.getConfig,
    selectedSeasonId ? { seasonId: selectedSeasonId } : {}
  );
  const [showAuthModal, setShowAuthModal] = useState(false);

  // Show loading while config loads
  if (!config) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="animate-spin h-8 w-8 border-2 border-emerald-500 border-t-transparent rounded-full" />
      </main>
    );
  }

  const content = getLandingContent(config as AppConfig);
  const paymentsEnabled = isFlagEnabled((config as AppConfig).paymentsEnabled);

  return (
    <main className="min-h-screen py-12 sm:py-20">
      <div className="mx-auto max-w-2xl px-6 lg:px-8">
        {/* Header */}
        <div className="mb-12 flex items-start justify-between">
          <div>
            <Link
              href="/dashboard"
              className="inline-flex items-center text-sm text-slate-400 hover:text-white transition-colors"
            >
              <svg
                className="mr-2 h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"
                />
              </svg>
              Back to Camp Dashboard
            </Link>
            
            <h1 className="mt-6 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Apply to Join {content.campName}
            </h1>
            <p className="mt-4 text-lg text-slate-300">
              Complete the form below to reserve your spot at {content.campName}.
              {content.hasReservationFee
                ? ` The reservation fee is ${content.reservationFeeFormatted} (Non Refundable).`
                : ""}
            </p>
          </div>
          
          <Authenticated>
            <UserButton />
          </Authenticated>
        </div>

        <Authenticated>
          <MemberSeasonSelector
            selectedSeasonId={selectedSeasonId}
            onSelect={setSelectedSeasonId}
            pastSeasonNote="read-only application record"
          />
        </Authenticated>
      </div>

      {!selectedSeasonId && <Expectations content={content} showHeader={false} />}

      <div className="mx-auto max-w-2xl px-6 lg:px-8">
        {/* Loading State */}
        <AuthLoading>
          <div className="rounded-2xl bg-white/5 backdrop-blur-sm p-8 ring-1 ring-white/10">
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin h-8 w-8 border-2 border-emerald-500 border-t-transparent rounded-full" />
            </div>
          </div>
        </AuthLoading>

        {/* Not Signed In */}
        <Unauthenticated>
          <div className="rounded-2xl bg-white/5 backdrop-blur-sm p-8 ring-1 ring-white/10">
            <div className="text-center py-8">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 ring-1 ring-emerald-500/20">
                <svg
                  className="h-8 w-8 text-emerald-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
                  />
                </svg>
              </div>
              <h2 className="mt-6 text-xl font-semibold text-white">
                Sign in to Apply
              </h2>
              <p className="mt-2 text-slate-400 max-w-sm mx-auto">
                You need to create an account or sign in before submitting your
                application. This helps us track your reservation.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
                <button
                  onClick={() => setShowAuthModal(true)}
                  className="rounded-lg bg-emerald-500 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-400 transition-all"
                >
                  Sign In / Sign Up
                </button>
              </div>
            </div>
          </div>
        </Unauthenticated>

        {/* Signed In - Show Form */}
        <Authenticated>
          <div className="rounded-2xl bg-white/5 backdrop-blur-sm p-8 ring-1 ring-white/10">
            <ErrorBoundary>
              <ApplicationFormWithCheck
                content={content}
                paymentsEnabled={paymentsEnabled}
                selectedSeasonId={selectedSeasonId}
              />
            </ErrorBoundary>
          </div>
        </Authenticated>

        {/* Info Footer */}
        <div className="mt-8 text-center">
          <p className="text-sm text-slate-500">
            Questions? Contact us via WhatsApp or email.
          </p>
        </div>
      </div>

      {/* Auth Modal */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        redirectTo="/apply"
      />
    </main>
  );
}

/**
 * Wrapper component that checks for existing application
 */
export function ApplicationFormWithCheck({
  content,
  paymentsEnabled,
  selectedSeasonId,
}: {
  content: ReturnType<typeof getLandingContent>;
  paymentsEnabled: boolean;
  selectedSeasonId?: Id<"seasons">;
}) {
  const isPastSeasonView = Boolean(selectedSeasonId);
  const existingApplication = useQuery(
    api.applications.getMyApplication,
    selectedSeasonId ? { seasonId: selectedSeasonId } : {}
  );
  const pendingInvite = useQuery(api.opsManualInvites.getMyPendingInvite);
  const claim = useMutation(api.opsManualInvites.claim);
  const claimAttempted = useRef(false);
  const [autoClaimError, setAutoClaimError] = useState<string | null>(null);
  const config = useQuery(
    api.config.getConfig,
    selectedSeasonId ? { seasonId: selectedSeasonId } : {}
  );
  const currentUser = useQuery(api.users.currentUser);
  const capacity = useQuery(
    api.applications.getCapacityStatus,
    selectedSeasonId ? { seasonId: selectedSeasonId } : {}
  );

  useEffect(() => {
    if (!isPastSeasonView && pendingInvite && !existingApplication && !claimAttempted.current) {
      claimAttempted.current = true;
      claim({}).catch((err) => {
        setAutoClaimError(err instanceof Error ? err.message : "Failed to set up your account");
      });
    }
  }, [isPastSeasonView, pendingInvite, existingApplication, claim]);

  // Check if email is allowlisted
  const isEmailAllowed = useQuery(
    api.allowlist.isEmailAllowed,
    !isPastSeasonView && currentUser?.email ? { email: currentUser.email } : "skip"
  );

  // Loading state
  if (existingApplication === undefined || pendingInvite === undefined || config === undefined || currentUser === undefined || capacity === undefined) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin h-8 w-8 border-2 border-emerald-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  // Past-season view without an application for that year
  if (isPastSeasonView && !existingApplication) {
    return (
      <div className="text-center py-8">
        <h2 className="text-xl font-semibold text-white">No Application for This Season</h2>
        <p className="mt-2 text-slate-400 max-w-sm mx-auto">
          We don&apos;t have an application on file for your account in this past season.
        </p>
      </div>
    );
  }

  // Existing application always wins — show it regardless of allowlist/capacity
  // (handled further down, but must skip all other gates)

  // Pending invite — ops manually added them, skip all other gates
  if (!isPastSeasonView && !existingApplication && pendingInvite) {
    if (autoClaimError) {
      return (
        <div className="text-center py-8">
          <p className="text-red-400 text-sm">{autoClaimError}</p>
          <p className="mt-2 text-slate-500 text-xs">Please contact ops for assistance.</p>
        </div>
      );
    }
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin h-8 w-8 border-2 border-emerald-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  // Applications closed gate for active season (unless explicitly enabled or missing)
  if (!isPastSeasonView && !existingApplication && config?.applicationsOpen === "false") {
    return (
      <div className="text-center py-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-slate-500/10 ring-1 ring-slate-500/20">
          <svg
            className="h-8 w-8 text-slate-300"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        </div>
        <h2 className="mt-6 text-xl font-semibold text-white">
          Applications Are Closed
        </h2>
        <p className="mt-2 text-slate-400 max-w-sm mx-auto">
          Applications for {content.year} are not currently open. Check back soon or reach out to ops on WhatsApp.
        </p>
      </div>
    );
  }

  // Skip allowlist + capacity gates for anyone with an existing application
  const allowlistEnabled = config?.allowlistEnabled === "true";

  if (!isPastSeasonView && !existingApplication && allowlistEnabled && isEmailAllowed === false) {
    return (
      <div className="text-center py-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/10 ring-1 ring-amber-500/20">
          <svg
            className="h-8 w-8 text-amber-400"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
            />
          </svg>
        </div>
        <h2 className="mt-6 text-xl font-semibold text-white">
          Applications Restricted
        </h2>
        <p className="mt-2 text-slate-400 max-w-sm mx-auto">
          Applications are currently only open to approved alumni and accepted newbie invites. If you believe this is an error, please contact us.
        </p>
        <div className="mt-6 text-xs text-slate-500">
          Signed in as: {currentUser?.email}
        </div>
      </div>
    );
  }

  // Camp is full — only block people who don't have an application yet
  if (!isPastSeasonView && !existingApplication && capacity.isFull) {
    return (
      <div className="text-center py-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-500/10 ring-1 ring-red-500/20">
          <svg
            className="h-8 w-8 text-red-400"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"
            />
          </svg>
        </div>
        <h2 className="mt-6 text-xl font-semibold text-white">
          Camp is Full
        </h2>
        <p className="mt-2 text-slate-400 max-w-sm mx-auto">
          All {capacity.maxMembers} spots have been reserved. We are no longer accepting reservations.
        </p>
        <p className="mt-4 text-sm text-slate-500">
          Questions? Contact us via WhatsApp or email.
        </p>
      </div>
    );
  }

  // User already has an application
  if (existingApplication) {
    if (existingApplication.cancelled) {
      return (
        <div className="text-center py-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-500/10 ring-1 ring-red-500/20">
            <svg
              className="h-8 w-8 text-red-400"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"
              />
            </svg>
          </div>
          <h2 className="mt-6 text-xl font-semibold text-white">
            Application Cancelled
          </h2>
          <p className="mt-2 text-slate-400 max-w-sm mx-auto">
            This application is no longer active. Please contact ops if you believe this is an error.
          </p>
        </div>
      );
    }

    return (
      <div className="text-center py-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-blue-500/10 ring-1 ring-blue-500/20">
          <svg
            className="h-8 w-8 text-blue-400"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z"
            />
          </svg>
        </div>
        <h2 className="mt-6 text-xl font-semibold text-white">
          Application Already Submitted
        </h2>
        <p className="mt-2 text-slate-400">
          You&apos;ve already submitted an application.
        </p>
        
        <div className="mt-6 rounded-lg bg-white/5 p-4 ring-1 ring-white/10 text-left max-w-sm mx-auto">
          <div className="flex justify-between text-sm">
            <span className="text-slate-400">Status:</span>
            <span className={`font-medium ${
              existingApplication.status === "confirmed" ? "text-emerald-400" :
              existingApplication.status === "rejected" ? "text-red-400" :
              existingApplication.status === "needs_ops_review" ? "text-amber-400" :
              "text-blue-400"
            }`}>
              {existingApplication.status.replace(/_/g, " ")}
            </span>
          </div>
          <div className="flex justify-between text-sm mt-2">
            <span className="text-slate-400">Dates:</span>
            <span className="text-white">
              {formatDateWithWeekday(existingApplication.arrival)} →{" "}
              {formatDateWithWeekday(existingApplication.departure)}
            </span>
          </div>
        </div>

        {existingApplication.status !== "rejected" && (
        <div className="mt-6 rounded-lg bg-emerald-500/10 p-4 ring-1 ring-emerald-500/20 text-left max-w-sm mx-auto">
          <p className="text-sm font-medium text-white">Attendee Profile</p>
          <p className="mt-1 text-xs text-slate-400">
            {isPastSeasonView
              ? "View your saved tickets, transport, sleeping arrangements, and emergency contact from this season."
              : "Tickets, transport, sleeping arrangements, emergency contact — fill it in as your plans firm up."}
          </p>
          <Link
            href="/profile"
            className="mt-3 inline-block rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-400 transition-all"
          >
            {isPastSeasonView ? "View Profile" : "Complete Your Profile"}
          </Link>
        </div>
        )}

        {!isPastSeasonView && existingApplication.status === "pending_payment" && existingApplication.paymentAllowed && paymentsEnabled && (
          <div className="mt-6">
            <p className="text-slate-300 mb-4">
              Complete your payment to secure your spot:
            </p>
            <Link
              href={`/apply/payment?id=${existingApplication._id}`}
              className="inline-block rounded-lg bg-emerald-500 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-400 transition-all"
            >
              Complete Non Refundable Payment ({content.reservationFeeFormatted})
            </Link>
          </div>
        )}

        {!isPastSeasonView && existingApplication.status === "pending_payment" &&
          existingApplication.paymentAllowed &&
          !paymentsEnabled && (
            <p className="mt-6 text-sm text-amber-400">
              Payments are currently closed. Please check back once payments are enabled.
            </p>
          )}

        {!isPastSeasonView && existingApplication.status === "needs_ops_review" && (
          <p className="mt-6 text-sm text-amber-400">
            Your early departure request is pending review. We&apos;ll contact you via WhatsApp.
          </p>
        )}

        {existingApplication.status === "confirmed" && (
          <>
            <p className="mt-6 text-sm text-emerald-400">
              {isPastSeasonView
                ? `Your reservation was confirmed for ${content.year}.`
                : `Your reservation is confirmed! See you at ${content.campName}!`}
            </p>
            {!isPastSeasonView && <SponsorNewbieForm />}
          </>
        )}
      </div>
    );
  }

  // No existing application - show form
  return <ApplicationForm />;
}
