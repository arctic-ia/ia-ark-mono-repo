// Saved chart preferences in DynamoDB (M2-13): one item per account in the
// users table (`aia-<env>-users` on AWS, `aia-users` locally), beside the
// account's own items, so one read by key loads them:
//
//   ACCOUNT#<id> / PREFS    instrument?, timeframe?, theme?, layout? (UI-21: JSON text), logScale? (UI-12: boolean)
//
// The table and its client are passed in; access creates the table locally
// and CDK on AWS.

import type { AttributeValue, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { GetItemCommand, PutItemCommand } from '@aws-sdk/client-dynamodb';

import type { PreferencesStorePort } from '../application/preferences-store-port.js';
import type { ChartPreferences } from '../domain/chart-preferences.js';
import { parsePreferences } from '../domain/chart-preferences.js';

const FIELDS = ['instrument', 'timeframe', 'theme'] as const;
/** The layout is stored as JSON text, so no new attribute type or permission is needed. */
const LAYOUT = 'layout';
const LOG_SCALE = 'logScale';

const key = (accountId: string): Record<string, AttributeValue> => ({ pk: { S: `ACCOUNT#${accountId}` }, sk: { S: 'PREFS' } });

export class DynamoPreferencesStore implements PreferencesStorePort {
  constructor(
    private readonly client: DynamoDBClient,
    private readonly table: string,
  ) {}

  async get(accountId: string): Promise<ChartPreferences | undefined> {
    const result = await this.client.send(new GetItemCommand({ TableName: this.table, Key: key(accountId) }));
    const item = result.Item;
    if (item === undefined) return undefined;
    const fields: Record<string, unknown> = {};
    for (const name of FIELDS) {
      const value = item[name]?.S;
      if (value !== undefined) fields[name] = value;
    }
    const layout = item[LAYOUT]?.S;
    const logScale = item[LOG_SCALE]?.BOOL;
    if (logScale !== undefined) fields[LOG_SCALE] = logScale;
    // Read back through the same check, so a value no longer valid is dropped, not served.
    const parsed = parsePreferences({ ...fields, ...(layout === undefined ? {} : { layout: safeJson(layout) }) });
    if (parsed.ok) return parsed.value;
    // A layout that no longer parses must not hide the instrument and timeframe saved beside it.
    const plain = parsePreferences(fields);
    return plain.ok ? plain.value : {};
  }

  async put(accountId: string, preferences: ChartPreferences): Promise<void> {
    const item: Record<string, AttributeValue> = key(accountId);
    for (const name of FIELDS) {
      const value = preferences[name];
      if (value !== undefined) item[name] = { S: value };
    }
    if (preferences.logScale !== undefined) item[LOG_SCALE] = { BOOL: preferences.logScale };
    if (preferences.layout !== undefined) item[LAYOUT] = { S: JSON.stringify(preferences.layout) };
    await this.client.send(new PutItemCommand({ TableName: this.table, Item: item }));
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
