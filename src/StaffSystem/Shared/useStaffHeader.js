'use client';

import { useEffect, useMemo, useState } from 'react';

/**
 * Formats a Date as 24-hour HH:mm:ss in GMT+8 (Asia/Manila).
 */
export function formatGmt8Time(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

/**
 * Resolves the staff member's last name for the topbar greeting.
 */
export function getStaffLastName(user, fallback = 'Staff') {
  const explicitLastName = String(user?.lastName || user?.last_name || '').trim();
  if (explicitLastName) return explicitLastName;

  const fullName = String(user?.full_name || user?.name || '').trim();
  if (fullName) {
    const parts = fullName.split(/\s+/);
    return parts[parts.length - 1];
  }

  const username = String(user?.username || '').trim();
  if (username) return username;

  return fallback;
}

/**
 * Provides a live 1-second GMT+8 clock string and the user's last name.
 */
export function useStaffHeader(user, fallback = 'Staff') {
  const [currentTime, setCurrentTime] = useState(() => formatGmt8Time());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(formatGmt8Time());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const lastName = useMemo(
    () => getStaffLastName(user, fallback),
    [user, fallback]
  );

  return { currentTime, lastName };
}
