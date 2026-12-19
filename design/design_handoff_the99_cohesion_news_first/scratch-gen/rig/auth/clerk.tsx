export const useUser = () => ({ isLoaded: true, isSignedIn: true, user: { firstName: "Wren", lastName: "Calloway", fullName: "Wren Calloway", primaryEmailAddress: { emailAddress: "wren@example.com" }, imageUrl: "" } });
export const useClerk = () => ({ signOut() {}, openUserProfile() {}, openSignIn() {} });
export const useAuth = () => ({ isLoaded: true, isSignedIn: true, userId: "u1" });
export const SignInButton = ({ children }: any) => children ?? null;
export const SignUpButton = ({ children }: any) => children ?? null;
export const SignedIn = ({ children }: any) => children; export const SignedOut = () => null;
export const ClerkProvider = ({ children }: any) => children;
export const useSignIn = () => ({ signIn: { status: "needs_identifier", id: null } as any, fetchStatus: "idle" });
export const useSignUp = () => ({ signUp: { status: "missing_requirements", emailAddress: "sam@example.com", missingFields: [] } as any, fetchStatus: "idle" });
