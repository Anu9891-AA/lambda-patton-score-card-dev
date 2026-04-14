const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const {
  DynamoDBDocumentClient,
  QueryCommand,
  PutCommand,
  UpdateCommand,
} = require("@aws-sdk/lib-dynamodb");
const { randomUUID } = require("crypto");

const client = new DynamoDBClient({ region: process.env.AWS_REGION || "us-east-1" });
const dynamoDB = DynamoDBDocumentClient.from(client, {
  marshallOptions: { removeUndefinedValues: true },
});

const ORDER_TABLE = process.env.ORDER_TABLE || "OrderActivity";
const RECRUITER_TABLE = process.env.GAP_TABLE || "RecruiterActivityV1";

// GSI index names
const GSI1 = "GSI1"; // CANDIDATE#{candidate} → query all orders a candidate was submitted to
const GSI2 = "GSI2"; // SOURCE#{subBy}        → query all submissions by a recruiter
const GSI3 = "GSI3"; // CLIENT#{client}       → query all orders for a client

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

exports.handler = async (event) => {
  console.log("orderService incoming event...", event);

  try {
    switch (event.type) {
      case "postOrder":
        return await createOrder(event);
      case "updateOrder":
        return await updateOrder(event);
      case "getOrdersByRecruiter":
        return await getOrdersByRecruiter(event);
      case "getOrdersByClient":
        return await getOrdersByClient(event);
      case "getOrdersByCandidate":
        return await getOrdersByCandidate(event);
      case "getOrdersByOrder":
        return await getOrdersByOrder(event);
      default:
        return {
          statusCode: 400,
          headers,
          body: { message: `Unknown event type: ${event.type}` },
        };
    }
  } catch (error) {
    console.error("orderService error:", error);
    return {
      statusCode: 500,
      headers,
      body: { message: "Internal server error", error: error.message },
    };
  }
};

// Normalize a name for use as a DynamoDB key segment. e.g. "John Doe" → "JOHN#DOE"
const toKeySegment = (name) => name.trim().toUpperCase().replace(/\s+/g, "#");

// Convert HTML date input "YYYY-MM-DD" to sort-friendly ISO date.
// Also handles legacy "DD.MM.YYYY" dot format.
const toIsoDate = (dateStr) => {
  if (!dateStr) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) return dateStr.split(".").reverse().join("-");
  return dateStr;
};

// Fetch recruiter activity records from RecruiterActivityV1
const getRecruiterData = async (recruiterName) => {
  const recruiterId = toKeySegment(recruiterName);
  const params = {
    TableName: RECRUITER_TABLE,
    KeyConditionExpression: "PK = :pk",
    ExpressionAttributeValues: {
      ":pk": `RECRUITER#${recruiterId}`,
    },
  };
  const result = await dynamoDB.send(new QueryCommand(params));
  return result.Items || [];
};

/**
 * POST /score/order
 *
 * DynamoDB Schema:
 *   PK      = ORDER#{orderName}                        → query all candidates for an order
 *   SK      = CANDIDATE#{candidate}#ORD#{uuid}         → unique per submission
 *   GSI1PK  = CANDIDATE#{candidate}                    → query all orders a candidate was submitted to
 *   GSI1SK  = ORDER#{orderName}#DATE#{orderDate}
 *   GSI2PK  = SOURCE#{subBy}                           → query all submissions by a recruiter
 *   GSI2SK  = STATUS#{status}#DATE#{orderDate}
 *   GSI3PK  = CLIENT#{client}                          → query all orders for a client
 *   GSI3SK  = DATE#{orderDate}
 *
 * Required: orderName, client, candidate, tSourced, orderDate, status
 */
const createOrder = async (event) => {
  const {
    orderName,
    orderDate,
    subDate,
    client,
    status,
    tSourced,
    subBy,
    candidate,
    clientRecruiter,
    candidateStatus,
    feedback,
    comments,
  } = event;

  if (!orderName || !client || !candidate || !tSourced || !orderDate || !status) {
    return {
      statusCode: 400,
      headers,
      body: {
        message: "Missing required fields: orderName, client, candidate, tSourced, orderDate, status.",
      },
    };
  }

  const orderNameId = toKeySegment(orderName);
  const candidateId = toKeySegment(candidate);
  const clientId = toKeySegment(client);
  const subById = toKeySegment(subBy || tSourced);
  const isoDate = toIsoDate(orderDate);
  const orderId = randomUUID();

  const newItem = {
    // Primary key — query all candidates submitted to this order
    PK: `ORDER#${orderNameId}`,
    SK: `CANDIDATE#${candidateId}#ORD#${orderId}`,

    // GSI1 — query all orders a candidate was submitted to
    GSI1PK: `CANDIDATE#${candidateId}`,
    GSI1SK: `ORDER#${orderNameId}#DATE#${isoDate}`,

    // GSI2 — query all submissions by a recruiter (subBy)
    GSI2PK: `SOURCE#${subById}`,
    GSI2SK: `STATUS#${status.toUpperCase()}#DATE#${isoDate}`,

    // GSI3 — query all orders for a client
    GSI3PK: `CLIENT#${clientId}`,
    GSI3SK: `DATE#${isoDate}`,

    // Business fields
    orderName,
    orderDate: isoDate,
    subDate: toIsoDate(subDate) || isoDate,
    client,
    status,
    tSourced,
    subBy: subBy || "",
    candidate,
    clientRecruiter: clientRecruiter || "",
    candidateStatus: candidateStatus || "",
    feedback: feedback || "",
    comments: comments || "",
    createdAt: new Date().toISOString(),
  };

  await dynamoDB.send(new PutCommand({ TableName: ORDER_TABLE, Item: newItem }));

  let recruiterData = [];
  try {
    recruiterData = await getRecruiterData(tSourced);
  } catch (recruiterErr) {
    console.warn("Could not fetch recruiter data:", recruiterErr.message);
  }

  return {
    statusCode: 201,
    headers,
    body: {
      message: "Order created successfully.",
      data: newItem,
      recruiter: {
        name: tSourced,
        id: `RECRUITER#${toKeySegment(tSourced)}`,
        activity: recruiterData,
      },
    },
  };
};

/**
 * PUT /score/order
 * Required: PK, SK (returned from any GET query)
 */
const updateOrder = async (event) => {
  const { PK, SK, status, candidateStatus, feedback, comments, subDate, subBy, clientRecruiter, orderDate } = event;

  if (!PK || !SK) {
    return {
      statusCode: 400,
      headers,
      body: { message: "Missing required key fields: PK, SK." },
    };
  }

  const updatableFields = { status, candidateStatus, feedback, comments, subDate, subBy, clientRecruiter };
  const updateParts = [];
  const expressionAttributeNames = {};
  const expressionAttributeValues = { ":updatedAt": new Date().toISOString() };

  Object.entries(updatableFields).forEach(([key, value]) => {
    if (value !== undefined) {
      updateParts.push(`#${key} = :${key}`);
      expressionAttributeNames[`#${key}`] = key;
      expressionAttributeValues[`:${key}`] = value;
    }
  });

  // Refresh GSI2SK when status changes, using the original orderDate from the payload
  if (status !== undefined) {
    const dateForKey = toIsoDate(orderDate) || new Date().toISOString().slice(0, 10);
    updateParts.push("#GSI2SK = :gsi2sk");
    expressionAttributeNames["#GSI2SK"] = "GSI2SK";
    expressionAttributeValues[":gsi2sk"] = `STATUS#${status.toUpperCase()}#DATE#${dateForKey}`;
  }

  updateParts.push("#updatedAt = :updatedAt");
  expressionAttributeNames["#updatedAt"] = "updatedAt";

  if (updateParts.length === 1) {
    return {
      statusCode: 400,
      headers,
      body: { message: "No updatable fields provided." },
    };
  }

  const params = {
    TableName: ORDER_TABLE,
    Key: { PK, SK },
    UpdateExpression: `SET ${updateParts.join(", ")}`,
    ExpressionAttributeNames: expressionAttributeNames,
    ExpressionAttributeValues: expressionAttributeValues,
    ConditionExpression: "attribute_exists(PK)",
    ReturnValues: "ALL_NEW",
  };

  const result = await dynamoDB.send(new UpdateCommand(params));

  return {
    statusCode: 200,
    headers,
    body: {
      message: "Order updated successfully.",
      data: result.Attributes,
    },
  };
};

/**
 * GET /score/orders/recruiter/{name}
 * Queries GSI2: SOURCE#{subBy} — all submissions made by this recruiter
 */
const getOrdersByRecruiter = async (event) => {
  const { recruiterName } = event;

  if (!recruiterName) {
    return {
      statusCode: 400,
      headers,
      body: { message: "Missing required field: recruiterName." },
    };
  }

  const sourceId = toKeySegment(recruiterName);

  const [ordersResult, recruiterActivity] = await Promise.all([
    dynamoDB.send(new QueryCommand({
      TableName: ORDER_TABLE,
      IndexName: GSI2,
      KeyConditionExpression: "GSI2PK = :gsi2pk",
      ExpressionAttributeValues: { ":gsi2pk": `SOURCE#${sourceId}` },
    })),
    getRecruiterData(recruiterName).catch((err) => {
      console.warn("Could not fetch recruiter data:", err.message);
      return [];
    }),
  ]);

  return {
    statusCode: 200,
    headers,
    body: {
      message: "Orders retrieved successfully.",
      recruiter: {
        name: recruiterName,
        id: `RECRUITER#${sourceId}`,
        activity: recruiterActivity,
      },
      orders: ordersResult.Items || [],
    },
  };
};

/**
 * GET /score/orders/client/{name}
 * Queries GSI3: CLIENT#{client} — all orders for a client, sorted by date
 */
const getOrdersByClient = async (event) => {
  const { clientName } = event;

  if (!clientName) {
    return {
      statusCode: 400,
      headers,
      body: { message: "Missing required field: clientName." },
    };
  }

  const clientId = toKeySegment(clientName);

  const result = await dynamoDB.send(new QueryCommand({
    TableName: ORDER_TABLE,
    IndexName: GSI3,
    KeyConditionExpression: "GSI3PK = :gsi3pk",
    ExpressionAttributeValues: { ":gsi3pk": `CLIENT#${clientId}` },
  }));

  return {
    statusCode: 200,
    headers,
    body: {
      message: "Client orders retrieved successfully.",
      client: clientName,
      orders: result.Items || [],
    },
  };
};

/**
 * GET /score/orders/candidate/{name}
 * Queries GSI1: CANDIDATE#{candidate} — all orders a candidate was submitted to
 */
const getOrdersByCandidate = async (event) => {
  const { candidateName } = event;

  if (!candidateName) {
    return {
      statusCode: 400,
      headers,
      body: { message: "Missing required field: candidateName." },
    };
  }

  const candidateId = toKeySegment(candidateName);

  const result = await dynamoDB.send(new QueryCommand({
    TableName: ORDER_TABLE,
    IndexName: GSI1,
    KeyConditionExpression: "GSI1PK = :gsi1pk",
    ExpressionAttributeValues: { ":gsi1pk": `CANDIDATE#${candidateId}` },
  }));

  return {
    statusCode: 200,
    headers,
    body: {
      message: "Candidate orders retrieved successfully.",
      candidate: candidateName,
      orders: result.Items || [],
    },
  };
};

/**
 * GET /score/orders/order/{name}
 * Queries PK: ORDER#{orderName} — all candidates submitted to a specific order
 */
const getOrdersByOrder = async (event) => {
  const { orderName } = event;

  if (!orderName) {
    return {
      statusCode: 400,
      headers,
      body: { message: "Missing required field: orderName." },
    };
  }

  const orderNameId = toKeySegment(orderName);

  const result = await dynamoDB.send(new QueryCommand({
    TableName: ORDER_TABLE,
    KeyConditionExpression: "PK = :pk",
    ExpressionAttributeValues: { ":pk": `ORDER#${orderNameId}` },
  }));

  return {
    statusCode: 200,
    headers,
    body: {
      message: "Order submissions retrieved successfully.",
      orderName,
      orders: result.Items || [],
    },
  };
};
