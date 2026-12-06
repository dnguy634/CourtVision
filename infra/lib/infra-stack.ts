import * as path from 'path';
import { CfnOutput, Duration, RemovalPolicy, Stack, StackProps } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { Platform } from 'aws-cdk-lib/aws-ecr-assets';

export class InfraStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    // 1. Shared storage: ingest writes here, predict reads from here
    const dataBucket = new s3.Bucket(this, 'DataBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL, // private: only our Lambdas can access it
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: RemovalPolicy.DESTROY,              // learning project: delete the bucket on teardown
      autoDeleteObjects: true,
    });

    // Both Lambdas are built from the same Docker image in ../ml
    const mlDir = path.join(__dirname, '../../ml');
    const shared = {
      architecture: lambda.Architecture.ARM_64,          // matches your Mac; cheaper on Lambda
      environment: { DATA_BUCKET: dataBucket.bucketName, DATA_DIR: '/tmp/current' },
    };

    // 2. Ingest Lambda + daily schedule
    const ingestFn = new lambda.DockerImageFunction(this, 'IngestFunction', {
      ...shared,
      code: lambda.DockerImageCode.fromImageAsset(mlDir, {
        platform: Platform.LINUX_ARM64,
        cmd: ['ml.ingest.handler'],                      // same image, different entry point
      }),
      memorySize: 2048,
      timeout: Duration.minutes(5),
    });
    dataBucket.grantWrite(ingestFn);

    new events.Rule(this, 'DailyIngest', {
      schedule: events.Schedule.cron({ minute: '0', hour: '11' }), // 11:00 UTC = 3 AM Pacific, after all games end
      targets: [new targets.LambdaFunction(ingestFn)],
    });

    // 3. Predict Lambda
    const predictFn = new lambda.DockerImageFunction(this, 'PredictFunction', {
      ...shared,
      code: lambda.DockerImageCode.fromImageAsset(mlDir, {
        platform: Platform.LINUX_ARM64,
        cmd: ['ml.handler.handler'],
      }),
      memorySize: 1024,
      timeout: Duration.seconds(30),
    });
    dataBucket.grantRead(predictFn);

    // 4. Public HTTP API in front of the predict Lambda
    const api = new apigw.HttpApi(this, 'PredictApi', {
      corsPreflight: { allowOrigins: ['*'], allowMethods: [apigw.CorsHttpMethod.GET] },
    });
    api.addRoutes({
      path: '/predict',
      methods: [apigw.HttpMethod.GET],
      integration: new HttpLambdaIntegration('PredictIntegration', predictFn),
    });

    // Print these after deploying
    new CfnOutput(this, 'ApiUrl', { value: `${api.apiEndpoint}/predict` });
    new CfnOutput(this, 'DataBucketName', { value: dataBucket.bucketName });
    new CfnOutput(this, 'IngestFunctionName', { value: ingestFn.functionName });
  }
}
