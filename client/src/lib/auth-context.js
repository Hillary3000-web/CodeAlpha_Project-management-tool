import { createContext, useContext } from 'react';

export const AuthContext = createContext(null);

/** { user, signIn, signUp, startDemo, signOut } from the nearest <AuthProvider>. */
export const useAuth = () => useContext(AuthContext);
