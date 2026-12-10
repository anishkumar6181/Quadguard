import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  BatchGetCommand,
  DynamoDBDocumentClient,
  GetCommand,
  ScanCommand
} from "@aws-sdk/lib-dynamodb";
import { config } from "./config.js";

const rawDdbClient = new DynamoDBClient({
  region: config.awsRegion,
  maxAttempts: 3
});

export const ddb = DynamoDBDocumentClient.from(rawDdbClient, {
  marshallOptions: {
    removeUndefinedValues: true
  },
  unmarshallOptions: {
    wrapNumbers: false
  }
});

function createTimeoutSignal(timeoutMs = config.awsTimeoutMs) {
  return AbortSignal.timeout(timeoutMs);
}

/**
 * Retrieve a single item by primary key using GetItem.
 */
export async function ddbGetItem(tableName, key, timeoutMs = config.awsTimeoutMs) {
  const command = new GetCommand({
    TableName: tableName,
    Key: key
  });

  const response = await ddb.send(command, {
    abortSignal: createTimeoutSignal(timeoutMs)
  });

  return response.Item || null;
}

/**
 * Retrieve multiple known items using BatchGetItem, automatically chunking into
 * batches of 100 and retrying UnprocessedKeys with short exponential backoff.
 */
export async function ddbBatchGetItems(
  tableName,
  keys,
  timeoutMs = config.awsTimeoutMs
) {
  if (!Array.isArray(keys) || keys.length === 0) {
    return [];
  }

  const results = [];
  const chunkSize = 100;

  for (let i = 0; i < keys.length; i += chunkSize) {
    let pendingKeys = keys.slice(i, i + chunkSize);
    let attempts = 0;

    while (pendingKeys.length > 0 && attempts < 4) {
      const command = new BatchGetCommand({
        RequestItems: {
          [tableName]: {
            Keys: pendingKeys
          }
        }
      });

      const response = await ddb.send(command, {
        abortSignal: createTimeoutSignal(timeoutMs)
      });

      const fetched = response.Responses?.[tableName] || [];
      results.push(...fetched);

      const unprocessed = response.UnprocessedKeys?.[tableName]?.Keys || [];
      if (unprocessed.length === 0) {
        pendingKeys = [];
      } else {
        pendingKeys = unprocessed;
        attempts += 1;
        await new Promise((resolve) => setTimeout(resolve, 50 * 2 ** attempts));
      }
    }
  }

  return results;
}

/**
 * Scan an entire DynamoDB table cleanly by iterating through LastEvaluatedKey.
 * Intended for small MVP datasets where DynamoDB GSIs do not exist.
 */
export async function ddbScanAll(
  tableName,
  options = {},
  timeoutMs = config.awsTimeoutMs
) {
  const items = [];
  let exclusiveStartKey = undefined;
  let pages = 0;
  const maxPages = options.maxPages || 50;

  do {
    const command = new ScanCommand({
      TableName: tableName,
      ExclusiveStartKey: exclusiveStartKey,
      ...(options.FilterExpression
        ? { FilterExpression: options.FilterExpression }
        : {}),
      ...(options.ExpressionAttributeNames
        ? { ExpressionAttributeNames: options.ExpressionAttributeNames }
        : {}),
      ...(options.ExpressionAttributeValues
        ? { ExpressionAttributeValues: options.ExpressionAttributeValues }
        : {}),
      ...(options.ProjectionExpression
        ? { ProjectionExpression: options.ProjectionExpression }
        : {})
    });

    const response = await ddb.send(command, {
      abortSignal: createTimeoutSignal(timeoutMs)
    });

    if (Array.isArray(response.Items)) {
      items.push(...response.Items);
    }

    exclusiveStartKey = response.LastEvaluatedKey;
    pages += 1;
  } while (exclusiveStartKey && pages < maxPages);

  return items;
}

/**
 * Lightweight read-only connectivity check using GetItem on the site state table.
 */
export async function checkDynamoDbHealth() {
  const startedAt = Date.now();
  try {
    const siteItem = await ddbGetItem(
      config.awsTables.state,
      { id: "site" },
      Math.min(config.awsTimeoutMs, 4000)
    );

    return {
      connected: true,
      status: "connected",
      siteRecordPresent: Boolean(siteItem),
      latencyMs: Date.now() - startedAt
    };
  } catch (error) {
    return {
      connected: false,
      status: error?.name === "TimeoutError" ? "timeout" : "error",
      errorCode: error?.name || "DynamoDBError",
      latencyMs: Date.now() - startedAt
    };
  }
}
