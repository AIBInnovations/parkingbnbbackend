/**
 * Read-only inspection of Owner KYC + bank state.
 * Usage: node backend/scripts/inspect-kyc.js
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log(`Connected to ${mongoose.connection.host}/${mongoose.connection.name}\n`);

    const User = require(path.join(__dirname, '..', 'src', 'models', 'User.js'));
    const Owner = require(path.join(__dirname, '..', 'src', 'models', 'Owner.js'));

    const users = await User.find({}).lean();
    const owners = await Owner.find({}).lean();

    console.log(`Users: ${users.length}, Owners: ${owners.length}\n`);

    for (const u of users) {
      console.log('='.repeat(72));
      console.log('User:', u._id.toString());
      console.log('  phone:', u.phone, '| email:', u.email || '(none)');
      console.log('  legal_name:', u.legal_name || '(empty)');
      console.log('  first/last:', u.first_name, '/', u.last_name);
      console.log('  onboarding_step:', u.onboarding_step);
      console.log('  address fields filled:',
        ['address_line1', 'city', 'state', 'pincode', 'country']
          .map((f) => `${f}=${u[f] ? '✓' : '✗'}`).join('  '));
      console.log('  location:', u.location_lat, ',', u.location_lng);

      const owner = owners.find((o) => o.user_id.toString() === u._id.toString());
      if (!owner) {
        console.log('  Owner record: NOT FOUND');
        continue;
      }
      console.log('---  Owner', owner._id.toString());
      console.log('  owner_type:', owner.owner_type);
      console.log('  business_name:', owner.business_name || '(none)');
      console.log('  is_verified:', owner.is_verified);
      console.log('  kyc_status:', owner.kyc_status);
      console.log('  kyc_submitted_at:', owner.kyc_submitted_at);
      console.log('  kyc_verified_at:', owner.kyc_verified_at);
      console.log('  kyc_personal:', owner.kyc_personal
        ? `name=${owner.kyc_personal.full_name} dob=${owner.kyc_personal.date_of_birth} phone=${owner.kyc_personal.phone}`
        : '(missing)');
      console.log('  kyc_identity:', owner.kyc_identity
        ? `type=${owner.kyc_identity.document_type} number=${owner.kyc_identity.document_number} front=${!!owner.kyc_identity.front_image_url} back=${!!owner.kyc_identity.back_image_url}`
        : '(missing)');
      console.log('  kyc_address:', owner.kyc_address
        ? `line1=${owner.kyc_address.address_line1} city=${owner.kyc_address.city} state=${owner.kyc_address.state} pin=${owner.kyc_address.postal_code} proof=${!!owner.kyc_address.proof_document_url}`
        : '(missing)');
      console.log('  kyc_bank:', owner.kyc_bank
        ? `holder=${owner.kyc_bank.account_holder_name} acct=${owner.kyc_bank.account_number} ifsc=${owner.kyc_bank.ifsc_code} bank=${owner.kyc_bank.bank_name}`
        : '(missing)');
    }

    console.log('\nDone.');
  } catch (e) {
    console.error('Inspect failed:', e);
  } finally {
    await mongoose.disconnect().catch(() => {});
    process.exit(0);
  }
})();
