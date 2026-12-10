"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
import { Field } from "../forms/Field";
import {
  SLEEPING_TYPE_LABELS,
  SleepingType,
  sleepingDisplayName,
  toOptions,
} from "@/lib/attendeeProfile/options";
import {
  ConditionalBox,
  InfoNote,
  ProfileData,
  SectionCard,
  useSaveState,
} from "./shared";

const NEW_GROUP = "__new__";

export function SleepingSection({
  data,
  complete,
  readOnly = false,
  seasonId,
}: {
  data: ProfileData;
  complete: boolean;
  readOnly?: boolean;
  seasonId?: Id<"seasons">;
}) {
  const vehicles = useQuery(api.vehicles.list, seasonId ? { seasonId } : {}) ?? [];
  const groups = useQuery(api.sleepingGroups.list, seasonId ? { seasonId } : {}) ?? [];
  const saveSleeping = useMutation(api.attendeeProfiles.saveSleeping);
  const createGroup = useMutation(api.sleepingGroups.create);
  const updateGroup = useMutation(api.sleepingGroups.update);
  const { state, error, run, markDirty } = useSaveState();

  const [sleepingType, setSleepingType] = useState<"" | SleepingType>(
    data.profile.sleepingType ?? ""
  );
  const [vehicleChoice, setVehicleChoice] = useState(
    data.profile.sleepingVehicleId ?? ""
  );
  const [groupChoice, setGroupChoice] = useState(data.profile.sleepingGroupId ?? "");
  const [newGroupName, setNewGroupName] = useState("");
  const [renamingGroup, setRenamingGroup] = useState(false);
  const [renameValue, setRenameValue] = useState("");

  const selectedGroup = groups.find((group) => group._id === groupChoice);
  const priorGroup = groups.find((group) => group.usedByMePreviously);

  const sortedVehicles = [...vehicles].sort((a, b) => {
    if (a.usedByMePreviously !== b.usedByMePreviously) {
      return a.usedByMePreviously ? -1 : 1;
    }
    if (a.usedInCurrentSeason !== b.usedInCurrentSeason) {
      return a.usedInCurrentSeason ? -1 : 1;
    }
    return sleepingDisplayName(a).localeCompare(sleepingDisplayName(b));
  });

  const sortedGroups = [...groups].sort((a, b) => {
    if (a.usedByMePreviously !== b.usedByMePreviously) {
      return a.usedByMePreviously ? -1 : 1;
    }
    if (a.usedInCurrentSeason !== b.usedInCurrentSeason) {
      return a.usedInCurrentSeason ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  // Trailer combos show the trailer name here — that's the part people
  // sleep in — otherwise the vehicle name.
  const vehicleOptions = sortedVehicles.map((vehicle) => {
    const parts = [sleepingDisplayName(vehicle)];
    if (vehicle.usedByMePreviously) {
      parts.push("★ yours from last year");
    } else if (!vehicle.usedInCurrentSeason) {
      parts.push("prior season");
    }
    if (vehicle.sleeperCount > 0) {
      parts.push(
        `${vehicle.sleeperCount} sleeper${vehicle.sleeperCount === 1 ? "" : "s"}`
      );
    }
    return {
      value: vehicle._id,
      label: parts.join(" · "),
    };
  });

  const groupOptions = [
    ...(!readOnly ? [{ value: NEW_GROUP, label: "+ Add a new shiftpod/tent…" }] : []),
    ...sortedGroups.map((group) => {
      const parts = [group.name];
      if (group.usedByMePreviously) {
        parts.push("★ yours from last year");
      } else if (!group.usedInCurrentSeason) {
        parts.push("prior season");
      }
      if (group.sleeperCount > 0) {
        parts.push(
          `${group.sleeperCount} sleeper${group.sleeperCount === 1 ? "" : "s"}`
        );
      }
      return {
        value: group._id,
        label: parts.join(" · "),
      };
    }),
  ];

  const handleSave = () =>
    run(async () => {
      if (!sleepingType) {
        throw new Error("Please select where you are sleeping");
      }

      let sleepingGroupId: Id<"sleeping_groups"> | undefined;
      if (sleepingType === "own_shiftpod_or_tent") {
        if (groupChoice === NEW_GROUP) {
          sleepingGroupId = await createGroup({ name: newGroupName });
        } else if (groupChoice) {
          sleepingGroupId = groupChoice as Id<"sleeping_groups">;
          if (renamingGroup) {
            await updateGroup({ groupId: sleepingGroupId, name: renameValue });
            setRenamingGroup(false);
          }
        } else {
          throw new Error("Please select or add your shiftpod/tent");
        }
      }

      await saveSleeping({
        sleepingType,
        sleepingVehicleId:
          sleepingType === "rv_trailer_vehicle" && vehicleChoice
            ? (vehicleChoice as Id<"vehicles">)
            : undefined,
        sleepingGroupId,
      });

      if (sleepingGroupId && groupChoice === NEW_GROUP) {
        setGroupChoice(sleepingGroupId);
        setNewGroupName("");
      }
    });

  return (
    <SectionCard
      title="Sleeping Accommodations"
      sub="Separate from Transport — a driver can still sleep in a shiftpod."
      complete={complete}
      saveState={state}
      error={error}
      onSave={handleSave}
      readOnly={readOnly}
    >
      <Field
        label="Where are you sleeping?"
        as="select"
        required
        value={sleepingType}
        options={toOptions(SLEEPING_TYPE_LABELS)}
        onChange={(event) => {
          setSleepingType(event.target.value as "" | SleepingType);
          markDirty();
        }}
      />

      {sleepingType === "rv_trailer_vehicle" && (
        <ConditionalBox flag='Shown because "RV / Trailer / Vehicle" was selected'>
          <Field
            label="Which RV/trailer/vehicle?"
            as="select"
            required
            value={vehicleChoice}
            options={vehicleOptions}
            hint={
              vehicleOptions.length === 0
                ? "No vehicles yet — add one under Transport first."
                : "Add new vehicles under Transport; they show up here."
            }
            onChange={(event) => {
              setVehicleChoice(event.target.value);
              markDirty();
            }}
          />
        </ConditionalBox>
      )}

      {sleepingType === "own_shiftpod_or_tent" && (
        <ConditionalBox flag='Shown because "My Own Shiftpod or Tent" was selected'>
          <div className="space-y-4">
            {!readOnly && priorGroup && groupChoice !== priorGroup._id && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                <span>
                  Same shiftpod/tent as last year? <strong>{priorGroup.name}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setGroupChoice(priorGroup._id);
                    setRenamingGroup(false);
                    markDirty();
                  }}
                  className="rounded-md bg-emerald-500 px-2.5 py-1 font-semibold text-white hover:bg-emerald-400 transition-colors"
                >
                  Reuse
                </button>
              </div>
            )}

            <Field
              label="Shiftpod / tent name"
              as="select"
              required
              value={groupChoice}
              options={groupOptions}
              onChange={(event) => {
                setGroupChoice(event.target.value);
                setRenamingGroup(false);
                markDirty();
              }}
            />
            {!readOnly && selectedGroup?.createdByMe && !selectedGroup.lockedByPastSeason && !renamingGroup && (
              <button
                type="button"
                onClick={() => {
                  setRenameValue(selectedGroup.name);
                  setRenamingGroup(true);
                  markDirty();
                }}
                className="rounded-md bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-all"
              >
                Rename
              </button>
            )}
            {!readOnly && selectedGroup?.createdByMe && selectedGroup.lockedByPastSeason && (
              <InfoNote>
                Used in a previous season — name is locked to preserve history. Pick &ldquo;+ Add a new shiftpod/tent…&rdquo; if you brought a different one.
              </InfoNote>
            )}
            {!readOnly && renamingGroup && (
              <Field
                label="New name"
                type="text"
                required
                value={renameValue}
                hint="Applies everywhere this shiftpod/tent is referenced. Saved when you save this section."
                onChange={(event) => {
                  setRenameValue(event.target.value);
                  markDirty();
                }}
              />
            )}
            {!readOnly && groupChoice === NEW_GROUP && (
              <Field
                label="New shiftpod/tent name"
                type="text"
                required
                value={newGroupName}
                placeholder="e.g. Camp Shiftpod"
                onChange={(event) => {
                  setNewGroupName(event.target.value);
                  markDirty();
                }}
              />
            )}
          </div>
        </ConditionalBox>
      )}

      {sleepingType === "need_camp_shiftpod" && (
        <ConditionalBox flag='Shown because "Need a DeMentha Shiftpod" was selected'>
          <InfoNote>
            $150/person fee — informational only here. Payment is collected separately.
          </InfoNote>
        </ConditionalBox>
      )}
    </SectionCard>
  );
}
