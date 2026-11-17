/** @type {import('next').NextConfig} */
export default { reactStrictMode: true, outputFileTracingRoot: process.cwd(), turbopack: { root: process.cwd() }, experimental: { agentUpgrade: "security" } };
