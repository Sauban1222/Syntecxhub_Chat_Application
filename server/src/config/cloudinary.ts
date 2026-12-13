import { v2 as cloudinary } from 'cloudinary';
import { env, hasCloudinaryConfig } from './env.ts';

let configured = false;

export function getCloudinary() {
  if (!hasCloudinaryConfig()) {
    return null;
  }
  if (!configured) {
    cloudinary.config({
      cloud_name: env.cloudinaryCloudName,
      api_key: env.cloudinaryApiKey,
      api_secret: env.cloudinaryApiSecret,
      secure: true,
    });
    configured = true;
  }
  return cloudinary;
}
