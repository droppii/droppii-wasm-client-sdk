import {
  closeDatabase,
  columns,
  openDatabase,
  rows,
} from '../../support/database';
import { Database } from '@jlongster/sql.js';
import { init } from '@/api/database/init';
import {
  getAppSDKVersion,
  setAppSDKVersion,
} from '@/api/database/localAppSdkVersion';

const TABLE = 'local_app_sdk_version';
const RECORD_NOT_FOUND = 10002;

let db: Database;

beforeEach(async () => {
  db = await openDatabase();
});

afterEach(() => {
  closeDatabase();
  jest.restoreAllMocks();
});

const initDatabase = () => init('user', '/');

function createOldTable() {
  db.exec(
    `create table '${TABLE}' ('version' varchar(255), primary key ('version'))`
  );
}

describe('local_app_sdk_version schema', () => {
  test('should_have_version_and_installed_when_database_is_new', async () => {
    expect(await initDatabase()).toMatchObject({ errCode: 0 });

    expect(columns(db, TABLE)).toEqual(['version', 'installed']);
  });

  test('should_add_installed_and_keep_data_when_database_is_old', async () => {
    await initDatabase();
    db.exec(`drop table ${TABLE}`);
    createOldTable();
    db.exec(`insert into ${TABLE} values ('v1')`);
    db.exec(
      "insert into local_conversations (conversation_id, show_name) values ('c1', 'Name')"
    );
    const conversations = rows(db, 'local_conversations');

    expect(await initDatabase()).toMatchObject({ errCode: 0 });

    expect(columns(db, TABLE)).toEqual(['version', 'installed']);
    expect(rows(db, TABLE)).toEqual([{ version: 'v1', installed: null }]);
    expect(conversations).toHaveLength(1);
    expect(rows(db, 'local_conversations')).toEqual(conversations);
  });

  test('should_not_fail_or_repeat_the_column_when_initialized_twice', async () => {
    createOldTable();
    db.exec(`insert into ${TABLE} values ('v1')`);

    expect(await initDatabase()).toMatchObject({ errCode: 0 });
    expect(await initDatabase()).toMatchObject({ errCode: 0 });

    expect(columns(db, TABLE)).toEqual(['version', 'installed']);
    expect(rows(db, TABLE)).toEqual([{ version: 'v1', installed: null }]);
  });

  test('should_report_the_error_when_the_column_cannot_be_added', async () => {
    jest.spyOn(console, 'error').mockImplementation();
    const exec = db.exec.bind(db);
    jest.spyOn(db, 'exec').mockImplementation((sql, params) => {
      if (/ALTER TABLE local_app_sdk_version/.test(sql as string)) {
        throw new Error('disk I/O error');
      }
      return exec(sql, params);
    });

    expect((await initDatabase()) as unknown).not.toMatchObject({ errCode: 0 });
  });
});

describe('setAppSDKVersion', () => {
  test.each([
    ['no row', null, { version: '', installed: true }, ['', 1]],
    ['an empty row', ['', null], { version: '', installed: true }, ['', 1]],
    ['v1 not set', ['v1', null], { version: '', installed: true }, ['v1', 1]],
    ['v1 installed', ['v1', 1], { version: 'v2', installed: false }, ['v2', 1]],
    [
      'v1 not installed',
      ['v1', 0],
      { version: 'v2', installed: true },
      ['v2', 1],
    ],
    [
      'a quote in version',
      ["v'1", null],
      { version: '', installed: true },
      ["v'1", 1],
    ],
    [
      'nothing to write',
      ['v1', 1],
      { version: '', installed: false },
      ['v1', 1],
    ],
  ])(
    'should_keep_one_row_with_the_merged_values_when_table_has_%s',
    async (_, before, command, [version, installed]) => {
      await initDatabase();
      if (before) {
        db.run(
          `insert into ${TABLE} (version, installed) values (?, ?)`,
          before
        );
      }

      const result = await setAppSDKVersion(JSON.stringify(command));

      expect(result).toMatchObject({ errCode: 0, errMsg: '' });
      expect(rows(db, TABLE)).toEqual([{ version, installed }]);
    }
  );
});

describe('getAppSDKVersion', () => {
  test.each([
    [1, true],
    [0, false],
    [null, false],
  ])(
    'should_return_boolean_when_installed_is_%s',
    async (installed, expected) => {
      await initDatabase();
      db.run(`insert into ${TABLE} (version, installed) values ('v1', ?)`, [
        installed,
      ]);

      const { data, errCode } = (await getAppSDKVersion()) as unknown as {
        data: string;
        errCode: number;
      };

      expect(errCode).toBe(0);
      expect(JSON.parse(data)).toEqual({ version: 'v1', installed: expected });
    }
  );

  test('should_return_no_record_error_when_table_is_empty', async () => {
    await initDatabase();

    expect(await getAppSDKVersion()).toEqual({
      data: '',
      errCode: RECORD_NOT_FOUND,
      errMsg: 'no app version with database',
    });
  });
});
