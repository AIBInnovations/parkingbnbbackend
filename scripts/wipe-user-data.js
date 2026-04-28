/**
 * One-shot DB wipe for user-generated data.
 *
 * Wipes all consumer + owner accounts and the data tied to them.
 * KEEPS Admin, PlatformSettings, PromoCode (definitions, not usages).
 *
 * Run from repo root or backend/:
 *   node backend/scripts/wipe-user-data.js
 *
 * Reads MONGODB_URI from backend/.env, prints before/after counts per
 * collection, exits cleanly. Safe to re-run; subsequent runs report 0s.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is not set. Check backend/.env.');
  process.exit(1);
}

// Order matters only mildly: clear leaf/dependent docs before parents so
// a partial run leaves less inconsistent state than the reverse.
const TARGETS = [
  'TicketMessage',
  'SupportTicket',
  'Review',
  'Notification',
  'Message',
  'Conversation',
  'Refund',
  'Payment',
  'Booking',
  'PromoCodeUsage',
  'SpaceAvailability',
  'ParkingSpace',
  'Property',
  'UserPaymentMethod',
  'UserVehicle',
  'Otp',
  'Owner',
  'User',
];

const KEEP = ['Admin', 'PlatformSettings', 'PromoCode'];

(async () => {
  let exitCode = 0;
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log(`Connected to ${mongoose.connection.host}/${mongoose.connection.name}\n`);

    const rows = [];
    for (const name of TARGETS) {
      let Model;
      try {
        Model = require(path.join(__dirname, '..', 'src', 'models', `${name}.js`));
      } catch (e) {
        rows.push({ model: name, collection: '(not found)', before: 0, deleted: 0, after: 0 });
        continue;
      }
      const collection = Model.collection.name;
      const before = await Model.countDocuments({});
      const result = await Model.deleteMany({});
      const after = await Model.countDocuments({});
      rows.push({ model: name, collection, before, deleted: result.deletedCount, after });
    }

    console.log('Wiped:');
    console.table(rows);

    console.log('\nKept (untouched):');
    const kept = [];
    for (const name of KEEP) {
      try {
        const Model = require(path.join(__dirname, '..', 'src', 'models', `${name}.js`));
        kept.push({ model: name, collection: Model.collection.name, count: await Model.countDocuments({}) });
      } catch {
        kept.push({ model: name, collection: '(not found)', count: 0 });
      }
    }
    console.table(kept);

    const totalDeleted = rows.reduce((sum, r) => sum + (r.deleted || 0), 0);
    console.log(`\nDone. Removed ${totalDeleted} document(s) across ${rows.length} collection(s).`);
  } catch (e) {
    console.error('Wipe failed:', e);
    exitCode = 1;
  } finally {
    await mongoose.disconnect().catch(() => {});
    process.exit(exitCode);
  }
})();
