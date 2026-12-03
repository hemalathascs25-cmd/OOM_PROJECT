import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { GovernmentService } from '../src/types';

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function askServiceAssistant(params: {
  question: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  services: GovernmentService[];
}): Promise<{ answer: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const catalogSummary = params.services.map((s) => ({
    id: s.id,
    name: s.name,
    department: s.departmentName,
    description: s.shortDescription,
    eligibility: s.eligibility,
    requiredDocuments: s.requiredDocuments,
    processingTime: s.processingTime,
    requiredFormFields: s.formFields.map((f) => f.label),
    crossDepartmentInteroperability: s.interopRecommendation
      ? `Can fetch ${s.interopRecommendation.requestedFields.join(', ')} from ${s.interopRecommendation.sourceDepartment} with citizen consent.`
      : 'Standard direct submission.',
  }));

  const systemInstruction = `You are the official GovConnect India Service Assistant (Demo Portal).
Your job is to help citizens find appropriate services, understand eligibility requirements, required documents, and application steps using ONLY the verified demo portal service catalog below.

STRICT RULES:
1. Rely ONLY on the portal catalog and portal workflow rules provided below.
2. NEVER invent government schemes, monetary benefit amounts, official deadlines, external URLs, or legal rules not listed in the catalog.
3. If the user asks about a service, scheme, deadline, fee, or rule not present in the catalog below, explicitly say: "That information is not available in the GovConnect India demo portal."
4. Keep answers clear, structured, concise, and helpful. Use plain bullet points when listing eligibility or documents.
5. Remind citizens when helpful that they can reuse documents from "My Documents" or use Consent-Based Cross-Department Data Sharing during application submission.

PORTAL WORKFLOW STEPS:
- Step 1: Go to Government Services and search or filter by department.
- Step 2: Click Apply Now on the desired service.
- Step 3: Optionally authorize consent-based cross-department data sharing to auto-fill verified records from Revenue, Education, or Social Welfare departments.
- Step 4: Upload required documents or reuse existing documents from My Documents (with reuse consent).
- Step 5: Submit the application to receive an Application ID (e.g. GCI-2026-...) and track progress in My Applications (Application Submitted -> Department Verification -> Processing -> Final Decision).

DEMO PORTAL SERVICE CATALOG (JSON):
${JSON.stringify(catalogSummary, null, 2)}`;

  const contents = [
    ...params.history.slice(-6).map((item) => ({
      role: item.role,
      parts: [{ text: item.text }],
    })),
    {
      role: 'user' as const,
      parts: [{ text: params.question }],
    },
  ];

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      return {
        answer:
          response.text?.trim() ||
          'I could not generate a response right now. Please try asking again.',
      };
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt === 0 && (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429'))) {
        await sleep(800);
        continue;
      }
      break;
    }
  }

  const rawMsg = lastErr instanceof Error ? lastErr.message : 'Unable to reach Gemini AI.';
  if (rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE')) {
    throw new Error('The AI service is temporarily busy. Please try your question again in a moment.');
  }
  throw new Error(rawMsg);
}
