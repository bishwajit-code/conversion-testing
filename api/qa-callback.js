const QA_TOKEN = /^qa-[a-z0-9-]{1,80}$/;
const SAFE_VALUE = /^[a-zA-Z0-9_-]{1,128}$/;
const QA_FIELDS = ["click_id", "campaign_id", "event_id", "status", "transaction_id"];

export default function handler(request, response) {
  const token = request.query?.qa;
  const mode = request.query?.mode;

  if (
    !["GET", "POST"].includes(request.method) ||
    typeof token !== "string" ||
    !QA_TOKEN.test(token) ||
    (mode !== undefined && mode !== "fail")
  ) {
    return response.status(400).end();
  }

  const fields = {};
  for (const name of QA_FIELDS) {
    const value = request.query?.[name];
    if (value === undefined) continue;
    if (typeof value !== "string" || !SAFE_VALUE.test(value)) {
      return response.status(400).end();
    }
    fields[name] = value;
  }

  const status = mode === "fail" ? 503 : 204;
  console.log(JSON.stringify({ event: "qa_callback", token, status, fields }));
  response.setHeader("Cache-Control", "no-store");
  return response.status(status).end();
}
