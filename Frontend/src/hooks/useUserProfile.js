import { useState, useEffect } from 'react';
import axiosInstance from '../api/axiosInstance';
import { useAuth } from '../context/authProvider';

const profileCache = new Map();

export const useUserProfile = () => {
  const { user } = useAuth();
  const isPlatformUser = Boolean(
    user && (user.plane === 'platform' || user.userType === 'platform_admin' || user.isRootAdmin)
  );
  const targetId = user?.id || user?._id || user?.userId || user?.employeeId;

  // Derive initial values immediately from user session token
  const initialRole = typeof user?.role === 'string' ? (user?.roleName || user.role) : user?.role?.name || null;
  const initialName = user?.name || [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.first_name || user?.username || null;

  // Check memory or sessionStorage cache
  const cached = targetId ? profileCache.get(targetId) : null;

  const [profileImage, setProfileImage] = useState(cached?.profileImage || null);
  const [roleName, setRoleName] = useState(cached?.roleName || initialRole);
  const [userName, setUserName] = useState(cached?.userName || initialName);
  const [loading, setLoading] = useState(!cached && !initialName);

  useEffect(() => {
    if (!targetId || isPlatformUser) {
      if (initialName && !userName) setUserName(initialName);
      if (initialRole && !roleName) setRoleName(initialRole);
      setLoading(false);
      return;
    }

    // Hydrate from sessionStorage if available
    try {
      const stored = sessionStorage.getItem(`user_profile_${targetId}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.profileImage) setProfileImage(parsed.profileImage);
        if (parsed.roleName) setRoleName(parsed.roleName);
        if (parsed.userName) setUserName(parsed.userName);
        profileCache.set(targetId, parsed);
        setLoading(false);
      }
    } catch {
      // Ignore storage errors
    }

    const fetchUserProfile = async () => {
      try {
        const populateFields = {
          role: 'name',
        };

        const response = await axiosInstance.post(`/populate/read/employees/${targetId}`, {
          populateFields,
        });
        const employee = response.data?.data;

        if (employee) {
          const newImg = employee?.profile_image || employee?.basicInfo?.profileImage || null;
          const newRole = employee?.role?.name || employee?.professionalInfo?.role?.name || initialRole;
          const fullName =
            [employee?.first_name, employee?.last_name].filter(Boolean).join(' ') ||
            [employee?.basicInfo?.firstName, employee?.basicInfo?.lastName].filter(Boolean).join(' ');
          const newName = fullName || initialName;

          if (newImg) setProfileImage(newImg);
          if (newRole) setRoleName(newRole);
          if (newName) setUserName(newName);

          const toCache = { profileImage: newImg, roleName: newRole, userName: newName };
          profileCache.set(targetId, toCache);
          try {
            sessionStorage.setItem(`user_profile_${targetId}`, JSON.stringify(toCache));
          } catch {
      // Ignore storage errors
    }
        }
      } catch {
        // Non-blocking fallback to session token data
        if (initialName && !userName) setUserName(initialName);
        if (initialRole && !roleName) setRoleName(initialRole);
      } finally {
        setLoading(false);
      }
    };

    fetchUserProfile();

    const handleProfileUpdated = () => {
      if (targetId) {
        profileCache.delete(targetId);
        try {
          sessionStorage.removeItem(`user_profile_${targetId}`);
        } catch {
      // Ignore storage errors
    }
      }
      fetchUserProfile();
    };
    window.addEventListener('user-profile-updated', handleProfileUpdated);
    return () => window.removeEventListener('user-profile-updated', handleProfileUpdated);
  }, [targetId, initialName, initialRole]);

  return { profileImage, roleName: roleName || initialRole, userName: userName || initialName, loading };
};