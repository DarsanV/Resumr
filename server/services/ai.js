const ServiceError = require("./ServiceError");

const unavailable = () => new ServiceError(503, "AI generation is not configured on this server. Your input is still available.");
const invalid = () => new ServiceError(502, "The AI response could not be verified. Review your input and try again.");

function chat({ key, model, instructions, input, schema }) {
  const endpoint = process.env.AI_ENDPOINT || "https://api.openai.com/v1/chat/completions";
  const url = URL.parse(endpoint);
  if (url?.protocol !== "https:" || url.username || url.password) throw unavailable();
  return {
    endpoint,
    headers: { Authorization: "Bearer " + key },
    body: {
      model,
      messages: [{ role: "system", content: instructions }, { role: "user", content: input }],
      response_format: { type: "json_schema", json_schema: { name: "result", strict: true, schema } },
      max_completion_tokens: 4096,
    },
    content: data => data?.choices?.[0]?.message?.content,
  };
}

function gemini({ key, model, instructions, input, schema }) {
  return {
    endpoint: "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent",
    headers: { "x-goog-api-key": key },
    body: {
      systemInstruction: { parts: [{ text: instructions }] },
      contents: [{ role: "user", parts: [{ text: input }] }],
      generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema, maxOutputTokens: 4096 },
    },
    content: data => data?.candidates?.[0]?.content?.parts?.at(-1)?.text,
  };
}

let active = 0;
async function generateStructured(request, send) {
  if (active >= 2) throw new ServiceError(503, "AI is busy. Please retry shortly.");
  active++;
  try {
    return await generate(request, send);
  } finally {
    active--;
  }
}

async function generate({ instructions, data, schema, validator }, send = fetch) {
  const { AI_PROVIDER = "chat", AI_API_KEY: key, AI_MODEL: model } = process.env;
  const adapter = new Map([["chat", chat], ["gemini", gemini]]).get(AI_PROVIDER);
  if (!adapter || !key?.trim() || !model?.trim()) throw unavailable();
  const request = adapter({ key, model, instructions, input: JSON.stringify(data), schema });
  const signal = AbortSignal.timeout(25000);
  try {
    const options = {
      method: "POST", signal, redirect: "error",
      headers: { "Content-Type": "application/json", ...request.headers },
      body: JSON.stringify(request.body),
    };
    let response = await send(request.endpoint, options);
    // A single retry for temporary gateway failures shares the original deadline.
    if ([502, 503].includes(response.status) && !signal.aborted) {
      await response.body?.cancel();
      await require("node:timers/promises").setTimeout(350, undefined, { signal });
      response = await send(request.endpoint, options);
    }
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 429) throw new ServiceError(429, "The AI provider is busy. Please wait before retrying.");
      if ([408, 504].includes(response.status)) throw new ServiceError(504, "The AI request timed out. Please retry.");
      throw new ServiceError(502, "The AI provider could not complete the request. Please try again later.");
    }
    const chunks = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.length;
      if (bytes > 256000) throw invalid();
      chunks.push(chunk);
    }
    const content = request.content(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    if (typeof content !== "string") throw invalid();
    const result = validator.safeParse(JSON.parse(content));
    if (!result.success) throw invalid();
    return result.data;
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    if (signal.aborted || error.name === "TimeoutError") throw new ServiceError(504, "The AI request timed out. Please retry.");
    if (error instanceof SyntaxError) throw invalid();
    throw new ServiceError(502, "Could not reach the AI provider. Try again later.");
  }
}

module.exports = { generateStructured };
