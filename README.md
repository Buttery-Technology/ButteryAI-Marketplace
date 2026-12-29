# ButteryAI Marketplace

Static site for marketplace.butteryai.com. See docs/marketplace in the ButteryAI workspace.

## Develop

```
npm ci
npm run dev      # http://localhost:5174, /api proxied to MARKETPLACE_PROXY_TARGET (default http://127.0.0.1:8080)
npm test
npm run build
```

Build-time settings (key names only, set in the deploy workflow): `VITE_API_URL`, `VITE_WEB_ORIGIN`, `VITE_APP_HANDLER_LIVE`.
