"use client";

import { useEffect, useMemo, useState } from "react";
import {
  api,
  type AttendeeProfile,
  type EventRegistration,
  type EventSummaryItem,
  type StudentProfile,
} from "@/lib/api";
import { parseDateOrIST } from "@/lib/eventsData";
import MemberIcon from "@/components/dashboard/MemberIcon";
import styles from "./BulkEditMembersModal.module.css";

interface PullEventRecipientsModalProps {
  token: string;
  open: boolean;
  onClose: () => void;
  onAddRecipients: (recipients: Record<string, StudentProfile>) => void;
}

type PullStatusFilter =
  | "all_registered"
  | "checked_in"
  | "submitted"
  | "registered"
  | "waitlisted"
  | "absent"
  | "excused"
  | "all";

function hasSubmission(reg: EventRegistration): boolean {
  const sub = reg.submission;
  if (!sub) return false;
  return Boolean(
    sub.submitted_at ||
      sub.repo_url ||
      sub.slides_url ||
      sub.demo_url ||
      sub.paper_link ||
      sub.notes ||
      (sub.custom_fields && Object.keys(sub.custom_fields).length > 0)
  );
}

function matchesStatusFilter(reg: EventRegistration, filter: PullStatusFilter): boolean {
  if (filter === "all") return reg.status !== "cancelled";
  if (filter === "all_registered") {
    return reg.status !== "cancelled" && reg.status !== "waitlisted";
  }
  if (filter === "submitted") {
    return reg.status !== "cancelled" && hasSubmission(reg);
  }
  return reg.status === filter;
}

function toStudentProfile(uid: string, profile?: AttendeeProfile | null): StudentProfile {
  return {
    id: uid,
    full_name: profile?.full_name || "Club Member",
    email: profile?.email || "",
    avatar_url: profile?.avatar_url ?? null,
    batch_year: profile?.batch_year ?? null,
    tier: profile?.tier === "advanced" ? "advanced" : "beginner",
    role_label: profile?.role_label ?? null,
    is_verified: false,
    skills: [],
    social_links: {},
  };
}

function formatEventDate(startTime?: string | null): string {
  if (!startTime) return "";
  const parsed = parseDateOrIST(startTime);
  if (!parsed || !Number.isFinite(parsed.getTime())) return "";
  return parsed.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function PullEventRecipientsModal({
  token,
  open,
  onClose,
  onAddRecipients,
}: PullEventRecipientsModalProps) {
  const [events, setEvents] = useState<EventSummaryItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [statusFilter, setStatusFilter] = useState<PullStatusFilter>("all_registered");
  const [registrationsByEvent, setRegistrationsByEvent] = useState<
    Record<string, EventRegistration[]>
  >({});
  const [regsLoading, setRegsLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !token || events.length > 0) return;
    let active = true;
    setEventsLoading(true);
    setError("");
    api
      .listEvents(token, { limit: 100 })
      .then((res) => {
        if (!active) return;
        const items = res.events || [];
        setEvents(items);
        if (items.length > 0 && !selectedEventId) {
          setSelectedEventId(items[0].id);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load events.");
      })
      .finally(() => {
        if (active) setEventsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, token, events.length, selectedEventId]);

  useEffect(() => {
    if (!open || !token || !selectedEventId || registrationsByEvent[selectedEventId]) return;
    let active = true;
    setRegsLoading(true);
    setError("");
    api
      .adminGetEventRegistrations(token, selectedEventId)
      .then((regs) => {
        if (!active) return;
        setRegistrationsByEvent((prev) => ({ ...prev, [selectedEventId]: regs || [] }));
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load event registrations.");
      })
      .finally(() => {
        if (active) setRegsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, token, selectedEventId, registrationsByEvent]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const matchedRecipients = useMemo(() => {
    const regs = registrationsByEvent[selectedEventId] || [];
    const map: Record<string, StudentProfile> = {};
    for (const reg of regs) {
      if (!matchesStatusFilter(reg, statusFilter)) continue;

      if (reg.member_profiles && reg.member_profiles.length > 0) {
        for (const mp of reg.member_profiles) {
          if (mp.id && !mp.id.includes("@")) {
            map[mp.id] = toStudentProfile(mp.id, mp);
          }
        }
      }

      if (reg.user_id && !reg.user_id.includes("@") && !map[reg.user_id]) {
        map[reg.user_id] = toStudentProfile(reg.user_id, reg.user_profile);
      }

      for (const uid of reg.member_uids || []) {
        if (uid && !uid.includes("@") && !map[uid]) {
          map[uid] = toStudentProfile(uid, null);
        }
      }
    }
    return map;
  }, [registrationsByEvent, selectedEventId, statusFilter]);

  const matchedList = useMemo(() => Object.values(matchedRecipients), [matchedRecipients]);

  if (!open) return null;

  const handleApply = (event: React.FormEvent) => {
    event.preventDefault();
    if (matchedList.length === 0) return;
    onAddRecipients(matchedRecipients);
    onClose();
  };

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pull-event-recipients-title"
      onClick={onClose}
    >
      <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h3 id="pull-event-recipients-title" className={styles.title}>
            <MemberIcon name="calendar" size={18} />
            Pull Recipients from Event
          </h3>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close pull from event dialog"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleApply}>
          <div className={styles.body}>
            <p className={styles.subtitle}>
              Choose an event and participant status to pull all matching attendees (including team
              members) into your merit award selection.
            </p>

            <div className={styles.controlsGrid}>
              <div className={styles.selectField}>
                <label className={styles.label} htmlFor="pull-event-select">
                  Event
                </label>
                <select
                  id="pull-event-select"
                  className={styles.select}
                  value={selectedEventId}
                  onChange={(e) => {
                    setSelectedEventId(e.target.value);
                    setError("");
                  }}
                  disabled={eventsLoading || events.length === 0}
                >
                  {eventsLoading ? (
                    <option value="">Loading events…</option>
                  ) : events.length === 0 ? (
                    <option value="">No events found</option>
                  ) : (
                    events.map((ev) => {
                      const dateLabel = formatEventDate(ev.schedule?.start_time);
                      return (
                        <option key={ev.id} value={ev.id}>
                          {ev.title}
                          {dateLabel ? ` (${dateLabel})` : ""}
                        </option>
                      );
                    })
                  )}
                </select>
              </div>

              <div className={styles.selectField}>
                <label className={styles.label} htmlFor="pull-event-status">
                  Participant Status
                </label>
                <select
                  id="pull-event-status"
                  className={styles.select}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as PullStatusFilter)}
                  disabled={!selectedEventId}
                >
                  <option value="all_registered">All Registered (excl. waitlisted)</option>
                  <option value="checked_in">Present / Checked In</option>
                  <option value="submitted">Submitted Deliverable</option>
                  <option value="registered">Registered (Not Checked In)</option>
                  <option value="waitlisted">Waitlisted</option>
                  <option value="absent">Absent</option>
                  <option value="excused">Excused</option>
                  <option value="all">All Entries (incl. waitlisted)</option>
                </select>
              </div>
            </div>

            {error && (
              <p role="alert" className={styles.errorBox}>
                {error}
              </p>
            )}

            {selectedEventId && !error && (
              <div className={styles.resultBox} role="status">
                {regsLoading ? (
                  <p className={styles.subtitle}>Loading event registrations…</p>
                ) : (
                  <>
                    <p className={styles.resultSuccess}>
                      {matchedList.length} matching participant
                      {matchedList.length === 1 ? "" : "s"} found
                    </p>
                    {matchedList.length > 0 && (
                      <ul className={styles.resultList}>
                        {matchedList.map((m) => (
                          <li key={m.id}>
                            {m.full_name}
                            {m.email ? ` (${m.email})` : ""}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className={styles.footer}>
            <button type="button" className={styles.cancelBtn} onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className={styles.applyBtn}
              disabled={eventsLoading || regsLoading || matchedList.length === 0}
            >
              Add {matchedList.length} Recipient{matchedList.length === 1 ? "" : "s"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

