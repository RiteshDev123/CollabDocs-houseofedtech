import { generateText } from "ai";
import { google } from "@ai-sdk/google";

function hasAiKey() {
  return Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY);
}

export async function summarizeDocument(content: string) {
  if (!hasAiKey()) {
    return fallbackSummary(content);
  }

  const { text } = await generateText({
    model: google("gemini-2.0-flash"),
    prompt: `Summarize this collaborative document in 3 concise bullet points.\n\n${content.slice(0, 12000)}`,
  });
  return text.trim();
}

export async function improveWriting(content: string, instruction?: string) {
  if (!hasAiKey()) {
    return content;
  }

  const { text } = await generateText({
    model: google("gemini-2.0-flash"),
    prompt: `You are an expert editor. ${instruction ?? "Improve clarity and grammar without changing meaning."}\nReturn only the revised document body.\n\n${content.slice(0, 12000)}`,
  });
  return text.trim();
}

export async function suggestTitle(content: string) {
  if (!hasAiKey()) {
    const first = content.split("\n").find((l) => l.trim())?.trim() ?? "Untitled";
    return first.slice(0, 80);
  }

  const { text } = await generateText({
    model: google("gemini-2.0-flash"),
    prompt: `Suggest a short document title (max 8 words). Return only the title.\n\n${content.slice(0, 4000)}`,
  });
  return text.trim().replace(/^["']|["']$/g, "").slice(0, 120);
}

function fallbackSummary(content: string) {
  const words = content.trim().split(/\s+/).filter(Boolean);
  const preview = words.slice(0, 40).join(" ");
  return `• ${words.length} words\n• Preview: ${preview}${words.length > 40 ? "…" : ""}`;
}
