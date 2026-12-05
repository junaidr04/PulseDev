export interface ChatProject {
  _id: string;
  key: string;
  title: string;
}

export interface ChatTask {
  title: string;
  column: string;
}

export function googleSearchFallback(query: string): string {
  const searchUrl = new URL('https://www.google.com/search');
  searchUrl.searchParams.set('q', query.slice(0, 300));
  return `Google Search: ${searchUrl.toString()}`;
}

export function isProjectProgressQuestion(question: string): boolean {
  const normalized = question.toLowerCase();
  return (
    /\b(progress|status|how far|how much|how many|completed|complete|done|remaining|ongoing|current state)\b/.test(normalized) ||
    /\b(koddur|kotodur|koto dur|hoise|hoyeche|hoyese|cholche|agaitese|agacche)\b/.test(normalized) ||
    /(কতদূর|কতটুকু|অগ্রগতি|কাজের অবস্থা|কাজ কতদূর|কাজ কতদূর হয়েছে|কাজ কতদূর হয়েছে)/.test(question)
  );
}

export function findMentionedProject(
  question: string,
  projects: ChatProject[]
): ChatProject | null {
  const queryTokens = new Set(question.toLowerCase().match(/[a-z0-9]+/g) || []);
  const candidates = projects
    .map((project) => {
      const key = project.key.toLowerCase();
      const keyMatches = queryTokens.has(key);
      const titleTokens = project.title.toLowerCase().match(/[a-z0-9]+/g) || [];
      const titleMatches = titleTokens.filter((token) => token.length > 2 && queryTokens.has(token)).length;
      return { project, score: keyMatches ? 100 : titleMatches };
    })
    .filter((candidate) => candidate.score >= 2)
    .sort((a, b) => b.score - a.score);

  if (candidates.length === 0) return null;
  if (candidates.length > 1 && candidates[0].score === candidates[1].score) return null;
  return candidates[0].project;
}

export function buildProjectProgressAnswer(project: ChatProject, tasks: ChatTask[]): string {
  const counts = {
    backlog: tasks.filter((task) => task.column === 'backlog').length,
    inProgress: tasks.filter((task) => task.column === 'in_progress').length,
    inReview: tasks.filter((task) => task.column === 'in_review').length,
    done: tasks.filter((task) => task.column === 'completed').length,
  };
  const total = tasks.length;
  const progress = total > 0 ? Math.round((counts.done / total) * 100) : 0;
  const englishSummary =
    `${project.key} — ${project.title}: ${progress}% complete (${counts.done}/${total} issues Done). ` +
    `Breakdown: ${counts.backlog} Backlog, ${counts.inProgress} In Progress, ` +
    `${counts.inReview} In Review, ${counts.done} Done.`;
  const banglaSummary =
    `বাংলায়: ${project.key} — ${project.title}: ${progress}% সম্পন্ন (${total}টির মধ্যে ${counts.done}টি Done)। ` +
    `অবস্থা: ${counts.backlog}টি Backlog, ${counts.inProgress}টি In Progress, ` +
    `${counts.inReview}টি In Review, ${counts.done}টি Done।`;

  if (total === 0) {
    return `${englishSummary}\n\n${banglaSummary} এই initiative-এ এখনো কোনো issue নেই।`;
  }

  const activeIssues = tasks
    .filter((task) => task.column === 'in_progress')
    .slice(0, 3)
    .map((task) => task.title);
  if (activeIssues.length === 0) return `${englishSummary}\n\n${banglaSummary}`;

  const issueList = activeIssues.map((title) => `• ${title}`).join('\n');
  return `${englishSummary}\nCurrently in progress:\n${issueList}\n\n${banglaSummary}\nএখন চলছে:\n${issueList}`;
}

export function getPulseDevWorkflowAnswer(question: string): string | null {
  const normalized = question.toLowerCase();
  const asksAboutWorkflow =
    /\b(process|workflow|task flow|issue flow|sprint flow|qa flow)\b/.test(normalized) ||
    /(কাজের প্রক্রিয়া|কাজের প্রক্রিয়া|প্রক্রিয়া|প্রক্রিয়া|ওয়ার্কফ্লো|ওয়ার্কফ্লো|কীভাবে|কিভাবে)/.test(question);
  const asksAboutRoles =
    /\b(role|permission|who can|ke pare|developer|team lead|qa|admin)\b/.test(normalized) ||
    /(ভূমিকা|অনুমতি|কে পারে|ডেভেলপার|লিড|অ্যাডমিন)/.test(question);
  const asksAboutProduct =
    /\b(pulsedev|this website|this app|ei website|ei app|website er|app er|features|ki ki|what can|team chat|notifications|audit log|initiative)\b/.test(normalized) ||
    /(এই ওয়েবসাইট|এই ওয়েবসাইট|এই অ্যাপ|ফিচার|কী কী করা যায়|কি কি করা যায়)/.test(question);

  if (asksAboutWorkflow) {
    return [
      'PulseDev task flow: A lead creates and assigns an issue. The developer moves it from Backlog to In Progress, then In Review. QA either approves it to Done or rejects it with a reason, returning it to In Progress. An admin can override QA after confirmation; the override is recorded in the audit log.',
      'বাংলায়: Lead issue তৈরি করে assign করেন। Developer কাজটি Backlog → In Progress → In Review-এ নেয়। QA approve করলে Done হয়; reject করলে কারণসহ In Progress-এ ফেরত যায়। Admin confirmation দিয়ে QA ছাড়াই override করতে পারেন, এবং সেটি audit log-এ লেখা থাকে।',
    ].join('\n\n');
  }

  if (asksAboutRoles) {
    return [
      'PulseDev roles: Leads create, assign, and prioritize work; developers update their own issues and send them for review; QA approves or rejects issues in review; product managers adjust priority and scope; admins manage users and can perform an audited QA override.',
      'বাংলায়: Lead কাজ তৈরি, assign ও priority ঠিক করেন; Developer নিজের issue update করে review-তে পাঠান; QA review করা issue approve বা reject করেন; Product Manager priority ও scope বদলান; Admin user manage করেন এবং audit-সহ QA override করতে পারেন।',
    ].join('\n\n');
  }

  if (asksAboutProduct) {
    return [
      'PulseDev is a team workspace for managing initiatives and sprint issues. It includes a role-based sprint board, QA review, team chat, notifications, an audit log, and a planning assistant.',
      'বাংলায়: PulseDev হলো team-এর কাজ ও sprint issue manage করার workspace। এখানে role-based sprint board, QA review, team chat, notification, audit log এবং planning assistant আছে।',
    ].join('\n\n');
  }

  return null;
}
