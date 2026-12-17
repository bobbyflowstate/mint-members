"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import { OpsSeasonItem, useOpsSeason } from "@/components/ops/OpsSeasonContext";

interface SeasonFormValues {
  year: string;
  name: string;
  burningManStartDate: string;
  burningManEndDate: string;
  earliestArrival: string;
  latestDeparture: string;
  departureCutoff: string;
  reservationFeeDollars: string;
  maxMembers: string;
  applicationsOpen: boolean;
  paymentsEnabled: boolean;
  newbieInvitesEnabled: boolean;
  allowlistEnabled: boolean;
}

interface SeedPreviewResult {
  dryRun: boolean;
  sourceYear: string;
  targetYear: string;
  totalCandidates: number;
  added: number;
  alreadyPresent: number;
  promotedToAlumni: number;
}

interface BackfillReport {
  dryRun: boolean;
  year: string;
  wouldCreateSeason: boolean;
  createdSeason: boolean;
  tables: Record<string, { total: number; missingSeasonId: number; patched: number }>;
  event_logs: {
    total: number;
    missingSeasonId: number;
    patched: number;
    hasMore: boolean;
  };
}

function defaultFormForNextYear(seasons: OpsSeasonItem[]): SeasonFormValues {
  const numericYears = seasons
    .map((s) => parseInt(s.year, 10))
    .filter((n) => Number.isFinite(n));
  const nextYear = numericYears.length > 0 ? Math.max(...numericYears) + 1 : 2027;
  const y = String(nextYear);
  const template = seasons[0];
  return {
    year: y,
    name: `Burning Man ${y}`,
    burningManStartDate: `${y}-08-29`,
    burningManEndDate: `${y}-09-06`,
    earliestArrival: `${y}-08-23`,
    latestDeparture: `${y}-09-07`,
    departureCutoff: `${y}-09-05`,
    reservationFeeDollars: template
      ? String(Math.round(template.reservationFeeCents / 100))
      : "350",
    maxMembers: template ? String(template.maxMembers) : "65",
    applicationsOpen: false,
    paymentsEnabled: false,
    newbieInvitesEnabled: false,
    allowlistEnabled: true,
  };
}

function formValuesFromSeason(season: OpsSeasonItem): SeasonFormValues {
  return {
    year: season.year,
    name: season.name,
    burningManStartDate: season.burningManStartDate,
    burningManEndDate: season.burningManEndDate,
    earliestArrival: season.earliestArrival,
    latestDeparture: season.latestDeparture,
    departureCutoff: season.departureCutoff,
    reservationFeeDollars: String(Math.round(season.reservationFeeCents / 100)),
    maxMembers: String(season.maxMembers),
    applicationsOpen: season.applicationsOpen,
    paymentsEnabled: season.paymentsEnabled,
    newbieInvitesEnabled: season.newbieInvitesEnabled,
    allowlistEnabled: season.allowlistEnabled,
  };
}

export default function OpsSeasonsPage() {
  const {
    seasons,
    isLoading,
    selectedSeasonId,
    setSelectedSeasonId,
    opsPassword,
  } = useOpsSeason();

  const createSeason = useMutation(api.seasons.createSeason);
  const updateSeason = useMutation(api.seasons.updateSeason);
  const setActiveSeason = useMutation(api.seasons.setActiveSeason);
  const seedAllowlist = useMutation(api.seasons.seedAllowlistFromSeason);
  const runBootstrapBackfill = useMutation(api.seasons.bootstrapAndBackfill);

  // Create / edit modal state
  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editingSeasonId, setEditingSeasonId] = useState<Id<"seasons"> | null>(null);
  const [formValues, setFormValues] = useState<SeasonFormValues>(() =>
    defaultFormForNextYear([])
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [isSavingForm, setIsSavingForm] = useState(false);

  // Activate modal state
  const [activateTarget, setActivateTarget] = useState<OpsSeasonItem | null>(null);
  const [activateConfirmText, setActivateConfirmText] = useState("");
  const [activateError, setActivateError] = useState<string | null>(null);
  const [isActivating, setIsActivating] = useState(false);

  // Seed allowlist modal state
  const [seedTarget, setSeedTarget] = useState<OpsSeasonItem | null>(null);
  const [seedSourceId, setSeedSourceId] = useState<Id<"seasons"> | "">("");
  const [seedPreview, setSeedPreview] = useState<SeedPreviewResult | null>(null);
  const [seedResult, setSeedResult] = useState<SeedPreviewResult | null>(null);
  const [seedError, setSeedError] = useState<string | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);

  // Backfill state
  const [backfillReport, setBackfillReport] = useState<BackfillReport | null>(null);
  const [backfillError, setBackfillError] = useState<string | null>(null);
  const [isBackfilling, setIsBackfilling] = useState(false);

  const openCreateModal = () => {
    setFormValues(defaultFormForNextYear(seasons));
    setEditingSeasonId(null);
    setFormError(null);
    setModalMode("create");
  };

  const openEditModal = (season: OpsSeasonItem) => {
    setFormValues(formValuesFromSeason(season));
    setEditingSeasonId(season._id);
    setFormError(null);
    setModalMode("edit");
  };

  const openSeedModal = (target: OpsSeasonItem) => {
    const otherSeasons = seasons.filter((s) => s._id !== target._id);
    const priorSeason =
      otherSeasons.find((s) => s.year < target.year) ?? otherSeasons[0];
    setSeedTarget(target);
    setSeedSourceId(priorSeason?._id ?? "");
    setSeedPreview(null);
    setSeedResult(null);
    setSeedError(null);
  };

  const handleSaveSeason = async (event: FormEvent) => {
    event.preventDefault();
    if (!opsPassword) {
      setFormError("Ops password missing. Refresh and sign in again.");
      return;
    }

    const feeDollars = Number(formValues.reservationFeeDollars);
    const maxMembers = Number(formValues.maxMembers);
    if (!Number.isFinite(feeDollars) || feeDollars < 0) {
      setFormError("Reservation fee must be a valid dollar amount.");
      return;
    }
    if (!Number.isInteger(maxMembers) || maxMembers < 0) {
      setFormError("Max members must be a whole number (0 for unlimited).");
      return;
    }

    setFormError(null);
    setIsSavingForm(true);
    try {
      const feeCents = Math.round(feeDollars * 100);
      if (modalMode === "create") {
        const res = await createSeason({
          opsPassword,
          year: formValues.year.trim(),
          name: formValues.name.trim(),
          burningManStartDate: formValues.burningManStartDate,
          burningManEndDate: formValues.burningManEndDate,
          earliestArrival: formValues.earliestArrival,
          latestDeparture: formValues.latestDeparture,
          departureCutoff: formValues.departureCutoff,
          reservationFeeCents: feeCents,
          maxMembers,
          applicationsOpen: formValues.applicationsOpen,
          paymentsEnabled: formValues.paymentsEnabled,
          newbieInvitesEnabled: formValues.newbieInvitesEnabled,
          allowlistEnabled: formValues.allowlistEnabled,
        });
        setSelectedSeasonId(res.seasonId);
      } else if (modalMode === "edit" && editingSeasonId) {
        await updateSeason({
          opsPassword,
          seasonId: editingSeasonId,
          name: formValues.name.trim(),
          burningManStartDate: formValues.burningManStartDate,
          burningManEndDate: formValues.burningManEndDate,
          earliestArrival: formValues.earliestArrival,
          latestDeparture: formValues.latestDeparture,
          departureCutoff: formValues.departureCutoff,
          reservationFeeCents: feeCents,
          maxMembers,
          applicationsOpen: formValues.applicationsOpen,
          paymentsEnabled: formValues.paymentsEnabled,
          newbieInvitesEnabled: formValues.newbieInvitesEnabled,
          allowlistEnabled: formValues.allowlistEnabled,
        });
      }
      setModalMode(null);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Failed to save season"
      );
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleConfirmActivate = async () => {
    if (!opsPassword || !activateTarget) return;
    setActivateError(null);
    setIsActivating(true);
    try {
      await setActiveSeason({ opsPassword, seasonId: activateTarget._id });
      setSelectedSeasonId(activateTarget._id);
      setActivateTarget(null);
      setActivateConfirmText("");
    } catch (error) {
      setActivateError(
        error instanceof Error ? error.message : "Failed to activate season"
      );
    } finally {
      setIsActivating(false);
    }
  };

  const handleRunSeed = async (dryRun: boolean) => {
    if (!opsPassword || !seedTarget || !seedSourceId) return;
    setSeedError(null);
    setIsSeeding(true);
    try {
      const result = (await seedAllowlist({
        opsPassword,
        sourceSeasonId: seedSourceId as Id<"seasons">,
        targetSeasonId: seedTarget._id,
        dryRun,
      })) as SeedPreviewResult;
      if (dryRun) {
        setSeedPreview(result);
        setSeedResult(null);
      } else {
        setSeedResult(result);
        setSeedPreview(null);
        setSelectedSeasonId(seedTarget._id);
      }
    } catch (error) {
      setSeedError(
        error instanceof Error ? error.message : "Failed to seed allowlist"
      );
    } finally {
      setIsSeeding(false);
    }
  };

  const handleRunBackfill = async (dryRun: boolean) => {
    if (!opsPassword) return;
    setBackfillError(null);
    setIsBackfilling(true);
    try {
      if (dryRun) {
        const result = (await runBootstrapBackfill({
          opsPassword,
          dryRun: true,
        })) as BackfillReport;
        setBackfillReport(result);
        return;
      }

      const MAX_BATCHES = 100;
      let accumulated: BackfillReport | null = null;

      for (let batch = 0; batch < MAX_BATCHES; batch++) {
        const result = (await runBootstrapBackfill({
          opsPassword,
          dryRun: false,
        })) as BackfillReport;

        if (!accumulated) {
          accumulated = {
            ...result,
            tables: Object.fromEntries(
              Object.entries(result.tables).map(([name, stat]) => [
                name,
                { ...stat },
              ])
            ),
            event_logs: { ...result.event_logs },
          };
        } else {
          const prevReport: BackfillReport = accumulated;
          accumulated = {
            ...prevReport,
            createdSeason: prevReport.createdSeason || result.createdSeason,
            tables: Object.fromEntries(
              Object.entries(result.tables).map(([name, stat]) => {
                const prev = prevReport.tables[name];
                return [
                  name,
                  {
                    total: stat.total,
                    missingSeasonId:
                      (prev?.missingSeasonId ?? 0) + stat.missingSeasonId,
                    patched: (prev?.patched ?? 0) + stat.patched,
                  },
                ];
              })
            ),
            event_logs: {
              total: prevReport.event_logs.patched + result.event_logs.total,
              missingSeasonId:
                prevReport.event_logs.patched +
                result.event_logs.missingSeasonId,
              patched:
                prevReport.event_logs.patched + result.event_logs.patched,
              hasMore: result.event_logs.hasMore,
            },
          };
        }

        setBackfillReport(accumulated);

        if (!result.event_logs.hasMore) {
          break;
        }
      }
    } catch (error) {
      setBackfillError(
        error instanceof Error ? error.message : "Failed to run backfill"
      );
    } finally {
      setIsBackfilling(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin h-8 w-8 border-2 border-emerald-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Seasons</h1>
          <p className="mt-2 text-slate-400">
            Compare year-over-year metrics, prepare upcoming Burning Man seasons,
            seed allowlists from prior years, and switch the active season.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-400 transition-colors"
        >
          + New Season
        </button>
      </div>

      {/* Year-over-Year Comparison Table */}
      {seasons.length === 0 ? (
        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-6">
          <h2 className="text-lg font-semibold text-amber-200">
            No seasons configured yet
          </h2>
          <p className="mt-2 text-sm text-amber-100/80">
            Run the one-time Bootstrap &amp; Backfill tool below to create the 2026
            season from your existing config and link all existing records without
            losing any data.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white/5 ring-1 ring-white/10">
          <table className="min-w-full divide-y divide-white/10 text-left text-sm">
            <thead className="bg-slate-900/60 text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3">Season</th>
                <th className="px-4 py-3">Dates</th>
                <th className="px-4 py-3 text-right">Signups</th>
                <th className="px-4 py-3 text-right">Confirmed</th>
                <th className="px-4 py-3 text-right">Alumni / Newbie</th>
                <th className="px-4 py-3 text-right">Early Dep.</th>
                <th className="px-4 py-3 text-right">Cancelled</th>
                <th className="px-4 py-3 text-right">Allowlist</th>
                <th className="px-4 py-3">Flags</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-slate-200">
              {seasons.map((season) => {
                const isSelected = season._id === selectedSeasonId;
                return (
                  <tr
                    key={season._id}
                    className={
                      isSelected ? "bg-emerald-500/5" : "hover:bg-white/5"
                    }
                  >
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">
                          {season.year}
                        </span>
                        {season.isActive && (
                          <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
                            Active
                          </span>
                        )}
                        {isSelected && !season.isActive && (
                          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300 ring-1 ring-amber-400/30">
                            Viewing
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">{season.name}</div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-300">
                      <div>
                        {season.burningManStartDate} → {season.burningManEndDate}
                      </div>
                      <div className="text-slate-500">
                        Cutoff: {season.departureCutoff} · $
                        {Math.round(season.reservationFeeCents / 100)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap font-medium">
                      {season.stats.activeSignups}{" "}
                      <span className="text-xs text-slate-500">
                        / {season.maxMembers}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap text-emerald-300 font-semibold">
                      {season.stats.confirmedCount}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap text-xs">
                      {season.stats.alumniCount} / {season.stats.newbieCount}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      {season.stats.earlyDepartureCount}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap text-slate-400">
                      {season.stats.cancelledCount}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      {season.stats.allowlistCount}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex flex-wrap gap-1 text-[11px]">
                        <span
                          className={`rounded px-1.5 py-0.5 ${
                            season.applicationsOpen
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-slate-700 text-slate-400"
                          }`}
                        >
                          {season.applicationsOpen ? "Apps Open" : "Apps Closed"}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 ${
                            season.paymentsEnabled
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-slate-700 text-slate-400"
                          }`}
                        >
                          {season.paymentsEnabled ? "Pay On" : "Pay Off"}
                        </span>
                        {season.allowlistEnabled && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                            Allowlist
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {!isSelected && (
                          <button
                            type="button"
                            onClick={() => setSelectedSeasonId(season._id)}
                            className="rounded-md bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/20 transition-colors"
                          >
                            View
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(season)}
                          className="rounded-md bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/20 transition-colors"
                        >
                          Edit
                        </button>
                        {seasons.length > 1 && (
                          <button
                            type="button"
                            onClick={() => openSeedModal(season)}
                            className="rounded-md bg-sky-500/20 px-2.5 py-1 text-xs font-medium text-sky-200 hover:bg-sky-500/30 transition-colors"
                          >
                            Seed Allowlist
                          </button>
                        )}
                        {!season.isActive && (
                          <button
                            type="button"
                            onClick={() => {
                              setActivateTarget(season);
                              setActivateConfirmText("");
                              setActivateError(null);
                            }}
                            className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
                          >
                            Set Active
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Migration / Bootstrap & Backfill Card */}
      <div className="rounded-xl bg-white/5 p-6 ring-1 ring-white/10 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Legacy Data Bootstrap &amp; Backfill
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Idempotent migration tool. Creates the 2026 season from live config if
              missing and tags any legacy rows that lack a{" "}
              <code className="text-slate-300">seasonId</code>. Safe to re-run at any
              time; never touches rows already tagged with a season.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleRunBackfill(true)}
              disabled={isBackfilling}
              className="rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20 disabled:opacity-50 transition-colors"
            >
              {isBackfilling ? "Running..." : "Preview (Dry Run)"}
            </button>
            <button
              type="button"
              onClick={() => handleRunBackfill(false)}
              disabled={isBackfilling}
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500 disabled:opacity-50 transition-colors"
            >
              {isBackfilling ? "Running..." : "Run Backfill"}
            </button>
          </div>
        </div>

        {backfillError && (
          <p className="text-sm text-red-400" role="alert">
            {backfillError}
          </p>
        )}

        {backfillReport && (
          <div className="rounded-lg bg-slate-900/70 p-4 ring-1 ring-white/10 space-y-3 text-xs">
            <div className="flex flex-wrap gap-4 text-slate-300">
              <span>
                Mode:{" "}
                <strong className="text-white">
                  {backfillReport.dryRun ? "Dry Run" : "Live"}
                </strong>
              </span>
              <span>
                Target Year:{" "}
                <strong className="text-white">{backfillReport.year}</strong>
              </span>
              {backfillReport.wouldCreateSeason && (
                <span className="text-amber-300">
                  Will create {backfillReport.year} season
                </span>
              )}
              {backfillReport.createdSeason && (
                <span className="text-emerald-300">
                  Created {backfillReport.year} season!
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(backfillReport.tables).map(([name, stat]) => (
                <div
                  key={name}
                  className="rounded bg-white/5 px-3 py-2 flex items-center justify-between"
                >
                  <span className="font-mono text-slate-300">{name}</span>
                  <span className="text-slate-400">
                    {stat.missingSeasonId} missing / {stat.patched} patched ({stat.total}{" "}
                    total)
                  </span>
                </div>
              ))}
              <div className="rounded bg-white/5 px-3 py-2 flex items-center justify-between">
                <span className="font-mono text-slate-300">event_logs</span>
                <span className="text-slate-400">
                  {backfillReport.dryRun
                    ? `${
                        backfillReport.event_logs.missingSeasonId > 500
                          ? "500+"
                          : backfillReport.event_logs.missingSeasonId
                      } missing / 0 patched`
                    : `${backfillReport.event_logs.patched} patched (${
                        backfillReport.event_logs.hasMore
                          ? "more remaining"
                          : "0 remaining"
                      })`}
                </span>
              </div>
            </div>
            {backfillReport.event_logs.hasMore && (
              <p className="text-amber-300">
                {isBackfilling
                  ? "Backfilling remaining event_logs batches..."
                  : "More event_logs remain — click \u201cRun Backfill\u201d again to continue."}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Create / Edit Season Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl bg-slate-900 p-6 ring-1 ring-white/10 shadow-2xl my-8">
            <h3 className="text-xl font-bold text-white">
              {modalMode === "create"
                ? "Create New Season"
                : `Edit ${formValues.year} Season`}
            </h3>
            <form onSubmit={handleSaveSeason} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Year
                  </label>
                  <input
                    type="text"
                    required
                    disabled={modalMode === "edit"}
                    value={formValues.year}
                    onChange={(e) =>
                      setFormValues((v) => ({ ...v, year: e.target.value }))
                    }
                    placeholder="2027"
                    className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm text-white border border-slate-700 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={formValues.name}
                    onChange={(e) =>
                      setFormValues((v) => ({ ...v, name: e.target.value }))
                    }
                    placeholder="Burning Man 2027"
                    className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm text-white border border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Burning Man Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={formValues.burningManStartDate}
                    onChange={(e) =>
                      setFormValues((v) => ({
                        ...v,
                        burningManStartDate: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm text-white border border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Burning Man End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={formValues.burningManEndDate}
                    onChange={(e) =>
                      setFormValues((v) => ({
                        ...v,
                        burningManEndDate: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm text-white border border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Earliest Arrival
                  </label>
                  <input
                    type="date"
                    required
                    value={formValues.earliestArrival}
                    onChange={(e) =>
                      setFormValues((v) => ({
                        ...v,
                        earliestArrival: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm text-white border border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Latest Departure
                  </label>
                  <input
                    type="date"
                    required
                    value={formValues.latestDeparture}
                    onChange={(e) =>
                      setFormValues((v) => ({
                        ...v,
                        latestDeparture: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm text-white border border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Early Departure Cutoff
                  </label>
                  <input
                    type="date"
                    required
                    value={formValues.departureCutoff}
                    onChange={(e) =>
                      setFormValues((v) => ({
                        ...v,
                        departureCutoff: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm text-white border border-slate-700"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Fee (USD)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={formValues.reservationFeeDollars}
                      onChange={(e) =>
                        setFormValues((v) => ({
                          ...v,
                          reservationFeeDollars: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm text-white border border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Max Members (0 = unlimited)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={formValues.maxMembers}
                      onChange={(e) =>
                        setFormValues((v) => ({ ...v, maxMembers: e.target.value }))
                      }
                      className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm text-white border border-slate-700"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-lg bg-white/5 p-3 text-xs text-slate-200">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formValues.applicationsOpen}
                    onChange={(e) =>
                      setFormValues((v) => ({
                        ...v,
                        applicationsOpen: e.target.checked,
                      }))
                    }
                    className="rounded border-white/20 bg-slate-900 text-emerald-500"
                  />
                  Applications Open
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formValues.paymentsEnabled}
                    onChange={(e) =>
                      setFormValues((v) => ({
                        ...v,
                        paymentsEnabled: e.target.checked,
                      }))
                    }
                    className="rounded border-white/20 bg-slate-900 text-emerald-500"
                  />
                  Payments Enabled
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formValues.allowlistEnabled}
                    onChange={(e) =>
                      setFormValues((v) => ({
                        ...v,
                        allowlistEnabled: e.target.checked,
                      }))
                    }
                    className="rounded border-white/20 bg-slate-900 text-emerald-500"
                  />
                  Allowlist Enabled
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formValues.newbieInvitesEnabled}
                    onChange={(e) =>
                      setFormValues((v) => ({
                        ...v,
                        newbieInvitesEnabled: e.target.checked,
                      }))
                    }
                    className="rounded border-white/20 bg-slate-900 text-emerald-500"
                  />
                  Newbie Invites Enabled
                </label>
              </div>

              {formError && (
                <p className="text-sm text-red-400" role="alert">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingForm}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {isSavingForm
                    ? "Saving..."
                    : modalMode === "create"
                      ? "Create Season"
                      : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Seed Allowlist Modal */}
      {seedTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-xl bg-slate-900 p-6 ring-1 ring-white/10 shadow-2xl space-y-4">
            <h3 className="text-xl font-bold text-white">
              Seed {seedTarget.year} Allowlist
            </h3>
            <p className="text-sm text-slate-300">
              Copies everyone who was invited on a previous season&apos;s allowlist
              (including cancelled or non-applying invitees) plus anyone who applied
              that year. Confirmed newbies from that season are automatically
              promoted to <strong className="text-emerald-300">alumni</strong>. You
              can trim anyone afterward on the Allowlist page.
            </p>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Copy from season
              </label>
              <select
                value={seedSourceId}
                onChange={(e) => {
                  setSeedSourceId(e.target.value as Id<"seasons">);
                  setSeedPreview(null);
                  setSeedResult(null);
                }}
                className="w-full rounded-lg bg-slate-800 px-3 py-2 text-sm text-white border border-slate-700"
              >
                {seasons
                  .filter((s) => s._id !== seedTarget._id)
                  .map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.year} ({s.stats.allowlistCount} allowlisted ·{" "}
                      {s.stats.confirmedCount} confirmed)
                    </option>
                  ))}
              </select>
            </div>

            {seedError && (
              <p className="text-sm text-red-400" role="alert">
                {seedError}
              </p>
            )}

            {seedPreview && (
              <div className="rounded-lg bg-sky-500/10 border border-sky-400/30 p-4 text-sm text-sky-100 space-y-1">
                <p className="font-semibold text-sky-200">
                  Preview ({seedPreview.sourceYear} → {seedPreview.targetYear})
                </p>
                <p>
                  Will add <strong>{seedPreview.added}</strong> new email(s) (
                  {seedPreview.alreadyPresent} already on {seedPreview.targetYear}{" "}
                  allowlist).
                </p>
                <p className="text-xs text-sky-200/80">
                  {seedPreview.promotedToAlumni} confirmed newbie(s) promoted to
                  alumni. Total candidates checked: {seedPreview.totalCandidates}.
                </p>
              </div>
            )}

            {seedResult && (
              <div className="rounded-lg bg-emerald-500/10 border border-emerald-400/30 p-4 text-sm text-emerald-100 space-y-2">
                <p className="font-semibold text-emerald-300">
                  Added {seedResult.added} email(s) to {seedResult.targetYear}!
                </p>
                <p className="text-xs text-emerald-200/80">
                  Skipped {seedResult.alreadyPresent} existing · Promoted{" "}
                  {seedResult.promotedToAlumni} confirmed newbie(s) to alumni.
                </p>
                <Link
                  href="/ops/allowlist"
                  className="inline-block rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-400"
                >
                  Open {seedResult.targetYear} Allowlist to review &amp; trim →
                </Link>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSeedTarget(null)}
                className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-700"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => handleRunSeed(true)}
                disabled={isSeeding || !seedSourceId}
                className="rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20 disabled:opacity-50"
              >
                {isSeeding ? "Working..." : "Preview (Dry Run)"}
              </button>
              <button
                type="button"
                onClick={() => handleRunSeed(false)}
                disabled={isSeeding || !seedSourceId}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {isSeeding ? "Seeding..." : "Seed Allowlist"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Activate Season Confirmation Modal */}
      {activateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl bg-slate-900 p-6 ring-1 ring-white/10 shadow-2xl space-y-4">
            <h3 className="text-xl font-bold text-white">
              Activate {activateTarget.year} Season
            </h3>
            <p className="text-sm text-slate-300">
              This will switch the live member portal (landing page, /apply,
              /dashboard, /profile, /shifts) to{" "}
              <strong className="text-white">{activateTarget.name}</strong>. Past
              seasons remain viewable in read-only mode.
            </p>
            <div>
              <label className="block text-sm text-slate-300 mb-2">
                Type{" "}
                <span className="font-mono font-bold text-white">
                  activate{activateTarget.year}
                </span>{" "}
                to confirm:
              </label>
              <input
                type="text"
                value={activateConfirmText}
                onChange={(e) => setActivateConfirmText(e.target.value)}
                placeholder={`activate${activateTarget.year}`}
                autoFocus
                className="w-full rounded-lg bg-slate-800 px-3 py-2 text-white border border-slate-700"
              />
            </div>
            {activateError && (
              <p className="text-sm text-red-400" role="alert">
                {activateError}
              </p>
            )}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setActivateTarget(null)}
                className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmActivate}
                disabled={
                  isActivating ||
                  activateConfirmText !== `activate${activateTarget.year}`
                }
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isActivating ? "Activating..." : "Activate Season"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
