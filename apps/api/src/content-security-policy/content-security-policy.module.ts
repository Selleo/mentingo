import { Module, RequestMethod } from "@nestjs/common";
import bodyParser from "body-parser";

import { BunnyStreamModule } from "src/bunny/bunnyStream.module";
import { S3Module } from "src/s3/s3.module";

import {
  CSP_PATHS,
  CSP_REPORT_BODY_LIMIT,
  CSP_REPORT_CONTENT_TYPES,
} from "./content-security-policy.constants";
import { ContentSecurityPolicyController } from "./content-security-policy.controller";
import { ContentSecurityPolicyService } from "./content-security-policy.service";

import type { MiddlewareConsumer, NestModule } from "@nestjs/common";

@Module({
  imports: [BunnyStreamModule, S3Module],
  controllers: [ContentSecurityPolicyController],
  providers: [ContentSecurityPolicyService],
})
export class ContentSecurityPolicyModule implements NestModule {
  /** The app's JSON parser only reads application/json; violation reports use their own types. */
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(bodyParser.json({ type: CSP_REPORT_CONTENT_TYPES, limit: CSP_REPORT_BODY_LIMIT }))
      .forRoutes({
        path: `${CSP_PATHS.CONTROLLER}/${CSP_PATHS.REPORT}`,
        method: RequestMethod.POST,
      });
  }
}
