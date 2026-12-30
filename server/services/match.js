// Only compare words in saved evidence. Keep punctuation that distinguishes C, C++ and C#.
function normalize(value) {
  return value.normalize("NFKC").toLowerCase()
    .replace(/\bnode\.?js\b/g, "nodejs")
    .replace(/\b(react|vue)\.?js\b/g, "$1")
    .replace(/\bjavascript\b/g, "js")
    .replace(/\btypescript\b/g, "ts")
    .replace(/\.(?![\p{L}\p{N}])/gu, " ")
    .replace(/[^\p{L}\p{N}.+#]+/gu, " ").trim();
}

function mentions(text, key) {
  return Boolean(key) && (" " + text + " ").includes(" " + key + " ");
}

function matchProfile(requirements, profile) {
  if (!profile) return null;
  const { skills, projects, experience, certifications, education } = profile;
  const roles = experience.map(entry => [entry.role, entry.description].filter(Boolean).map(normalize));
  const work = projects.map(entry => [entry.name, entry.description].filter(Boolean).map(normalize));
  const evidence = [...skills.map(normalize), ...roles.flat(), ...work.flat()];
  const matchingSkills = [];
  const missingSkills = [];
  let earned = 0;
  let possible = 0;
  const seen = new Set();
  for (const [group, weight] of [["requiredSkills", 2], ["preferredSkills", 1], ["softSkills", 1]]) {
    for (const skill of requirements[group]) {
      const key = normalize(skill);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      possible += weight;
      if (evidence.some(text => mentions(text, key))) {
        matchingSkills.push(skill);
        earned += weight;
      } else {
        missingSkills.push(skill);
      }
    }
  }

  function relevant(entries, texts, field) {
    return entries.flatMap((entry, index) => {
      const hits = matchingSkills.filter(skill => texts[index].some(text => mentions(text, normalize(skill))));
      return hits.length ? [{ name: entry[field], skills: hits }] : [];
    });
  }

  // A job title or date range alone cannot prove a duration or a qualification.
  const gaps = [];
  for (const [key, values] of [
    ["education", education.map(entry => normalize(entry.degree ?? ""))],
    ["certifications", certifications.map(entry => normalize(entry.name))],
    ["experience", roles.flat()],
  ]) {
    for (const requirement of requirements[key]) {
      const term = normalize(requirement);
      if (!values.some(value => mentions(value, term))) gaps.push(requirement);
    }
  }
  const relevantProjects = relevant(projects, work, "name");
  const relevantExperience = relevant(experience, roles, "role");
  const recommendations = [];
  if (missingSkills.length) {
    recommendations.push("If you have used " + missingSkills.slice(0, 3).join(", ") +
      ", add a concrete example to your profile. Otherwise, consider a practice project before listing the skill.");
  }
  const example = relevantExperience[0] ?? relevantProjects[0];
  if (example) recommendations.push("If you used " + example.skills[0] + " in “" + example.name +
    "”, describe what you did and include a result you can verify.");
  else if (matchingSkills.length) recommendations.push("Link " + matchingSkills[0] + " to a specific project or role where you used it.");
  if (gaps.length) recommendations.push("Check the requirement “" + gaps[0] +
    "” against your records. Add dates or credentials only when you can substantiate them.");
  if (!recommendations.length) recommendations.push("Review the listed responsibilities and identify a specific example you can support.");
  return {
    score: possible ? Math.round(100 * earned / possible) : null, earned, possible,
    matchingSkills, missingSkills, relevantProjects, relevantExperience, gaps, recommendations,
  };
}

module.exports = { matchProfile };
