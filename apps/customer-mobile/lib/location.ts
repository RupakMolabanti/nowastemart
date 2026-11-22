import * as Location from "expo-location";
import { Linking, Platform } from "react-native";

export type LocationFixResult =
  | { ok: true; latitude: number; longitude: number; accuracy?: number | null }
  | { ok: false; reason: "services_disabled" | "permission_denied" | "unavailable" | "inaccurate"; message: string };

export type GeocodeResult =
  | { ok: true; latitude: number; longitude: number }
  | { ok: false; message: string };

export type ReverseGeocodeResult =
  | { ok: true; line1: string; city: string; postalCode: string }
  | { ok: false; message: string };

export async function openAppSettings() {
  await Linking.openSettings();
}

function buildStreetLine(parts: {
  streetNumber?: string | null;
  street?: string | null;
  name?: string | null;
}): string {
  const line1 = [parts.streetNumber, parts.street].filter(Boolean).join(" ").trim();
  if (line1) return line1;
  return (parts.name ?? "").trim();
}

/** Turn lat/lng into street / city / postcode. Native first, Photon fallback (needed on web). */
export async function reverseGeocodeCoords(
  latitude: number,
  longitude: number
): Promise<ReverseGeocodeResult> {
  try {
    const places = await Location.reverseGeocodeAsync({ latitude, longitude });
    const place = places[0];
    if (place) {
      const line1 = buildStreetLine({
        streetNumber: place.streetNumber,
        street: place.street,
        name: place.name,
      });
      const city = (place.city || place.subregion || place.district || "").trim();
      const postalCode = (place.postalCode || "").trim();
      if (line1 || city || postalCode) {
        return {
          ok: true,
          line1: line1 || city,
          city: city || line1,
          postalCode,
        };
      }
    }
  } catch {
    // Native reverse geocode unavailable on many web browsers.
  }

  try {
    const url =
      `https://photon.komoot.io/reverse?lon=${encodeURIComponent(String(longitude))}` +
      `&lat=${encodeURIComponent(String(latitude))}&limit=1&lang=en`;
    const res = await fetch(url);
    if (!res.ok) {
      return { ok: false, message: "Could not resolve an address for this location." };
    }
    const body = (await res.json().catch(() => null)) as {
      features?: {
        properties?: {
          housenumber?: string;
          street?: string;
          name?: string;
          city?: string;
          district?: string;
          locality?: string;
          town?: string;
          postcode?: string;
        };
      }[];
    } | null;
    const props = body?.features?.[0]?.properties;
    if (!props) {
      return { ok: false, message: "No address found for this pin." };
    }
    const line1 = buildStreetLine({
      streetNumber: props.housenumber,
      street: props.street,
      name: props.name,
    });
    const city = (props.city || props.town || props.district || props.locality || "").trim();
    const postalCode = (props.postcode || "").trim();
    if (!line1 && !city && !postalCode) {
      return { ok: false, message: "No address found for this pin." };
    }
    return {
      ok: true,
      line1: line1 || city,
      city: city || line1,
      postalCode,
    };
  } catch {
    return {
      ok: false,
      message:
        Platform.OS === "web"
          ? "Address lookup failed. Check your connection, or type the address manually."
          : "Address lookup failed. Type the address manually.",
    };
  }
}

/** Resolve lat/lng for a delivery destination (home), not the phone's current GPS. */
export async function geocodeDeliveryAddress(parts: {
  line1: string;
  line2?: string | null;
  city: string;
  postalCode: string;
}): Promise<GeocodeResult> {
  const line1 = parts.line1.trim();
  const city = parts.city.trim();
  const postalCode = parts.postalCode.trim();
  if (!line1 || !city || !postalCode) {
    return { ok: false, message: "Enter street, city, and postcode so we can check delivery range." };
  }

  const query = [line1, parts.line2?.trim(), city, postalCode, "Australia"]
    .filter((p) => p && String(p).length > 0)
    .join(", ");

  try {
    const results = await Location.geocodeAsync(query);
    const hit = results[0];
    if (hit && Number.isFinite(hit.latitude) && Number.isFinite(hit.longitude)) {
      return { ok: true, latitude: hit.latitude, longitude: hit.longitude };
    }
  } catch {
    // Native geocoder unavailable (common on web) — try public fallback below.
  }

  try {
    const url = `https://photon.komoot.io/api/?limit=1&lang=en&q=${encodeURIComponent(query)}`;
    const res = await fetch(url);
    if (!res.ok) {
      return { ok: false, message: "Could not look up that address. Check the details and try again." };
    }
    const body = (await res.json().catch(() => null)) as {
      features?: { geometry?: { coordinates?: number[] } }[];
    } | null;
    const coords = body?.features?.[0]?.geometry?.coordinates;
    if (coords && coords.length >= 2) {
      const longitude = Number(coords[0]);
      const latitude = Number(coords[1]);
      if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
        return { ok: true, latitude, longitude };
      }
    }
    return {
      ok: false,
      message: "We could not find that address. Check spelling, or try a nearby street number.",
    };
  } catch {
    return {
      ok: false,
      message:
        Platform.OS === "web"
          ? "Address lookup failed. Check your connection, or try again in a moment."
          : "Address lookup failed. Check the address and try again.",
    };
  }
}

export async function getLocationFix(options?: {
  highAccuracy?: boolean;
  /** When set, reject fixes worse than this. Omit/undefined to accept any GPS reading (better indoors). */
  maxAccuracyMeters?: number | null;
}): Promise<LocationFixResult> {
  const highAccuracy = options?.highAccuracy ?? false;
  const maxAccuracy =
    options && "maxAccuracyMeters" in options ? options.maxAccuracyMeters : 150;

  try {
    const servicesOn = await Location.hasServicesEnabledAsync();
    if (!servicesOn) {
      return {
        ok: false,
        reason: "services_disabled",
        message: "Location services are turned off. Enable GPS in system settings, then try again.",
      };
    }

    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      return {
        ok: false,
        reason: "permission_denied",
        message: permission.canAskAgain
          ? "Location permission is needed to find nearby stores and confirm delivery."
          : "Location permission is blocked. Open Settings and allow location for Inficart.",
      };
    }

    const position = await Location.getCurrentPositionAsync({
      accuracy: highAccuracy ? Location.Accuracy.High : Location.Accuracy.Balanced,
    });

    const { latitude, longitude, accuracy } = position.coords;
    if (
      maxAccuracy != null &&
      accuracy != null &&
      accuracy > maxAccuracy
    ) {
      return {
        ok: false,
        reason: "inaccurate",
        message: `GPS accuracy is low (±${Math.round(accuracy)} m). Move outdoors or enter the address manually.`,
      };
    }

    return { ok: true, latitude, longitude, accuracy };
  } catch {
    return {
      ok: false,
      reason: "unavailable",
      message: "Could not read your location. Check GPS is on, or search / enter the address manually.",
    };
  }
}
