import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export interface GroundedSource {
  title: string;
  uri: string;
}

export interface RouteIntelResult {
  summary: string;
  sources: GroundedSource[];
  origin: string;
  destination: string;
}

export async function getNigerianRouteIntel(
  originState: string,
  destState: string,
  queryContext?: string,
): Promise<RouteIntelResult> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('Gemini API key is not configured on the server.');
  }

  const extra = queryContext?.trim() ? ` Focus also on: ${queryContext.trim()}.` : '';
  const prompt = `Provide a concise, practical courier and road-freight transit briefing in Nigeria between ${originState} State and ${destState} State.${extra}
Include:
1. Primary interstate highway corridor(s) and approximate road distance/transit window for express van vs standard haulage.
2. Any current weather, road construction, or major corridor advisories found via Google Search.
3. Key regional hub considerations for door-to-door LGA dispatch.
Keep the response crisp, factual, and organized in short bullet points.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'You are a Nigerian courier and freight operations analyst for Gsglobal Logistics. Ground answers in live Google Search data and cite verifiable route facts without inventing live incidents.',
    },
  });

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: GroundedSource[] = [];

  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    const title = chunk.web?.title;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      sources.push({
        uri,
        title: title || uri,
      });
    }
  }

  return {
    summary: (response.text ?? '').trim(),
    sources: sources.slice(0, 8),
    origin: originState,
    destination: destState,
  };
}
