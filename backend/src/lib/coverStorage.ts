import connectToDatabase from '@/lib/mongodb';
import CoverAsset from '@/models/CoverAsset';

export function coverAssetUrl(id: string): string {
  return `/api/covers/${id}`;
}

export async function storeCoverImage(
  filename: string,
  bytes: Buffer,
  contentType: string
): Promise<string> {
  await connectToDatabase();
  const asset = await CoverAsset.findOneAndUpdate(
    { key: filename },
    { $set: { contentType, data: bytes, size: bytes.length } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).select('_id');
  return coverAssetUrl(asset._id.toString());
}

export async function getStoredCoverUrls(keys: string[]): Promise<Map<string, string>> {
  if (keys.length === 0) return new Map();
  await connectToDatabase();
  const assets = await CoverAsset.find({ key: { $in: keys } }).select('_id key').lean();
  return new Map(assets.map((asset) => [asset.key, coverAssetUrl(asset._id.toString())]));
}
