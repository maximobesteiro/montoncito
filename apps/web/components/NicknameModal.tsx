"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Modal } from "./Modal";
import {
  nicknameValidationError,
  StaleGuestProfileError,
  type GuestProfile,
} from "@/lib/guest-profile";

type NicknameModalProps = {
  nickname: string;
  suggestions: readonly string[];
  onSave: (draft: string, base?: GuestProfile) => Promise<void>;
  baseProfile?: GuestProfile;
  onCancel: () => void;
  loadSuggestions?: () => Promise<readonly string[]>;
  children?: ReactNode;
};

// Mount only for an active editing session. The caller owns voluntary-save or
// admission semantics; this presentation never initializes or saves a profile.
export function NicknameModal({
  nickname,
  suggestions,
  onSave,
  onCancel,
  loadSuggestions,
  baseProfile,
  children,
}: NicknameModalProps) {
  const id = useId();
  const [draft, setDraft] = useState(nickname);
  const base = useRef(baseProfile);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const mounted = useRef(true);
  const [shuffling, setShuffling] = useState(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const save = async () => {
    if (submitting.current || shuffling) return;
    const validation = nicknameValidationError(draft);
    if (validation) {
      setError(validation);
      return;
    }
    submitting.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave(draft, base.current);
    } catch (failure) {
      if (!mounted.current) return;
      if (failure instanceof StaleGuestProfileError && failure.confirmedProfile)
        base.current = failure.confirmedProfile;
      setError(
        failure instanceof Error
          ? failure.message
          : "Couldn't save your nickname. Please try again.",
      );
    } finally {
      submitting.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      variant="framed"
      title="Edit nickname"
      busy={saving}
      onCancel={onCancel}
      confirmForm={`${id}-form`}
      confirmDisabled={shuffling}
      confirmText={saving ? "Saving..." : "Save"}
    >
      {children}
      <form
        id={`${id}-form`}
        className="flex flex-col gap-3"
        aria-busy={saving}
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label htmlFor={id} className="font-bold">
          Nickname
        </label>
        <div className="flex flex-col items-start gap-3 min-[400px]:flex-row">
          <input
            id={id}
            value={draft}
            disabled={saving || shuffling}
            onChange={(event) => {
              setDraft(event.target.value);
              setError(null);
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
            className="dialog-input min-[400px]:flex-1"
          />
          <button
            type="button"
            className="dialog-action"
            disabled={
              saving ||
              shuffling ||
              (!loadSuggestions && suggestions.length === 0)
            }
            onClick={async () => {
              setShuffling(true);
              try {
                const available = loadSuggestions
                  ? await loadSuggestions()
                  : suggestions;
                if (!mounted.current) return;
                const choices = available.filter(
                  (name) => name.toLowerCase() !== draft.trim().toLowerCase(),
                );
                if (choices.length) {
                  setDraft(
                    choices[Math.floor(Math.random() * choices.length)]!,
                  );
                  setError(null);
                } else {
                  setError(
                    available.length
                      ? "Your draft is the only available generated nickname. You can save it or enter your own."
                      : "No generated nicknames are available. Enter your own nickname.",
                  );
                }
              } catch {
                if (mounted.current)
                  setError(
                    "Couldn't load nickname suggestions. Please try again.",
                  );
              } finally {
                if (mounted.current) setShuffling(false);
              }
            }}
          >
            {shuffling ? "Shuffling..." : "Shuffle"}
          </button>
        </div>
        <p id={`${id}-hint`} className="text-sm">
          Use up to 32 characters.
        </p>
        {error && (
          <p id={`${id}-error`} role="alert" className="text-sm">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
