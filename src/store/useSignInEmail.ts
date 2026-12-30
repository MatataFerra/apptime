import { create } from "zustand";

/**
 * The email typed at sign-up when it already has an account, so Log in
 * starts with it. In memory: it never goes in the URL or in storage.
 */
export const useSignInEmail = create<{ email: string }>(() => ({ email: "" }));
