import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  authApi,
  setAuthToken,
  clearAuthToken,
  setUnauthorizedHandler,
} from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
    });
    return () => {
      setUnauthorizedHandler(null);
    };
  }, []);

  const checkSession = useCallback(async () => {
    try {
      const response = await authApi.me();
      setUser(response.data.user);
    } catch {
      clearAuthToken();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const login = async (credentials) => {
    const response = await authApi.login(credentials);
    if (response.data.token) {
      setAuthToken(response.data.token);
    }
    setUser(response.data.user);
    return response.data.user;
  };

  const register = async (formData) => {
    const response = await authApi.register(formData);
    if (response.data.token) {
      setAuthToken(response.data.token);
    }
    setUser(response.data.user);
    return response.data.user;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session state even if the server request fails
    } finally {
      clearAuthToken();
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return context;
}
