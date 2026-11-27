import mongoose, { Document, Model, Schema } from 'mongoose';

export interface ICoverAsset extends Document {
  key: string;
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  data: Buffer;
  size: number;
  createdAt: Date;
  updatedAt: Date;
}

const CoverAssetSchema = new Schema<ICoverAsset>(
  {
    key: { type: String, required: true, unique: true },
    contentType: {
      type: String,
      enum: ['image/jpeg', 'image/png', 'image/webp'],
      required: true,
    },
    data: { type: Buffer, required: true },
    size: { type: Number, required: true, min: 1 },
  },
  { timestamps: true }
);

const CoverAsset: Model<ICoverAsset> =
  mongoose.models.CoverAsset || mongoose.model<ICoverAsset>('CoverAsset', CoverAssetSchema);

export default CoverAsset;
