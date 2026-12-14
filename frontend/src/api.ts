export const endpoint = (handle: string) =>
  (import.meta.env.VITE_API_URL || 'http://localhost:5001') +
  '/practice/' +
  encodeURIComponent(handle);
