const request = require('supertest');

describe('CORS configuration', () => {
  const originalClientUrl = process.env.CLIENT_URL;
  const originalClientUrls = process.env.CLIENT_URLS;
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.CLIENT_URL = originalClientUrl;
    process.env.CLIENT_URLS = originalClientUrls;
    process.env.NODE_ENV = originalNodeEnv;
    jest.resetModules();
  });

  it('allows any configured frontend origin in CLIENT_URLS', async () => {
    process.env.CLIENT_URL = 'https://frontend.example.com';
    process.env.CLIENT_URLS = 'https://frontend.example.com, https://preview.example.com';

    const app = require('../src/app');

    const response = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'https://preview.example.com')
      .set('Access-Control-Request-Method', 'POST');

    expect(response.statusCode).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe('https://preview.example.com');
  });

  it('allows Electron file origins in development', async () => {
    process.env.NODE_ENV = 'development';

    const app = require('../src/app');

    const response = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'null')
      .set('Access-Control-Request-Method', 'POST');

    expect(response.statusCode).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe('null');
  });
});
