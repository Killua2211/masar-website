export type Trip = {
  origin: string;
  destination: string;
  originLabel?: string;
};

const originKey = "masar-trip-origin";
const destinationKey = "masar-trip-destination";
const originLabelKey = "masar-trip-origin-label";

export function saveTripForSession(trip: Trip) {
  sessionStorage.setItem(originKey, trip.origin);
  sessionStorage.setItem(destinationKey, trip.destination);
  if (trip.originLabel) sessionStorage.setItem(originLabelKey, trip.originLabel);
  else sessionStorage.removeItem(originLabelKey);
}

export function getTripForSession(): Trip | null {
  const origin = sessionStorage.getItem(originKey)?.trim();
  const destination = sessionStorage.getItem(destinationKey)?.trim();

  if (!origin || !destination) return null;
  const originLabel = sessionStorage.getItem(originLabelKey)?.trim() || undefined;
  return { origin, destination, originLabel };
}

export function getTransitDirectionsUrl(trip: Trip) {
  const query = new URLSearchParams({
    api: "1",
    travelmode: "transit",
    origin: trip.origin,
    destination: trip.destination,
  });

  return `https://www.google.com/maps/dir/?${query.toString()}`;
}
