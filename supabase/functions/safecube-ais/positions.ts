const API = "https://api.sinay.ai/container-tracking/api/v2";
export const BATCH_SIZE = 15;
const norm = (value: unknown) => typeof value === "string" ? value.trim().toUpperCase() : "";
const name = (value: unknown) => typeof value === "string" ? value.trim().slice(0, 120) : "";
const ident = (value: unknown, length: number) => /^[1-9]\d+$/.test(String(value)) && String(value).length === length ? String(value) : null;

type Candidate = {
  id: string;
  container_number: string;
  bl_number?: string;
  tracking_snapshot?: { status?: string; lookup_type?: string; lookup_reference?: string; carrier_code?: string };
};
const status = (state: string) => ({state});
const validContainer = /^[A-Z]{4}\d{7}$/;
const validBL = /^[A-Z0-9][A-Z0-9 ./_-]{2,99}$/;

export function parsePosition(data: any, container: string, type: string, number: string, now = Date.now()) {
  const containers = Array.isArray(data?.containers) ? data.containers : [];
  const matched = containers.filter((entry: any) => norm(entry?.number) === container);
  if (norm(data?.metadata?.shipmentNumber) !== number || norm(data?.metadata?.shipmentType) !== type || matched.length !== 1)
    return status("no_match");
  const entry = matched[0];
  const transit = norm(entry.status) || norm(data.metadata.shippingStatus);
  if (transit !== "IN_TRANSIT" || data.metadata.shippingStatus === "DELIVERED" || data?.route?.pod?.actual === true)
    return status("not_sailing");
  const ais = data?.routeData?.ais;
  if (ais?.status === "NOT_ON_BOARD") return status("not_sailing");
  // A document-level position can refer to another container on a different ship.
  if (type !== "CT" && containers.length !== 1) return status("ambiguous_bl");
  if (ais?.status !== "OK") return status("no_ais");
  const p = ais?.data?.lastVesselPosition, vessel = ais?.data?.vessel;
  const lat = p?.lat, lng = p?.lng, millis = typeof p?.updatedAt === "string" ? Date.parse(p.updatedAt) : NaN;
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180 ||
      (lat === 0 && lng === 0) || !Number.isFinite(millis) || millis > now + 5 * 60000 ||
      !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(p.updatedAt))
    return status("no_ais");
  return {state:"position", lat, lng, observedAt:new Date(millis).toISOString(),
    vessel:name(vessel?.name), imo:ident(vessel?.imo,7), mmsi:ident(vessel?.mmsi,9)};
}

export async function collect(candidates: Candidate[], apiKey: string, request: typeof fetch = fetch) {
  const headers = {API_KEY:apiKey, accept:"application/json"};
  const items = candidates.map(c => {
    const snapshot = c.tracking_snapshot ?? {};
    const container = norm(c.container_number);
    const type = snapshot.lookup_type === "BK" ? "BK" : snapshot.lookup_type === "BL" ? "BL" : "CT";
    const number = type === "CT" ? container : norm(c.bl_number);
    const sealine = norm(snapshot.carrier_code);
    const referenceMatches = snapshot.lookup_reference ? norm(snapshot.lookup_reference) === number : type !== "BK";
    const valid = validContainer.test(container) && (type === "CT" || (validBL.test(number) && referenceMatches));
    return {id:c.id, container, type, number, sealine, valid};
  });
  const sought = new Set(items.filter(i => i.valid).map(i => i.number));
  const paid = new Set<string>();
  let complete = sought.size === 0;
  let coverageError = false;
  try {
    for (let page = 0; sought.size && page < 8; page++) {
      const r = await request(API + "/consumption/current-period/shipments?page=" + page + "&size=100",
        {headers, signal:AbortSignal.timeout(2500)});
      if (!r.ok) throw new Error("Credits lookup failed");
      const data = await r.json();
      if (!Array.isArray(data?.consumedShipments)) throw new Error("Missing credits list");
      for (const row of data.consumedShipments) {
        const n = norm(row?.purchaseObject);
        if (sought.has(n)) paid.add(n);
      }
      if (paid.size === sought.size || (Number.isInteger(data.totalElements) && Number.isInteger(data.size) &&
          data.size > 0 && (page + 1) * data.size >= data.totalElements) || data.consumedShipments.length === 0) {
        complete = true;
        break;
      }
    }
  } catch { coverageError = true; }

  const lookups = new Map<string, Promise<any>>();
  async function lookup(item: typeof items[number]) {
    const key = [item.type,item.number,item.sealine].join(":");
    if (!lookups.has(key)) lookups.set(key, (async () => {
      try {
        const url = new URL(API + "/shipment");
        url.search = new URLSearchParams({shipmentNumber:item.number, shipmentType:item.type, route:"true", ais:"true"}).toString();
        if (/^[A-Z0-9]{4}$/.test(item.sealine)) url.searchParams.set("sealine",item.sealine);
        const r = await request(url, {headers, signal:AbortSignal.timeout(8000)});
        if (r.status === 404) return status("no_match");
        if (!r.ok) return status("request_failed");
        return { payload:await r.json() };
      } catch { return status("request_failed"); }
    })());
    const result = await lookups.get(key);
    return result?.payload ? parsePosition(result.payload,item.container,item.type,item.number) : result;
  }

  const result = [];
  for (let i = 0; i < items.length; i += 5) {
    result.push(...await Promise.all(items.slice(i,i+5).map(async item => {
      const position = !item.valid ? status("no_match") :
        paid.has(item.number) ? await lookup(item) :
        status(coverageError || !complete ? "credits_unknown" : "not_tracked");
      return {id:item.id,...position};
    })));
  }
  return result;
}
