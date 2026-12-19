import { NextRequest, NextResponse } from "next/server";
import { recordUsageEvent } from "@/lib/activity/tracker";
import {
  assertEmployeePermission,
  authErrorResponse,
  requireCollegeRole,
} from "@/lib/auth/session";
import { ALL_COLLEGE_ANALYSIS_ROLES } from "@/lib/auth/types";
import {
  DynamicPolicyConfig,
  evaluateDynamicPolicy,
  validateDynamicPolicyConfig,
} from "@/lib/bulk/dynamic-policy";
import { analyzeCase } from "@/lib/engine/analyzer";
import { ContextWarRequest } from "@/lib/engine/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getSupabaseServiceRoleKey,
  isSupabaseConfigured,
} from "@/lib/supabase/config";

export async function POST(req: NextRequest) {
  let ctx: Awaited<ReturnType<typeof requireCollegeRole>>;
  try {
    ctx = await requireCollegeRole(ALL_COLLEGE_ANALYSIS_ROLES);
    assertEmployeePermission(ctx, "individual_analysis");
  } catch (err) {
    return authErrorResponse(err);
  }

  try {
    const body = (await req.json()) as Partial<ContextWarRequest> & {
      dynamicPolicy?: DynamicPolicyConfig | null;
      studentInfo?: {
        studentId?: string;
        attributes?: Record<string, string | number | null | undefined>;
      } | null;
    };

    if (
      !body ||
      typeof body.question !== "string" ||
      body.question.trim().length === 0
    ) {
      return NextResponse.json(
        { error: "Valid 'question' is required." },
        { status: 400 }
      );
    }

    const hasDynamicPolicy = Boolean(
      body.dynamicPolicy && typeof body.dynamicPolicy === "object"
    );

    if (
      !hasDynamicPolicy &&
      (!Array.isArray(body.documents) || body.documents.length === 0)
    ) {
      return NextResponse.json(
        { error: "Valid 'question' and non-empty 'documents' array are required." },
        { status: 400 }
      );
    }

    if (hasDynamicPolicy && body.dynamicPolicy) {
      const policyErr = validateDynamicPolicyConfig(body.dynamicPolicy);
      if (policyErr) {
        return NextResponse.json({ error: policyErr }, { status: 400 });
      }
    }

    const safeDocs = Array.isArray(body.documents) ? body.documents : [];
    const request: ContextWarRequest = {
      case_id:
        typeof body.case_id === "string" && body.case_id.trim().length > 0
          ? body.case_id.trim()
          : `CASE-${Date.now()}`,
      question: body.question.trim(),
      documents: safeDocs,
    };

    let result =
      safeDocs.length > 0
        ? analyzeCase(request)
        : {
            response: {
              decision: "insufficient_info" as const,
              evidence: [] as string[],
            },
            report: {
              caseId: request.case_id,
              question: request.question,
              targetCompany: body.dynamicPolicy?.company ?? null,
              decision: "insufficient_info" as const,
              evidence: [] as string[],
              summary: "",
              documents: [],
              activePolicyRequirements: [],
              verifiedFacts: [],
              evaluations: [],
              missingRequirements: [],
              conflicts: [],
              selectedEvidenceDetails: [],
              excludedDocuments: [],
              analyzedAt: new Date().toISOString(),
            },
          };

    // When a validated dynamic multi-condition policy is active and there are no unresolved
    // equal-authority document conflicts, evaluate using the shared Bulk + Individual engine.
    if (
      hasDynamicPolicy &&
      body.dynamicPolicy &&
      result.report.conflicts.length === 0
    ) {
      const mergedAttributes: Record<string, string | number | null | undefined> =
        {};
      for (const fact of result.report.verifiedFacts) {
        if (fact.isVerifiedOfficial) {
          mergedAttributes[fact.key] =
            typeof fact.value === "boolean"
              ? String(fact.value)
              : (fact.value as string | number);
        }
      }
      const userAttrs = body.studentInfo?.attributes ?? {};
      for (const [k, v] of Object.entries(userAttrs)) {
        if (v !== undefined && v !== null && String(v).trim() !== "") {
          mergedAttributes[k] = v;
        }
      }

      const studentId =
        typeof body.studentInfo?.studentId === "string" &&
        body.studentInfo.studentId.trim().length > 0
          ? body.studentInfo.studentId.trim()
          : request.case_id;

      const evalOut = evaluateDynamicPolicy({
        config: body.dynamicPolicy,
        caseId: request.case_id,
        question: request.question,
        studentId,
        studentAttributes: mergedAttributes,
        verifiedUnderEngineRules: true,
      });

      const mergedEvidence = Array.from(
        new Set([
          ...evalOut.evidence,
          ...result.response.evidence.filter((id) => id !== "D2"),
        ])
      ).slice(0, 5);

      result = {
        response: {
          decision: evalOut.decision,
          evidence: mergedEvidence,
        },
        report: {
          ...result.report,
          targetCompany: body.dynamicPolicy.company,
          decision: evalOut.decision,
          evidence: mergedEvidence,
          summary: evalOut.report.summary,
          evaluations: evalOut.report.evaluations,
          missingRequirements: evalOut.report.missingRequirements,
          analyzedAt: evalOut.report.analyzedAt,
        },
      };
    }

    // Persist individual case into shared college analysis_cases (non-blocking if DB/mock unavailable)
    if (isSupabaseConfigured() && getSupabaseServiceRoleKey()) {
      try {
        const admin = createSupabaseAdminClient();
        await admin.from("analysis_cases").insert({
          college_id: ctx.activeMembership.college_id,
          batch_id: null,
          case_id: request.case_id,
          question: request.question,
          decision: result.response.decision,
          evidence: result.response.evidence,
          report_json: result.report,
          created_by: ctx.userId,
        });
      } catch {
        // Non-blocking persistence
      }
    }

    await recordUsageEvent({
      userId: ctx.userId,
      collegeId: ctx.activeMembership.college_id,
      userRole: ctx.activeMembership.role,
      feature: "individual_analysis",
      completionStatus: "success",
      itemCount: 1,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    await recordUsageEvent({
      userId: ctx.userId,
      collegeId: ctx.activeMembership.college_id,
      userRole: ctx.activeMembership.role,
      feature: "individual_analysis",
      completionStatus: "failed",
      itemCount: 1,
    });
    const message =
      err instanceof Error ? err.message : "Failed to analyze case.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
