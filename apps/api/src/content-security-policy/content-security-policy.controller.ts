import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import { Request, Response } from "express";
import { Validate } from "nestjs-typebox";

import { Public } from "src/common/decorators/public.decorator";

import {
  CSP_PATHS,
  CSP_POLICY_CACHE_CONTROL,
  CSP_RESPONSE_HEADERS,
} from "./content-security-policy.constants";
import { ContentSecurityPolicyService } from "./content-security-policy.service";
import { CspReportBody, cspReportBodySchema } from "./schemas/csp-report.schema";

/**
 * Infrastructure endpoints, not part of the web client contract (excluded from Swagger).
 * Both are public: nginx asks for the policy before any user is known, and browsers send
 * violation reports without credentials.
 */
@ApiExcludeController()
@Public()
@Controller(CSP_PATHS.CONTROLLER)
export class ContentSecurityPolicyController {
  constructor(private readonly contentSecurityPolicyService: ContentSecurityPolicyService) {}

  /** Called by the web container's nginx (auth_request) before it serves the app's HTML. */
  @Get(CSP_PATHS.POLICY)
  @HttpCode(HttpStatus.NO_CONTENT)
  async getPolicy(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const policy = await this.contentSecurityPolicyService.buildPolicyForPageRequest(request);

    response.setHeader(CSP_RESPONSE_HEADERS.POLICY, policy);
    response.setHeader(CSP_RESPONSE_HEADERS.CACHE_CONTROL, CSP_POLICY_CACHE_CONTROL);
  }

  @Post(CSP_PATHS.REPORT)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Validate({ request: [{ type: "body", schema: cspReportBodySchema }] })
  reportViolation(@Body() report: CspReportBody): void {
    this.contentSecurityPolicyService.logViolationReport(report);
  }
}
