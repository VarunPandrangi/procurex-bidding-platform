import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw('ALTER TABLE bids DROP CONSTRAINT bids_rfq_supplier_revision_unique');
  await knex.raw(`
    CREATE UNIQUE INDEX bids_rfq_revision_unique ON bids (rfq_id, supplier_id, revision_number)
    WHERE negotiation_id IS NULL
  `);
  await knex.raw(`
    CREATE UNIQUE INDEX bids_negotiation_revision_unique ON bids (negotiation_id, supplier_id, revision_number)
    WHERE negotiation_id IS NOT NULL
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE bids ADD CONSTRAINT bids_rfq_supplier_revision_unique
    UNIQUE (rfq_id, supplier_id, revision_number)
  `);
  await knex.raw('DROP INDEX bids_negotiation_revision_unique');
  await knex.raw('DROP INDEX bids_rfq_revision_unique');
}
