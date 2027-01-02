import { cloudinary, VEHICLE_IMAGE_FOLDER } from '../../config/cloudinary';
import { env } from '../../config/env';

export function signVehicleUpload() {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = VEHICLE_IMAGE_FOLDER;

  const signature = cloudinary.utils.api_sign_request(
    { folder, timestamp },
    env.CLOUDINARY_API_SECRET
  );

  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    timestamp,
    signature,
    folder,
  };
}

