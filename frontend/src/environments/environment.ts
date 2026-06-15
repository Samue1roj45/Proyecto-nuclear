const localHost =
  typeof window !== 'undefined' &&
  ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);

export const environment = {
  production: false,
  apiUrl: localHost ? 'http://localhost:8080/api' : '/api',
  googleClientId: '',
  facebookAppId: '',
};
