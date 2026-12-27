"use client";

import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { headerButton, HeaderIcon } from "./HeaderControl";

// The active page owns identity and its lifetime. The shell only provides a
// destination: no second profile store, route inference, or retained stale slot.
export const HeaderIdentityTarget = createContext<HTMLElement | null>(null);

export function HeaderIdentity({ children }: { children: ReactNode }) {
  const target = useContext(HeaderIdentityTarget);
  return target ? createPortal(children, target) : null;
}

export function HeaderNickname({
  nickname,
  onEdit,
}: {
  nickname: string;
  onEdit?: () => void;
}) {
  const identity = (
    <>
      <HeaderIcon name="user" />
      <span title={onEdit ? undefined : nickname} className="truncate">
        {nickname}
      </span>
    </>
  );
  const label = "gap-1.5 px-1 text-sm font-semibold sm:px-2";
  return onEdit ? (
    <button
      type="button"
      onClick={onEdit}
      title={nickname}
      aria-label={`Edit nickname: ${nickname}`}
      className={`${headerButton} ${label}`}
    >
      {identity}
    </button>
  ) : (
    <span className={`flex min-w-0 items-center ${label}`}>
      {identity}
    </span>
  );
}
