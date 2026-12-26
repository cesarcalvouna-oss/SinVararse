const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const enhance = config.server.enhanceMiddleware;

config.server.enhanceMiddleware = (middleware, server) => {
  const handle = enhance ? enhance(middleware, server) : middleware;
  return (req, res, next) => {
    // El túnel puede repetir el protocolo de otro proxy. Metro espera uno solo.
    const protocol = req.headers['x-forwarded-proto'];
    if (typeof protocol === 'string' && /^(https?)(?:\s*,\s*\1)+$/i.test(protocol)) {
      req.headers['x-forwarded-proto'] = protocol.split(',', 1)[0].trim();
    }
    return handle(req, res, next);
  };
};

module.exports = config;
