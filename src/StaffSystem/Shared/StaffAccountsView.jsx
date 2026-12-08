'use client';

import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { buildStaffAuthHeaders } from '../../lib/staffAuthHeaders';

const INITIAL_REG_FORM = {
  firstName: '',
  middleName: '',
  lastName: '',
  extensionName: '',
  birthday: '',
  age: '',
  sex: '',
  civilStatus: '',
  nationality: 'Filipino',
  streetAddress: '',
  zipCode: '',
  address: '',
  email: '',
  mobile: '',
  role: '',
  username: '',
  password: '',
};

const SEX_OPTIONS = ['Male', 'Female'];

const CIVIL_STATUS_OPTIONS = ['Single', 'Married', 'Widowed', 'Separated', 'Annulled'];

const NATIONALITY_SUGGESTIONS = [
  'Filipino',
  'American',
  'Chinese',
  'Japanese',
  'Korean',
  'Indian',
  'British',
  'Australian',
  'Canadian',
  'Dual Citizen',
];

const NCR_REGION_CODE = '130000000';

function formatBarangayLabel(name) {
  const clean = String(name || '').trim();
  if (!clean) return '';
  if (/^(brgy\.?|barangay)\s+/i.test(clean)) return clean;
  return `Brgy. ${clean}`;
}

const INITIAL_EDIT_FORM = {
  role: 'Front Desk',
  actorPassword: '',
};

function calculateAge(birthdayStr) {
  if (!birthdayStr) return '';
  const birth = new Date(`${birthdayStr}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return '';

  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age -= 1;
  }
  return age >= 0 ? String(age) : '';
}

function getMaxAdultBirthday() {
  const today = new Date();
  const cutoff = new Date(
    today.getFullYear() - 18,
    today.getMonth(),
    today.getDate()
  );
  const year = cutoff.getFullYear();
  const month = String(cutoff.getMonth() + 1).padStart(2, '0');
  const day = String(cutoff.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getFullName(acc) {
  if (acc.full_name) return acc.full_name;

  return (
    [
      acc.first_name,
      acc.middle_name,
      acc.last_name,
      acc.extension_name,
    ]
      .filter(Boolean)
      .join(' ') || '—'
  );
}

function getMobileNumber(acc) {
  return (
    acc.mobile_number ||
    acc.contact_number ||
    acc.phone_number ||
    acc.mobile ||
    acc.phone ||
    '—'
  );
}

function getEmail(acc) {
  return acc.email || acc.email_address || '—';
}

const STAFF_PAGE_SIZE = 10;

export default function StaffAccountsView({
  user,
  isVisible = true,
  activeSubView,
  onChangeSubView,
}) {
  const actorRole = String(user?.role || '').trim();
  const isOwner = actorRole.toLowerCase() === 'owner';

  const [internalView, setInternalView] = useState('staff'); // 'staff' | 'register'
  const currentView = activeSubView || internalView;
  const setView = onChangeSubView || setInternalView;

  const [accounts, setAccounts] = useState([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [accountsError, setAccountsError] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const [regForm, setRegForm] = useState(INITIAL_REG_FORM);
  const [regions, setRegions] = useState([]);
  const [provinces, setProvinces] = useState([]);
  const [cities, setCities] = useState([]);
  const [barangays, setBarangays] = useState([]);

  const [selectedRegion, setSelectedRegion] = useState('');
  const [selectedProvince, setSelectedProvince] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedBarangay, setSelectedBarangay] = useState('');
  const [loadingGeo, setLoadingGeo] = useState({
    regions: false,
    provinces: false,
    cities: false,
    barangays: false,
  });
  const [regFieldErrors, setRegFieldErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [regError, setRegError] = useState('');
  const [regSuccess, setRegSuccess] = useState('');
  const [verificationBanner, setVerificationBanner] = useState(null);

  useEffect(() => {
    if (!regSuccess) return undefined;
    const timerId = setTimeout(() => setRegSuccess(''), 5000);
    return () => clearTimeout(timerId);
  }, [regSuccess]);
  const [resendingUserId, setResendingUserId] = useState(null);
  const [submittingReg, setSubmittingReg] = useState(false);

  const [viewingAccount, setViewingAccount] = useState(null);
  const [editingAccount, setEditingAccount] = useState(null);
  const [statusAccount, setStatusAccount] = useState(null); // { account, action: 'deactivate' | 'reactivate' }
  const [statusPassword, setStatusPassword] = useState('');
  const [showStatusPassword, setShowStatusPassword] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);
  const [editForm, setEditForm] = useState(INITIAL_EDIT_FORM);
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [processingPasswordRequest, setProcessingPasswordRequest] = useState(false);

  const authHeaders = useMemo(() => buildStaffAuthHeaders(user), [user]);

  const isNcrSelected =
    selectedRegion === NCR_REGION_CODE ||
    (Boolean(selectedRegion) && !loadingGeo.provinces && provinces.length === 0 && cities.length > 0);

  const loadRegionChildren = async (regionCode) => {
    setProvinces([]);
    setCities([]);
    setBarangays([]);
    setSelectedProvince('');
    setSelectedCity('');
    setSelectedBarangay('');
    if (!regionCode) return;

    // NCR (National Capital Region) has no provinces — load its cities/municipalities directly
    if (regionCode === NCR_REGION_CODE) {
      setSelectedProvince('NCR');
      setLoadingGeo((prev) => ({ ...prev, cities: true }));
      try {
        const res = await axios.get(
          `https://psgc.gitlab.io/api/regions/${regionCode}/cities-municipalities/`
        );
        const sortedCities = [...(res.data || [])].sort((a, b) => a.name.localeCompare(b.name));
        setCities(sortedCities);
      } catch (error) {
        console.error('NCR CITY ERROR:', error);
      } finally {
        setLoadingGeo((prev) => ({ ...prev, cities: false }));
      }
      return;
    }

    setLoadingGeo((prev) => ({ ...prev, provinces: true }));
    try {
      const response = await axios.get(
        `https://psgc.gitlab.io/api/regions/${regionCode}/provinces/`
      );
      const sortedProvinces = [...(response.data || [])].sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      if (sortedProvinces.length === 0) {
        // Fallback for any region without provinces: load cities directly from the region
        setSelectedProvince('NCR');
        const cityRes = await axios.get(
          `https://psgc.gitlab.io/api/regions/${regionCode}/cities-municipalities/`
        );
        setCities([...(cityRes.data || [])].sort((a, b) => a.name.localeCompare(b.name)));
      } else {
        setProvinces(sortedProvinces);
      }
    } catch (error) {
      console.error('PROVINCE ERROR:', error);
    } finally {
      setLoadingGeo((prev) => ({ ...prev, provinces: false }));
    }
  };

  const loadCities = async (provinceCode) => {
    setCities([]);
    setBarangays([]);
    setSelectedCity('');
    setSelectedBarangay('');
    if (!provinceCode || provinceCode === 'NCR') return;

    setLoadingGeo((prev) => ({ ...prev, cities: true }));
    try {
      const response = await axios.get(
        `https://psgc.gitlab.io/api/provinces/${provinceCode}/cities-municipalities/`
      );
      const sortedCities = [...(response.data || [])].sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      setCities(sortedCities);
    } catch (error) {
      console.error('CITY ERROR:', error);
    } finally {
      setLoadingGeo((prev) => ({ ...prev, cities: false }));
    }
  };

  const loadBarangays = async (cityCode) => {
    setBarangays([]);
    setSelectedBarangay('');
    if (!cityCode) return;

    setLoadingGeo((prev) => ({ ...prev, barangays: true }));
    try {
      const response = await axios.get(
        `https://psgc.gitlab.io/api/cities-municipalities/${cityCode}/barangays/`
      );
      const sortedBarangays = [...(response.data || [])].sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      setBarangays(sortedBarangays);
    } catch (error) {
      console.error('BARANGAY ERROR:', error);
    } finally {
      setLoadingGeo((prev) => ({ ...prev, barangays: false }));
    }
  };

  useEffect(() => {
    let ignore = false;
    async function fetchRegions() {
      setLoadingGeo((prev) => ({ ...prev, regions: true }));
      try {
        const response = await axios.get('https://psgc.gitlab.io/api/regions/');
        if (ignore) return;
        const list = [...(response.data || [])].sort((a, b) => {
          if (a.code === NCR_REGION_CODE) return -1;
          if (b.code === NCR_REGION_CODE) return 1;
          return String(a.regionName || a.name).localeCompare(String(b.regionName || b.name));
        });
        setRegions(list);
      } catch (error) {
        if (!ignore) console.error('REGION ERROR:', error);
      } finally {
        if (!ignore) setLoadingGeo((prev) => ({ ...prev, regions: false }));
      }
    }
    fetchRegions();
    return () => {
      ignore = true;
    };
  }, []);

  const composedAddress = useMemo(() => {
    const street = regForm.streetAddress.trim();
    const zip = regForm.zipCode.trim();
    const regionObj = regions.find((r) => r.code === selectedRegion);
    const provinceName =
      selectedRegion === NCR_REGION_CODE
        ? 'Metro Manila'
        : provinces.find((p) => p.code === selectedProvince)?.name ||
          (selectedProvince === 'NCR' ? regionObj?.regionName || regionObj?.name || '' : '');
    const cityName = cities.find((c) => c.code === selectedCity)?.name || '';
    const brgyName = formatBarangayLabel(selectedBarangay);

    return [street, brgyName, cityName, provinceName, zip].filter(Boolean).join(', ');
  }, [
    regForm.streetAddress,
    regForm.zipCode,
    selectedRegion,
    selectedProvince,
    selectedCity,
    selectedBarangay,
    regions,
    provinces,
    cities,
  ]);

  async function fetchAccountsList({ showSpinner = true } = {}) {
    if (showSpinner) setLoadingAccounts(true);
    setAccountsError('');
    try {
      const res = await fetch('/api/admin/accounts', {
        headers: authHeaders,
        cache: 'no-store',
      });
      const data = await res.json();

      if (!res.ok) {
        setAccountsError(data.message || 'Failed to load staff accounts.');
        setAccounts([]);
        return;
      }

      setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
    } catch {
      setAccountsError('Unable to reach server for staff accounts.');
    } finally {
      if (showSpinner) setLoadingAccounts(false);
    }

  }

  useEffect(() => {
    if (!isVisible) return undefined;
    let ignore = false;

    async function refreshAccounts({ initial = false } = {}) {
      if (!initial && typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await fetch('/api/admin/accounts', {
          headers: authHeaders,
          cache: 'no-store',
        });
        const data = await res.json();
        if (ignore) return;
        if (!res.ok) {
          if (initial) {
            setAccountsError(data.message || 'Failed to load staff accounts.');
            setAccounts([]);
          }
          return;
        }
        const nextList = Array.isArray(data.accounts) ? data.accounts : [];
        setAccountsError('');
        setAccounts(nextList);
        setEditingAccount((prev) => {
          if (!prev) return prev;
          const prevId = prev.user_id ?? prev.staff_id;
          const matched = nextList.find((acc) => (acc.user_id ?? acc.staff_id) === prevId);
          return matched ? { ...prev, ...matched } : prev;
        });
      } catch {
        if (!ignore && initial) {
          setAccountsError('Unable to reach server for staff accounts.');
        }
      } finally {
        if (!ignore && initial) setLoadingAccounts(false);
      }
    }

    refreshAccounts({ initial: true });
    const intervalId = setInterval(() => {
      refreshAccounts({ initial: false });
    }, 3000);

    const handleVisibility = () => {
      if (!document.hidden) {
        refreshAccounts({ initial: false });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      ignore = true;
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isVisible, authHeaders]);

  useEffect(() => {
    if (!viewingAccount && !editingAccount && !statusAccount) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        if (viewingAccount) {
          setViewingAccount(null);
        }
        if (editingAccount && !savingEdit) {
          setEditingAccount(null);
        }
        if (statusAccount && !savingStatus) {
          setStatusAccount(null);
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewingAccount, editingAccount, statusAccount, savingEdit, savingStatus]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const roleFiltered =
      roleFilter === 'all'
        ? accounts
        : accounts.filter(
            (acc) =>
              String(acc.role || '').trim().toLowerCase() ===
              roleFilter.toLowerCase()
          );

    const base = !q
      ? roleFiltered
      : roleFiltered.filter((acc) => {
          const fullName = getFullName(acc).toLowerCase();
          const mobile = String(getMobileNumber(acc) || '').toLowerCase();
          const email = String(getEmail(acc) || '').toLowerCase();
          const role = String(acc.role || '').toLowerCase();
          return (
            fullName.includes(q) ||
            mobile.includes(q) ||
            email.includes(q) ||
            role.includes(q)
          );
        });

    return [...base].sort((a, b) => {
      const aReset = a.has_password_reset_request ? 1 : 0;
      const bReset = b.has_password_reset_request ? 1 : 0;
      if (aReset !== bReset) return bReset - aReset;
      const aInactive = a.is_active === false ? 1 : 0;
      const bInactive = b.is_active === false ? 1 : 0;
      return aInactive - bInactive;
    });
  }, [accounts, roleFilter, searchQuery]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAccounts.length / STAFF_PAGE_SIZE)
  );
  const safePage = Math.min(currentPage, totalPages);
  const paginatedAccounts = useMemo(() => {
    const start = (safePage - 1) * STAFF_PAGE_SIZE;
    return filteredAccounts.slice(start, start + STAFF_PAGE_SIZE);
  }, [filteredAccounts, safePage]);

  function handleRegFieldChange(field, value) {
    setRegError('');
    setRegSuccess('');
    setRegFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setRegForm((prev) => {
      const updated = { ...prev, [field]: value };
      if (field === 'birthday') {
        updated.age = calculateAge(value);
      }
      return updated;
    });
  }

  function resetAddressSelection() {
    setSelectedRegion('');
    setSelectedProvince('');
    setSelectedCity('');
    setSelectedBarangay('');
    setProvinces([]);
    setCities([]);
    setBarangays([]);
  }

  function clearFieldError(field) {
    setRegFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function handleCancelRegister() {
    setRegError('');
    setRegFieldErrors({});
    setShowPassword(false);
    setRegForm(INITIAL_REG_FORM);
    resetAddressSelection();
    setView('staff');
  }

  function validateRegisterForm(form) {
    const errors = {};
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    const birthday = form.birthday.trim();
    const sex = form.sex.trim();
    const civilStatus = form.civilStatus.trim();
    const nationality = form.nationality.trim();
    const streetAddress = form.streetAddress.trim();
    const zipCode = form.zipCode.trim();
    const email = form.email.trim();
    const mobile = form.mobile.trim();
    const role = form.role.trim();
    const username = form.username.trim();
    const password = form.password;

    if (!firstName) errors.firstName = 'First name is required.';
    if (!lastName) errors.lastName = 'Last name is required.';

    if (!birthday) {
      errors.birthday = 'Birthday is required.';
    } else {
      const computedAge = Number(calculateAge(birthday));
      if (!Number.isFinite(computedAge) || computedAge < 18) {
        errors.birthday = 'Must be at least 18 years old.';
      }
    }

    if (!sex) errors.sex = 'Please select sex.';
    if (!civilStatus) errors.civilStatus = 'Please select civil status.';
    if (!nationality) errors.nationality = 'Nationality is required.';

    if (!selectedRegion) errors.region = 'Please select a region.';
    if (!isNcrSelected && !selectedProvince) errors.province = 'Please select a province.';
    if (!selectedCity) errors.city = 'Please select a city or municipality.';
    if (!selectedBarangay) errors.barangay = 'Please select a barangay.';
    if (!streetAddress) {
      errors.streetAddress = 'House/Unit No., Street, or Subdivision is required.';
    }
    if (zipCode && !/^\d{4}$/.test(zipCode)) {
      errors.zipCode = 'Enter a 4-digit Philippine ZIP code.';
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Enter a valid email address.';
    }

    if (!mobile) {
      errors.mobile = 'Mobile number is required.';
    } else if (!/^09\d{9}$/.test(mobile)) {
      errors.mobile = 'Enter an 11-digit mobile number starting with 09.';
    }

    if (!role) errors.role = 'Please select a role.';
    if (!username) errors.username = 'Username is required.';

    if (!password) {
      errors.password = 'Password is required.';
    } else if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
    }

    return errors;
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    setRegError('');
    setRegSuccess('');

    const fieldErrors = validateRegisterForm(regForm);
    setRegFieldErrors(fieldErrors);

    if (Object.keys(fieldErrors).length > 0) {
      setRegError('Please fix the highlighted fields below.');
      requestAnimationFrame(() => {
        document
          .querySelector('#register-form .field--invalid input, #register-form .field--invalid select')
          ?.focus();
      });
      return;
    }

    const firstName = regForm.firstName.trim();
    const lastName = regForm.lastName.trim();
    const role = regForm.role.trim();
    const username = regForm.username.trim();
    const password = regForm.password;

    setSubmittingReg(true);
    try {
      const res = await fetch('/api/admin/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          firstName,
          middleName: regForm.middleName.trim(),
          lastName,
          extensionName: regForm.extensionName.trim(),
          birthday: regForm.birthday,
          sex: regForm.sex.trim(),
          civilStatus: regForm.civilStatus.trim(),
          nationality: regForm.nationality.trim(),
          address: composedAddress,
          zipCode: regForm.zipCode.trim(),
          email: regForm.email.trim(),
          mobile: regForm.mobile.trim(),
          role,
          username,
          password,
        }),
      });

      const rawText = await res.text();
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (!res.ok) {
        if (res.status === 409) {
          setRegFieldErrors((prev) => ({
            ...prev,
            username: data.message || 'That username is already taken.',
          }));
        }
        setRegError(
          data.message || `Unable to register employee account (HTTP ${res.status}).`
        );
        return;
      }

      setRegForm(INITIAL_REG_FORM);
      resetAddressSelection();
      setRegFieldErrors({});
      setShowPassword(false);
      setRegSuccess(data.message || 'Staff account created successfully.');
      setVerificationBanner({
        url: data.verifyPath || `/verify-account?phone=${encodeURIComponent(regForm.mobile.trim())}`,
        mobile: data.phone || regForm.mobile.trim(),
        otpSent: Boolean(data.otpSent),
      });
      await fetchAccountsList({ showSpinner: false });
      setView('staff');
    } catch {
      setRegError('Network error while creating employee account.');
    } finally {
      setSubmittingReg(false);
    }
  }

  function isProtectedOwnerAccount(acc) {
    return !isOwner && String(acc?.role || '').trim().toLowerCase() === 'owner';
  }

  async function handleResendVerification(acc) {
    const targetId = acc.user_id ?? acc.staff_id;
    if (!targetId || resendingUserId) return;
    setResendingUserId(targetId);
    setAccountsError('');
    setRegSuccess('');
    try {
      const res = await fetch(`/api/admin/accounts/${targetId}/resend-verification`, {
        method: 'POST',
        headers: { ...authHeaders },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAccountsError(data.message || 'Failed to resend verification link.');
        return;
      }
      setRegSuccess(data.message || 'Verification OTP sent.');
      setVerificationBanner({
        url: `/verify-account?phone=${encodeURIComponent(data.phone || getMobileNumber(acc))}`,
        mobile: data.phone || getMobileNumber(acc),
        otpSent: Boolean(data.otpSent),
      });
    } catch {
      setAccountsError('Network error while resending verification link.');
    } finally {
      setResendingUserId(null);
    }
  }

  function openEditModal(acc) {
    if (isProtectedOwnerAccount(acc)) return;
    setEditError('');
    setShowEditPassword(false);
    setEditingAccount(acc);
    setEditForm({
      role: acc.role || 'Front Desk',
      actorPassword: '',
    });
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    if (!editingAccount) return;
    setEditError('');

    if (!editForm.actorPassword) {
      setEditError('Please enter your current password to confirm role changes.');
      return;
    }

    const targetId = editingAccount.user_id ?? editingAccount.staff_id;
    setSavingEdit(true);

    try {
      const res = await fetch(`/api/admin/accounts/${targetId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          actorPassword: editForm.actorPassword,
          role: editForm.role,
        }),
      });

      const rawText = await res.text();
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (!res.ok) {
        setEditError(
          data.message || `Failed to update role (HTTP ${res.status}).`
        );
        return;
      }

      setEditingAccount(null);
      setRegSuccess(data.message || 'Role updated successfully.');
      await fetchAccountsList({ showSpinner: false });
    } catch {
      setEditError('Network error while saving role change.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handlePasswordResetDecision(action) {
    if (!editingAccount || processingPasswordRequest || savingEdit) return;
    const targetId = editingAccount.user_id ?? editingAccount.staff_id;
    setProcessingPasswordRequest(true);
    setEditError('');
    try {
      const res = await fetch(`/api/admin/accounts/${targetId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditError(data.message || 'Unable to process password change request.');
        return;
      }

      setEditingAccount((prev) =>
        prev ? { ...prev, has_password_reset_request: false } : prev
      );
      setAccounts((prev) =>
        prev.map((item) =>
          (item.user_id ?? item.staff_id) === targetId
            ? { ...item, has_password_reset_request: false }
            : item
        )
      );
      setRegSuccess(
        data.message ||
          (action === 'approve_password_reset'
            ? 'Password change request approved.'
            : 'Password change request rejected.')
      );
    } catch {
      setEditError('Network error while processing password change request.');
    } finally {
      setProcessingPasswordRequest(false);
    }
  }

  function openStatusModal(acc, action) {
    if (isProtectedOwnerAccount(acc)) return;
    setStatusError('');
    setStatusPassword('');
    setShowStatusPassword(false);
    setStatusAccount({ account: acc, action });
  }

  async function handleStatusSubmit(e) {
    e.preventDefault();
    if (!statusAccount) return;
    const { account, action } = statusAccount;
    setStatusError('');

    if (!statusPassword) {
      setStatusError(
        `Please enter your current password to ${action === 'reactivate' ? 'reactivate' : 'deactivate'} this account.`
      );
      return;
    }

    const targetId = account.user_id ?? account.staff_id;
    setSavingStatus(true);

    try {
      const res = await fetch(`/api/admin/accounts/${targetId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          actorPassword: statusPassword,
          action,
        }),
      });

      const rawText = await res.text();
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }

      if (!res.ok) {
        setStatusError(
          data.message || `Failed to ${action} account (HTTP ${res.status}).`
        );
        return;
      }

      setStatusAccount(null);
      setStatusPassword('');
      setRegSuccess(
        data.message ||
          (action === 'reactivate'
            ? 'Account reactivated successfully.'
            : 'Account deactivated successfully.')
      );
      await fetchAccountsList({ showSpinner: false });
    } catch {
      setStatusError(`Network error while updating account status.`);
    } finally {
      setSavingStatus(false);
    }
  }

  if (!isVisible) return null;

  return (
    <>
      {/* MANAGE STAFF ACCOUNTS VIEW */}
      <div id="view-staff" hidden={currentView !== 'staff'}>
        <div className="page-head">
          <span className="page-icon">
            <svg className="icon">
              <use href="#icon-users" />
            </svg>
          </span>
          <div>
            <h2>Manage Staff Accounts</h2>
            <p>View, edit roles, and remove restaurant staff accounts.</p>
          </div>
          <div className="page-head-actions">
            <label className="filter" htmlFor="role-filter">
              <svg className="icon">
                <use href="#icon-filter" />
              </svg>
              <span>Filter by</span>
            </label>
            <select
              className="select select--filter"
              id="role-filter"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="all">All Roles</option>
              <option value="Front Desk">Front Desk</option>
              <option value="Waiter">Waiter</option>
              <option value="Cashier">Cashier</option>
              <option value="Inventory Staff">Inventory Staff</option>
              <option value="Owner">Owner</option>
              <option value="Admin">Admin</option>
            </select>
            <div className="input-wrap" style={{ width: '210px' }}>
              <svg className="icon input-icon">
                <use href="#icon-search" />
              </svg>
              <input
                type="search"
                id="staff-search"
                className="input has-icon"
                placeholder="Search staff..."
                aria-label="Search staff accounts"
                style={{ minHeight: '44px' }}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>
            <button
              type="button"
              className="button button--primary button--small"
              id="go-register"
              onClick={() => {
                setRegError('');
                setRegSuccess('');
                setView('register');
              }}
            >
              <svg className="icon">
                <use href="#icon-user-plus" />
              </svg>
              New account
            </button>
          </div>
        </div>

        {regSuccess && (
          <p
            className="form-success"
            role="status"
            style={{ margin: '0 0 12px' }}
          >
            {regSuccess}
          </p>
        )}
        {verificationBanner && (
          <div
            role="status"
            style={{
              margin: '0 0 12px',
              padding: '14px 16px',
              borderRadius: '12px',
              border: '1px solid #ebd6c8',
              background: '#fcf6ef',
              fontSize: '0.88rem',
              color: '#4a1b12',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '12px',
            }}
          >
            <div style={{ minWidth: 0, flex: '1 1 280px' }}>
              <div style={{ fontWeight: 700, marginBottom: '6px' }}>
                {verificationBanner.otpSent
                  ? `SMS Sent (Preview) — To: ${verificationBanner.mobile}`
                  : `Verification Link (Preview) — To: ${verificationBanner.mobile}`}
              </div>
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  background: '#fffdf9',
                  border: '1px dashed #d9c6b4',
                  lineHeight: 1.5,
                }}
              >
                Your verification code is <strong>222222</strong>. Enter your OTP at{' '}
                <a
                  href={verificationBanner.url}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: '#9b3d28', fontWeight: 600, wordBreak: 'break-all' }}
                >
                  {typeof window !== 'undefined'
                    ? `${window.location.origin}${verificationBanner.url}`
                    : verificationBanner.url}
                </a>{' '}
                to verify your account
              </div>
            </div>
            <button
              type="button"
              className="button button--outline button--small"
              onClick={() => setVerificationBanner(null)}
            >
              Dismiss
            </button>
          </div>
        )}
        {accountsError && (
          <p
            className="form-error"
            role="alert"
            style={{ margin: '0 0 12px' }}
          >
            {accountsError}
          </p>
        )}

        <section className="panel panel--flush">
          <div className="table-wrap">
            <table className="staff-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Mobile Number</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody id="staff-body">
                {loadingAccounts ? (
                  <tr>
                    <td colSpan={5}>Loading accounts...</td>
                  </tr>
                ) : filteredAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={5}>No accounts found.</td>
                  </tr>
                ) : (
                  paginatedAccounts.map((acc, index) => (
                    <tr
                      key={acc.staff_id ?? acc.user_id ?? index}
                      className={`${acc.is_active === false ? 'staff-row--inactive' : ''} ${
                        acc.has_password_reset_request ? 'staff-row--reset' : ''
                      }`.trim()}
                    >
                      <td className="cell-name" data-label="Name">
                        {getFullName(acc)}
                        {acc.is_active === false && (
                          <span className="inactive-tag">Inactive</span>
                        )}
                        {String(acc.role || '').trim().toLowerCase() !== 'owner' &&
                          String(acc.verification_status || '').trim().toLowerCase() !== 'verified' && (
                            <span
                              className="inactive-tag"
                              style={{ background: '#fef3c7', color: '#92400e', marginLeft: '6px' }}
                            >
                              Unverified
                            </span>
                          )}
                      </td>
                      <td data-label="Mobile Number">{getMobileNumber(acc)}</td>
                      <td className="cell-email" data-label="Email">{getEmail(acc)}</td>
                      <td data-label="Role">{acc.role || '—'}</td>
                      <td className="col-actions" data-label="Actions">
                        <div className="row-actions">
                          {acc.is_active !== false &&
                            String(acc.role || '').trim().toLowerCase() !== 'owner' &&
                            String(acc.verification_status || '').trim().toLowerCase() !== 'verified' && (
                              <button
                                type="button"
                                className="button button--outline button--small"
                                disabled={resendingUserId === (acc.user_id ?? acc.staff_id)}
                                onClick={() => handleResendVerification(acc)}
                              >
                                {resendingUserId === (acc.user_id ?? acc.staff_id)
                                  ? 'Sending...'
                                  : 'Resend OTP'}
                              </button>
                            )}
                          <button
                            type="button"
                            className="button button--outline button--small"
                            title={`View details for ${getFullName(acc)}`}
                            aria-label={`View details for ${getFullName(acc)}`}
                            style={{ paddingInline: '8px' }}
                            onClick={() => setViewingAccount(acc)}
                          >
                            <svg className="icon">
                              <use href="#icon-eye" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            className="button button--primary button--small"
                            disabled={
                              acc.is_active === false ||
                              Number(acc.user_id) === Number(user?.user_id ?? user?.id) ||
                              isProtectedOwnerAccount(acc)
                            }
                            title={
                              isProtectedOwnerAccount(acc)
                                ? 'Only an Owner can edit Owner accounts'
                                : acc.is_active === false
                                  ? 'Reactivate account before editing role'
                                  : Number(acc.user_id) === Number(user?.user_id ?? user?.id)
                                    ? 'You cannot change your own role'
                                    : 'Edit staff role'
                            }
                            aria-label={`Edit role for ${getFullName(acc)}`}
                            onClick={() => openEditModal(acc)}
                          >
                            <svg className="icon">
                              <use href="#icon-edit" />
                            </svg>
                            Edit
                          </button>
                          {acc.is_active === false ? (
                            <button
                              type="button"
                              className="button button--outline button--small"
                              disabled={isProtectedOwnerAccount(acc)}
                              title={
                                isProtectedOwnerAccount(acc)
                                  ? 'Only an Owner can reactivate Owner accounts'
                                  : 'Reactivate account'
                              }
                              aria-label={`Reactivate ${getFullName(acc)}`}
                              onClick={() => openStatusModal(acc, 'reactivate')}
                            >
                              <svg className="icon">
                                <use href="#icon-check" />
                              </svg>
                              Reactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="button button--danger button--small"
                              disabled={
                                Number(acc.user_id) === Number(user?.user_id ?? user?.id) ||
                                isProtectedOwnerAccount(acc)
                              }
                              title={
                                isProtectedOwnerAccount(acc)
                                  ? 'Only an Owner can delete Owner accounts'
                                  : Number(acc.user_id) === Number(user?.user_id ?? user?.id)
                                    ? 'You cannot deactivate your own account'
                                    : 'Deactivate account'
                              }
                              aria-label={`Deactivate ${getFullName(acc)}`}
                              onClick={() => openStatusModal(acc, 'deactivate')}
                            >
                              <svg className="icon">
                                <use href="#icon-trash" />
                              </svg>
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="table-foot">
            <span className="pill" id="staff-count-pill">
              {loadingAccounts
                ? 'Loading...'
                : `${filteredAccounts.length} ${
                    filteredAccounts.length === 1 ? 'account' : 'accounts'
                  }`}
            </span>
            {!loadingAccounts && totalPages > 1 && (
              <div className="pagination" aria-label="Staff accounts pagination">
                <button
                  type="button"
                  className="button button--outline button--small"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <span className="pagination-info">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  className="button button--outline button--small"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* REGISTER ACCOUNT VIEW (Policy #4: Admin & Owner removed from creation) */}
      <div id="view-register" hidden={currentView !== 'register'}>
        <div className="page-head">
          <span className="page-icon">
            <svg className="icon">
              <use href="#icon-user-plus" />
            </svg>
          </span>
          <div>
            <h2>New Employee Account</h2>
            <p>Create a login for a restaurant staff member.</p>
          </div>
        </div>

        <section className="panel">
          <form
            id="register-form"
            noValidate
            autoComplete="off"
            onSubmit={handleRegisterSubmit}
          >
            {regError && (
              <p
                className="form-error"
                role="alert"
                style={{ marginBottom: '16px' }}
              >
                {regError}
              </p>
            )}

            <section className="form-section">
              <h3 className="form-section-title">
                <svg className="icon">
                  <use href="#icon-idcard" />
                </svg>
                Personal Information
              </h3>
              <div className="form-grid">
                <div
                  className={`field field--third${
                    regFieldErrors.firstName ? ' field--invalid' : ''
                  }`}
                  data-field="firstName"
                >
                  <label htmlFor="reg-first">First Name</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-user" />
                    </svg>
                    <input
                      className="input has-icon"
                      type="text"
                      id="reg-first"
                      maxLength={30}
                      placeholder="e.g. Juan"
                      value={regForm.firstName}
                      onChange={(e) =>
                        handleRegFieldChange('firstName', e.target.value)
                      }
                    />
                  </div>
                  <p className="field-error">{regFieldErrors.firstName || ''}</p>
                </div>

                <div className="field field--third" data-field="middleName">
                  <label htmlFor="reg-middle">
                    Middle Name <span className="label-hint">(optional)</span>
                  </label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-user" />
                    </svg>
                    <input
                      className="input has-icon"
                      type="text"
                      id="reg-middle"
                      maxLength={30}
                      placeholder="e.g. Santos"
                      value={regForm.middleName}
                      onChange={(e) =>
                        handleRegFieldChange('middleName', e.target.value)
                      }
                    />
                  </div>
                  <p className="field-error" />
                </div>

                <div
                  className={`field field--third${
                    regFieldErrors.lastName ? ' field--invalid' : ''
                  }`}
                  data-field="lastName"
                >
                  <label htmlFor="reg-last">Last Name</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-user" />
                    </svg>
                    <input
                      className="input has-icon"
                      type="text"
                      id="reg-last"
                      maxLength={30}
                      placeholder="e.g. Dela Cruz"
                      value={regForm.lastName}
                      onChange={(e) =>
                        handleRegFieldChange('lastName', e.target.value)
                      }
                    />
                  </div>
                  <p className="field-error">{regFieldErrors.lastName || ''}</p>
                </div>
                <div className="field field--third" data-field="extensionName">
                  <label htmlFor="reg-extension">
                    Suffix / Extension <span className="label-hint">(optional)</span>
                  </label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-user" />
                    </svg>
                    <input
                      className="input has-icon"
                      type="text"
                      id="reg-extension"
                      maxLength={10}
                      placeholder="e.g. Jr., Sr., II, III"
                      value={regForm.extensionName}
                      onChange={(e) =>
                        handleRegFieldChange('extensionName', e.target.value)
                      }
                    />
                  </div>
                  <p className="field-error" />
                </div>

                <div
                  className={`field field--third${
                    regFieldErrors.birthday ||
                    (regForm.birthday && Number(regForm.age) < 18)
                      ? ' field--invalid'
                      : ''
                  }`}
                  data-field="birthday"
                >
                  <label htmlFor="reg-birthday">Birthday</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-calendar" />
                    </svg>
                    <input
                      className="input has-icon"
                      type="date"
                      id="reg-birthday"
                      max={getMaxAdultBirthday()}
                      value={regForm.birthday}
                      onChange={(e) =>
                        handleRegFieldChange('birthday', e.target.value)
                      }
                    />
                  </div>
                  <p className="field-error">
                    {regFieldErrors.birthday ||
                      (regForm.birthday && Number(regForm.age) < 18
                        ? 'Must be at least 18 years old.'
                        : '')}
                  </p>
                </div>

                <div className="field field--third" data-field="age">
                  <label htmlFor="reg-age">Age</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-hash" />
                    </svg>
                    <input
                      className="input has-icon"
                      type="text"
                      id="reg-age"
                      readOnly
                      tabIndex={-1}
                      placeholder="Auto-computed"
                      value={regForm.age}
                    />
                  </div>
                  <p className="field-error" />
                </div>

                <div
                  className={`field field--third${
                    regFieldErrors.sex ? ' field--invalid' : ''
                  }`}
                  data-field="sex"
                >
                  <label htmlFor="reg-sex">Sex</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-user" />
                    </svg>
                    <select
                      className="select has-icon"
                      id="reg-sex"
                      value={regForm.sex}
                      onChange={(e) =>
                        handleRegFieldChange('sex', e.target.value)
                      }
                    >
                      <option value="">Select Sex</option>
                      {SEX_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="field-error">{regFieldErrors.sex || ''}</p>
                </div>

                <div
                  className={`field field--third${
                    regFieldErrors.civilStatus ? ' field--invalid' : ''
                  }`}
                  data-field="civilStatus"
                >
                  <label htmlFor="reg-civil-status">Civil Status</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-idcard" />
                    </svg>
                    <select
                      className="select has-icon"
                      id="reg-civil-status"
                      value={regForm.civilStatus}
                      onChange={(e) =>
                        handleRegFieldChange('civilStatus', e.target.value)
                      }
                    >
                      <option value="">Select Civil Status</option>
                      {CIVIL_STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="field-error">{regFieldErrors.civilStatus || ''}</p>
                </div>

                <div
                  className={`field field--third${
                    regFieldErrors.nationality ? ' field--invalid' : ''
                  }`}
                  data-field="nationality"
                >
                  <label htmlFor="reg-nationality">Nationality</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-badge" />
                    </svg>
                    <input
                      className="input has-icon"
                      type="text"
                      id="reg-nationality"
                      list="reg-nationality-list"
                      maxLength={40}
                      placeholder="e.g. Filipino"
                      value={regForm.nationality}
                      onChange={(e) =>
                        handleRegFieldChange('nationality', e.target.value)
                      }
                    />
                    <datalist id="reg-nationality-list">
                      {NATIONALITY_SUGGESTIONS.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
                  </div>
                  <p className="field-error">{regFieldErrors.nationality || ''}</p>
                </div>
              </div>
            </section>

            <section className="form-section">
              <h3 className="form-section-title">
                <svg className="icon">
                  <use href="#icon-pin" />
                </svg>
                Residential Address
              </h3>
              <div className="form-grid">
                <div
                  className={`field field--half${
                    regFieldErrors.region ? ' field--invalid' : ''
                  }`}
                  data-field="region"
                >
                  <label htmlFor="reg-region">Region</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-pin" />
                    </svg>
                    <select
                      className="select has-icon"
                      id="reg-region"
                      value={selectedRegion}
                      disabled={loadingGeo.regions}
                      onChange={(e) => {
                        const code = e.target.value;
                        setSelectedRegion(code);
                        clearFieldError('region');
                        clearFieldError('province');
                        clearFieldError('city');
                        clearFieldError('barangay');
                        loadRegionChildren(code);
                      }}
                    >
                      <option value="">
                        {loadingGeo.regions ? 'Loading regions…' : 'Select Region'}
                      </option>
                      {regions.map((region) => (
                        <option key={region.code} value={region.code}>
                          {region.regionName
                            ? `${region.name} — ${region.regionName}`
                            : region.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="field-error">{regFieldErrors.region || ''}</p>
                </div>

                <div
                  className={`field field--half${
                    regFieldErrors.province ? ' field--invalid' : ''
                  }`}
                  data-field="province"
                >
                  <label htmlFor="reg-province">
                    Province{' '}
                    {selectedRegion === NCR_REGION_CODE && (
                      <span className="label-hint">(Metro Manila)</span>
                    )}
                  </label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-pin" />
                    </svg>
                    <select
                      className="select has-icon"
                      id="reg-province"
                      value={selectedProvince}
                      disabled={!selectedRegion || isNcrSelected || loadingGeo.provinces}
                      onChange={(e) => {
                        const code = e.target.value;
                        setSelectedProvince(code);
                        clearFieldError('province');
                        clearFieldError('city');
                        clearFieldError('barangay');
                        loadCities(code);
                      }}
                    >
                      {isNcrSelected ? (
                        <option value="NCR">Metro Manila (NCR)</option>
                      ) : (
                        <>
                          <option value="">
                            {loadingGeo.provinces
                              ? 'Loading provinces…'
                              : selectedRegion
                                ? 'Select Province'
                                : 'Select Region first'}
                          </option>
                          {provinces.map((province) => (
                            <option key={province.code} value={province.code}>
                              {province.name}
                            </option>
                          ))}
                        </>
                      )}
                    </select>
                  </div>
                  <p className="field-error">{regFieldErrors.province || ''}</p>
                </div>

                <div
                  className={`field field--half${
                    regFieldErrors.city ? ' field--invalid' : ''
                  }`}
                  data-field="city"
                >
                  <label htmlFor="reg-city">City / Municipality</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-pin" />
                    </svg>
                    <select
                      className="select has-icon"
                      id="reg-city"
                      value={selectedCity}
                      disabled={(!selectedProvince && !isNcrSelected) || loadingGeo.cities}
                      onChange={(e) => {
                        const code = e.target.value;
                        setSelectedCity(code);
                        clearFieldError('city');
                        clearFieldError('barangay');
                        loadBarangays(code);
                      }}
                    >
                      <option value="">
                        {loadingGeo.cities
                          ? 'Loading cities…'
                          : selectedProvince || isNcrSelected
                            ? 'Select City / Municipality'
                            : 'Select Province first'}
                      </option>
                      {cities.map((city) => (
                        <option key={city.code} value={city.code}>
                          {city.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="field-error">{regFieldErrors.city || ''}</p>
                </div>

                <div
                  className={`field field--half${
                    regFieldErrors.barangay ? ' field--invalid' : ''
                  }`}
                  data-field="barangay"
                >
                  <label htmlFor="reg-barangay">Barangay</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-pin" />
                    </svg>
                    <select
                      className="select has-icon"
                      id="reg-barangay"
                      value={selectedBarangay}
                      disabled={!selectedCity || loadingGeo.barangays}
                      onChange={(e) => {
                        setSelectedBarangay(e.target.value);
                        clearFieldError('barangay');
                      }}
                    >
                      <option value="">
                        {loadingGeo.barangays
                          ? 'Loading barangays…'
                          : selectedCity
                            ? 'Select Barangay'
                            : 'Select City first'}
                      </option>
                      {barangays.map((barangay) => (
                        <option key={barangay.code} value={barangay.name}>
                          {barangay.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="field-error">{regFieldErrors.barangay || ''}</p>
                </div>

                <div
                  className={`field field--two-thirds${
                    regFieldErrors.streetAddress ? ' field--invalid' : ''
                  }`}
                  data-field="streetAddress"
                >
                  <label htmlFor="reg-street">
                    House / Unit No., Bldg., Street, Subdivision
                  </label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-pin" />
                    </svg>
                    <input
                      className="input has-icon"
                      type="text"
                      id="reg-street"
                      maxLength={140}
                      placeholder="e.g. Blk 5 Lot 12 Dahlia St., Fairview Subd."
                      value={regForm.streetAddress}
                      onChange={(e) =>
                        handleRegFieldChange('streetAddress', e.target.value)
                      }
                    />
                  </div>
                  <p className="field-error">{regFieldErrors.streetAddress || ''}</p>
                </div>

                <div
                  className={`field field--third${
                    regFieldErrors.zipCode ? ' field--invalid' : ''
                  }`}
                  data-field="zipCode"
                >
                  <label htmlFor="reg-zip">
                    ZIP / Postal Code <span className="label-hint">(optional)</span>
                  </label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-hash" />
                    </svg>
                    <input
                      className="input has-icon"
                      type="text"
                      id="reg-zip"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="e.g. 1118"
                      value={regForm.zipCode}
                      onChange={(e) =>
                        handleRegFieldChange(
                          'zipCode',
                          e.target.value.replace(/\D/g, '').slice(0, 4)
                        )
                      }
                    />
                  </div>
                  <p className="field-error">{regFieldErrors.zipCode || ''}</p>
                </div>

                <div className="field field--full">
                  <div className="address-preview-box" aria-live="polite">
                    <span className="address-preview-label">Complete Address Preview</span>
                    <p
                      className={`address-preview-value${
                        composedAddress ? '' : ' address-preview-value--empty'
                      }`}
                    >
                      {composedAddress ||
                        'Select Region, Province, City, Barangay, and enter House/Street details above.'}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <section className="form-section">
              <h3 className="form-section-title">
                <svg className="icon">
                  <use href="#icon-contacts" />
                </svg>
                Contact Details
              </h3>
              <div className="form-grid">
                <div
                  className={`field field--half${
                    regFieldErrors.email ? ' field--invalid' : ''
                  }`}
                  data-field="email"
                >
                  <label htmlFor="reg-email">
                    Email Address
                    <span className="label-hint">(optional)</span>
                  </label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-mail" />
                    </svg>
                    <input
                      className="input has-icon"
                      type="email"
                      id="reg-email"
                      maxLength={80}
                      placeholder="name@gmail.com"
                      value={regForm.email}
                      onChange={(e) =>
                        handleRegFieldChange('email', e.target.value)
                      }
                    />
                  </div>
                  <p className="field-error">{regFieldErrors.email || ''}</p>
                </div>

                <div
                  className={`field field--half${
                    regFieldErrors.mobile ? ' field--invalid' : ''
                  }`}
                  data-field="mobile"
                >
                  <label htmlFor="reg-mobile">Mobile Phone</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-phone" />
                    </svg>
                    <input
                      className="input has-icon"
                      type="tel"
                      id="reg-mobile"
                      inputMode="numeric"
                      maxLength={11}
                      placeholder="09XXXXXXXXX"
                      value={regForm.mobile}
                      onChange={(e) =>
                        handleRegFieldChange('mobile', e.target.value)
                      }
                    />
                  </div>
                  <p className="field-error">{regFieldErrors.mobile || ''}</p>
                </div>
              </div>
            </section>

            <section className="form-section">
              <h3 className="form-section-title">
                <svg className="icon">
                  <use href="#icon-key" />
                </svg>
                Account Access &amp; Security
              </h3>
              <div className="form-grid">
                <div
                  className={`field field--third${
                    regFieldErrors.role ? ' field--invalid' : ''
                  }`}
                  data-field="role"
                >
                  <label htmlFor="reg-role">Role</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-shield" />
                    </svg>
                    <select
                      className="select has-icon"
                      id="reg-role"
                      value={regForm.role}
                      onChange={(e) =>
                        handleRegFieldChange('role', e.target.value)
                      }
                    >
                      <option value="" disabled>
                        Select Role
                      </option>
                      <option value="Front Desk">Front Desk</option>
                      <option value="Waiter">Waiter</option>
                      <option value="Cashier">Cashier</option>
                      <option value="Inventory Staff">Inventory Staff</option>
                    </select>
                  </div>
                  <p className="field-error">{regFieldErrors.role || ''}</p>
                </div>

                <div
                  className={`field field--third${
                    regFieldErrors.username ? ' field--invalid' : ''
                  }`}
                  data-field="username"
                >
                  <label htmlFor="reg-username">Username</label>
                  <div className="input-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-at" />
                    </svg>
                    <input
                      className="input has-icon"
                      type="text"
                      id="reg-username"
                      maxLength={30}
                      placeholder="e.g. juan.delacruz"
                      autoCapitalize="off"
                      value={regForm.username}
                      onChange={(e) =>
                        handleRegFieldChange('username', e.target.value)
                      }
                    />
                  </div>
                  <p className="field-error">{regFieldErrors.username || ''}</p>
                </div>

                <div
                  className={`field field--third${
                    regFieldErrors.password ||
                    (regForm.password && regForm.password.length < 8)
                      ? ' field--invalid'
                      : ''
                  }`}
                  data-field="password"
                >
                  <label htmlFor="reg-password">Password</label>
                  <div className="input-wrap password-wrap">
                    <svg className="icon input-icon">
                      <use href="#icon-lock" />
                    </svg>
                    <input
                      className="input has-icon"
                      type={showPassword ? 'text' : 'password'}
                      id="reg-password"
                      minLength={8}
                      maxLength={40}
                      placeholder="At least 8 characters"
                      autoComplete="new-password"
                      value={regForm.password}
                      onChange={(e) =>
                        handleRegFieldChange('password', e.target.value)
                      }
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      id="password-toggle"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      <svg className="icon">
                        <use
                          id="password-toggle-icon"
                          href={showPassword ? '#icon-eye-off' : '#icon-eye'}
                        />
                      </svg>
                    </button>
                  </div>
                  <p className="field-error">
                    {regFieldErrors.password ||
                      (regForm.password && regForm.password.length < 8
                        ? 'Password must be at least 8 characters.'
                        : '')}
                  </p>
                </div>
              </div>
            </section>

            <div className="form-actions">
              <button
                type="button"
                className="button button--outline"
                id="register-cancel"
                disabled={submittingReg}
                onClick={handleCancelRegister}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="button button--primary"
                disabled={submittingReg}
              >
                <svg className="icon">
                  <use href="#icon-user-plus" />
                </svg>
                {submittingReg ? 'Registering...' : 'Register Account'}
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* VIEW STAFF DETAILS POP-UP MODAL */}
      {viewingAccount && (
        <div
          className="modal-overlay"
          id="modal-overlay-view-staff"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setViewingAccount(null);
            }
          }}
        >
          <section
            className="modal"
            id="modal-view-staff"
            role="dialog"
            aria-modal="true"
            aria-labelledby="view-modal-title"
          >
            <div className="modal-bar">
              <svg className="icon">
                <use href="#icon-eye" />
              </svg>
              <span id="view-modal-title">Staff Account Details</span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close modal"
                onClick={() => setViewingAccount(null)}
              >
                <svg className="icon">
                  <use href="#icon-close" />
                </svg>
              </button>
            </div>

            <div className="modal-body modal-body--form">
              <div className="item-summary">
                <span className="item-summary-icon">
                  <svg className="icon">
                    <use href="#icon-user" />
                  </svg>
                </span>
                <div className="item-summary-main">
                  <p className="item-summary-name">{getFullName(viewingAccount)}</p>
                  <p className="item-summary-sub">
                    {viewingAccount.role || '—'} •{' '}
                    {viewingAccount.is_active === false ? 'Inactive' : 'Active'} •{' '}
                    {viewingAccount.verification_status || 'Unverified'}
                  </p>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: '10px 16px',
                  fontSize: '0.88rem',
                  textAlign: 'left',
                }}
              >
                <div>
                  <div style={{ color: '#7a6b63', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase' }}>
                    Mobile Number
                  </div>
                  <div>{getMobileNumber(viewingAccount)}</div>
                </div>
                <div>
                  <div style={{ color: '#7a6b63', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase' }}>
                    Email
                  </div>
                  <div style={{ wordBreak: 'break-word' }}>{getEmail(viewingAccount)}</div>
                </div>
                <div>
                  <div style={{ color: '#7a6b63', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase' }}>
                    Birthday
                  </div>
                  <div>
                    {viewingAccount.birthday || '—'}
                    {viewingAccount.birthday && calculateAge(viewingAccount.birthday)
                      ? ` (${calculateAge(viewingAccount.birthday)} yrs)`
                      : ''}
                  </div>
                </div>
                <div>
                  <div style={{ color: '#7a6b63', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase' }}>
                    Sex
                  </div>
                  <div>{viewingAccount.sex || '—'}</div>
                </div>
                <div>
                  <div style={{ color: '#7a6b63', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase' }}>
                    Civil Status
                  </div>
                  <div>{viewingAccount.civil_status || '—'}</div>
                </div>
                <div>
                  <div style={{ color: '#7a6b63', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase' }}>
                    Nationality
                  </div>
                  <div>{viewingAccount.nationality || '—'}</div>
                </div>
                <div>
                  <div style={{ color: '#7a6b63', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase' }}>
                    ZIP Code
                  </div>
                  <div>{viewingAccount.zip_code || '—'}</div>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <div style={{ color: '#7a6b63', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase' }}>
                    Address
                  </div>
                  <div>{viewingAccount.address || '—'}</div>
                </div>
              </div>

              <div className="modal-buttons">
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => setViewingAccount(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* EDIT ROLE POP-UP MODAL (Policies #2 & #4: role-only, read-only profile details) */}
      {editingAccount && (
        <div
          className="modal-overlay"
          id="modal-overlay-edit-staff"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingEdit) {
              setEditingAccount(null);
            }
          }}
        >
          <section
            className="modal"
            id="modal-edit-staff"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-modal-title"
          >
            <div className="modal-bar">
              <svg className="icon">
                <use href="#icon-edit" />
              </svg>
              <span id="edit-modal-title">Edit Staff Role</span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close modal"
                disabled={savingEdit}
                onClick={() => setEditingAccount(null)}
              >
                <svg className="icon">
                  <use href="#icon-close" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="modal-body modal-body--form">
              {editError && (
                <p className="form-error" role="alert">
                  {editError}
                </p>
              )}

              <div className="item-summary">
                <span className="item-summary-icon">
                  <svg className="icon">
                    <use href="#icon-user" />
                  </svg>
                </span>
                <div className="item-summary-main">
                  <p className="item-summary-name">{getFullName(editingAccount)}</p>
                  <p className="item-summary-sub">
                    {getEmail(editingAccount)} • {getMobileNumber(editingAccount)}
                  </p>
                </div>
              </div>

              {editingAccount.has_password_reset_request && (
                <div
                  role="status"
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: '#fef9c3',
                    border: '1px solid #facc15',
                    color: '#713f12',
                    display: 'grid',
                    gap: '10px',
                    fontSize: '0.88rem',
                  }}
                >
                  <div style={{ fontWeight: 600 }}>
                    User is requesting to change password. Approve request?
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="button button--primary button--small"
                      disabled={processingPasswordRequest || savingEdit}
                      onClick={() => handlePasswordResetDecision('approve_password_reset')}
                    >
                      {processingPasswordRequest ? 'Processing...' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      className="button button--outline button--small"
                      disabled={processingPasswordRequest || savingEdit}
                      onClick={() => handlePasswordResetDecision('reject_password_reset')}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}

              <div className="field field--left">
                <label htmlFor="edit-role">Role</label>
                <div className="input-wrap">
                  <svg className="icon input-icon">
                    <use href="#icon-shield" />
                  </svg>
                  <select
                    id="edit-role"
                    className="select has-icon"
                    value={editForm.role}
                    onChange={(e) => {
                      if (editError) setEditError('');
                      setEditForm((prev) => ({ ...prev, role: e.target.value }));
                    }}
                  >
                    <option value="Front Desk">Front Desk</option>
                    <option value="Waiter">Waiter</option>
                    <option value="Cashier">Cashier</option>
                    <option value="Inventory Staff">Inventory Staff</option>
                    {isOwner && <option value="Admin">Admin</option>}
                    {isOwner && <option value="Owner">Owner</option>}
                  </select>
                </div>
              </div>

              <div className="field field--left">
                <label htmlFor="edit-actor-password">
                  Confirm Your Password <span className="label-hint">(required)</span>
                </label>
                <div className="input-wrap password-wrap">
                  <svg className="icon input-icon">
                    <use href="#icon-lock" />
                  </svg>
                  <input
                    id="edit-actor-password"
                    type={showEditPassword ? 'text' : 'password'}
                    className="input has-icon"
                    placeholder="Enter your current password"
                    value={editForm.actorPassword}
                    onChange={(e) => {
                      if (editError) setEditError('');
                      setEditForm((prev) => ({
                        ...prev,
                        actorPassword: e.target.value,
                      }));
                    }}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowEditPassword((prev) => !prev)}
                  >
                    <svg className="icon">
                      <use href={showEditPassword ? '#icon-eye-off' : '#icon-eye'} />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="modal-buttons">
                <button
                  type="button"
                  className="button button--outline"
                  disabled={savingEdit}
                  onClick={() => setEditingAccount(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button button--primary"
                  disabled={savingEdit}
                >
                  {savingEdit ? 'Saving...' : 'Save Role'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* DEACTIVATE / REACTIVATE ACCOUNT POP-UP MODAL */}
      {statusAccount && (
        <div
          className="modal-overlay"
          id="modal-overlay-deactivate-staff"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingStatus) {
              setStatusAccount(null);
            }
          }}
        >
          <section
            className="modal"
            id="modal-deactivate-staff"
            role="dialog"
            aria-modal="true"
            aria-labelledby="deactivate-modal-title"
          >
            <div
              className={`modal-bar ${
                statusAccount.action === 'deactivate' ? 'modal-bar--danger' : ''
              }`.trim()}
            >
              <svg className="icon">
                <use
                  href={statusAccount.action === 'reactivate' ? '#icon-check' : '#icon-trash'}
                />
              </svg>
              <span id="deactivate-modal-title">
                {statusAccount.action === 'reactivate'
                  ? 'Reactivate Staff Account'
                  : 'Deactivate Staff Account'}
              </span>
              <button
                type="button"
                className="modal-x"
                aria-label="Close modal"
                disabled={savingStatus}
                onClick={() => setStatusAccount(null)}
              >
                <svg className="icon">
                  <use href="#icon-close" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleStatusSubmit} className="modal-body modal-body--form">
              {statusError && (
                <p className="form-error" role="alert">
                  {statusError}
                </p>
              )}

              <p className="modal-text" style={{ textAlign: 'left', margin: 0 }}>
                {statusAccount.action === 'reactivate' ? (
                  <>
                    Restore sign-in access for{' '}
                    <strong>{getFullName(statusAccount.account)}</strong> (
                    {statusAccount.account.role || 'Staff'})?
                  </>
                ) : (
                  <>
                    Are you sure you want to deactivate{' '}
                    <strong>{getFullName(statusAccount.account)}</strong> (
                    {statusAccount.account.role || 'Staff'})? They will no longer be able to sign in.
                  </>
                )}
              </p>

              <div className="field field--left">
                <label htmlFor="deactivate-actor-password">
                  Confirm Your Password <span className="label-hint">(required)</span>
                </label>
                <div className="input-wrap password-wrap">
                  <svg className="icon input-icon">
                    <use href="#icon-lock" />
                  </svg>
                  <input
                    id="deactivate-actor-password"
                    type={showStatusPassword ? 'text' : 'password'}
                    className="input has-icon"
                    placeholder="Enter your current password"
                    value={statusPassword}
                    onChange={(e) => {
                      if (statusError) setStatusError('');
                      setStatusPassword(e.target.value);
                    }}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    aria-label={showStatusPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowStatusPassword((prev) => !prev)}
                  >
                    <svg className="icon">
                      <use href={showStatusPassword ? '#icon-eye-off' : '#icon-eye'} />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="modal-buttons">
                <button
                  type="button"
                  className="button button--outline"
                  disabled={savingStatus}
                  onClick={() => setStatusAccount(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`button ${
                    statusAccount.action === 'reactivate' ? 'button--primary' : 'button--danger'
                  }`}
                  disabled={savingStatus}
                >
                  {savingStatus
                    ? statusAccount.action === 'reactivate'
                      ? 'Reactivating...'
                      : 'Deactivating...'
                    : statusAccount.action === 'reactivate'
                      ? 'Reactivate Account'
                      : 'Deactivate Account'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
