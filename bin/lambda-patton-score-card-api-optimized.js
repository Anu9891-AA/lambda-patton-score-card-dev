#!/usr/bin/env node

const cdk = require('aws-cdk-lib');
const { OptimizedLambdaPattonScoreCardApiStack } = require('../lib/lambda-patton-score-card-api-stack-optimized');

const app = new cdk.App();

// Get environment from context or default to 'dev'
const environment = app.node.tryGetContext('environment') || 'dev';

// Environment-specific stack configuration
const stackProps = {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION || 'us-east-1',
  },
  environment,

  // Stack naming convention: environment-aware
  stackName: `PattonScoreCardApi-${environment}`,

  // Optional configuration overrides via context
  configOverrides: app.node.tryGetContext('configOverrides') || {},

  // Stack description
  description: `Optimized Patton Score Card API Stack for ${environment} environment`,

  // Termination protection for production
  terminationProtection: environment === 'prod',
};

// Create the stack
new OptimizedLambdaPattonScoreCardApiStack(
  app,
  `PattonScoreCardApiStack-${environment}`,
  stackProps
);

// Add global tags
cdk.Tags.of(app).add('Project', 'PattonScoreCard');
cdk.Tags.of(app).add('ManagedBy', 'CDK');
cdk.Tags.of(app).add('Repository', 'lambda-patton-score-card');

// Print deployment info
console.log(`🚀 Deploying Patton Score Card API for environment: ${environment}`);
console.log(`📋 Stack name: PattonScoreCardApiStack-${environment}`);
console.log(`🌍 Region: ${stackProps.env.region}`);
console.log(`🔧 Configuration overrides: ${JSON.stringify(stackProps.configOverrides, null, 2)}`);