"use client";

import { useEffect, useMemo, useState } from "react";
import { api, type StudentProfile } from "@/lib/api";
import MemberIcon from "@/components/dashboard/MemberIcon";
import styles from "./BulkEditMembersModal.module.css";

interface BulkAddRecipientsModalProps {
  token: string;
  open: boolean;
  onClose: () => void;
  onAddRecipients: (recipients: Record<string, StudentProfile>) => void;
}

const MAX_EMAILS = 500;

function parseEmailList(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[\s,;]+/)) {
    const email = part.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    result.push(email);
  }
  return result;
}

export default function BulkAddRecipientsModal({
  token,
  open,
  onClose,
  onAddRecipients,
}: BulkAddRecipientsModalProps) {
  const [rawEmails, setRawEmails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    addedCount: number;
    notFoundEmails: string[];
  } | null>(null);

  const parsedEmails = useMemo(() => parseEmailList(rawEmails), [rawEmails]);
  const tooManyEmails = parsedEmails.length > MAX_EMAILS;

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (parsedEmails.length === 0 || tooManyEmails || busy) return;

    setBusy(true);
    setError("");
    setResult(null);

    try {
      const res = await api.adminBulkResolveUsersByEmail(token, parsedEmails);
      const map: Record<string, StudentProfile> = {};
      for (const user of res.users) {
        if (user.id) map[user.id] = user;
      }
      if (Object.keys(map).length > 0) {
        onAddRecipients(map);
      }

      if (res.not_found_emails.length === 0) {
        setRawEmails("");
        onClose();
      } else {
        setResult({
          addedCount: res.users.length,
          notFoundEmails: res.not_found_emails,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resolve emails.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-add-recipients-title"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h3 id="bulk-add-recipients-title" className={styles.title}>
            <MemberIcon name="users" size={18} />
            Bulk Add Recipients by Email
          </h3>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            disabled={busy}
            aria-label="Close bulk add recipients dialog"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className={styles.body}>
            <p className={styles.subtitle}>
              Paste student emails (separated by newlines, commas, or spaces) to resolve and add
              them to your merit award selection.
            </p>

            <div className={styles.fieldGroup}>
              <div className={styles.labelRow}>
                <label className={styles.label} htmlFor="bulk-add-emails">
                  Member Emails
                </label>
                <span
                  className={`${styles.countPill} ${tooManyEmails ? styles.countPillError : ""}`}
                >
                  {parsedEmails.length} unique email{parsedEmails.length === 1 ? "" : "s"}
                  {tooManyEmails ? ` (max ${MAX_EMAILS})` : ""}
                </span>
              </div>
              <textarea
                id="bulk-add-emails"
                className={styles.textarea}
                value={rawEmails}
                onChange={(e) => {
                  setRawEmails(e.target.value);
                  setError("");
                }}
                placeholder={"student1@sst.scaler.com\nstudent2@sst.scaler.com, student3@sst.scaler.com"}
                disabled={busy}
              />
            </div>

            {error && (
              <p role="alert" className={styles.errorBox}>
                {error}
              </p>
            )}

            {result && (
              <div className={styles.resultBox} role="status">
                <p className={styles.resultSuccess}>
                  Added {result.addedCount} of {parsedEmails.length} email
                  {parsedEmails.length === 1 ? "" : "s"} to selection.
                </p>

                {result.notFoundEmails.length > 0 && (
                  <div>
                    <p className={styles.resultSectionTitle}>
                      Not found ({result.notFoundEmails.length}):
                    </p>
                    <ul className={styles.resultList}>
                      {result.notFoundEmails.map((email) => (
                        <li key={email}>{email}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className={styles.footer}>
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={onClose}
              disabled={busy}
            >
              {result ? "Done" : "Cancel"}
            </button>
            <button
              type="submit"
              className={styles.applyBtn}
              disabled={busy || parsedEmails.length === 0 || tooManyEmails}
            >
              {busy
                ? "Resolving…"
                : `Add ${parsedEmails.length} Email${parsedEmails.length === 1 ? "" : "s"}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

