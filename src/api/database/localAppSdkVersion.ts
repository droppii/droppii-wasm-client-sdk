import { DatabaseErrorCode } from '@/constant';
import {
  LocalAppSDKVersion,
  getAppSDKVersion as databaseGetAppSDKVersion,
  insertAppSDKVersion as databaseInsertAppSDKVersion,
  updateAppSDKVersion as databaseUpdateAppSDKVersion,
} from '@/sqls';
import {
  converSqlExecResult,
  convertObjectField,
  convertToSnakeCaseObject,
  formatResponse,
} from '@/utils';
import { getInstance } from './instance';

export async function getAppSDKVersion(): Promise<string> {
  try {
    const db = await getInstance();

    const execResult = databaseGetAppSDKVersion(db);

    if (execResult.length === 0) {
      return formatResponse(
        '',
        DatabaseErrorCode.ErrorNoRecord,
        'no app version with database'
      );
    }

    return formatResponse(
      converSqlExecResult(execResult[0], 'CamelCase', ['installed'])[0]
    );
  } catch (e) {
    console.error(e);

    return formatResponse(
      undefined,
      DatabaseErrorCode.ErrorInit,
      JSON.stringify(e)
    );
  }
}

export async function setAppSDKVersion(
  appSdkVersionStr: string
): Promise<string> {
  try {
    const db = await getInstance();

    const localAppSDKVersion = convertToSnakeCaseObject(
      convertObjectField(JSON.parse(appSdkVersionStr))
    ) as LocalAppSDKVersion;

    const execResult = databaseGetAppSDKVersion(db);

    const [current] = converSqlExecResult(execResult[0], 'CamelCase', []);
    if (!current) {
      databaseInsertAppSDKVersion(db, localAppSDKVersion);
      return formatResponse('');
    }

    // Core sends the whole struct with the fields it did not set at their zero
    // value, so only the set ones overwrite the row (as gorm does natively).
    const changes: LocalAppSDKVersion = {};
    Object.keys(localAppSDKVersion).forEach(k => {
      if (localAppSDKVersion[k]) {
        changes[k] = localAppSDKVersion[k];
      }
    });
    if (Object.keys(changes).length > 0) {
      databaseUpdateAppSDKVersion(db, current.version as string, changes);
    }
    return formatResponse('');
  } catch (e) {
    console.error(e);

    return formatResponse(
      undefined,
      DatabaseErrorCode.ErrorInit,
      JSON.stringify(e)
    );
  }
}
