const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

module.exports = async function editorLifecycle(request, cookie, other, draft, generated) {
  const original = "/resumes/" + generated.id;
  const base = "/resumes/" + draft.id;
  const duplicate = { revision: 0, mode: "working" };
  const section = { id: randomUUID(), label: "Summary", kind: "summary", hidden: false,
    entries: [{ id: randomUUID(), hidden: false, description: "I built React dashboards." }] };
  const layout = { sections: [section], design: {
    font: "Arial", size: 11, heading: 15, line: 1.4, spacing: 12, margin: 16, accent: "#5135ba",
  } };
  const edit = { layout, template: "minimal", title: "Edited", revision: 0 };
  const freeze = { revision: 1, confirmed: true, requestId: randomUUID() };
  const passage = { id: section.entries[0].id, kind: "summary", action: "shorten", text: section.entries[0].description };
  await request("PUT", base + "/editor", 401, "", edit);
  await request("PUT", base + "/editor", 403, cookie, edit, { Origin: "https://other.invalid" });
  await request("PUT", base + "/editor", 400, cookie, { ...edit, owner: other });
  await request("PUT", base + "/editor", 400, cookie, { ...edit, template: "bad" });
  await request("PUT", base + "/editor", 400, cookie, { ...edit, layout: { ...layout, design: { ...layout.design, size: 99 } } });
  await request("PUT", original + "/editor", 409, cookie, edit);
  await request("POST", original + "/duplicate", 404, other, duplicate);
  await request("PUT", base + "/editor", 404, other, edit);
  await request("POST", base + "/versions", 404, other, freeze);
  await request("POST", base + "/rewrite", 404, other, passage);
  const working = (await request("POST", original + "/duplicate", 201, cookie, duplicate)).resume;
  assert.deepEqual(working.content, generated.content);
  assert.equal(working.workingSeriesId, generated.seriesId);
  const listed = (await request("GET", "/resumes", 200, cookie)).resumes;
  assert.deepEqual(listed.find(item => item.id === working.id).content, generated.content);
  assert.ok(!listed.find(item => item.id === generated.id).content);
  const path = "/resumes/" + working.id;
  const { suggestion, proof } = await request("POST", path + "/rewrite", 200, cookie, passage);
  assert.equal(suggestion, "Built React dashboards.");
  for (let i = 0; i < 7; i++) await request("POST", path + "/rewrite", 400, cookie, { ...passage, action: "invalid" });
  await request("POST", path + "/rewrite", 429, cookie, passage);
  assert.equal((await request("GET", path, 200, cookie)).resume.layout, undefined);
  section.entries[0].proof = proof;
  await request("PUT", path + "/editor", 400, cookie, edit);
  section.entries[0].description = suggestion;
  assert.equal((await request("PUT", path + "/editor", 200, cookie, edit)).revision, 1);
  await request("PUT", path + "/editor", 409, cookie, { ...edit, title: "Stale tab" });
  const current = (await request("GET", path, 200, cookie)).resume;
  assert.deepEqual(current.layout, layout);
  assert.equal(current.title, "Edited");
  assert.equal(current.template, "minimal");
  await request("POST", path + "/versions", 400, cookie, { ...freeze, confirmed: false });
  await request("POST", path + "/versions", 409, cookie, { ...freeze, revision: 0 });
  const version = (await request("POST", path + "/versions", 201, cookie, freeze)).resume;
  assert.equal(version.seriesId, generated.seriesId);
  assert.equal(version.status, "edited");
  await request("POST", "/resumes/" + version.id + "/pdf", 200, cookie,
    { revision: version.revision, filename: "Test_Resume.pdf" });
  assert.equal((await request("POST", path + "/versions", 200, cookie, freeze)).resume.id, version.id);
  await request("PUT", "/resumes/" + version.id + "/editor", 409, cookie, edit);
  const copy = (await request("POST", path + "/duplicate", 201, cookie, { mode: "duplicate", revision: 1 })).resume;
  assert.equal(copy.workingSeriesId, undefined);
  await request("PUT", path + "/editor", 200, cookie, { ...edit, revision: 1, template: "classic",
    layout: { design: { ...layout.design, margin: 24 }, sections: [] } });
  for (const item of [copy, version]) {
    const stored = (await request("GET", "/resumes/" + item.id, 200, cookie)).resume;
    assert.deepEqual(stored.layout, layout);
    assert.deepEqual(stored.snapshot, generated.snapshot);
    assert.deepEqual(stored.jobSnapshot, generated.jobSnapshot);
    await request("DELETE", "/resumes/" + item.id, 200, cookie);
  }
  assert.deepEqual((await request("GET", original, 200, cookie)).resume, generated);
  assert.deepEqual((await request("GET", base, 200, cookie)).resume, draft);
  await request("DELETE", path, 200, cookie);
};
