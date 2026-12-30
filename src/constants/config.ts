const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || "";

export const CONFIG = {
  // Password screen: SHA-256 of the app password (only the hash is stored).
  // Override with EXPO_PUBLIC_APP_PASSWORD_SHA256 to change it without a code change.
  APP_PASSWORD_SHA256:
    process.env.EXPO_PUBLIC_APP_PASSWORD_SHA256 ||
    "b2f7d6a21d9ad46561304b2aabcff6896c5e0bc680f6c5dcfa7574759d5f388c",

  WALK_SEARCH_DISTANCE: 1000, // meters; walk mode checks every walk up to this
  PLACE_NAMES_LANGUAGE: "iw", // Stop names, bus headsigns (Hebrew); street names use OSM's local name
  TOP_CANDIDATES_COUNT: 3,
  /** Merge meeting point candidates within this distance (meters); keep best per cluster */
  CANDIDATE_MERGE_RADIUS_METERS: 100,

  // Street meeting points (OpenStreetMap road classes, OpenMapTiles schema).
  // "minor" = residential, living_street, unclassified streets
  SMALL_STREET_CLASSES: ["minor"],
  BIG_ROAD_CLASSES: ["motorway", "trunk", "primary", "secondary", "tertiary"],
  STREET_SAMPLE_INTERVAL_METERS: 100, // One candidate point every 100m of street
  BIG_ROAD_BUFFER_METERS: 30, // Skip street points this close to a big road
  /** Extra point this far into each small street from where it leaves a big road ("just around the corner") */
  ROAD_ENTRY_OFFSET_METERS: 45,
  /** Max distance between a point and a street's name label line */
  STREET_NAME_MATCH_METERS: 15,
  /** Walk mode: a detour route counts as turning around at the stop if the points this far before and after it... */
  TURN_AROUND_CHECK_METERS: 30,
  /** ...are closer than this (the car leaves the way it came: a dead end or a U-turn) */
  TURN_AROUND_MAX_GAP_METERS: 10,
  /** Walk mode ranking: a spot where the driver turns around counts this much slower */
  TURN_AROUND_PENALTY_SECONDS: 60,
  /** Bus stops this close to a motorway (e.g. the Ayalon) are not meeting points: a car can't stop there */
  MOTORWAY_CLASSES: ["motorway"],
  MOTORWAY_STOP_BUFFER_METERS: 25,
  ON_ROUTE_THRESHOLD_METERS: 25, // Point counts as on the driver's route within this distance
  MAX_SNAP_DISTANCE_METERS: 20, // Drop street points Google snaps further than this
  MAX_CANDIDATES_TO_EVALUATE: 15, // Candidates sent to Google APIs per search
  /** Walk mode trade-off table: walks up to this count as short and get their own candidates */
  TRADEOFF_SHORT_WALK_METERS: 400,
  /** Walk mode: extra candidates reserved for short walks (each costs a route request) */
  TRADEOFF_SHORT_WALK_CANDIDATES: 8,
  TRADEOFF_STEP_METERS: 100,
  /** Walk mode: candidates are first routed without traffic (cheaper); this many of the best get a traffic-aware route */
  TRAFFIC_FINALISTS_COUNT: 6,
  // Real walking routes run ~30% longer than a straight line: only shortlist
  // points within this share of the walking limit (straight line)
  WALK_PREFILTER_RATIO: 0.75,
  OSM_TIMEOUT_MS: 8000, // Each OpenFreeMap request
  ROUTE_SAMPLE_INTERVAL_METERS: 10, // Precision when searching the driver's route for the closest spot
  DRIVE_TIME_TIE_SECONDS: 60, // Driving times this close count as equal; shorter walk wins
  GOOGLE_MAPS_API_TIMEOUT: 10000, // ms
  GOOGLE_MAPS_API_KEY, // From environment variables

  // Bus option (hitchhiker takes a bus to/from the meeting point)
  TRANSIT_MODES: ["BUS"], // Routes API transit vehicle types allowed
  TRANSIT_MAX_TRIP_MINUTES: 40, // Hitchhiker's whole trip, waiting included
  TRANSIT_SPARE_MINUTES: 5, // Bus leaves >= 5 min after drop-off / arrives >= 5 min before pick-up
  TRANSIT_MAX_WALK_METERS: 800, // Walking inside the bus trip
  PICKUP_DEPARTURE_BUFFER_SECONDS: 120, // Hitchhiker needs at least this long to leave home
  DEFAULT_MAX_DETOUR_MINUTES: 10,
  MIN_DETOUR_MINUTES: 2,
  MAX_DETOUR_MINUTES: 20,
  BUS_STOP_SEARCH_PAGES: 2, // Text Search along the route, 20 stops per page
  /**
   * Only search the part of the driver's route within this distance of the
   * passenger: on a long route Google's 40 results otherwise land near the
   * two ends, far beyond a 40 min bus ride
   */
  BUS_STOP_SEARCH_RADIUS_METERS: 20000,
  // Pre-selection estimates (straight-line based, no API calls)
  DETOUR_ESTIMATE_SPEED_MPS: 8, // ~30 km/h city driving
  BUS_ESTIMATE_SPEED_MPS: 5, // ~18 km/h bus incl. stops

  // Route preview loading screen stays at least this long, so it doesn't flash
  ROUTE_PREVIEW_MIN_LOADING_MS: 2400,

  // Route Preview Map Styling
  MAP_PADDING: 0.1, // 10% padding for map bounds
  ROUTE_COLORS: {
    DRIVER_TO_DROPOFF: "#4285F4", // Blue
    DRIVER_TO_DEST: "#34A853", // Green
    PASSENGER_WALKING: "#FBBC04", // Orange
  },
  POLYLINE_WIDTH: 4,
  MARKER_LABELS: {
    START: "Your Location",
    DROPOFF: "Drop/Pick Location",
    DESTINATION: "Your Destination",
    PASSENGER: "Passenger start/end of trip",
  },
} as const;
