const { net, protocol } = require("electron");
const { pathToFileURL } = require("url");
const { cleanRelativePath, isAllowedResource, targetPath } = require("./protocol-paths");

const SCHEME = "pixelbug";
const APP_HOST = "app";
const MOD_HOST = "mod";
const APP_URL = `${SCHEME}://${APP_HOST}/index.html`;
const MOD_URL = `${SCHEME}://${MOD_HOST}/runner.html`;

function registerScheme() {
  protocol.registerSchemesAsPrivileged([{
    scheme: SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: false,
      stream: true
    }
  }]);
}

// Resource handler
function registerHandler(srcRoot, targetProtocol = protocol, host = APP_HOST) {
  if (host !== APP_HOST && host !== MOD_HOST) throw new Error("Invalid application host");
  targetProtocol.handle(SCHEME, async request => {
    if (request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });
    try {
      const url = new URL(request.url);
      const relativePath = cleanRelativePath(url);
      if (url.protocol === `${SCHEME}:` && url.hostname === host && !url.username && !url.password && !url.port && isAllowedResource(url.hostname, relativePath)) {
        const resource = await net.fetch(pathToFileURL(targetPath(srcRoot, relativePath)).toString());
        if (resource.ok) {
          const headers = new Headers(resource.headers);
          headers.set("X-Content-Type-Options", "nosniff");
          headers.append("Content-Security-Policy", "frame-ancestors 'none'");
          headers.set("Content-Type", relativePath.endsWith(".js") ? "text/javascript; charset=utf-8" : relativePath.endsWith(".css") ? "text/css; charset=utf-8" : "text/html; charset=utf-8");
          return new Response(resource.body, { status: resource.status, headers });
        }
      }
    } catch (_error) {}
    return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" } });
  });
}

module.exports = { APP_URL, MOD_URL, MOD_HOST, registerHandler, registerScheme };
