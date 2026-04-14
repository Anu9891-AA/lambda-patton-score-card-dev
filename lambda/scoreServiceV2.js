const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, QueryCommand, ScanCommand, PutCommand, UpdateCommand } = require("@aws-sdk/lib-dynamodb");
const orderService = require("./orderService");

const client = new DynamoDBClient({ region: process.env.AWS_REGION || "us-east-1" });
const dynamoDB = DynamoDBDocumentClient.from(client);

const TABLE_NAME = "RecruiterActivityV1";
const GSI_NAME = "GSI1";
const headers = {
  "Access-Control-Allow-Origin": "*", // Allow all domains (or replace with http://localhost:3000)
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

exports.handler = async (event) => {
  console.log("incoming event...", event);

  try {
    switch (event.type) {
      case "postOrder":
        return orderService.handler(event);
      case "getRecByName":
        return getRecActivityByName(event);
      case "getAvailableRec":
        return getAvailableRec(event);
      case "getRecByMonthRange":
        return getRecActivityByMonthRange(event);
      case "getAllRecruitersInSpecificMonth":
        return getAllRecruitersInSpecificMonth(event);
      case "getAllRecruitersByMonthRange":
        return getAllRecruitersByMonthRange(event);
      case "getAllRecruitersByYear":
        return getAllRecruitersByYear(event);
      case "post":
        return createRecActivity(event);
      case "put":
        return updateRecActivity(event);
      case "getByTeamAndYear":
        return getByTeamAndYear(event);
      case "getByTeamYearMonth":
        return getByTeamYearMonth(event);

      default:
        break;
    }
  } catch (error) {
    console.log("Error processing");
  }
};

const getFormattedDate = (date) => {
  const dateAlone = new Date(date).toISOString().split("T")[0];
  //   const dateString = dateAlone.replace(/\-/g, "#");
  return dateAlone;
};

const getRecActivityByName = async (event) => {
  const recruiterName = event.recruiterName; // Pass the recruiter ID as input in the event
  const tableName = "RecruiterActivityV1"; // Your DynamoDB table name

  if (!recruiterName) {
    return {
      statusCode: 400,
      headers: headers,
      body: JSON.stringify({
        message: "Missing recruiterName in request",
      }),
    };
  }

  const recruiterId = recruiterName.replace(/\s/g, "#").toUpperCase();

  // Construct the query parameters
  const params = {
    TableName: TABLE_NAME,
    KeyConditionExpression: "PK = :pk",
    ExpressionAttributeValues: {
      ":pk": `RECRUITER#${recruiterId}`, // Construct pk for the recruiter
    },
  };

  try {
    // Query DynamoDB
    const result = await dynamoDB.send(new QueryCommand(params));

    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*", // Allow all domains (or replace with http://localhost:3000)
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
      },
      body: {
        message: "Records retrieved successfully",
        data: result.Items, // Array of records for the recruiter
      },
    };
  } catch (error) {
    console.error("Error querying DynamoDB:", error);

    return {
      statusCode: 500,
      headers,
      body: {
        message: "Failed to retrieve records",
        error: error.message,
      },
    };
  }
};


const getAvailableRec = async () => {
  const params = {
    TableName: TABLE_NAME,
    ProjectionExpression: "PK",
  };

  try {
    const result = await dynamoDB.send(new ScanCommand(params));
    const uniquePks = [...new Set(result.Items.map((item) => item.PK))];

    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": "*", // Allow all domains (or replace with http://localhost:3000)
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
      },
      body: {
        message: "Records retrieved successfully",
        data: uniquePks, // Array of records for the recruiter
      },
    };
  } catch (error) {
    console.error("Error querying DynamoDB:", error);
    return {
      statusCode: 500,
      headers,
      body: {
        message: "Failed to retrieve records",
        error: error.message,
      },
    };
  }
};

const createRecActivity = async (event) => {
  const {
    recruiterName,
    timestamp,
    team,
    lead,
    comments,
    month,
    year,
    weeklyData
  } = event;
  if (!recruiterName || !month || !year) {
    return {
      statusCode: 400,
      body: JSON.stringify({
        message: "Missing required fields: recruiterName, month, or year.",
      }),
    };
  }

  const recruiterId = recruiterName.replace(/\s/g, "#").toUpperCase();

  const newItem = {
    PK: `RECRUITER#${recruiterId}`,
    SK: `ACTIVITY#${year}#${month.padStart(2, "0")}`,
    GSI1PK: `YEAR#${year}#MONTH#${month.padStart(2, "0")}`,
    GSI1SK: `RECRUITER#${recruiterId}`,
    GSI2PK: `TEAM#${team.toUpperCase()}`,
    GSI2SK: `YEAR#${year}#MONTH#${month.padStart(2, "0")}`,
    recruiterName,
    team: team || "",
    lead: lead || false,
    comments: comments || "",
    month: month.padStart(2, "0"),
    year,
    timestamp,
    weeklyData
  };

  const params = {
    TableName: TABLE_NAME,
    Item: newItem,
  };

  console.log("Creating monthly recruiter activity...", params);

  try {
    await dynamoDB.send(new PutCommand(params));
    return {
      statusCode: 201,
      headers: headers,
      body: {
        message: "Monthly record added successfully.",
        data: newItem,
      },
    };
  } catch (error) {
    console.error("Error adding record:", error);
    return {
      statusCode: 500,
      headers: headers,
      body: {
        message: "Failed to add monthly record.",
        error: error.message,
      },
    };
  }
};

const updateRecActivity = async (event) => {
  return "";
};

const getRecActivityByMonthRange = async (event) => {
  const { recruiterName, startMonth, endMonth, year } = event;

  if (!recruiterName || !startMonth || !endMonth || !year) {
    return {
      statusCode: 400,
      body: JSON.stringify({
        message: "Missing required fields: recruiterName, year, startMonth, endMonth",
      }),
    };
  }

  const recruiterId = recruiterName.replace(/\s/g, "#").toUpperCase();
  const pk = `RECRUITER#${recruiterId}`;


  const startSK = `ACTIVITY#${year}#${startMonth.padStart(2, "0")}`;
  const endSK = `ACTIVITY#${year}#${endMonth.padStart(2, "0")}`;

  const params = {
    TableName: TABLE_NAME,
    KeyConditionExpression: "PK = :pk AND SK BETWEEN :start AND :end",
    ExpressionAttributeValues: {
      ":pk": pk,
      ":start": startSK,
      ":end": endSK,
    },
  };

  try {
    const result = await dynamoDB.send(new QueryCommand(params));

    return {
      statusCode: 200,
      body: JSON.stringify({
        message: "Recruiter activity records retrieved.",
        data: result.Items,
      }),
    };
  } catch (error) {
    console.error("DynamoDB query failed", error);

    return {
      statusCode: 500,
      body: JSON.stringify({
        message: "Failed to retrieve data",
        error: error.message,
      }),
    };
  }
};


const getByTeamAndYear = async (event) => {
  const { team, year } = event;

  const params = {
    TableName: TABLE_NAME,
    IndexName: "GSI2",
    KeyConditionExpression: "GSI2PK = :pk AND begins_with(GSI2SK, :sk)",
    ExpressionAttributeValues: {
      ":pk": `TEAM#${team.toUpperCase()}`,
      ":sk": `YEAR#${year}`,
    },
  };

  const result = await dynamoDB.send(new QueryCommand(params));

  return {
    statusCode: 200,
    body: JSON.stringify({ data: result.Items }),
  };
};

const getByTeamYearMonth = async (event) => {
  const { team, year, month } = event;

  const params = {
    TableName: TABLE_NAME,
    IndexName: "GSI2",
    KeyConditionExpression: "GSI2PK = :pk AND GSI2SK = :sk",
    ExpressionAttributeValues: {
      ":pk": `TEAM#${team.toUpperCase()}`,
      ":sk": `YEAR#${year}#MONTH#${month.padStart(2, "0")}`,
    },
  };

  const result = await dynamoDB.send(new QueryCommand(params));

  return {
    statusCode: 200,
    body: JSON.stringify({ data: result.Items }),
  };
};


const getAllRecruitersInSpecificMonth = async (event) => {
  const { year, month } = event;

  if (!year || !month) {
    return {
      statusCode: 400,
      body: JSON.stringify({
        message: "Missing required fields: year or month",
      }),
    };
  }

  const gsiKey = `YEAR#${year}#MONTH#${month.padStart(2, "0")}`;

  const params = {
    TableName: TABLE_NAME,
    IndexName: GSI_NAME,
    KeyConditionExpression: "GSI1PK = :gsi1pk",
    ExpressionAttributeValues: {
      ":gsi1pk": gsiKey,
    },
  };

  try {
    const result = await dynamoDB.send(new QueryCommand(params));

    return {
      statusCode: 200,
      body: JSON.stringify({
        message: "All recruiters' activity retrieved for the month.",
        data: result.Items,
      }),
    };
  } catch (error) {
    console.error("Error querying GSI:", error);

    return {
      statusCode: 500,
      body: JSON.stringify({
        message: "Failed to retrieve monthly recruiter data",
        error: error.message,
      }),
    };
  }
}

const getAllRecruitersByMonthRange = async (event) => {
  const { year, startMonth, endMonth } = event;

  if (!year || !startMonth || !endMonth) {
    return {
      statusCode: 400,
      body: JSON.stringify({
        message: "Missing year, startMonth, or endMonth",
      }),
    };
  }

  // Build a list of month strings (01, 02, ..., 12)
  const months = [];
  const start = parseInt(startMonth);
  const end = parseInt(endMonth);
  for (let m = start; m <= end; m++) {
    months.push(m.toString().padStart(2, "0"));
  }

  const results = [];

  try {
    for (const month of months) {
      const gsiPK = `YEAR#${year}#MONTH#${month}`;

      const params = {
        TableName: TABLE_NAME,
        IndexName: GSI_NAME,
        KeyConditionExpression: "GSI1PK = :gsi1pk",
        ExpressionAttributeValues: {
          ":gsi1pk": gsiPK,
        },
      };

      const data = await dynamoDB.send(new QueryCommand(params));
      results.push(...data.Items);
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        message: "All recruiter activity records across months retrieved.",
        data: results,
      }),
    };
  } catch (error) {
    console.error("Error querying GSI1:", error);

    return {
      statusCode: 500,
      body: JSON.stringify({
        message: "Failed to retrieve records across months.",
        error: error.message,
      }),
    };
  }
}

const getAllRecruitersByYear = async (event) => {
  const { year } = event;

  if (!year) {
    return {
      statusCode: 400,
      body: JSON.stringify({
        message: "Missing year in request",
      }),
    };
  }

  const results = [];

  try {
    // Query each month (01–12)
    for (let m = 1; m <= 12; m++) {
      const month = m.toString().padStart(2, "0");
      const gsiPK = `YEAR#${year}#MONTH#${month}`;

      const params = {
        TableName: TABLE_NAME,
        IndexName: GSI_NAME,
        KeyConditionExpression: "GSI1PK = :gsi1pk",
        ExpressionAttributeValues: {
          ":gsi1pk": gsiPK,
        },
      };

      const data = await dynamoDB.send(new QueryCommand(params));
      results.push(...data.Items);
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        message: `Recruiter data for year ${year} retrieved successfully.`,
        data: results,
      }),
    };
  } catch (error) {
    console.error("Error querying recruiter data by year:", error);

    return {
      statusCode: 500,
      body: JSON.stringify({
        message: "Failed to retrieve year-wise data.",
        error: error.message,
      }),
    };
  }
}


