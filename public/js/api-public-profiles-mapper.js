const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const publicRoles = new Set(["renter", "landlord", "agent", "agency"]);

export function publicProfilePath(identity) {
  if (typeof identity !== "string" || !identity.trim() || identity.length > 128 || /[\/\\\u0000-\u001f]/.test(identity)) {
    throw new TypeError("Invalid public profile identifier.");
  }
  return uuidPattern.test(identity)
    ? `/v1/profiles/${encodeURIComponent(identity)}`
    : `/v1/profiles/by-firebase-uid/${encodeURIComponent(identity)}`;
}

export function toPublicProfileViewModel(value, requestedIdentity, apiOrigin) {
  if (
    !value ||
    typeof value !== "object" ||
    typeof value.id !== "string" ||
    !uuidPattern.test(value.id) ||
    typeof value.displayName !== "string" ||
    !publicRoles.has(value.role) ||
    typeof value.verified !== "boolean"
  ) {
    throw new TypeError("Invalid public profile returned by Faxton API.");
  }

  const profile = value.profile && typeof value.profile === "object" ? value.profile : {};
  const avatarUrl = profile.avatarUrl == null ? "" : String(profile.avatarUrl);
  const websiteUrl = profile.websiteUrl == null ? "" : String(profile.websiteUrl);
  const expectedAvatarPath = `/v1/profiles/${encodeURIComponent(value.id)}/avatar`;
  if ((avatarUrl && avatarUrl !== expectedAvatarPath) || (websiteUrl && !/^https:\/\//i.test(websiteUrl))) {
    throw new TypeError("The backend returned an unsafe public profile link.");
  }
  let stableAvatarUrl = "";
  if (avatarUrl) {
    let origin;
    try {
      origin = new URL(apiOrigin);
    } catch {
      throw new TypeError("The Faxton API origin is unavailable for profile images.");
    }
    if (origin.protocol !== "https:" && origin.hostname !== "localhost") {
      throw new TypeError("The Faxton API origin must use HTTPS.");
    }
    if (origin.pathname !== "/" || origin.search || origin.hash || origin.username || origin.password) {
      throw new TypeError("Configure the Faxton backend using its origin only.");
    }
    stableAvatarUrl = new URL(expectedAvatarPath, origin).href;
  }

  return {
    id: value.id,
    uid: requestedIdentity,
    name: value.displayName,
    role: value.role,
    verified: value.verified,
    photo: stableAvatarUrl,
    about: typeof profile.bio === "string" ? profile.bio : "",
    serviceArea: typeof profile.serviceArea === "string" ? profile.serviceArea : "",
    website: websiteUrl,
    agency: value.agency && typeof value.agency === "object"
      ? { business: String(value.agency.businessName || ""), businessType: String(value.agency.businessType || "") }
      : null,
  };
}

export async function fetchBackendPublicProfile(identity, request, apiOrigin) {
  const path = publicProfilePath(identity);
  try {
    const result = await request(path, { authenticated: false });
    return result == null ? null : toPublicProfileViewModel(result, identity, apiOrigin);
  } catch (error) {
    if (error?.status === 404) return null;
    throw error;
  }
}
