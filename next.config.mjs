/** @type {import('next').NextConfig} */
const nextConfig = {
  // Permite compilar las pruebas e2e en otra carpeta sin pisar el servidor de desarrollo (.next).
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  // Expone el modo de datos al navegador (modo demo por defecto; ver lib/demo/config.ts).
  env: {
    NEXT_PUBLIC_RAVYN_DATA_MODE: process.env.RAVYN_DATA_MODE ?? "demo",
  },
};

export default nextConfig;
