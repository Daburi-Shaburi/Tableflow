/**
 * Normalizes Philippine mobile numbers (09XXXXXXXXX, 639XXXXXXXXX, +639XXXXXXXXX)
 * into 09XXXXXXXXX format. Returns null if invalid.
 */
export function normalizePhMobile(raw) {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^639\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  return null;
}

/**
 * Converts a Philippine mobile number into E.164 format (+639XXXXXXXXX)
 * required by Supabase Phone Auth.
 */
export function toE164PhMobile(raw) {
  const local = normalizePhMobile(raw);
  if (!local) return null;
  return `+63${local.slice(1)}`;
}

/**
 * Sends a 6-digit SMS OTP via Supabase Phone Auth.
 */
export async function sendSupabasePhoneOtp(supabase, rawMobile) {
  const e164 = toE164PhMobile(rawMobile);
  if (!e164) {
    return { sent: false, phone: null, error: 'Invalid Philippine mobile number.' };
  }

  const { error } = await supabase.auth.signInWithOtp({
    phone: e164,
    options: {
      shouldCreateUser: true,
    },
  });

  if (error) {
    console.error('Supabase Phone Auth signInWithOtp error:', error.message);
    return { sent: false, phone: e164, error: error.message };
  }

  return { sent: true, phone: e164, error: null };
}

/**
 * Verifies a 6-digit SMS OTP via Supabase Phone Auth.
 */
export async function verifySupabasePhoneOtp(supabase, rawMobile, otp) {
  const e164 = toE164PhMobile(rawMobile);
  if (!e164) {
    return { verified: false, phone: null, error: 'Invalid Philippine mobile number.' };
  }

  const token = String(otp || '').trim();
  if (!/^\d{6}$/.test(token)) {
    return { verified: false, phone: e164, error: 'Please enter the 6-digit OTP code.' };
  }

  const { data, error } = await supabase.auth.verifyOtp({
    phone: e164,
    token,
    type: 'sms',
  });

  if (error || !data?.user) {
    return {
      verified: false,
      phone: e164,
      error: error?.message || 'Invalid or expired OTP code.',
    };
  }

  return { verified: true, phone: e164, authUser: data.user, error: null };
}
