import mongoose from 'mongoose';
import { loadEnvConfig } from '@next/env';
import connectToDatabase from '@/lib/mongodb';
import User from '@/models/User';

loadEnvConfig(process.cwd());

async function promoteAdminAccount(emailArgument: string | undefined): Promise<void> {
  const email = emailArgument?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('Usage: npm run admin:promote -- <registered-email>');
    process.exitCode = 1;
    return;
  }

  try {
    await connectToDatabase();
    const result = await User.updateOne({ email }, { $set: { role: 'admin' } });
    if (result.matchedCount === 0) {
      throw new Error('No registered account was found for that email.');
    }
    console.log('Administrator role granted. Sign out and sign back in to refresh the session.');
  } catch (error) {
    console.error(
      `Unable to promote administrator account: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

void promoteAdminAccount(process.argv[2]);
