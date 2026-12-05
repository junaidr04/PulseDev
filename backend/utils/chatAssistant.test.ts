import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildProjectProgressAnswer,
  findMentionedProject,
  getPulseDevWorkflowAnswer,
  googleSearchFallback,
  isProjectProgressQuestion,
} from './chatAssistant.js';

test('PulseDev workflow answers cover English and Banglish questions bilingually', () => {
  const answer = getPulseDevWorkflowAnswer('what is the process in our work');

  assert.ok(answer);
  assert.match(answer, /Backlog to In Progress/);
  assert.match(answer, /বাংলায়/);
  assert.match(getPulseDevWorkflowAnswer('amader website er kaj ki') || '', /বাংলায়/);
});

test('known PulseDev roles and product questions have built-in answers', () => {
  assert.match(getPulseDevWorkflowAnswer('who can approve a task') || '', /QA approves/);
  assert.match(getPulseDevWorkflowAnswer('what can we do in this website') || '', /team chat/);
});

test('project progress questions use the named project and its live task states', () => {
  const question = 'OPS — Cloud Infrastructure & Auto-Scaling Cluster er kaaj koddur hoise';
  const projects = [
    { _id: 'ops-project', key: 'OPS', title: 'Cloud Infrastructure & Auto-Scaling Cluster' },
    { _id: 'mobile-project', key: 'MOB', title: 'Mobile Experience' },
  ];
  const project = findMentionedProject(question, projects);

  assert.equal(isProjectProgressQuestion(question), true);
  assert.equal(project?._id, 'ops-project');
  assert.equal(getPulseDevWorkflowAnswer(question), null);
  assert.ok(project);

  const answer = buildProjectProgressAnswer(project, [
    { title: 'Configure load balancer', column: 'in_progress' },
    { title: 'Set up monitoring', column: 'backlog' },
    { title: 'Create deployment pipeline', column: 'completed' },
  ]);
  assert.match(answer, /OPS — Cloud Infrastructure & Auto-Scaling Cluster: 33% complete/);
  assert.match(answer, /1 Backlog, 1 In Progress, 0 In Review, 1 Done/);
  assert.match(answer, /Configure load balancer/);
  assert.match(answer, /বাংলায়/);
});

test('unknown topics link to a Google search for the original question', () => {
  assert.equal(getPulseDevWorkflowAnswer('Explain MongoDB change streams'), null);

  const fallback = googleSearchFallback('Explain MongoDB change streams');
  assert.match(fallback, /^Google Search: https:\/\/www\.google\.com\/search\?/);
  assert.equal(
    new URL(fallback.slice('Google Search: '.length)).searchParams.get('q'),
    'Explain MongoDB change streams'
  );
});
