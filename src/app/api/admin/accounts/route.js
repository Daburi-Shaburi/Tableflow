import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { createServerSupabase } from '../../../../lib/supabase/server';
import { createTableManagementContext, TableAccessError } from '../../../../lib/tableside';
import {
  normalizePhMobile,
  sendSupabasePhoneOtp,
  toE164PhMobile,
} from '../../../../lib/staffVerification';

const CREATABLE_ROLES = ['Front Desk', 'Waiter', 'Cashier', 'Inventory Staff'];

function calculateAgeFromBirthday(birthdayStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthdayStr)) return null;
  const birth = new Date(`${birthdayStr}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age -= 1;
  }
  return age;
}

export async function GET(request) {
  try {
    const { roleGuard } = createTableManagementContext();
    const actor = await roleGuard.authenticateRequest(request);
    roleGuard.assertCanManageAccounts(actor);

    const supabase = await createServerSupabase();

    const { data: accounts, error } = await supabase
      .from('tbl_AccountDetail')
      .select('*')
      .order('staff_id', { ascending: true });

    if (error) {
      console.error('GET /api/admin/accounts error:', error);
      return NextResponse.json(
        { message: 'Failed to load staff accounts.' },
        { status: 500 }
      );
    }

    const userIds = (accounts || [])
      .map((acc) => acc.user_id)
      .filter((id) => id !== undefined && id !== null);

    let statusByUserId = new Map();
    let verificationByUserId = new Map();
    let passwordResetByUserId = new Map();

    if (userIds.length > 0) {
      let credRes = await supabase
        .from('tbl_UserCredentials')
        .select('user_id, is_active, verification_status, pending_password_hash')
        .in('user_id', userIds);

      if (
        credRes.error &&
        (credRes.error.code === '42703' ||
          credRes.error.code === 'PGRST204' ||
          String(credRes.error.message || '').toLowerCase().includes('pending_password_hash'))
      ) {
        credRes = await supabase
          .from('tbl_UserCredentials')
          .select('user_id, is_active, verification_status')
          .in('user_id', userIds);
      }

      const { data: creds, error: credError } = credRes;

      if (credError) {
        console.error('GET /api/admin/accounts credentials lookup error:', credError);
      } else if (Array.isArray(creds)) {
        statusByUserId = new Map(
          creds.map((c) => [String(c.user_id), Boolean(c.is_active)])
        );
        verificationByUserId = new Map(
          creds.map((c) => [String(c.user_id), c.verification_status || 'Unverified'])
        );
        passwordResetByUserId = new Map(
          creds.map((c) => [String(c.user_id), Boolean(c.pending_password_hash)])
        );
      }
    }

    const enriched = (accounts || []).map((acc) => ({
      ...acc,
      is_active: statusByUserId.has(String(acc.user_id))
        ? statusByUserId.get(String(acc.user_id))
        : true,
      verification_status: verificationByUserId.has(String(acc.user_id))
        ? verificationByUserId.get(String(acc.user_id))
        : 'Unverified',
      has_password_reset_request: passwordResetByUserId.has(String(acc.user_id))
        ? passwordResetByUserId.get(String(acc.user_id))
        : false,
    }));

    return NextResponse.json({ accounts: enriched });
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('GET /api/admin/accounts unexpected error:', err);
    return NextResponse.json(
      { message: 'Unable to fetch staff accounts.' },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const { roleGuard } = createTableManagementContext();
    const actor = await roleGuard.authenticateRequest(request);
    roleGuard.assertCanManageAccounts(actor);

    const body = await request.json();

    const firstName = String(body.firstName || '').trim();
    const middleName = String(body.middleName || '').trim();
    const lastName = String(body.lastName || '').trim();
    const extensionName = String(body.extensionName || '').trim();
    const birthday = String(body.birthday || '').trim();
    const sex = String(body.sex || '').trim();
    const nationality = String(body.nationality || '').trim();
    const civilStatus = String(body.civilStatus || '').trim();
    const address = String(body.address || '').trim();
    const zipCode = String(body.zipCode || '').trim();
    const email = String(body.email || '').trim();
    const mobile = String(body.mobile || '').trim();
    const role = String(body.role || '').trim();
    const username = String(body.username || '').trim();
    const password = String(body.password || '');

    if (
      !firstName ||
      !lastName ||
      !birthday ||
      !sex ||
      !nationality ||
      !civilStatus ||
      !address ||
      !mobile ||
      !role ||
      !username ||
      !password
    ) {
      return NextResponse.json(
        {
          message:
            'First Name, Last Name, Birthday, Sex, Nationality, Civil Status, Address, Mobile Number, Role, Username, and Password are required.',
        },
        { status: 400 }
      );
    }

    if (zipCode && !/^\d{4}$/.test(zipCode)) {
      return NextResponse.json(
        { message: 'Please enter a valid 4-digit Philippine ZIP code.' },
        { status: 400 }
      );
    }

    const normalizedMobile = normalizePhMobile(mobile);
    if (!normalizedMobile) {
      return NextResponse.json(
        { message: 'Please enter a valid Philippine mobile number (e.g., 09171234567).' },
        { status: 400 }
      );
    }

    const age = calculateAgeFromBirthday(birthday);
    if (age === null) {
      return NextResponse.json(
        { message: 'Please provide a valid birthday.' },
        { status: 400 }
      );
    }

    if (age < 18) {
      return NextResponse.json(
        { message: 'Staff member must be at least 18 years old.' },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { message: 'Password must be at least 8 characters long.' },
        { status: 400 }
      );
    }

    // Policy #4: Admin and Owner roles are promotion-only, never created directly
    if (!CREATABLE_ROLES.includes(role)) {
      return NextResponse.json(
        {
          message:
            'New accounts can only be registered as Front Desk, Waiter, Cashier, or Inventory Staff.',
        },
        { status: 403 }
      );
    }

    const supabase = await createServerSupabase();

    // Case-insensitive username uniqueness check matching login lookup
    const { data: existingUser, error: lookupError } = await supabase
      .from('tbl_UserCredentials')
      .select('user_id')
      .ilike('username', username)
      .maybeSingle();

    if (lookupError) {
      console.error('POST /api/admin/accounts username check error:', lookupError);
      return NextResponse.json(
        { message: 'Unable to validate username.' },
        { status: 500 }
      );
    }

    if (existingUser) {
      return NextResponse.json(
        { message: 'That username is already taken.' },
        { status: 409 }
      );
    }

    // Always store bcrypt hash so login (bcrypt.compare) works immediately and no plaintext is persisted
    const passwordHash = await bcrypt.hash(password, 10);

    const { data: createdCred, error: credInsertError } = await supabase
      .from('tbl_UserCredentials')
      .insert({
        username,
        password_hash: passwordHash,
        is_active: true,
        verification_status: 'Unverified',
      })
      .select('user_id')
      .single();

    if (credInsertError || !createdCred?.user_id) {
      console.error('POST /api/admin/accounts credential insert error:', credInsertError);
      return NextResponse.json(
        { message: 'Failed to create login credentials.' },
        { status: 500 }
      );
    }

    const coreProfilePayload = {
      user_id: createdCred.user_id,
      first_name: firstName,
      middle_name: middleName || null,
      last_name: lastName,
      extension_name: extensionName || null,
      role,
      mobile_number: normalizedMobile,
    };

    if (birthday) coreProfilePayload.birthday = birthday;
    if (address) coreProfilePayload.address = address;
    if (email) coreProfilePayload.email = email;

    const fullProfilePayload = {
      ...coreProfilePayload,
      sex,
      nationality,
      civil_status: civilStatus,
      zip_code: zipCode || null,
    };

    let detailInsertRes = await supabase
      .from('tbl_AccountDetail')
      .insert(fullProfilePayload)
      .select('*')
      .single();

    // Graceful fallback if sex / nationality / civil_status / zip_code columns have not been migrated in Supabase yet
    if (
      detailInsertRes.error &&
      (detailInsertRes.error.code === '42703' ||
        detailInsertRes.error.code === 'PGRST204' ||
        /sex|nationality|civil_status|zip_code/i.test(String(detailInsertRes.error.message || '')))
    ) {
      detailInsertRes = await supabase
        .from('tbl_AccountDetail')
        .insert(coreProfilePayload)
        .select('*')
        .single();
    }

    const { data: createdDetail, error: detailInsertError } = detailInsertRes;

    if (detailInsertError) {
      console.error('POST /api/admin/accounts detail insert error:', detailInsertError);
      await supabase
        .from('tbl_UserCredentials')
        .delete()
        .eq('user_id', createdCred.user_id);

      return NextResponse.json(
        { message: 'Failed to create staff profile details.' },
        { status: 500 }
      );
    }

    const otpResult = await sendSupabasePhoneOtp(supabase, normalizedMobile);
    const e164Phone = otpResult.phone || toE164PhMobile(normalizedMobile);
    const verifyPath = `/verify-account?phone=${encodeURIComponent(e164Phone || normalizedMobile)}`;

    return NextResponse.json(
      {
        message: otpResult.sent
          ? `Staff account created. Verification OTP sent to ${e164Phone} via Supabase Phone Auth.`
          : `Staff account created, but SMS OTP could not be sent (${otpResult.error || 'configure Phone Auth in Supabase'}).`,
        account: {
          ...createdDetail,
          is_active: true,
          verification_status: 'Unverified',
        },
        phone: e164Phone,
        verifyPath,
        otpSent: otpResult.sent,
        otpError: otpResult.error || null,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof TableAccessError) {
      return NextResponse.json(
        { message: err.message },
        { status: err.getStatusCode() }
      );
    }
    console.error('POST /api/admin/accounts unexpected error:', err);
    return NextResponse.json(
      { message: 'Unable to create employee account.' },
      { status: 500 }
    );
  }
}
