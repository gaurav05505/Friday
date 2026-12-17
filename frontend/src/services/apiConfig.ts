export function getBackendOrigin(): string {
  if (typeof window !== 'undefined' && window.fridayDesktop?.isElectron) {
    return window.fridayDesktop.backendUrl || 'http://127.0.0.1:5000';
  }
  return 'http://localhost:5000';
}

export function getApiBase(subpath = ''): string {
  const cleanSub = subpath ? (subpath.startsWith('/') ? subpath : `/${subpath}`) : '';
  return import.meta.env.DEV
    ? `/api${cleanSub}`
    : `${getBackendOrigin()}/api${cleanSub}`;
}
