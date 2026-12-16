import { apiGet } from "./api-client.js";
import { API_CONFIG } from "./api-config.js";
import { fetchBackendPublicProfile } from "./api-public-profiles-mapper.js";

export const getBackendPublicProfile = (identity) =>
  fetchBackendPublicProfile(identity, apiGet, API_CONFIG.baseUrl);
