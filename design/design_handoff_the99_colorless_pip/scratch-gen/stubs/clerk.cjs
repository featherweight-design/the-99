const pass = ({ children }) => children ?? null;
module.exports = { useAuth: () => ({ userId: "u1", isSignedIn: true, isLoaded: true }), useUser: () => ({ user: null, isLoaded: true }), useClerk: () => ({}), SignedIn: pass, SignedOut: () => null, ClerkProvider: pass, auth: async () => ({ userId: "u1" }) };
