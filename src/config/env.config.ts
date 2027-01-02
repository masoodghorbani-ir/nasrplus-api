import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

// Preserve IIS / iisnode named pipe if present before loading .env
const iisPipePort =
  typeof process.env.PORT === 'string' && process.env.PORT.startsWith('\\\\.\\pipe\\')
    ? process.env.PORT
    : undefined;

// Look for .env in current working directory, next to the compiled server.js, or project root
const candidateEnvPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(__dirname, '.env'),
  path.resolve(__dirname, '../../.env'),
];
const envPath = candidateEnvPaths.find((filePath) => fs.existsSync(filePath));

if (envPath) {
  dotenv.config({ path: envPath, override: true });
} else {
  dotenv.config();
}

if (iisPipePort) {
  process.env.PORT = iisPipePort;
}

const rawPort = process.env.PORT?.trim();
const parsedPort = rawPort ? parseInt(rawPort, 10) : NaN;

export const envConfig = {
  port: Number.isNaN(parsedPort) ? 5000 : parsedPort,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/nasrplus_db',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  jwtSecret: process.env.JWT_SECRET || 'nasrplus_default_jwt_secret_key_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
};
