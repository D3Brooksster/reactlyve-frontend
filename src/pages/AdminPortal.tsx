import React, { useState, useEffect } from 'react';
import { Search, ChevronDown, Trash2 } from 'lucide-react';
import { adminApi } from '../services/api';
import { User } from '../types/user';
import { formatDate, formatDateTime } from '../utils/formatters';
import Button from '../components/common/Button';
import toast from 'react-hot-toast';
import Modal from '../components/common/Modal';
import LoadingSpinner from '../components/common/LoadingSpinner';
import DashboardLayout from '../layouts/DashboardLayout';
import Input from '../components/common/Input';
import { normalizeUser } from '../utils/normalizeKeys';

const ROLES_FOR_SELECT: User['role'][] = ['user', 'admin', 'guest'];

interface UserToDelete {
  id: string;
  name: string;
}

interface UserLimitInputs {
  maxMessagesPerMonth: string;
  maxReactionsPerMonth: string;
  maxReactionsPerMessage: string;
  lastUsageResetDate: string;
}

interface UserModerationInputs {
  moderateImages: boolean;
  moderateVideos: boolean;
  pending?: { id: string; type: string; cloudinaryId: string }[];
}

const AdminPortalPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null);

  const [isDeleteUserModalOpen, setIsDeleteUserModalOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<UserToDelete | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  const [isEditLimitsModalOpen, setIsEditLimitsModalOpen] = useState(false);
  const [selectedUserForLimits, setSelectedUserForLimits] = useState<User | null>(null);
  const [limitInputs, setLimitInputs] = useState<UserLimitInputs>({
    maxMessagesPerMonth: '',
    maxReactionsPerMonth: '',
    maxReactionsPerMessage: '',
    lastUsageResetDate: '',
  });
  const [isLoadingUserDetails, setIsLoadingUserDetails] = useState(false);
  const [isUpdatingLimits, setIsUpdatingLimits] = useState(false);

  const [isModerationModalOpen, setIsModerationModalOpen] = useState(false);
  const [selectedUserForModeration, setSelectedUserForModeration] = useState<User | null>(null);
  const [moderationInputs, setModerationInputs] = useState<UserModerationInputs>({
    moderateImages: false,
    moderateVideos: false,
    pending: [],
  });
  const [isUpdatingModeration, setIsUpdatingModeration] = useState(false);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        setIsLoading(true);
        setError(null);
        const [usersRes, countsRes] = await Promise.all([
          adminApi.getUsers(),
          adminApi.getModerationSummary(),
        ]);
        const fetchedUsers = usersRes.data.users || usersRes.data;
        const normalized = fetchedUsers.map(normalizeUser);
        const countsData = countsRes.data || {};
        let counts: Record<string, number> = {};
        if (Array.isArray(countsData)) {
          countsData.forEach((item: any) => {
            const id = item.id || item.userId || item.user_id;
            if (!id) return;
            const fromKeys =
              item.pending_manual_reviews ??
              item.pendingManualReviews ??
              item.pending ??
              item.count ??
              item.pendingCount;
            const combined =
              typeof item.messages_pending === 'number' ||
              typeof item.reactions_pending === 'number'
                ? (item.messages_pending || 0) + (item.reactions_pending || 0)
                : undefined;
            counts[id] = (fromKeys ?? combined ?? 0) as number;
          });
        } else if (countsData.counts) {
          counts = countsData.counts;
        } else {
          counts = countsData;
        }
        const withCounts = normalized.map((u: User) => ({
          ...u,
          pendingManualReviews: counts[u.id] ?? u.pendingManualReviews ?? 0,
        }));
        setUsers(withCounts);
      } catch (err) {
        setError('Failed to fetch users. Please try again later.');
        toast.error('Failed to fetch users');
      } finally {
        setIsLoading(false);
      }
    };

    fetchUsers();
  }, []);

  const handleLimitInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type } = e.target;
    if (type === 'number' && value !== '' && !/^\d+$/.test(value) && value !== '-') {
      return;
    }
    setLimitInputs(prev => ({ ...prev, [name]: value }));
  };

  const handleSaveLimits = async () => {
    if (!selectedUserForLimits) return;

    setIsUpdatingLimits(true);

    const parseInput = (value: string): number | null => {
      if (value === '') return null;
      const num = parseInt(value, 10);
      return isNaN(num) ? null : num;
    };

    const rawDate = limitInputs.lastUsageResetDate;
    let formattedDateForPayload: string | null = null;
    if (rawDate) {
      try {
        const parts = rawDate.split('-');
        if (parts.length === 3) {
          const year = parseInt(parts[0], 10);
          const month = parseInt(parts[1], 10);
          const day = parseInt(parts[2], 10);

          if (!isNaN(year) && !isNaN(month) && !isNaN(day)) {
            const utcDate = new Date(Date.UTC(year, month - 1, day));
            if (!isNaN(utcDate.getTime())) {
              if (
                utcDate.getUTCFullYear() === year &&
                utcDate.getUTCMonth() === month - 1 &&
                utcDate.getUTCDate() === day
              ) {
                formattedDateForPayload = utcDate.toISOString();
              }
            }
          }
        }
      } catch (error) {}
    }

    const maxMessages = parseInput(limitInputs.maxMessagesPerMonth);
    const maxReactions = parseInput(limitInputs.maxReactionsPerMonth);
    const maxReactionsMsg = parseInput(limitInputs.maxReactionsPerMessage);

    const finalPayload = {
      max_messages_per_month: maxMessages,
      max_reactions_per_month: maxReactions,
      max_reactions_per_message: maxReactionsMsg,
      last_usage_reset_date: formattedDateForPayload,
    };

    const allNull = Object.values(finalPayload).every(value => value === null);

    if (allNull) {
      toast.error('Please provide at least one limit value to update');
      setIsUpdatingLimits(false);
      return;
    }

    try {
      const updateRes = await adminApi.updateUserLimits(selectedUserForLimits.id, finalPayload);

      const camelCaseUpdateData = {
        maxMessagesPerMonth: maxMessages,
        maxReactionsPerMonth: maxReactions,
        maxReactionsPerMessage: maxReactionsMsg,
        lastUsageResetDate: formattedDateForPayload,
      };
      setUsers(prevUsers =>
        prevUsers.map(u =>
          u.id === selectedUserForLimits.id ? { ...u, ...camelCaseUpdateData } : u
        )
      );
      toast.success('Limits updated successfully');
      setIsEditLimitsModalOpen(false);
      setSelectedUserForLimits(null);
    } catch (err) {
      toast.error('Failed to update limits');
    } finally {
      setIsUpdatingLimits(false);
    }
  };

  const handleModerationInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, checked } = e.target;
    setModerationInputs(prev => ({ ...prev, [name]: checked }));
  };

  const handleSaveModeration = async () => {
    if (!selectedUserForModeration) return;
    setIsUpdatingModeration(true);
    const payload = {
      moderate_images: moderationInputs.moderateImages,
      moderate_videos: moderationInputs.moderateVideos,
    };
    try {
      const res = await adminApi.updateUserModeration(selectedUserForModeration.id, payload);
      setUsers(prev =>
        prev.map(u =>
          u.id === selectedUserForModeration.id
            ? {
                ...u,
                moderateImages: moderationInputs.moderateImages,
                moderateVideos: moderationInputs.moderateVideos,
              }
            : u
        )
      );
      toast.success('Moderation settings updated');
      setIsModerationModalOpen(false);
      setSelectedUserForModeration(null);
    } catch (err) {
      toast.error('Failed to update moderation');
    } finally {
      setIsUpdatingModeration(false);
    }
  };

  const handleRoleChange = async (userId: string, newRole: User['role']) => {
    setUpdatingRoleId(userId);

    const user = users.find(u => u.id === userId);
    const oldRole = user?.role;

    try {
      let finalApiResponse: any;
      let updatedUserData: User | undefined;

      if (oldRole === 'guest' && newRole === 'user') {
        const roleUpdateResponse = await adminApi.updateUserRole(userId, newRole);

        if (
          roleUpdateResponse &&
          (roleUpdateResponse.status === 200 ||
            roleUpdateResponse.status === 204 ||
            roleUpdateResponse.data)
        ) {
          const newLastUsageResetDate = new Date().toISOString();
          finalApiResponse = await adminApi.updateUserLimits(userId, {
            last_usage_reset_date: newLastUsageResetDate,
          });
          updatedUserData = finalApiResponse.data;
        } else {
          throw new Error(
            roleUpdateResponse?.data?.message || `Role update to '${newRole}' failed`
          );
        }
      } else {
        finalApiResponse = await adminApi.updateUserRole(userId, newRole);
        updatedUserData = finalApiResponse.data;
      }

      toast.success(`User ${userId} role updated to ${newRole}`);

      let finalUserUpdate: Partial<User> = {};
      if (updatedUserData) {
        finalUserUpdate = {
          ...updatedUserData,
          role: newRole,
        };

        if (oldRole === 'guest' && newRole === 'user' && finalUserUpdate.lastUsageResetDate) {
        }
      } else if (oldRole === 'guest' && newRole === 'user') {
        finalUserUpdate = { role: newRole, lastUsageResetDate: new Date().toISOString() };
      } else {
        finalUserUpdate = { role: newRole, lastUsageResetDate: user?.lastUsageResetDate || null };
      }

      if (newRole === 'guest' && oldRole !== 'guest') {
        const guestMaxMessages = 3;
        const guestMaxReactions = 9;
        const guestMaxReactionsMsg = 3;
        let guestLastUsageResetDateIso: string | null = null;
        try {
          const [year, month, day] = '2999-01-19'.split('-').map(Number);
          guestLastUsageResetDateIso = new Date(Date.UTC(year, month - 1, day)).toISOString();
        } catch (e) {}

        const apiGuestPayload = {
          max_messages_per_month: guestMaxMessages,
          max_reactions_per_month: guestMaxReactions,
          max_reactions_per_message: guestMaxReactionsMsg,
          last_usage_reset_date: guestLastUsageResetDateIso,
        };

        try {
          const guestLimitsResponse = await adminApi.updateUserLimits(userId, apiGuestPayload);
          toast.success(`User ${userId} limits reset to guest defaults`);

          if (guestLimitsResponse.data) {
            finalUserUpdate = { ...finalUserUpdate, ...guestLimitsResponse.data, role: newRole };
          } else {
            finalUserUpdate = {
              ...finalUserUpdate,
              maxMessagesPerMonth: guestMaxMessages,
              maxReactionsPerMonth: guestMaxReactions,
              maxReactionsPerMessage: guestMaxReactionsMsg,
              lastUsageResetDate: guestLastUsageResetDateIso,
            };
          }
        } catch (limitErr) {
          toast.error(
            'Role set to guest, but failed to reset limits. Manual limit adjustment might be needed'
          );
        }
      }

      if (Object.keys(finalUserUpdate).length > 0) {
        setUsers(prevUsers =>
          prevUsers.map(u => (u.id === userId ? { ...u, ...finalUserUpdate } : u))
        );
      }
    } catch (err) {
      toast.error((err as any)?.response?.data?.message || 'Failed to update user role');
    } finally {
      setUpdatingRoleId(null);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!userToDelete) return;

    setIsDeletingUser(true);
    try {
      await adminApi.deleteUser(userToDelete.id);
      setUsers(prevUsers => prevUsers.filter(user => user.id !== userToDelete.id));
      toast.success(`User ${userToDelete.name} (ID: ${userToDelete.id}) deleted successfully`);
      setIsDeleteUserModalOpen(false);
      setUserToDelete(null);
    } catch (err) {
      toast.error((err as any)?.response?.data?.message || 'Failed to delete user');
    } finally {
      setIsDeletingUser(false);
    }
  };

  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="flex justify-center items-center min-h-[calc(100vh-200px)]">
          {' '}
          {/* Adjust min-height if needed */}
          <LoadingSpinner size="lg" />
        </div>
      </DashboardLayout>
    );
  }

  if (error) {
    return (
      <DashboardLayout>
        <div role="alert" className="text-center text-red-700 dark:text-red-300 p-4">
          {' '}
          {/* Added p-4 for some spacing */}
          <p>{error}</p>
        </div>
      </DashboardLayout>
    );
  }

  const query = search.trim().toLowerCase();
  const filteredUsers = users.filter(user =>
    [user.name, user.email, user.id].some(value => value?.toLowerCase().includes(query))
  );

  return (
    <DashboardLayout>
      <div>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-bold tracking-tight text-neutral-900 dark:text-white">
            User management
          </h1>
          <div className="w-full sm:w-80">
            <Input
              type="search"
              leftIcon={<Search size={17} aria-hidden />}
              value={search}
              onChange={event => setSearch(event.target.value)}
              aria-label="Find a user"
              placeholder="Search by name, email or ID"
            />
          </div>
        </div>

        {filteredUsers.length === 0 ? (
          <p className="p-8 text-center" role="status">
            {query ? 'No users match your search.' : 'No users found.'}
          </p>
        ) : (
          <ul className="divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white dark:divide-neutral-700 dark:border-neutral-700 dark:bg-neutral-850">
            {filteredUsers.map(user => (
              <li key={user.id}>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl p-4 hover:bg-neutral-50 sm:px-6 dark:hover:bg-neutral-800">
                    {user.picture && (
                      <img
                        className="size-10 shrink-0 rounded-full object-cover"
                        src={user.picture}
                        alt=""
                      />
                    )}
                    <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
                      <div className="min-w-0 flex-1">
                        <h2 className="break-words font-semibold">{user.name}</h2>
                        <p className="break-words text-sm text-neutral-600 dark:text-neutral-300">
                          {user.email}
                        </p>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm sm:mt-0">
                        <span className="capitalize sm:w-14">{user.role}</span>
                        <span
                          className={
                            user.blocked
                              ? 'text-red-700 dark:text-red-300'
                              : 'text-green-700 dark:text-green-300'
                          }
                        >
                          {user.blocked ? 'Blocked' : 'Active'}
                        </span>
                        <span className="text-neutral-600 sm:w-36 dark:text-neutral-300">
                          {user.pendingManualReviews ?? 0} pending{' '}
                          {user.pendingManualReviews === 1 ? 'review' : 'reviews'}
                        </span>
                      </div>
                    </div>
                    <ChevronDown
                      className="shrink-0 transition-transform group-open:rotate-180"
                      size={18}
                      aria-hidden
                    />
                    <span className="sr-only">Manage user</span>
                  </summary>
                  <div className="p-4 pt-1 sm:px-6 sm:pb-5">
                    <div className="mb-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-neutral-600 dark:text-neutral-300">
                      <p>
                        Last sign-in ·{' '}
                        {user.lastLogin ? formatDateTime(user.lastLogin) : 'Unavailable'}
                      </p>
                      <p>
                        Joined · {user.createdAt ? formatDateTime(user.createdAt) : 'Unavailable'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-2 text-sm font-semibold">
                        Role
                        <select
                          value={user.role}
                          onChange={e => handleRoleChange(user.id, e.target.value as User['role'])}
                          disabled={!!updatingRoleId || isLoadingUserDetails || isDeletingUser}
                          className="rounded-lg border-neutral-300 py-2 pr-9 pl-3 text-sm focus:border-primary-500 focus:ring-primary-500 disabled:opacity-50 dark:border-neutral-600 dark:bg-neutral-800"
                        >
                          {ROLES_FOR_SELECT.map(role => (
                            <option key={role} value={role}>
                              {role.charAt(0).toUpperCase() + role.slice(1)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          setSelectedUserForLimits(user);
                          setIsLoadingUserDetails(true);
                          try {
                            const apiResponse = await adminApi.getUserDetails(user.id);
                            const userDetailsToDisplay: User = normalizeUser(apiResponse.data);

                            setSelectedUserForLimits(userDetailsToDisplay);

                            const resetDateForInput = userDetailsToDisplay.lastUsageResetDate
                              ? new Date(userDetailsToDisplay.lastUsageResetDate)
                                  .toISOString()
                                  .split('T')[0]
                              : '';

                            setLimitInputs({
                              maxMessagesPerMonth:
                                userDetailsToDisplay.maxMessagesPerMonth?.toString() || '',
                              maxReactionsPerMonth:
                                userDetailsToDisplay.maxReactionsPerMonth?.toString() || '',
                              maxReactionsPerMessage:
                                userDetailsToDisplay.maxReactionsPerMessage?.toString() || '',
                              lastUsageResetDate: resetDateForInput,
                            });
                            setIsEditLimitsModalOpen(true);
                          } catch (err) {
                            toast.error('Failed to fetch user details');
                            setSelectedUserForLimits(null);
                          } finally {
                            setIsLoadingUserDetails(false);
                          }
                        }}
                        disabled={isLoadingUserDetails || !!updatingRoleId || isDeletingUser}
                        isLoading={isLoadingUserDetails && selectedUserForLimits?.id === user.id}
                      >
                        Usage limits
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          setSelectedUserForModeration(user);
                          setIsLoadingUserDetails(true);
                          try {
                            const [userRes, pendingRes] = await Promise.all([
                              adminApi.getUserDetails(user.id),
                              adminApi.getUserPendingModeration(user.id),
                            ]);
                            const normalized = normalizeUser(userRes.data);
                            const pendingRaw = pendingRes.data?.pending || pendingRes.data || {};
                            const pendingArr = [
                              ...(pendingRaw.messages || []).map((m: any) => ({
                                id: m.id,
                                cloudinaryId: m.publicId || m.public_id || m.cloudinaryId,
                                type: 'message',
                              })),
                              ...(pendingRaw.reactions || []).map((r: any) => ({
                                id: r.id,
                                cloudinaryId: r.publicId || r.public_id || r.cloudinaryId,
                                type: 'reaction',
                              })),
                            ];
                            setModerationInputs({
                              moderateImages: !!normalized.moderateImages,
                              moderateVideos: !!normalized.moderateVideos,
                              pending: pendingArr,
                            });
                            setUsers(prev =>
                              prev.map(u =>
                                u.id === user.id
                                  ? { ...u, pendingManualReviews: pendingArr.length }
                                  : u
                              )
                            );
                            setIsModerationModalOpen(true);
                          } catch (err) {
                            toast.error('Failed to fetch moderation details');
                            setSelectedUserForModeration(null);
                          } finally {
                            setIsLoadingUserDetails(false);
                          }
                        }}
                        disabled={isLoadingUserDetails || !!updatingRoleId || isDeletingUser}
                        isLoading={
                          isLoadingUserDetails && selectedUserForModeration?.id === user.id
                        }
                      >
                        Moderation
                      </Button>
                      <button
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 sm:ml-auto dark:text-red-300 dark:hover:bg-red-950"
                        onClick={() => {
                          setUserToDelete({ id: user.id, name: user.name });
                          setIsDeleteUserModalOpen(true);
                        }}
                        disabled={isLoadingUserDetails || !!updatingRoleId || isDeletingUser}
                      >
                        <Trash2 size={16} aria-hidden /> Delete user
                      </button>
                    </div>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}

        {/* Delete User Confirmation Modal */}
        {userToDelete && (
          <Modal
            isOpen={isDeleteUserModalOpen}
            onClose={() => {
              if (isDeletingUser) return;
              setIsDeleteUserModalOpen(false);
              setUserToDelete(null);
            }}
            title={`Confirm Delete User: ${userToDelete.name}`}
            size="md"
          >
            <div className="space-y-4">
              <p className="text-sm text-neutral-600 dark:text-neutral-300">
                Are you sure you want to delete the user{' '}
                <span className="font-semibold">{userToDelete.name}</span> (ID: {userToDelete.id})?
                This action is irreversible and will remove all their messages, reactions, replies,
                and associated content.
              </p>
              <p className="text-sm font-semibold text-red-600 dark:text-red-400">
                All data associated with this user will be permanently lost.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setIsDeleteUserModalOpen(false);
                  setUserToDelete(null);
                }}
                disabled={isDeletingUser}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={handleConfirmDeleteUser}
                isLoading={isDeletingUser}
                disabled={isDeletingUser}
              >
                Confirm Delete
              </Button>
            </div>
          </Modal>
        )}

        {/* Edit Limits Modal */}
        {isEditLimitsModalOpen && selectedUserForLimits && (
          <Modal
            isOpen={isEditLimitsModalOpen}
            onClose={() => {
              if (isUpdatingLimits) return;
              setIsEditLimitsModalOpen(false);
              setSelectedUserForLimits(null);
            }}
            title={`Manage Limits for ${selectedUserForLimits.name}`}
            size="lg"
          >
            <div className="space-y-4">
              <div>
                <h4 className="text-md font-semibold mb-1">Current Usage:</h4>
                <p className="text-sm text-neutral-600 dark:text-neutral-300">
                  Messages This Month: {selectedUserForLimits.currentMessagesThisMonth ?? 0} /{' '}
                  {selectedUserForLimits.maxMessagesPerMonth != null
                    ? selectedUserForLimits.maxMessagesPerMonth
                    : 'Unlimited'}
                </p>
                <p className="text-sm text-neutral-600 dark:text-neutral-300">
                  Reactions Received This Month:{' '}
                  {selectedUserForLimits.reactionsReceivedThisMonth ?? 0} /{' '}
                  {selectedUserForLimits.maxReactionsPerMonth != null
                    ? selectedUserForLimits.maxReactionsPerMonth
                    : 'Unlimited'}
                </p>
                <p className="text-sm text-neutral-600 dark:text-neutral-300">
                  Last Usage Reset Date:{' '}
                  {selectedUserForLimits.lastUsageResetDate
                    ? formatDate(selectedUserForLimits.lastUsageResetDate)
                    : 'N/A'}
                </p>
              </div>

              <hr className="dark:border-neutral-700" />

              <div>
                <label
                  htmlFor="maxMessagesPerMonth"
                  className="block text-sm font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Max Messages/Month (empty for unlimited)
                </label>
                <Input
                  type="number"
                  name="maxMessagesPerMonth"
                  id="maxMessagesPerMonth"
                  value={limitInputs.maxMessagesPerMonth}
                  onChange={handleLimitInputChange}
                  className="mt-1"
                  placeholder="e.g., 100"
                  min="0"
                  disabled={isUpdatingLimits}
                />
              </div>

              <div>
                <label
                  htmlFor="maxReactionsPerMonth"
                  className="block text-sm font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Max Reactions/Month (empty for unlimited)
                </label>
                <Input
                  type="number"
                  name="maxReactionsPerMonth"
                  id="maxReactionsPerMonth"
                  value={limitInputs.maxReactionsPerMonth}
                  onChange={handleLimitInputChange}
                  className="mt-1"
                  placeholder="e.g., 500"
                  min="0"
                  disabled={isUpdatingLimits}
                />
              </div>

              <div>
                <label
                  htmlFor="maxReactionsPerMessage"
                  className="block text-sm font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Max Reactions/Message (empty for unlimited)
                </label>
                <Input
                  type="number"
                  name="maxReactionsPerMessage"
                  id="maxReactionsPerMessage"
                  value={limitInputs.maxReactionsPerMessage}
                  onChange={handleLimitInputChange}
                  className="mt-1"
                  placeholder="e.g., 5"
                  min="0"
                  disabled={isUpdatingLimits}
                />
              </div>

              <div>
                <label
                  htmlFor="lastUsageResetDate"
                  className="block text-sm font-medium text-neutral-700 dark:text-neutral-300"
                >
                  Last Usage Reset Date (YYYY-MM-DD, empty to clear)
                </label>
                <Input
                  type="date"
                  name="lastUsageResetDate"
                  id="lastUsageResetDate"
                  value={limitInputs.lastUsageResetDate}
                  onChange={handleLimitInputChange}
                  className="mt-1"
                  disabled={isUpdatingLimits}
                />
              </div>
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setIsEditLimitsModalOpen(false);
                  setSelectedUserForLimits(null);
                }}
                disabled={isUpdatingLimits}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleSaveLimits}
                isLoading={isUpdatingLimits}
                disabled={isUpdatingLimits}
              >
                Save Limits
              </Button>
            </div>
          </Modal>
        )}

        {/* Manage Moderation Modal */}
        {isModerationModalOpen && selectedUserForModeration && (
          <Modal
            isOpen={isModerationModalOpen}
            onClose={() => {
              if (isUpdatingModeration) return;
              setIsModerationModalOpen(false);
              setSelectedUserForModeration(null);
            }}
            title={`Manage Moderation for ${selectedUserForModeration.name}`}
            size="lg"
          >
            <div className="space-y-4">
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  name="moderateImages"
                  id="moderateImages"
                  checked={moderationInputs.moderateImages}
                  onChange={handleModerationInputChange}
                  className="h-4 w-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-600 dark:border-neutral-700 dark:bg-neutral-900"
                  disabled={isUpdatingModeration}
                />
                <label
                  htmlFor="moderateImages"
                  className="text-sm text-neutral-800 dark:text-neutral-100"
                >
                  Moderate image uploads
                </label>
              </div>

              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  name="moderateVideos"
                  id="moderateVideos"
                  checked={moderationInputs.moderateVideos}
                  onChange={handleModerationInputChange}
                  className="h-4 w-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-600 dark:border-neutral-700 dark:bg-neutral-900"
                  disabled={isUpdatingModeration}
                />
                <label
                  htmlFor="moderateVideos"
                  className="text-sm text-neutral-800 dark:text-neutral-100"
                >
                  Moderate video uploads
                </label>
              </div>

              {moderationInputs.pending && moderationInputs.pending.length > 0 && (
                <div>
                  <h4 className="text-md font-semibold mb-1">Pending Manual Reviews</h4>
                  <ul className="list-disc break-all pl-5 text-sm text-neutral-700 dark:text-neutral-300 space-y-1">
                    {moderationInputs.pending.map(item => (
                      <li key={item.id}>
                        {item.type} - {item.cloudinaryId}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setIsModerationModalOpen(false);
                  setSelectedUserForModeration(null);
                }}
                disabled={isUpdatingModeration}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleSaveModeration}
                isLoading={isUpdatingModeration}
                disabled={isUpdatingModeration}
              >
                Save Settings
              </Button>
            </div>
          </Modal>
        )}
      </div>
    </DashboardLayout>
  );
};

export default AdminPortalPage;
