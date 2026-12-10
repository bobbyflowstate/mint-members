import { MutationCtx } from "../_generated/server";
import { Id } from "../_generated/dataModel";

/**
 * Event types for audit logging
 */
export const EVENT_TYPES = [
  "form_submitted",
  "invalid_departure",
  "payment_initiated",
  "payment_success",
  "payment_failed",
  "ops_override_granted",
  "ops_override_denied",
  "webhook_error",
  "mutation_failed",
  "allowlist_emails_added",
  "allowlist_email_removed",
  "allowlist_emails_removed_bulk",
  "capacity_exceeded",
  "confirmed_member_updated",
  "attendee_profile_updated",
  "vehicle_created",
  "vehicle_updated",
  "sleeping_group_created",
  "sleeping_group_updated",
  "newbie_invited",
  "newbie_invite_email_sent",
  "newbie_invite_email_failed",
  "training_marked_complete",
  "training_override_cleared",
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

/**
 * Event log details for the logEvent helper
 */
export interface EventLogDetails {
  seasonId?: Id<"seasons">;
  applicationId?: Id<"applications">;
  stripeSessionId?: string;
  eventType: EventType;
  payload: Record<string, unknown>;
  actor: string;
}

/**
 * Log an event to the event_logs table
 * This is a helper that can be called from mutations
 */
export async function logEvent(
  ctx: MutationCtx,
  details: EventLogDetails
): Promise<Id<"event_logs">> {
  const payloadString = JSON.stringify(details.payload);

  return await ctx.db.insert("event_logs", {
    seasonId: details.seasonId,
    applicationId: details.applicationId,
    stripeSessionId: details.stripeSessionId,
    eventType: details.eventType,
    payload: payloadString,
    actor: details.actor,
    createdAt: Date.now(),
  });
}

// ============================================
// Event Payload Builders
// ============================================

/**
 * Build payload for form_submitted event
 */
export function buildFormSubmittedPayload(data: {
  email: string;
  firstName: string;
  lastName: string;
  arrival: string;
  departure: string;
}) {
  return {
    type: "form_submitted" as const,
    email: data.email,
    name: `${data.firstName} ${data.lastName}`,
    arrival: data.arrival,
    departure: data.departure,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for invalid_departure event (early departure detected)
 */
export function buildInvalidDeparturePayload(data: {
  email: string;
  requestedDeparture: string;
  cutoffDate: string;
}) {
  return {
    type: "invalid_departure" as const,
    email: data.email,
    requestedDeparture: data.requestedDeparture,
    cutoffDate: data.cutoffDate,
    reason: "Departure date is before the required cutoff",
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for payment_initiated event
 */
export function buildPaymentInitiatedPayload(data: {
  email: string;
  amountCents: number;
  stripeSessionId: string;
}) {
  return {
    type: "payment_initiated" as const,
    email: data.email,
    amountCents: data.amountCents,
    stripeSessionId: data.stripeSessionId,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for payment_success event
 */
export function buildPaymentSuccessPayload(data: {
  email: string;
  amountCents: number;
  stripeSessionId: string;
  stripePaymentIntentId?: string;
}) {
  return {
    type: "payment_success" as const,
    email: data.email,
    amountCents: data.amountCents,
    stripeSessionId: data.stripeSessionId,
    stripePaymentIntentId: data.stripePaymentIntentId,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for payment_failed event
 */
export function buildPaymentFailedPayload(data: {
  email: string;
  stripeSessionId: string;
  reason?: string;
}) {
  return {
    type: "payment_failed" as const,
    email: data.email,
    stripeSessionId: data.stripeSessionId,
    reason: data.reason ?? "Payment was not completed",
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for ops_override_granted event
 */
export function buildOpsOverrideGrantedPayload(data: {
  email: string;
  approverEmail: string;
  requestedDeparture: string;
  notes?: string;
}) {
  return {
    type: "ops_override_granted" as const,
    email: data.email,
    approverEmail: data.approverEmail,
    requestedDeparture: data.requestedDeparture,
    notes: data.notes,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for ops_override_denied event
 */
export function buildOpsOverrideDeniedPayload(data: {
  email: string;
  approverEmail: string;
  requestedDeparture: string;
  reason?: string;
}) {
  return {
    type: "ops_override_denied" as const,
    email: data.email,
    approverEmail: data.approverEmail,
    requestedDeparture: data.requestedDeparture,
    reason: data.reason ?? "Request denied",
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for webhook_error event
 */
export function buildWebhookErrorPayload(data: {
  error: string;
  webhookType?: string;
  stripeSessionId?: string;
}) {
  return {
    type: "webhook_error" as const,
    error: data.error,
    webhookType: data.webhookType,
    stripeSessionId: data.stripeSessionId,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for mutation_failed event
 */
export function buildMutationFailedPayload(data: {
  mutationName: string;
  error: string;
  input?: Record<string, unknown>;
}) {
  return {
    type: "mutation_failed" as const,
    mutationName: data.mutationName,
    error: data.error,
    input: data.input,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for confirmed_member_updated event
 */
export function buildConfirmedMemberUpdatedPayload(data: {
  email: string;
  hasBurningManTicket: boolean;
  hasVehiclePass: boolean;
  requests?: string;
}) {
  return {
    type: "confirmed_member_updated" as const,
    email: data.email,
    hasBurningManTicket: data.hasBurningManTicket,
    hasVehiclePass: data.hasVehiclePass,
    requests: data.requests,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for attendee_profile_updated event
 */
export function buildAttendeeProfileUpdatedPayload(data: {
  email: string;
  section: string;
  fields: Record<string, unknown>;
}) {
  return {
    type: "attendee_profile_updated" as const,
    email: data.email,
    section: data.section,
    fields: data.fields,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for vehicle_created event
 */
export function buildVehicleCreatedPayload(data: {
  email: string;
  vehicleName: string;
  vehicleType: string;
}) {
  return {
    type: "vehicle_created" as const,
    email: data.email,
    vehicleName: data.vehicleName,
    vehicleType: data.vehicleType,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for sleeping_group_created event
 */
export function buildSleepingGroupCreatedPayload(data: {
  email: string;
  groupName: string;
}) {
  return {
    type: "sleeping_group_created" as const,
    email: data.email,
    groupName: data.groupName,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for allowlist_emails_added event
 */
export function buildAllowlistEmailsAddedPayload(data: {
  addedBy: string;
  totalAdded: number;
  duplicates: number;
  invalid: number;
}) {
  return {
    type: "allowlist_emails_added" as const,
    addedBy: data.addedBy,
    totalAdded: data.totalAdded,
    duplicates: data.duplicates,
    invalid: data.invalid,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for allowlist_email_removed event
 */
export function buildAllowlistEmailRemovedPayload(data: {
  email: string;
  removedBy: string;
}) {
  return {
    type: "allowlist_email_removed" as const,
    email: data.email,
    removedBy: data.removedBy,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for allowlist_emails_removed_bulk event
 */
export function buildAllowlistEmailsRemovedBulkPayload(data: {
  count: number;
  removedBy: string;
}) {
  return {
    type: "allowlist_emails_removed_bulk" as const,
    count: data.count,
    removedBy: data.removedBy,
    timestamp: new Date().toISOString(),
  };
}

export function buildNewbieInvitedPayload(data: {
  sponsorEmail: string;
  sponsorName: string;
  newbieEmail: string;
  newbieName: string;
}) {
  return {
    type: "newbie_invited" as const,
    sponsorEmail: data.sponsorEmail,
    sponsorName: data.sponsorName,
    newbieEmail: data.newbieEmail,
    newbieName: data.newbieName,
    timestamp: new Date().toISOString(),
  };
}

export function buildNewbieInviteEmailSentPayload(data: {
  sponsorEmail: string;
  sponsorName: string;
  newbieEmail: string;
}) {
  return {
    type: "newbie_invite_email_sent" as const,
    sponsorEmail: data.sponsorEmail,
    sponsorName: data.sponsorName,
    newbieEmail: data.newbieEmail,
    timestamp: new Date().toISOString(),
  };
}

export function buildNewbieInviteEmailFailedPayload(data: {
  sponsorEmail: string;
  sponsorName: string;
  newbieEmail: string;
  error: string;
}) {
  return {
    type: "newbie_invite_email_failed" as const,
    sponsorEmail: data.sponsorEmail,
    sponsorName: data.sponsorName,
    newbieEmail: data.newbieEmail,
    error: data.error,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Build payload for capacity_exceeded event
 * Logged when a payment comes in but camp is already at capacity (race condition)
 */
export function buildCapacityExceededPayload(data: {
  email: string;
  confirmedCount: number;
  maxMembers: number;
  stripeSessionId: string;
  stripePaymentIntentId?: string;
}) {
  return {
    type: "capacity_exceeded" as const,
    email: data.email,
    confirmedCount: data.confirmedCount,
    maxMembers: data.maxMembers,
    stripeSessionId: data.stripeSessionId,
    stripePaymentIntentId: data.stripePaymentIntentId,
    note: "Payment received after capacity was reached. Automatic refund pending.",
    timestamp: new Date().toISOString(),
  };
}
