const isSocketLogEnabled = () => {
  if (process.env.SOCKET_LOG === 'false') return false;
  if (process.env.SOCKET_LOG === 'true') return true;
  return process.env.NODE_ENV !== 'production';
};

const formatMeta = (meta = {}) =>
  Object.entries(meta)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => {
      if (typeof value === 'object') {
        try {
          return `${key}=${JSON.stringify(value)}`;
        } catch {
          return `${key}=[object]`;
        }
      }
      return `${key}=${value}`;
    })
    .join(' ');

const logSocket = (event, meta = {}) => {
  if (!isSocketLogEnabled()) return;
  const suffix = formatMeta(meta);
  const line = suffix ? `[Socket] ${event} | ${suffix}` : `[Socket] ${event}`;
  console.log(line);
};

module.exports = {
  isSocketLogEnabled,
  logSocket,
};
