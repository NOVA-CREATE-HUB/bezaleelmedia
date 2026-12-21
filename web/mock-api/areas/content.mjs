// Mock endpoints for the content screens. Return false when the request isn't
// one of this area's, so the next area (or the 404) gets it.
// ctx: { req, res, path, url, user (null when signed out), send, readJson, USERS, PASSWORD, token, userFromToken }
export default async function content(ctx) {
  return false;
}
