#!/usr/bin/env node
// Make a backup key pair. Run on a founder's machine, not the server:
//   node scripts/backup/keygen.mjs > limy-backup-key.txt
// Keep the file offline (password manager + printed copy). Put only the public "age1…" line on the
// server as BACKUP_AGE_RECIPIENT.
import * as age from 'age-encryption';

const identity = await age.generateIdentity();
const recipient = await age.identityToRecipient(identity);
console.log(`# Limy backup key, created ${new Date().toISOString()}`);
console.log(`# public key (BACKUP_AGE_RECIPIENT): ${recipient}`);
console.log(identity);
