import { apiGet, apiDelete } from "./api-client.js";

export async function listBackendPushDevices({ signal } = {}) {
  const data = await apiGet("/v1/me/push-devices", { signal });
  if (!Array.isArray(data)) throw new TypeError("Faxton API returned an invalid device list.");
  return data;
}

export async function removeBackendPushDevice(deviceId, { signal } = {}) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      String(deviceId || "")
    )
  ) {
    throw new TypeError("Invalid device identifier.");
  }
  return apiDelete("/v1/me/push-devices/" + encodeURIComponent(deviceId), { signal });
}
