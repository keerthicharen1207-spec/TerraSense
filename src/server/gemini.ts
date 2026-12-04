import { GoogleGenAI } from '@google/genai';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length < 10) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function runSecondaryLeafTriage(params: {
  imageBase64?: string;
  mimeType?: string;
  notes?: string;
  farmName: string;
}): Promise<{
  statusHi: string;
  confidenceLabelHi: string;
  recommendationHi: string;
  disclaimerHi: string;
  provider: 'gemini-4-hydrogen' | 'secondary-triage-stub';
}> {
  const disclaimerHi =
    'Important: Photo triage is a secondary check only. Fusarium wilt infection begins in the root zone 5–10 days before visible leaf yellowing—always rely primarily on soil-based early-warning risk scores.';

  const ai = getGeminiClient();

  if (ai && params.imageBase64) {
    try {
      const cleanBase64 = params.imageBase64.replace(/^data:image\/\w+;base64,/, '');
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: params.mimeType || 'image/jpeg',
                data: cleanBase64,
              },
            },
            {
              text: `This is a cumin crop/seedling photo from "${params.farmName}" in Rajasthan. Provide a concise secondary visual check in English: do you see any yellowing/wilting signs, and what preventive steps should the farmer take? Notes: ${params.notes || 'None'}`,
            },
          ],
        },
        config: {
          systemInstruction:
            'You are a secondary photo triage assistant for cumin Fusarium wilt. Provide a brief 3-point response in English and state clearly that KVK/lab verification is recommended.',
        },
      });

      const text = response.text?.trim();
      if (text) {
        return {
          statusHi: 'Secondary Visual Inspection Complete (Gemini Vision)',
          confidenceLabelHi: 'Preliminary visual indicator only — KVK field confirmation recommended',
          recommendationHi: text,
          disclaimerHi,
          provider: 'gemini-4-hydrogen',
        };
      }
    } catch {
      // Fall through to stub
    }
  }

  const noteLower = (params.notes || '').toLowerCase();
  const mentionsYellowing =
    noteLower.includes('yellow') ||
    noteLower.includes('wilt') ||
    noteLower.includes('droop') ||
    noteLower.includes('dry');

  return {
    statusHi: mentionsYellowing
      ? 'Secondary Indicator: Possible foliar yellowing or wilting stress noted'
      : 'Secondary Indicator: No overt foliar wilt symptoms noted (monitor soil risk closely)',
    confidenceLabelHi: 'Stub mode (local triage interface — live Gemini Vision key unavailable/offline)',
    recommendationHi: mentionsYellowing
      ? 'Split the stem/root crown of affected plants to check for vascular browning, rogue severely infected plants, and drench nearby healthy plants with Trichoderma.'
      : 'Even while foliage looks green, apply preventive Trichoderma treatment and light irrigation whenever soil temperature and moisture risk are elevated.',
    disclaimerHi,
    provider: 'secondary-triage-stub',
  };
}
