import mongoose from 'mongoose';
import { loadEnvConfig } from '@next/env';
import connectToDatabase from '@/lib/mongodb';
import logger from '@/lib/logger';

loadEnvConfig(process.cwd());

interface LegacyOrderFields {
  _id: mongoose.Types.ObjectId;
  orderId?: unknown;
  orderNumber?: unknown;
}

async function migrateOrderIndexes(): Promise<void> {
  try {
    await connectToDatabase();
    const orders = mongoose.connection.collection('orders');
    const indexes = await orders.indexes();
    const legacyIndex = indexes.find((index) => index.name === 'orderNumber_1');

    if (
      legacyIndex &&
      (!legacyIndex.unique ||
        Object.keys(legacyIndex.key).length !== 1 ||
        legacyIndex.key.orderNumber !== 1)
    ) {
      throw new Error('The orderNumber_1 index does not match the expected legacy index.');
    }

    const documents = (await orders
      .find({}, { projection: { _id: 1, orderId: 1, orderNumber: 1 } })
      .toArray()) as LegacyOrderFields[];
    const usedOrderIds = new Set<string>();
    const updates: Array<{
      updateOne: {
        filter: Record<string, unknown>;
        update: { $set: { orderId: string } };
      };
    }> = [];

    for (const document of documents) {
      let orderId: string;
      if (typeof document.orderId === 'string' && document.orderId.trim()) {
        orderId = document.orderId;
      } else {
        if (document.orderId !== undefined && document.orderId !== null) {
          throw new Error(`Order ${document._id} has an invalid orderId value.`);
        }
        orderId =
          typeof document.orderNumber === 'string' && document.orderNumber.trim()
            ? document.orderNumber
            : `LEGACY-${document._id.toString()}`;
        updates.push({
          updateOne: {
            filter: {
              _id: document._id,
              ...(document.orderId === undefined
                ? { orderId: { $exists: false } }
                : { orderId: document.orderId }),
            },
            update: { $set: { orderId } },
          },
        });
      }

      if (usedOrderIds.has(orderId)) {
        throw new Error(`Duplicate orderId "${orderId}" prevents index migration.`);
      }
      usedOrderIds.add(orderId);
    }

    if (updates.length) {
      await orders.bulkWrite(updates, { ordered: true });
    }

    const orderIdIndex = indexes.find(
      (index) => Object.keys(index.key).length === 1 && index.key.orderId === 1
    );
    if (orderIdIndex && !orderIdIndex.unique) {
      await orders.dropIndex(orderIdIndex.name!);
    }
    if (!orderIdIndex || !orderIdIndex.unique) {
      await orders.createIndex({ orderId: 1 }, { unique: true, name: 'orderId_1' });
    }

    if (legacyIndex) {
      await orders.dropIndex('orderNumber_1');
    }

    logger.info(
      `Order index migration completed: ${updates.length} legacy order IDs migrated.`
    );
  } catch (error) {
    logger.error(
      `Order index migration failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

void migrateOrderIndexes();
