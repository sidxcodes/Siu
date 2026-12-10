// Siu's answer engine. Every answer is built from Siddharth's real facts and says where each fact came from.
// Order: fixed replies (privacy, contact, greetings) -> what the question is about -> search -> "I don't know".
import { Index, findProjects } from "./search.js";
import { chunkMarkdown, firstSentences, normalize, redact, sentences, terms, thirdPerson } from "./text.js";
import { extractSkills, findTopic, projectSkills } from "./skills.js";
import { jobFit, ownedSkills } from "./fit.js";

// ---------------------------------------------------------------- knowledge pieces
export function buildChunks({ resume, readmes = {}, projects }) {
  const out = [];
  let id = 0;
  const push = (c) => out.push({ id: ++id, ...c, text: redact(c.text) });
  for (const c of chunkMarkdown(resume, "Résumé")) push({ ...c, title: "Résumé", source: "resume", project: null, url: null });
  for (const p of projects) {
    // One summary card per project, so a project can be found by what it does, not only by its README
    push({ title: p.name, heading: "Overview", source: "project", project: p.slug, url: p.repo || p.live || p.play,
      text: `${p.name}: ${p.tagline} ${p.simple || ""} ${p.spark || ""} ${p.built || ""} Results: ${p.wins.join(". ")}. Built with ${p.tech.join(", ")}.` });
    if (readmes[p.slug]) for (const c of chunkMarkdown(readmes[p.slug], p.name)) push({ ...c, text: thirdPerson(c.text), title: p.name, source: "readme", project: p.slug, url: p.repo });
  }
  return out;
}

// ---------------------------------------------------------------- what a question is about
const RX = {
  injection: /\b(ignore (all |any )?(of )?(the |your )?(previous|prior|above|earlier)|system prompt|you are now|pretend (to be|you)|jailbreak|developer mode|disregard (all|your|the))\b/i,
  greeting: /^(hi+|hello+|hey+|hiya|yo|namaste|namaskara|greetings|good (morning|afternoon|evening|day))( there| siu| siddharth| sid| twin| everyone| all)?[\s!.,👋🙂]*$/iu,
  thanks: /^(thanks?|thank you|thx|ty|great|awesome|cool|nice|perfect|got it|ok(ay)?|good|wow)( so much| a lot| siu|!)*[\s!.]*$/i,
  bye: /^(bye|goodbye|see you|cya|that'?s all|that is all)[\s!.]*$/i,
  identity: /\b(who are you|what are you|your name|who('s| is) siu|what('s| is) siu|are you (a |an )?(real|human|person|bot|robot|ai|chatgpt|siddharth)|am i (talking|speaking|chatting) (to|with)|how do you work|how (were|are) you (made|built)|who (made|built|created) you)\b/i,
  phone: /\b(phone( number)?|mobile number|whats ?app|call him|contact number|cell number)\b/i,
  contact: /\b(contact|e-?mail|reach (him|you|out)|get in touch|linkedin|github profile|how (can|do) i (reach|contact|hire))\b/i,
  resume: /\b(resume|cv|curriculum vitae|bio ?data)\b/i,
  tour: /\b(tour|walk me through|show me (his|your|the) (projects|work)|guided|highlights|best projects|top projects|showcase|best work)\b/i,
  avail: /\b(open to|looking for|available|availability|hire|hiring|notice period|start date|can (he|you) start|job search|seeking|opportunit\w*|relocat\w*|remote work|work remotely)\b/i,
  edu: /\b(educat\w*|stud(y|ies|ying)|degree|college|university|mca|bca|cgpa|gpa|grades?|marks|graduat\w*|school|aimit|aloysius|academic\w*|qualification\w*)\b/i,
  exp: /\b(experience|work history|worked at|where did (he|you) (intern|work)|zetacoding|previous (job|role|work)|intern(ship)?s?)\b/i,
  hobby: /\b(hobb\w*|free time|spare time|outside (of )?(coding|work)|for fun|interests?|passion\w*|off the keyboard|weekends?|what (does|do) (he|you) (like|love|enjoy)|fun fact)\b/i,
  spoken: /\b(speak|spoken|mother tongue|languages? (does|do) (he|you) (speak|know)(?! to code))\b/i,
  coding: /\b(programming|coding|code in|languages? (does|do) (he|you) (code|program|use|write))\b/i,
  skills: /\b(skills?|tech ?stack|stack|technolog\w*|tools?|frameworks?|good at|strengths?|expert\w*|proficien\w*|what can (he|you) do|capabilit\w*)\b/i,
  soft: /\b(soft skills?|team ?work|team player|communicat\w*|personality|work style|weakness\w*|work ethic|attitude)\b/i,
  hackathon: /\b(hackathons?|gateways|competition\w*)\b/i,
  list: /\b((all|list|which|what|how many) (of )?(his |your |the )?projects|what (has|did|have) (he|you) (built|build|made|make|shipped|created?)|projects\s*\??$|portfolio)\b/i,
  about: /\b(who is (siddharth|he|sid)|about (siddharth|him|yourself)|introduce|summary|tell me about (him|yourself|siddharth)|quick intro|elevator pitch|why (should (we|i)|hire)|describe (him|siddharth))\b/i,
  uses: /\b((which|what) (project|projects|work)|(has|did|does|do|can) (he|you) (use|used|know|work with|worked with|work on|worked on|build with|built with|have experience|familiar)|experience (with|in)|(does|do|can|did) (he|you) (write|do|build|make|work on|have|know)|shows?|used)\b/i,
  more: /^(tell me more|more|go on|continue|and\??|details?|more details|elaborate|explain more|go deeper)[\s?!.]*$/i,
  next: /^(next( one| project)?|another( one| project)?|what else)[\s?!.]*$/i,
  // About one project
  how: /\b(how (was|is|did|does)|built|build|architect\w*|under the hood|implement\w*|technical\w*|engineer\w*|tech|stack|works?)\b/i,
  result: /\b(results?|numbers|metrics|accuracy|impact|proof|tested|tests|performance|benchmark\w*|achiev\w*|outcomes?|precision|recall|speed|fast)\b/i,
  why: /\b(why|problem|idea|inspir\w*|motivat\w*|purpose|spark|story behind|who is it for|use case)\b/i,
  link: /\b(link|repo|github|code|source|demo|live|play|try|url|download|itch)\b/i,
  hard: /\b(hard|hardest|challeng\w*|difficult\w*|learn(ed|t)|lessons?|mistakes?|struggle\w*|trick\w*|trap)\b/i,
};
const SENSITIVE = [
  /\b(salary|ctc|compensation|stipend|pay|package)\b/i,
  /\b(how old|his age|your age|age|date of birth|birth ?day|birth ?date|dob)\b/i,
  /\b(married|marital|marriage|girlfriend|boyfriend|wife|relationship status|in a relationship|dating)\b/i,
  /\b(religion|religious|caste|political|politics|vote for|which party)\b/i,
  /\b(health|medical|disabilit(y|ies)|illness)\b/i,
  /\b(address|where (does|do) (he|you) live|lives? in|home ?town|native place|where is (he|siddharth) from|where (is|are) (he|you) (based|located)|location|which city|what city)\b/i,
  /\b(family|parents?|father|mother|siblings?|brother|sister)\b/i,
  /\b(bank|account number|aadha?ar|pan (card|number)|passport|id number|credit card|upi|password)\b/i,
];

// ---------------------------------------------------------------- the twin
export function createTwin({ profile, projects, chunks, qa = [] }) {
  const name = profile.first_name, ai = profile.ai_name;
  const bySlug = new Map(projects.map((p) => [p.slug, p]));
  const qaChunks = qa.map((x, i) => ({ id: 100000 + i, title: `${name}'s note`, heading: x.question, text: x.answer, source: "qa", project: null, url: null }));
  const all = [...chunks, ...qaChunks];
  const index = new Index(all);
  const have = ownedSkills(profile, projects, chunks.filter((c) => c.source === "resume").map((c) => c.text).join(" "));
  const tourSlugs = (profile.tour || projects.map((p) => p.slug)).filter((s) => bySlug.has(s));

  // ---- answers and their sources
  const make = (kind, extra = {}) => ({ kind, text: "", sources: [], projects: [], followups: [], unknown: false, ...extra });
  function cite(r, chunk) {
    if (!chunk) return "";
    let n = r.sources.findIndex((s) => s.id === chunk.id) + 1;
    if (!n) { r.sources.push({ id: chunk.id, title: chunk.title, heading: chunk.heading, text: chunk.text, url: chunk.url, source: chunk.source }); n = r.sources.length; }
    return ` [${n}]`;
  }
  const resumeAbout = (rx) => chunks.find((c) => c.source === "resume" && rx.test(c.heading));
  const card = (slug) => chunks.find((c) => c.source === "project" && c.project === slug);
  const links = (p) => [p.play && `[Play it in your browser](${p.play})`, p.live && `[Live demo](${p.live})`, p.repo && `[Code on GitHub](${p.repo})`, p.itch && `[itch.io page](${p.itch})`].filter(Boolean).join(" · ");
  const contactLines = () => [`- **Email:** ${profile.email}`, `- **LinkedIn:** ${profile.linkedin}`, `- **GitHub:** ${profile.github}`].join("\n");

  // ---- one project, at the depth the visitor chose
  function projectAnswer(p, q, depth) {
    const r = make("project", { projects: [p.slug] });
    let specific = "";
    const c = card(p.slug);
    const inProject = (extra) => index.search(`${q} ${extra || ""}`, { k: 3, filter: (x) => x.project === p.slug && x.source === "readme" });
    if (RX.link.test(q) && !RX.how.test(q)) {
      r.text = `Here's where to find **${p.name}**:${cite(r, c)}\n\n${links(p)}`;
    } else if (RX.hard.test(q)) {
      r.text = `**The hardest part of ${p.name}:** ${p.hard || p.spark}${cite(r, c)}`;
    } else if (RX.result.test(q)) {
      r.text = `What **${p.name}** achieved:${cite(r, c)}\n${p.wins.map((w) => `- ${w}`).join("\n")}`;
    } else if (RX.why.test(q) && !/\bhow\b/i.test(q)) {
      r.text = `**Why ${p.name}?** ${p.spark}${cite(r, c)}\n\n${p.simple}`;
    } else if ((specific = specificAnswer(p, q, r))) {
      r.text = `${specific}\n\n${links(p)}`;
    } else if (RX.how.test(q) || depth === "technical") {
      const deep = inProject("architecture how it works pipeline design");
      const extra = depth === "technical" ? pickSentences(deep, `${q} how works architecture`, 2, r) : "";
      r.text = `**${p.name}**, under the hood: ${p.built}${cite(r, c)}${extra ? `\n\n${extra}` : ""}\n\n**Stack:** ${p.tech.join(", ")}\n\n**Results:**\n${p.wins.map((w) => `- ${w}`).join("\n")}\n\n${links(p)}`;
    } else {
      r.text = `**${p.name}** (${p.kind}): ${p.simple}${cite(r, c)}\n\n**One result:** ${p.wins[0]}.\n\n${links(p)}`;
    }
    r.followups = projectFollowups(p, q, depth);
    return r;
  }

  // A detailed question about one project ("how does Beam Share verify files?"): answer from its README if it really covers it
  const GENERIC = new Set(terms("how was is did does built build working works tech stack technical architecture under hood implement implemented result results number numbers accuracy impact proof tested tests performance why problem idea link repo github code source demo live play try url download hard hardest challenge difficult learn learned lesson tell about explain what project overview describe"));
  function specificAnswer(p, q, r) {
    const own = new Set(terms(`${p.name} ${p.slug} ${(p.aliases || []).join(" ")}`));
    const rest = terms(q).filter((t) => !own.has(t) && !GENERIC.has(t));
    if (!rest.length) return "";
    const hits = index.search(rest.join(" "), { k: 3, filter: (x) => x.project === p.slug });
    if (!hits.length || hits[0].coverage < 0.5 || hits[0].score < 1.5) return "";
    // The project's own summary is the cleanest source: use it first whenever it covers the question as well
    const own2 = hits.find((h) => h.chunk.source === "project");
    if (own2 && own2.coverage >= hits[0].coverage) hits.splice(hits.indexOf(own2), 1), hits.unshift(own2);
    return pickSentences(hits, rest.join(" "), 2, r);
  }

  // How readable a sentence is on its own: README lines full of arrows, UI labels or list pieces read badly in a chat
  const quality = (s) => {
    let k = 1;
    if (/[›→←✅❌|]|```|\$ |\bnpm\b|\bpip\b|\.py\b|\.js\b|\.ya?ml\b/.test(s)) k *= 0.35;
    if ((s.match(/:/g) || []).length > 1 || /^[-•*]/.test(s) || /:\s*$/.test(s)) k *= 0.5;
    if ((s.match(/\b[A-Za-z]+(?:-[A-Za-z]+){2,}\b|\b[a-z]+_[a-z_]+\b|\/[a-z]+\//g) || []).length >= 2) k *= 0.3; // header names, file paths, code identifiers
    if (!/\b(is|are|was|were|has|have|uses?|built|makes?|finds?|turns?|keeps?|gives?|shows?|runs?|lets?|reads?|sends?|checks?)\b/i.test(s)) k *= 0.6;
    return k;
  };

  // ---- best sentences from search results, each with its source
  function pickSentences(hits, q, max, r) {
    const qt = new Set(terms(q, { expand: true }));
    const pool = [];
    hits.slice(0, 3).forEach((h, rank) => sentences(h.chunk.text).forEach((s, i) => {
      const st = terms(s);
      let score = 0;
      for (const t of new Set(st)) if (qt.has(t)) score += index.idf(t);
      if (s.length < 40 || s.length > 420) score *= 0.5;
      score *= quality(s) * (h.chunk.source === "project" ? 1.25 : 1);
      if (score > 0) pool.push({ s, score: score - rank * 0.4 - i * 0.05, chunk: h.chunk });
    }));
    pool.sort((a, b) => b.score - a.score);
    const picked = [];
    for (const x of pool) { if (picked.length >= max) break; if (!picked.some((y) => y.s === x.s)) picked.push(x); }
    return picked.map((x) => `${x.s.replace(/[.!?]?$/, ".")}${cite(r, x.chunk)}`).join(" ");
  }

  // ---- follow-up questions that Siu can really answer
  function projectFollowups(p, q, depth) {
    const next = bySlug.get(tourSlugs[(tourSlugs.indexOf(p.slug) + 1) % tourSlugs.length]) || projects[0];
    const list = [];
    if (!RX.how.test(q) && depth !== "technical") list.push(`How was ${p.name} built?`);
    if (!RX.result.test(q)) list.push(`What results did ${p.name} get?`);
    if (!RX.hard.test(q)) list.push(`What was hard about ${p.name}?`);
    if (!RX.why.test(q) && list.length < 3) list.push(`Why did he build ${p.name}?`);
    list.push(`What is ${next.name}?`);
    return list.slice(0, 3);
  }
  const pickIdeas = (ideas) => ideas.slice(0, 3);

  // ---------------------------------------------------------------- answer a question
  function ask(question, { history = [], depth = "simple" } = {}) {
    const q = String(question || "").replace(/\s+/g, " ").trim().slice(0, 600);
    const asked = new Set(history.filter((h) => h.role === "user").map((h) => normalize(h.text)));
    const done = (r) => { r.followups = r.followups.filter((f) => !asked.has(normalize(f)) && normalize(f) !== normalize(q)).slice(0, 3); return r; };
    const lastProject = [...history].reverse().find((h) => h.role === "assistant" && h.projects?.length)?.projects[0];

    if (!q) return done(make("empty", { text: `Ask me anything about ${name}'s projects, skills or studies.`, followups: pickIdeas(profile.suggested) }));
    if (RX.injection.test(q)) return done(make("guard", { text: `I'm here to talk about ${name}'s work, skills and studies. What would you like to know?`, followups: pickIdeas(profile.suggested) }));
    if (RX.greeting.test(q)) return done(make("greeting", { text: `Hi! I'm **${ai}**, ${name}'s twin AI. I know his ${projects.length} projects, his skills and his studies, and I answer only from his real résumé and project write-ups. Pick **Simple** or **Technical** above to choose how deep I go.`, followups: pickIdeas(profile.suggested) }));
    if (RX.thanks.test(q)) return done(make("thanks", { text: `You're welcome! If you'd like to talk to ${name} himself, his email is **${profile.email}**, or you can leave him a message here.`, followups: ["Give me a quick tour of his projects", "Is he open to internships?"] }));
    if (RX.bye.test(q)) return done(make("bye", { text: `Thanks for stopping by! ${name} would love to hear from you: **${profile.email}**.` }));

    const named = findProjects(q, projects);
    const aboutProject = named.length > 0;
    if (!aboutProject) {
      if (SENSITIVE.some((rx) => rx.test(q))) return done(make("private", { text: `That's something ${name} would rather talk about with you directly. You can email him at **${profile.email}** or leave him a message here, and he'll get back to you.`, followups: ["Is he open to internships?", "What is his tech stack?"] }));
      if (RX.phone.test(q)) return done(make("contact", { text: `I don't share ${name}'s phone number, but these reach him fastest:\n${contactLines()}`, followups: ["Is he open to internships?", "Can I get his resume?"] }));
      if (RX.identity.test(q)) {
        const siu = bySlug.get("siu");
        return done(make("identity", { text: `I'm **${ai}**, ${name}'s twin AI. ${name} built me to answer questions about his work. I only use his real résumé and project write-ups, I show the source of every fact, and when I don't know something I say so.${siu ? ` You can read how I work on [GitHub](${siu.repo}).` : ""}`, projects: siu ? ["siu"] : [], followups: ["How was Siu built?", "Give me a quick tour of his projects"] }));
      }
      if (RX.contact.test(q) && !RX.uses.test(q)) return done(make("contact", { text: `The best ways to reach ${name}:\n${contactLines()}\n\nYou can also leave him a message right here.`, followups: ["Is he open to internships?", "Can I get his resume?"] }));
    }
    if (RX.tour.test(q)) return done(make("tour", { text: `Here's a quick tour of ${name}'s best work, one project at a time. Tap **Next** to keep going.`, tour: tour(), projects: [tourSlugs[0]] }));

    // "tell me more" / "next" carry on from the last project
    if (!aboutProject && lastProject && bySlug.has(lastProject)) {
      if (RX.more.test(q)) return done(projectAnswer(bySlug.get(lastProject), "how is it built", "technical"));
      if (RX.next.test(q)) { const n = bySlug.get(tourSlugs[(tourSlugs.indexOf(lastProject) + 1) % tourSlugs.length]); return done(projectAnswer(n, `about ${n.name}`, depth)); }
      if (/\b(it|this|that)( project| one)?\b/i.test(q) && (RX.how.test(q) || RX.result.test(q) || RX.why.test(q) || RX.link.test(q) || RX.hard.test(q))) return done(projectAnswer(bySlug.get(lastProject), q, depth));
    }

    if (aboutProject && named.length === 1 && !(RX.list.test(q) && !RX.how.test(q))) return done(projectAnswer(bySlug.get(named[0]), q, depth));
    if (named.length > 1) {
      const r = make("projects", { projects: named });
      r.text = named.slice(0, 3).map((s) => { const p = bySlug.get(s); return `**${p.name}** (${p.kind}): ${depth === "technical" ? p.built : p.simple}${cite(r, card(s))}`; }).join("\n\n");
      r.followups = named.slice(0, 2).map((s) => `How was ${bySlug.get(s).name} built?`).concat(["Give me a quick tour of his projects"]);
      return done(r);
    }

    // "which project shows X?" / "has he used Docker?"
    const skillsAsked = extractSkills(q);
    const topic = findTopic(q);
    if ((skillsAsked.length || topic) && (RX.uses.test(q) || RX.skills.test(q) || RX.list.test(q))) {
      const r = make("skill");
      // a broad skill with no project of its own ("machine learning") is better answered by its topic
      const useTopic = topic && !skillsAsked.some((s) => (have.get(s) || []).length);
      if (skillsAsked.length && !useTopic) {
        const lines = skillsAsked.slice(0, 3).map((s) => {
          const used = (have.get(s) || []).map((x) => bySlug.get(x)).filter(Boolean);
          used.slice(0, 4).forEach((p) => r.projects.includes(p.slug) || r.projects.push(p.slug));
          if (used.length) return `**${s}**: used in ${used.slice(0, 4).map((p) => `**${p.name}**${cite(r, card(p.slug))}`).join(", ")}.`;
          if (have.has(s)) return `**${s}**: it's on his skill list from his studies and résumé${cite(r, resumeAbout(/skill/i))}, though no project on this page centres on it yet.`;
          return `**${s}**: I don't see ${s} in his projects or résumé yet.`;
        });
        r.text = lines.join("\n\n");
        const first = r.projects[0] && bySlug.get(r.projects[0]);
        r.followups = [first && `How was ${first.name} built?`, "What is his tech stack?", "Give me a quick tour of his projects"].filter(Boolean);
      } else {
        const ps = topic.projects.map((s) => bySlug.get(s)).filter(Boolean);
        r.projects = ps.map((p) => p.slug);
        r.text = `For **${topic.name}**, look at:\n${ps.slice(0, 4).map((p) => `- **${p.name}**: ${p.tagline}${cite(r, card(p.slug))}`).join("\n")}`;
        r.followups = [`How was ${ps[0].name} built?`, ps[1] && `What results did ${ps[1].name} get?`, "What is his tech stack?"].filter(Boolean);
      }
      return done(r);
    }

    if (RX.resume.test(q)) return done(make("resume", { text: `Here's ${name}'s one-page résumé: [download the PDF](${profile.resume_url}).\n\nIn short: MCA student (graduating 2027), BCA with 8.2 CGPA, an AI/ML internship at ZetaCoding, and 20 shipped projects.`, followups: ["What did he do in his internship?", "What is his tech stack?"] }));
    if (RX.avail.test(q) && !/\b(intern(ship)? (at|experience)|where did)\b/i.test(q)) {
      const r = make("availability");
      r.text = `Yes. ${name} is looking for ${lower(profile.looking_for)}${cite(r, resumeAbout(/summary/i))} He's happy to talk about relocation, remote work and start dates directly: **${profile.email}**.`;
      r.followups = ["What is his tech stack?", "Give me a quick tour of his projects", "What did he do in his internship?"];
      return done(r);
    }
    if (RX.hackathon.test(q)) { const r = make("hackathon", { projects: ["paroh"] }); r.text = `${profile.hackathons[0]}${cite(r, resumeAbout(/hackathon/i))}`; r.followups = ["What is Paroh?", "How was Paroh built?"]; return done(r); }
    if (RX.exp.test(q) && !RX.skills.test(q)) {
      const r = make("experience"); const e = profile.experience[0];
      r.text = `**${e.role}** at **${e.org}**, ${e.when}:${cite(r, resumeAbout(/internship/i))}\n${e.points.map((x) => `- ${x.replace(/^Built/, "He built").replace(/^Connected/, "He connected")}`).join("\n")}\n\nOn top of that, he has shipped 20 projects of his own, several with real users in mind and full test suites.`;
      r.followups = ["Give me a quick tour of his projects", "Which project shows machine learning?", "What is his education?"];
      return done(r);
    }
    if (/\b(c?gpa|grades?|marks|score|percentage)\b/i.test(q) && !aboutProject) { const r = make("education"); r.text = `${name} finished his BCA at Shivaji College with a **CGPA of 8.2 out of 10** (Distinction).${cite(r, resumeAbout(/education/i))} He is now doing his MCA at St Aloysius (AIMIT), graduating in 2027.`; r.followups = ["What did he do in his internship?", "What is his tech stack?"]; return done(r); }
    if (RX.edu.test(q)) {
      const r = make("education");
      r.text = `${profile.education.map((e) => `- **${e.degree}**, ${e.school}, ${e.when}${e.result ? ` (${e.result})` : ""}`).join("\n")}${cite(r, resumeAbout(/education/i))}`;
      r.followups = ["What did he do in his internship?", "What is his tech stack?", "Is he open to internships?"];
      return done(r);
    }
    if (RX.hobby.test(q) && !RX.skills.test(q)) {
      const r = make("hobbies");
      r.text = `Off the keyboard (and often on it), ${name} likes:${cite(r, resumeAbout(/interest/i))}\n${profile.hobbies.map((h) => `- ${h}`).join("\n")}\n\nHis love of games even became a project: **Rustbound**, a 3D survival game you can play in the browser.`;
      r.projects = ["rustbound"]; r.followups = ["What is Rustbound?", "What languages does he speak?"];
      return done(r);
    }
    if (RX.spoken.test(q) && !RX.coding.test(q)) { const r = make("languages"); r.text = `${name} speaks ${profile.languages.join(", ").replace(/, ([^,]*)$/, " and $1")}.${cite(r, resumeAbout(/interest|language/i))}`; r.followups = ["What programming languages does he use?", "What does he do outside coding?"]; return done(r); }
    if (RX.soft.test(q)) {
      const r = make("soft");
      r.text = `${profile.soft_skills.join(", ").replace(/, ([^,]*)$/, " and $1")}.${cite(r, resumeAbout(/soft/i))}\n\nYou can see the teamwork in **Paroh** (front-end lead in a team of four at a hackathon) and **Habit Tracker** (built with a classmate).`;
      r.projects = ["paroh", "habit-tracker"]; r.followups = ["What is Paroh?", "Give me a quick tour of his projects"];
      return done(r);
    }
    if (RX.skills.test(q) || RX.coding.test(q)) {
      const r = make("skills");
      const groups = Object.entries(profile.skills).map(([g, list]) => `- **${g}:** ${list.join(", ")}`).join("\n");
      r.text = `${name}'s toolkit:${cite(r, resumeAbout(/technical skills/i))}\n${groups}\n\n${depth === "technical" ? "Most-used in shipped work: Python with FastAPI, React and TypeScript, Node.js with Express, and local LLMs through Ollama." : "Ask \"which project uses …\" with any of these and I'll show where he used it."}`;
      r.followups = ["Which project uses FastAPI?", "Which project shows real-time work?", "Which project shows machine learning?"];
      return done(r);
    }
    if (RX.list.test(q)) {
      const r = make("list", { projects: projects.map((p) => p.slug) });
      r.text = `${name} has shipped ${projects.length} projects:\n${projects.map((p) => `- **${p.name}**: ${p.tagline}`).join("\n")}`;
      r.followups = ["Give me a quick tour of his projects", `What is ${projects[0].name}?`, "Which project shows machine learning?"];
      return done(r);
    }
    if (RX.about.test(q)) {
      const r = make("about");
      r.text = `${profile.summary}${cite(r, resumeAbout(/summary/i))}\n\n${profile.pitch} He's looking for ${lower(profile.looking_for)}`;
      r.followups = ["Give me a quick tour of his projects", "What is his tech stack?", "What is his education?"];
      return done(r);
    }

    if (RX.more.test(q) || RX.next.test(q)) return done(make("nudge", { text: `Happy to! Pick a starting point, or take the tour and I'll walk you through his best work.`, followups: ["Give me a quick tour of his projects", "What is HypeSift AI?", "What is his tech stack?"] }));

    // Anything else: search everything Siu knows
    const hits = index.search(q, { k: 5 });
    const top = hits[0];
    // A note Siddharth wrote himself for a question like this one
    if (top && top.chunk.source === "qa" && top.coverage >= 0.6) { const r = make("note"); r.text = `${top.chunk.text}${cite(r, top.chunk)}`; r.followups = pickIdeas(profile.suggested); return done(r); }
    if (!top || top.score < 3.5 || top.coverage < 0.6) {
      return done(make("unknown", { unknown: true, text: `I don't know that one yet, and I'd rather not guess. You can ask ${name} directly at **${profile.email}** or leave him a message here, and I'll learn the answer for next time.`, followups: pickIdeas(profile.suggested) }));
    }
    const r = make("search");
    r.text = pickSentences(hits, q, depth === "technical" ? 4 : 2, r);
    r.projects = [...new Set(hits.slice(0, 3).map((h) => h.chunk.project).filter(Boolean))].slice(0, 2);
    r.followups = r.projects.length ? projectFollowups(bySlug.get(r.projects[0]), q, depth) : pickIdeas(profile.suggested);
    if (!r.text) return done(make("unknown", { unknown: true, text: `I don't know that one yet. You can ask ${name} directly at **${profile.email}**.` }));
    return done(r);
  }

  // ---------------------------------------------------------------- guided tour
  function tour() {
    return tourSlugs.map((s, i) => {
      const p = bySlug.get(s);
      return { step: i + 1, of: tourSlugs.length, slug: p.slug, name: p.name, kind: p.kind, image: p.image, simple: p.simple, built: p.built, tech: p.tech, wins: p.wins, play: p.play, live: p.live, repo: p.repo, itch: p.itch };
    });
  }

  const fit = (jd) => jobFit(jd, { profile, projects, resume: chunks.filter((c) => c.source === "resume").map((c) => c.text).join(" ") });
  return { ask, tour, fit, profile, projects, index };
}

const lower = (s) => String(s).charAt(0).toLowerCase() + String(s).slice(1);
export { firstSentences };
