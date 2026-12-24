// Pure policy helpers: no database calls or browser-trusted authentication flags.
export function adminSessionMatches(data: { authenticated?: boolean; passwordVersion?: string }, version: string) {
  return data.authenticated === true && data.passwordVersion === version;
}

export function isAdminMutationOrigin(origin: string | undefined, requestOrigin: string, fetchSite: string | undefined) {
  if (origin) return origin === requestOrigin;
  return fetchSite === "same-origin";
}