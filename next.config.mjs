// Plain JavaScript, not TypeScript: `next start` on the server loads this
// file, and a next.config.ts would make it look for the `typescript` package,
// which the deploy package leaves out (it has production dependencies only).
// Without it, Next installs TypeScript from npm as the app starts, rewriting
// package.json, and a start with no network could fail.

/** @type {import("next").NextConfig} */
const nextConfig = {
    images: {
        dangerouslyAllowSVG: true,
        contentDispositionType: 'attachment',
        contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    },
    output: 'standalone', // Enable standalone output for Docker
    typedRoutes: true, // Type-check <Link href> and router calls against the app's routes
    experimental: {
        // A book CSV may be up to 1 MB (lib/catalog/validation.ts); Next's
        // default limit of 1 MB for a server action's whole request would
        // refuse one that size before the action could explain why.
        serverActions: { bodySizeLimit: "2mb" },
    },
};

export default nextConfig;
