import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: 'export', // Tells Next.js to generate static HTML/CSS/JS in an 'out' folder
  images: {
    unoptimized: true, // Required for static exports if using <Image />
  },
  allowedDevOrigins: ['192.168.0.202'],
};

export default nextConfig;
