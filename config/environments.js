/**
 * Environment-specific configuration for the Patton Score Card API
 */

const environments = {
  dev: {
    // Lambda Configuration
    lambda: {
      memorySize: 512,
      timeout: 30,
      reservedConcurrency: undefined,
      tracingConfig: 'PassThrough',
      logRetention: 7,
    },

    // DynamoDB Configuration
    dynamodb: {
      tableName: 'RecruiterActivityV1',
      billingMode: 'PAY_PER_REQUEST',
      pointInTimeRecovery: false,
    },

    // API Gateway Configuration
    apiGateway: {
      throttling: {
        burstLimit: 200,
        rateLimit: 100,
      },
      caching: {
        enabled: false,
      },
      cors: {
        allowOrigins: ['*'],
        allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowHeaders: ['Content-Type', 'Authorization'],
      },
    },

    // Monitoring Configuration
    monitoring: {
      logLevel: 'INFO',
    },

    // Tags
    tags: {
      Environment: 'dev',
      Project: 'PattonScoreCard',
      Owner: 'Development Team',
      CostCenter: 'Engineering',
    },
  },

  staging: {
    lambda: {
      memorySize: 768,
      timeout: 60,
      reservedConcurrency: 50,
      tracingConfig: 'Active',
      logRetention: 14,
    },

    dynamodb: {
      tableName: 'RecruiterActivityV1-Staging',
      billingMode: 'PAY_PER_REQUEST',
      pointInTimeRecovery: true,
    },

    apiGateway: {
      throttling: {
        burstLimit: 500,
        rateLimit: 250,
      },
      caching: {
        enabled: true,
        ttl: 300,
      },
      cors: {
        allowOrigins: ['https://staging.company.com'],
        allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowHeaders: ['Content-Type', 'Authorization'],
      },
    },

    monitoring: {
      logLevel: 'INFO',
    },

    tags: {
      Environment: 'staging',
      Project: 'PattonScoreCard',
      Owner: 'Development Team',
      CostCenter: 'Engineering',
    },
  },

  prod: {
    lambda: {
      memorySize: 1024,
      timeout: 60,
      reservedConcurrency: 100,
      tracingConfig: 'Active',
      logRetention: 30,
    },

    dynamodb: {
      tableName: 'RecruiterActivityV1-Prod',
      billingMode: 'PAY_PER_REQUEST',
      pointInTimeRecovery: true,
    },

    apiGateway: {
      throttling: {
        burstLimit: 1000,
        rateLimit: 500,
      },
      caching: {
        enabled: true,
        ttl: 600,
      },
      cors: {
        allowOrigins: ['https://app.company.com'],
        allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowHeaders: ['Content-Type', 'Authorization'],
      },
    },

    monitoring: {
      alarmsEnabled: true,
      dashboardEnabled: true,
      logLevel: 'WARN',
      errorThreshold: 5,
      latencyThreshold: 3000,
    },

    tags: {
      Environment: 'prod',
      Project: 'PattonScoreCard',
      Owner: 'Production Team',
      CostCenter: 'Operations',
    },
  },
};

function getEnvironmentConfig(environment = 'dev', overrides = {}) {
  const config = environments[environment];
  if (!config) {
    throw new Error(`Unknown environment: ${environment}`);
  }
  return { ...config, ...overrides };
}

module.exports = { environments, getEnvironmentConfig };