import { Database } from '@jlongster/sql.js';

export function alterTable(db: Database) {
  alter351(db);
  alter380(db);
  alter383(db);
  alter021(db);
  alter060(db);
  alter080(db);
  alter093(db);
}

function alter351(db: Database) {
  try {
    db.exec(
      `
        ALTER TABLE local_friends ADD COLUMN is_pinned numeric;
        `
    );
  } catch (error) {
    // alter table error
  }
}

function alter380(db: Database) {
  try {
    db.exec(
      `
        ALTER TABLE local_groups ADD COLUMN display_is_read numeric;
        `
    );
  } catch (error) {
    // alter table error
  }
}

function alter383(db: Database) {
  try {
    db.exec(
      `
        ALTER TABLE local_groups ADD COLUMN visibility INTEGER;
        `
    );
  } catch (error) {
    // alter table error
  }
}

function alter021(db: Database) {
  try {
    db.exec(
      `
        ALTER TABLE local_group_members ADD COLUMN permissions TEXT;
        `
    );
  } catch (error) {
    // alter table error
  }
  try {
    db.exec(
      `
        ALTER TABLE local_users ADD COLUMN permissions TEXT;
        `
    );
  } catch (error) {
    // alter table error
  }
}

function alter060(db: Database) {
  try {
    db.exec(
      `
        ALTER TABLE local_conversations ADD COLUMN last_open_time integer;
        `
    );
  } catch (error) {
    // alter table error
  }
}

function alter080(db: Database) {
  try {
    db.exec(
      `
        ALTER TABLE local_conversations ADD COLUMN pin_time integer;
        `
    );
  } catch (error) {
    // alter table error
  }
}

function alter093(db: Database) {
  try {
    db.exec(
      `
        ALTER TABLE local_app_sdk_version ADD COLUMN installed numeric;
        `
    );
  } catch (error) {
    // The column is already there on a new or migrated database. Any other
    // error must fail init: without the column every write to the table fails.
    if (!/duplicate column name/i.test((error as Error).message)) {
      throw error;
    }
  }
}
