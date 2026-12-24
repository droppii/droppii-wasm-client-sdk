// Go marshals an empty (nil) slice as "null", so every function that takes a
// list as a JSON string must treat "null" as "[]".
import { closeDatabase, openDatabase, Row, rows } from '../../support/database';
import { Database } from '@jlongster/sql.js';
import * as api from '@/api/database';

type Response = { data: unknown; errCode: number; errMsg: string };
type Call = (list: string) => Promise<unknown>;

const ME = '1001';
const CHAT = 'chat_logs_c1';

let db: Database;
let logError: jest.SpyInstance;

const messageRow = (id: string, seq: number) => ({
  client_msg_id: id,
  send_id: 'u1',
  content_type: 100 + seq,
  content: `text ${id}`,
  is_read: 0,
  status: 2,
  seq,
  send_time: seq * 10,
});

const seed: Record<string, Row[]> = {
  local_blacks: ['u1', 'u2', 'u3'].map(id => ({
    owner_user_id: ME,
    block_user_id: id,
  })),
  local_friends: ['u1', 'u2', 'u3'].map(id => ({
    owner_user_id: ME,
    friend_user_id: id,
    remark: 'old',
  })),
  local_groups: ['g1', 'g2', 'g3'].map(id => ({ group_id: id, name: id })),
  local_stranger: ['u1', 'u2', 'u3'].map(id => ({ user_id: id, name: id })),
  local_group_members: ['u1', 'u2', 'u3'].map((id, i) => ({
    group_id: 'g1',
    user_id: id,
    role_level: 20,
    join_time: i + 1,
  })),
  local_conversations: ['c1', 'c2', 'c3'].map(id => ({
    conversation_id: id,
    recv_msg_opt: 0,
  })),
  [CHAT]: [messageRow('m1', 1), messageRow('m2', 2), messageRow('m3', 3)],
};

async function openSeededDatabase() {
  db = await openDatabase();
  await api.init(ME, '/');
  await api.getMessage('c1', 'creates the chat log table');
  Object.entries(seed).forEach(([table, items]) =>
    items.forEach(item => {
      const names = Object.keys(item);
      const marks = names.map(() => '?');
      db.run(
        `insert into '${table}' (${names.join(',')}) values (${marks.join(
          ','
        )})`,
        Object.values(item)
      );
    })
  );
}

// setStrangerInfo answers before its rows are written, so let them settle.
const settle = () => new Promise(resolve => setImmediate(resolve));

async function run(call: Call, list: string): Promise<Response> {
  const response = (await call(list)) as Response;
  await settle();
  return response;
}

function parseItems(response: Response) {
  return JSON.parse(response.data as string) as Record<string, unknown>[];
}

function snapshot() {
  const [tables] = db.exec(
    "select name from sqlite_master where type = 'table' order by name"
  );
  return tables.values.map(([name]) => [name, rows(db, name as string)]);
}

beforeEach(async () => {
  logError = jest.spyOn(console, 'error').mockImplementation();
  await openSeededDatabase();
});

afterEach(() => {
  closeDatabase();
  jest.restoreAllMocks();
});

describe('functions that insert a list', () => {
  const message = (id: string) => ({ clientMsgID: id, content: 'text' });
  const cases: [string, Call, string, object[]][] = [
    [
      'batchInsertFriend',
      api.batchInsertFriend,
      'local_friends',
      ['n1', 'n2'].map(id => ({ ownerUserID: ME, userID: id, nickname: id })),
    ],
    [
      'batchInsertGroup',
      api.batchInsertGroup,
      'local_groups',
      ['n1', 'n2'].map(id => ({ groupID: id, groupName: id })),
    ],
    [
      'batchInsertNotificationSeq',
      api.batchInsertNotificationSeq,
      'local_notification_seqs',
      ['n1', 'n2'].map(id => ({ conversationID: id, seq: 1 })),
    ],
    [
      'batchInsertMessageList',
      list => api.batchInsertMessageList('c1', list),
      CHAT,
      [message('n1'), message('n2')],
    ],
    [
      'batchInsertConversationUnreadMessageList',
      api.batchInsertConversationUnreadMessageList,
      'local_conversation_unread_messages',
      ['n1', 'n2'].map(id => ({ conversationID: 'c1', clientMsgID: id })),
    ],
    [
      'batchInsertTempCacheMessageList',
      api.batchInsertTempCacheMessageList,
      'temp_cache_local_chat_logs',
      [message('n1'), message('n2')],
    ],
    [
      'setStrangerInfo',
      api.setStrangerInfo,
      'local_stranger',
      ['n1', 'n2'].map(id => ({ userID: id, nickname: id })),
    ],
    [
      'batchInsertConversationList',
      api.batchInsertConversationList,
      'local_conversations',
      ['n1', 'n2'].map(id => ({ conversationID: id })),
    ],
    [
      'batchInsertGroupMember',
      api.batchInsertGroupMember,
      'local_group_members',
      ['n1', 'n2'].map(id => ({ groupID: 'g1', userID: id })),
    ],
  ];

  describe.each(cases)('%s', (_, call, table, items) => {
    test.each(['null', '[]'])(
      'should_succeed_without_adding_rows_when_list_is_%s',
      async list => {
        const before = snapshot();

        const response = await run(call, list);

        expect(response).toMatchObject({ errCode: 0, errMsg: '' });
        expect(snapshot()).toEqual(before);
        expect(logError).not.toHaveBeenCalled();
      }
    );

    test('should_add_two_rows_when_list_has_two_items', async () => {
      const before = rows(db, table).length;

      const response = await run(call, JSON.stringify(items));

      expect(response).toMatchObject({ errCode: 0, errMsg: '' });
      expect(rows(db, table)).toHaveLength(before + 2);
      expect(logError).not.toHaveBeenCalled();
    });
  });

  test('should_create_the_chat_log_table_when_message_list_is_null', async () => {
    await api.batchInsertMessageList('c9', 'null');

    expect(rows(db, 'chat_logs_c9')).toEqual([]);
  });
});

describe('functions that read a list', () => {
  type ReadCase = {
    name: string;
    call: Call;
    items: unknown;
    key: string;
    expected: unknown[];
    // Expected for an empty list, when the list only narrows the result.
    whenEmpty?: unknown[];
  };
  const cases: ReadCase[] = [
    {
      name: 'getBlackInfoList',
      call: api.getBlackInfoList,
      items: ['u1', 'u2'],
      key: 'blockUserId',
      expected: ['u1', 'u2'],
    },
    {
      name: 'getMultipleConversation',
      call: api.getMultipleConversation,
      items: ['c1', 'c2'],
      key: 'conversationID',
      expected: ['c1', 'c2'],
    },
    {
      name: 'getFriendInfoList',
      call: api.getFriendInfoList,
      items: ['u1', 'u2'],
      key: 'userID',
      expected: ['u1', 'u2'],
    },
    {
      name: 'getGroups',
      call: api.getGroups,
      items: ['g1', 'g2'],
      key: 'groupID',
      expected: ['g1', 'g2'],
    },
    {
      name: 'getStrangerInfo',
      call: api.getStrangerInfo,
      items: ['u1'],
      key: 'userID',
      expected: ['u1'],
    },
    {
      name: 'getGroupSomeMemberInfo',
      call: list => api.getGroupSomeMemberInfo('g1', list),
      items: ['u1', 'u2'],
      key: 'userID',
      expected: ['u1', 'u2'],
    },
    {
      name: 'getGroupMemberListByUserIDs',
      call: list => api.getGroupMemberListByUserIDs('g1', 0, list),
      items: ['u1', 'u2'],
      key: 'userID',
      expected: ['u1', 'u2'],
    },
    {
      // This list is the members to leave out.
      name: 'getGroupMemberListSplitByJoinTimeFilter',
      call: list =>
        api.getGroupMemberListSplitByJoinTimeFilter('g1', 0, 10, 0, 100, list),
      items: ['u1'],
      key: 'userID',
      expected: ['u3', 'u2'],
      whenEmpty: ['u3', 'u2', 'u1'],
    },
    {
      name: 'getMessagesBySeqs',
      call: list => api.getMessagesBySeqs('c1', list),
      items: [1, 2],
      key: 'clientMsgID',
      expected: ['m2', 'm1'],
    },
    {
      name: 'getMultipleMessage',
      call: list => api.getMultipleMessage('c1', list),
      items: ['m1', 'm2'],
      key: 'clientMsgID',
      expected: ['m2', 'm1'],
    },
    {
      name: 'searchMessageByKeyword (content types)',
      call: list =>
        api.searchMessageByKeyword('c1', list, '["text"]', 0, 0, 100, 0, 10),
      items: [101, 102],
      key: 'clientMsgID',
      expected: ['m2', 'm1'],
    },
    {
      name: 'searchMessageByKeyword (keywords)',
      call: list =>
        api.searchMessageByKeyword('c1', '[101,102]', list, 0, 0, 100, 0, 10),
      items: ['m1'],
      key: 'clientMsgID',
      expected: ['m1'],
      whenEmpty: ['m2', 'm1'],
    },
    {
      name: 'searchMessageByContentType',
      call: list => api.searchMessageByContentType('c1', list, 0, 100, 0, 10),
      items: [101, 102],
      key: 'clientMsgID',
      expected: ['m2', 'm1'],
    },
    {
      name: 'searchMessageByContentTypeAndKeyword (content types)',
      call: list =>
        api.searchMessageByContentTypeAndKeyword(
          'c1',
          list,
          '["text"]',
          0,
          0,
          100
        ),
      items: [101, 102],
      key: 'clientMsgID',
      expected: ['m2', 'm1'],
    },
    {
      name: 'searchMessageByContentTypeAndKeyword (keywords)',
      call: list =>
        api.searchMessageByContentTypeAndKeyword(
          'c1',
          '[101,102]',
          list,
          0,
          0,
          100
        ),
      items: ['m1'],
      key: 'clientMsgID',
      expected: ['m1'],
      whenEmpty: ['m2', 'm1'],
    },
    {
      // Core passes one content type here, not a list.
      name: 'searchAllMessageByContentType',
      call: list => api.searchAllMessageByContentType('c1', list),
      items: 101,
      key: 'clientMsgID',
      expected: ['m1'],
    },
  ];
  const table = cases.map(item => [item.name, item] as [string, ReadCase]);

  test.each(table)(
    'should_answer_null_like_an_empty_list_when_calling_%s',
    async (_, { call, key, whenEmpty = [] }) => {
      const before = snapshot();

      const forNull = await run(call, 'null');
      const forEmpty = await run(call, '[]');

      expect(forNull).toEqual(forEmpty);
      expect(forNull).toMatchObject({ errCode: 0, errMsg: '' });
      expect(parseItems(forNull).map(item => item[key])).toEqual(whenEmpty);
      expect(snapshot()).toEqual(before);
      expect(logError).not.toHaveBeenCalled();
    }
  );

  test.each(table)(
    'should_return_the_matching_rows_when_list_has_items_in_%s',
    async (_, { call, items, key, expected }) => {
      const response = await run(call, JSON.stringify(items));

      expect(response).toMatchObject({ errCode: 0, errMsg: '' });
      expect(parseItems(response).map(item => item[key])).toEqual(expected);
    }
  );

  test('should_answer_null_like_an_empty_list_when_calling_getAlreadyExistSeqList', async () => {
    const call: Call = list => api.getAlreadyExistSeqList('c1', list);
    const empty = { data: '[]', errCode: 0, errMsg: '' };

    expect(await run(call, 'null')).toEqual(empty);
    expect(await run(call, '[]')).toEqual(empty);
    expect(await run(call, '[1,2,9]')).toEqual({ ...empty, data: '[1,2]' });
    expect(logError).not.toHaveBeenCalled();
  });

  // Nothing found is "no record" in this function, not an empty list.
  test('should_answer_null_like_an_empty_list_when_calling_getMessagesByClientMsgIDs', async () => {
    const call: Call = list => api.getMessagesByClientMsgIDs('c1', list);
    const noRecord = (list: string) => ({
      data: '',
      errCode: 10002,
      errMsg: `no message with clientMsgIDListStr ${list}`,
    });

    expect(await run(call, 'null')).toEqual(noRecord('[]'));
    expect(await run(call, '[]')).toEqual(noRecord('[]'));
    expect(await run(call, '["x"]')).toEqual(noRecord('["x"]'));
    const found = parseItems(await run(call, '["m1","m2"]'));
    expect(found.map(item => item.clientMsgID)).toEqual(['m2', 'm1']);
    expect(logError).not.toHaveBeenCalled();
  });
});

describe('functions that change the rows of a list', () => {
  const idsWhere = (
    table: string,
    key: string,
    column: string,
    value: unknown
  ) =>
    rows(db, table)
      .filter(row => row[column] === value)
      .map(row => row[key]);
  const readMessages = () => idsWhere(CHAT, 'client_msg_id', 'is_read', 1);

  type ChangeCase = {
    name: string;
    call: Call;
    items: unknown;
    result: () => unknown[];
    expected: unknown[];
    // `data` for an empty list, when the function answers a row count.
    whenEmpty?: number;
  };
  const cases: ChangeCase[] = [
    {
      name: 'updateColumnsFriend',
      call: list => api.updateColumnsFriend(list, '{"remark":"new"}'),
      items: ['u1', 'u2'],
      result: () =>
        idsWhere('local_friends', 'friend_user_id', 'remark', 'new'),
      expected: ['u1', 'u2'],
    },
    {
      name: 'setMultipleConversationRecvMsgOpt',
      call: list => api.setMultipleConversationRecvMsgOpt(list, 2),
      items: ['c1', 'c2'],
      result: () =>
        idsWhere('local_conversations', 'conversation_id', 'recv_msg_opt', 2),
      expected: ['c1', 'c2'],
    },
    {
      name: 'markConversationMessageAsReadBySeqs',
      call: list => api.markConversationMessageAsReadBySeqs('c1', list, ME),
      items: [1, 2],
      result: readMessages,
      expected: ['m1', 'm2'],
      whenEmpty: 0,
    },
    {
      name: 'markConversationMessageAsRead',
      call: list => api.markConversationMessageAsRead('c1', list, ME),
      items: ['m1', 'm2'],
      result: readMessages,
      expected: ['m1', 'm2'],
      whenEmpty: 0,
    },
    {
      name: 'deleteConversationMsgs',
      call: list => api.deleteConversationMsgs('c1', list),
      items: ['m1', 'm2'],
      result: () => rows(db, CHAT).map(row => row.client_msg_id),
      expected: ['m3'],
    },
    {
      // Core passes the login user ID here, not a list.
      name: 'markConversationAllMessageAsRead',
      call: list => api.markConversationAllMessageAsRead('c1', list),
      items: 1001,
      result: readMessages,
      expected: ['m1', 'm2', 'm3'],
      whenEmpty: 0,
    },
  ];
  const table = cases.map(item => [item.name, item] as [string, ChangeCase]);

  test.each(table)(
    'should_change_nothing_when_list_is_null_or_empty_in_%s',
    async (_, { call, whenEmpty }) => {
      const before = snapshot();

      const forNull = await run(call, 'null');
      expect(snapshot()).toEqual(before);
      const forEmpty = await run(call, '[]');
      expect(snapshot()).toEqual(before);

      expect(forNull).toEqual(forEmpty);
      expect(forNull).toMatchObject({ errCode: 0, errMsg: '' });
      if (whenEmpty !== undefined) {
        expect(forNull.data).toBe(whenEmpty);
      }
      expect(logError).not.toHaveBeenCalled();
    }
  );

  test.each(table)(
    'should_change_only_the_listed_rows_when_list_has_items_in_%s',
    async (_, { call, items, result, expected }) => {
      const response = await run(call, JSON.stringify(items));

      expect(response).toMatchObject({ errCode: 0, errMsg: '' });
      expect(result()).toEqual(expected);
    }
  );

  test.each(['null', '[]'])(
    'should_succeed_without_changes_when_batchUpdateConversationList_gets_%s',
    async list => {
      const before = snapshot();

      const response = await run(api.batchUpdateConversationList, list);

      expect(response).toMatchObject({ errCode: 0, errMsg: '' });
      expect(snapshot()).toEqual(before);
    }
  );
});
