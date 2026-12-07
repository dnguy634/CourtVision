import * as path from 'path';
import { CfnOutput, Duration, RemovalPolicy, Stack, StackProps } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2';
import * as ssm from 'aws-cdk-lib/aws-ssm';                                   // NEW (1)
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { Platform } from 'aws-cdk-lib/aws-ecr-assets';

export class InfraStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    // 1. Shared storage: ingest writes here, predict reads from here
    const dataBucket = new s3.Bucket(this, 'DataBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // Both Lambdas are built from the same Docker image in ../ml
    const mlDir = path.join(__dirname, '../../ml');
    const shared = {
      architecture: lambda.Architecture.ARM_64,
      environment: { DATA_BUCKET: dataBucket.bucketName, DATA_DIR: '/tmp/current' },
    };

    // 2. Ingest Lambda + daily schedule
    const ingestFn = new lambda.DockerImageFunction(this, 'IngestFunction', {
      ...shared,
      // NEW (2): same settings as shared, plus the NAME of the proxy secret
      environment: { ...shared.environment, NBA_PROXY_PARAM: '/courtvision/nba-proxy-url' },
      code: lambda.DockerImageCode.fromImageAsset(mlDir, {
        platform: Platform.LINUX_ARM64,
        cmd: ['ml.ingest.handler'],
      }),
      memorySize: 2048,
      timeout: Duration.minutes(5),
    });
    dataBucket.grantWrite(ingestFn);

    // NEW (3): let ONLY the ingest Lambda read the encrypted proxy URL
    const proxyParam = ssm.StringParameter.fromSecureStringParameterAttributes(this, 'NbaProxyParam', {
      parameterName: '/courtvision/nba-proxy-url',
    });
    proxyParam.grantRead(ingestFn);

    new events.Rule(this, 'DailyIngest', {
      schedule: events.Schedule.cron({ minute: '0', hour: '11' }), // 11:00 UTC = 3 AM Pacific
      targets: [new targets.LambdaFunction(ingestFn)],
    });

    // 3. Predict Lambda
    const predictFn = new lambda.DockerImageFunction(this, 'PredictFunction', {
      ...shared,
      code: lambda.DockerImageCode.fromImageAsset(mlDir, {
        platform: Platform.LINUX_ARM64,
        cmd: ['ml.handler.handler'],
      }),
      memorySize: 3008, // more memory > more CPU > faster cold starts
      timeout: Duration.seconds(30),
    });
    dataBucket.grantRead(predictFn);

    // 4. Public HTTP API in front of the predict Lambda
    const api = new apigw.HttpApi(this, 'PredictApi', {
      corsPreflight: { allowOrigins: ['*'], allowMethods: [apigw.CorsHttpMethod.GET] },
    });
    
    // One Lambda serves all three routes
    const backendIntegration = new HttpLambdaIntegration('PredictIntegration', predictFn);
    for (const routePath of ['/predict', '/players', '/games', '/upcoming']) {
      api.addRoutes({ path: routePath, methods: [apigw.HttpMethod.GET], integration: backendIntegration });
    }

    // Print these after deploying
    new CfnOutput(this, 'ApiUrl', { value: `${api.apiEndpoint}/predict` });
    new CfnOutput(this, 'DataBucketName', { value: dataBucket.bucketName });
    new CfnOutput(this, 'IngestFunctionName', { value: ingestFn.functionName });
  }
}