// One adapter around the existing client; injectable for contract tests.
export function createAuthService(client, configurationError) {
  let pendingSignIn = null;
  let pendingSignUp = null;
  function auth() {
    if (!client) throw Object.assign(new Error(configurationError), { code: 'configuration_required' });
    return client.auth;
  }
  async function unwrap(request) {
    const { data, error } = await request;
    if (error) throw error;
    return data;
  }
  return {
    signIn: (email, password) => {
      if (pendingSignIn) return pendingSignIn;
      const promise = unwrap(auth().signInWithPassword({ email: email.trim(), password }));
      pendingSignIn = promise;
      return promise.finally(() => { if (pendingSignIn === promise) pendingSignIn = null; });
    },
    signUp: (fullName, email, password) => {
      if (pendingSignUp) return pendingSignUp;
      const promise = unwrap(
        auth().signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim() } },
        }),
      );
      pendingSignUp = promise;
      return promise.finally(() => { if (pendingSignUp === promise) pendingSignUp = null; });
    },
    signOut: () => unwrap(auth().signOut({ scope: 'local' })),
    signOutAll: () => unwrap(auth().signOut({ scope: 'global' })),
    changePassword: (password,current) => unwrap(auth().updateUser({password,...(current?{current_password:current}:{})})),
    changeEmail: (email) => unwrap(auth().updateUser({email:email.trim()},{emailRedirectTo:location.origin+'/profile'})),
    resetPassword: (email) => unwrap(auth().resetPasswordForEmail(email.trim(),{redirectTo:location.origin+'/reset-password'})),
  };
}
