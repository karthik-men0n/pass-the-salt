import { networkInterfaces } from "node:os";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

// Next.js also prints a "Network" address when it starts. Browsers block live updates there, so
// while developing, anyone who opens that link on this computer is sent to localhost instead.
const ownAddresses = () =>
  Object.values(networkInterfaces())
    .flat()
    .filter((address) => address?.family === "IPv4" && !address.internal)
    .map((address) => address.address);

const redirects = async () =>
  ownAddresses().map((value) => ({
    source: "/",
    has: [{ type: "host", value }],
    destination: "http://localhost:3000/",
    permanent: false,
  }));

export default (phase) => (phase === PHASE_DEVELOPMENT_SERVER ? { redirects } : {});
