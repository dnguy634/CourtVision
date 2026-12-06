#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib/core';
import { InfraStack } from '../lib/infra-stack';

const app = new cdk.App();
new InfraStack(app, 'CourtVisionStack', {
  env: { account: '115673809809', region: 'us-east-1' },  // courtvision account, N. Virginia
});
