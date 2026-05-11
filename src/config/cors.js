const DEFAULT_ALLOWED_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:5173",
];

const normalizeOrigins = (value) =>
  String(value || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const getAllowedOrigins = () => {
  const configuredOrigins = [
    ...normalizeOrigins(process.env.CLIENT_URLS),
    ...normalizeOrigins(process.env.CLIENT_URL),
  ];

  if (configuredOrigins.length === 0) {
    return DEFAULT_ALLOWED_ORIGINS;
  }

  return Array.from(new Set(configuredOrigins));
};

const buildCorsOptions = () => ({
  origin(origin, callback) {
    const isLocalDevOrigin =
      typeof origin === 'string' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

    if (!origin || (process.env.NODE_ENV !== 'production' && ['file://', 'null'].includes(origin))) {
      return callback(null, true);
    }

    if (process.env.NODE_ENV !== 'production' && isLocalDevOrigin) {
      return callback(null, true);
    }

    if (getAllowedOrigins().includes(origin)) {
      return callback(null, true);
    }

    return callback(null, false);
  },
  credentials: true,
  optionsSuccessStatus: 204,
});

module.exports = {
  buildCorsOptions,
  getAllowedOrigins,
};
