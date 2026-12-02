import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import {
  AdminAuthCheckResult,
  checkFirestoreAdminStatus,
  claimSuperAdminProfile,
} from '../lib/hospital-firestore.ts';

interface AdminAuthContextValue {
  firebaseUser: User | null;
  authLoading: boolean;
  statusLoading: boolean;
  adminStatus: AdminAuthCheckResult | null;
  authError: string;
  refreshAdminStatus: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  claimFirstAdmin: (name: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [statusLoading, setStatusLoading] = useState(false);
  const [adminStatus, setAdminStatus] = useState<AdminAuthCheckResult | null>(null);
  const [authError, setAuthError] = useState('');

  const fetchStatusForUser = useCallback(async (user: User | null) => {
    if (!user) {
      setAdminStatus(null);
      return;
    }
    setStatusLoading(true);
    try {
      const status = await checkFirestoreAdminStatus(user);
      setAuthError('');
      setAdminStatus(status);
    } catch (err: any) {
      setAuthError(err?.message || 'Unable to verify administrator access.');
      setAdminStatus(null);
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      await fetchStatusForUser(user);
      setAuthLoading(false);
    });
    return () => unsub();
  }, [fetchStatusForUser]);

  const refreshAdminStatus = useCallback(async () => {
    await fetchStatusForUser(auth.currentUser);
  }, [fetchStatusForUser]);

  const signInWithGoogle = async () => {
    setAuthError('');
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      await fetchStatusForUser(cred.user);
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') return;
      setAuthError(err?.message || 'Google sign-in failed.');
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    setAuthError('');
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await fetchStatusForUser(cred.user);
    } catch (err: any) {
      if (err?.code === 'auth/operation-not-allowed') {
        setAuthError(
          'Email/Password login is not enabled in Firebase Authentication for this project. Please use Sign in with Google.'
        );
      } else if (
        err?.code === 'auth/invalid-credential' ||
        err?.code === 'auth/wrong-password' ||
        err?.code === 'auth/user-not-found'
      ) {
        setAuthError('Invalid email address or password.');
      } else {
        setAuthError(err?.message || 'Sign-in failed.');
      }
      throw err;
    }
  };

  const sendResetEmail = async (email: string) => {
    setAuthError('');
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err: any) {
      if (err?.code === 'auth/operation-not-allowed') {
        setAuthError(
          'Password reset is only available when Email/Password auth is enabled in Firebase Console. Use Google Sign-In instead.'
        );
      } else {
        setAuthError(err?.message || 'Could not send password reset email.');
      }
      throw err;
    }
  };

  const claimFirstAdmin = async (name: string) => {
    setAuthError('');
    const current = auth.currentUser;
    if (!current) {
      throw new Error('Please sign in first.');
    }
    try {
      await claimSuperAdminProfile(current, name);
      await fetchStatusForUser(current);
    } catch (err: any) {
      setAuthError(err?.message || 'Could not complete initial admin setup.');
      throw err;
    }
  };

  const logout = async () => {
    await signOut(auth);
    setAdminStatus(null);
    setAuthError('');
  };

  return (
    <AdminAuthContext.Provider
      value={{
        firebaseUser,
        authLoading,
        statusLoading,
        adminStatus,
        authError,
        refreshAdminStatus,
        signInWithGoogle,
        signInWithEmail,
        sendResetEmail,
        claimFirstAdmin,
        logout,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return ctx;
}
