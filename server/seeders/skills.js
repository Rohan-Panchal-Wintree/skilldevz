const instructor = { name: 'SkillDevz Curriculum Team', role: 'Course authors', bio: 'The curriculum team creates worked examples and practical scenarios for applying new skills at work.' };
export function path(slug, title, subtitle, description, cover, skills, lessons, review, options) {
  return {
    course: { slug, title, subtitle, description, cover, skills, outcomes: lessons.map(lesson => lesson.outcome),
      prerequisites: ['No prior experience required.'], level: 'Beginner',
      duration: '2 hours', published: true, instructor, ...options },
    modules: [
      { slug: 'foundations', title: 'Foundations', description: 'Learn the key concepts and make an initial plan.', kind: 'lessons' },
      { slug: 'put-it-to-work', title: 'Put It to Work', description: 'Apply the concepts to realistic work scenarios.', kind: 'lessons' },
      { slug: 'final-assessment', title: 'Final Assessment', description: 'Review the scenarios and earn your certificate.', kind: 'exam' },
    ],
    lessonModuleIndexes: lessons.map((_, index) => index < 2 ? 0 : 1),
    lessons: lessons.map(({ slug, title, outcome, sections, diagram, mistake, hint, practice }) => ({
      slug, title, description: outcome, minutes: 25, objectives: [outcome],
      sections: sections.map(([heading, body]) => ({ heading, body })), diagram,
      mistakes: [mistake], tips: [hint], takeaways: [outcome],
      exercise: { title: 'Apply what you learned', ...practice, hints: [hint], difficulty: 'Easy',
        type: 'scenario', tests: [], passingScore: 100, attemptLimit: 0 },
    })),
    exam: { title: title + ' Final Assessment', minutes: 15, passingScore: 70,
      questions: review.map(([prompt, options, answer, explanation], index) => ({ position: index + 1, prompt, options, answer, explanation })) },
  };
}

export const skillsCourses = [
  path('project-management-fundamentals', 'Project Management Fundamentals', 'Plan work and keep teams aligned',
    'Practise defining scope, sequencing work, managing risks, and communicating project decisions.', '/project-management.png',
    ['Scoping', 'Scheduling', 'Risk management', 'Stakeholder communication'], [
    {
      slug: 'scope-and-success', title: 'Define Scope and Success', outcome: 'Write a project outcome, acceptance criteria, and clear boundaries.',
      sections: [
        ['Describe the outcome', 'A project for a small events team might aim to process 90% of standard registrations within one business day. That describes the result. “Launch a form” is a deliverable that might support it. Name the people who will accept the result and the date they will review it.'],
        ['Set the boundaries', 'Record what the first release includes, what is outside it, and the assumptions behind the plan. For the events team, registration and one confirmation email are in scope. Invoicing can be listed as future work. Use acceptance criteria that a reviewer can verify.'],
      ],
      diagram: ['Outcome', 'Deliverables', 'Acceptance criteria'], mistake: 'Treating a list of activities as a measurable outcome.',
      hint: 'Find the option that a reviewer could verify against a stated threshold.',
      practice: { prompt: 'Which is the clearest acceptance criterion for a registration form?',
        choices: ['The form looks modern', 'The team spends a week on the form', 'A valid submission sends a confirmation within one minute', 'A sponsor says the form is important'], correctChoice: 2 },
    },
    {
      slug: 'dependencies-and-schedule', title: 'Build a Dependency Plan', outcome: 'Identify predecessors, parallel work, and the sequence that determines the earliest finish.',
      sections: [
        ['List what needs to happen first', 'A dependency describes which task must happen before another can start. For a workshop, attendee invitations need a confirmed date. Venue research and draft materials can start at the same time when different people are available.'],
        ['Work through a small plan', 'Suppose venue selection takes two days and invites take three more after the venue is booked. Drafting slides takes four days and can start immediately. With enough staff, the project takes at least five days. A delay on the five-day chain moves the earliest finish unless the team can shorten another task on that chain.'],
      ],
      diagram: ['Map predecessors', 'Compare parallel paths', 'Check resource capacity'], mistake: 'Assuming two tasks can run in parallel when they need the same person.',
      hint: 'Find the longest chain of tasks that cannot overlap.',
      practice: { prompt: 'Design takes 2 days. Testing takes 3 days after design. Training material takes 4 days and can run independently. What is the earliest finish?',
        choices: ['4 days', '5 days', '7 days', '9 days'], correctChoice: 1 },
    },
    {
      slug: 'risks-and-changes', title: 'Manage Risks and Changes', outcome: 'Assign an owner and response to a risk and assess proposed scope changes.',
      sections: [
        ['Turn a concern into a risk statement', 'A risk is a possible event and its effect, such as “If the supplier confirms late, the training date may move.” Assign an owner, a response, and a review date. If the supplier has already missed the date, record an issue and decide how to respond now.'],
        ['Evaluate a change before committing', 'A request to add invoicing affects effort, schedule, and possibly data handling. Record the requested benefit and cost, propose options, and ask the person authorised to decide. Update the plan and acceptance criteria after approval.'],
      ],
      diagram: ['Identify', 'Assign an owner', 'Respond and review'], mistake: 'Recording a risk without a trigger or a person responsible for acting.',
      hint: 'Look for a response with ownership, a trigger, and a practical action.',
      practice: { prompt: 'A supplier might miss Friday’s delivery. Which is the best risk response?',
        choices: ['Wait to hear from the supplier', 'Remove the risk from the plan', 'Promise that the schedule is safe', 'Assign the lead to confirm by Wednesday and reserve a backup if needed'], correctChoice: 3 },
    },
    {
      slug: 'stakeholder-updates', title: 'Communicate Status and Decisions', outcome: 'Write an update with evidence, an actionable decision, and a clear owner.',
      sections: [
        ['Summarise a milestone', 'A good status update names the milestone and its current forecast. For example, “Testing has passed 10 of 12 acceptance checks. The remaining two depend on a supplier file due Tuesday.” Give the audience enough detail to act.'],
        ['Request a decision', 'Describe the options, your recommendation, the person who can decide, and the latest useful decision date. Afterward document the decision, rationale, owner, and date so future teammates can understand the trade-off.'],
      ],
      diagram: ['Evidence', 'Decision request', 'Owner and deadline'], mistake: 'Using a status colour without explaining its impact.',
      hint: 'Prefer the update that names a decision and when it is needed.',
      practice: { prompt: 'Which update is most useful to a sponsor deciding whether to launch next week?',
        choices: ['Two checks are blocked. Approve the backup vendor by Thursday to protect launch.', 'Everything is amber.', 'We met twice this week.', 'The team is doing its best.'], correctChoice: 0 },
    },
  ], [
    ['Which statement describes an outcome?', ['Hold a kickoff', 'Publish a work plan', 'Reduce registration processing to one day', 'Create a team channel'], 2, 'An outcome is the intended change, and the processing time can be measured.'],
    ['Why record out-of-scope work?', ['To make the plan longer', 'To make boundaries explicit', 'To shorten every task', 'To avoid talking to users'], 1, 'Explicit boundaries help stakeholders understand the planned work and assess later requests.'],
    ['Task A takes two days. Task B takes four days after A. What is their earliest finish?', ['2 days', '4 days', '5 days', '6 days'], 3, 'The dependency makes the tasks sequential, so add their durations.'],
    ['A risk event has already happened. What should you manage?', ['An issue', 'A benefit', 'A success criterion', 'A dependency type'], 0, 'An issue is a current problem. A risk is uncertain.'],
    ['Before agreeing to expand scope, what is the next step?', ['Promise a fixed delivery date', 'Add the work to each team member', 'Assess the impact and obtain a decision', 'Remove the original outcome'], 2, 'The decision maker needs the impact on scope, schedule, and effort.'],
    ['What makes a decision request actionable?', ['A colour without text', 'Options, recommendation, owner, and deadline', 'Meeting duration', 'A second status meeting'], 1, 'Naming the decision, owner, and deadline helps the request reach a clear outcome.'],
  ], { prices: { EUR: 14900, AED: 59500 } }),
  path('digital-marketing-foundations', 'Digital Marketing Foundations', 'Design and measure a campaign',
    'Define an audience, match messages to channels, track a campaign, and design a meaningful experiment.', '/digital-marketing.png',
    ['Audience research', 'Campaign planning', 'Attribution', 'Experiment design'], [
    {
      slug: 'audience-and-objective', title: 'Define the Audience and Objective', outcome: 'Connect an audience need to one measurable campaign action.',
      sections: [
        ['Start with a specific need', 'A neighbourhood bakery wants more weekday catering orders. “People nearby” is broad. Office managers planning meetings with fewer than 30 people have a clearer problem: ordering breakfast with dependable delivery and simple billing. Validate the segment with customer interviews or inquiry records.'],
        ['Write an objective with a timeframe', 'A campaign objective could be 20 qualified catering inquiries in four weeks. Define qualified as an inquiry from the service area with a meeting date and headcount. A defined action makes channel comparisons more meaningful.'],
      ],
      diagram: ['Audience', 'Need', 'Qualified action'], mistake: 'Optimising visibility when the campaign objective is qualified demand.',
      hint: 'Choose the measurable outcome tied to real demand.',
      practice: { prompt: 'Which goal best matches a four-week campaign for weekday catering?',
        choices: ['Post on more channels', 'Reach any person in the country', 'Generate 20 qualified catering inquiries in four weeks', 'Increase the team’s follower count'], correctChoice: 2 },
    },
    {
      slug: 'message-and-channel', title: 'Match the Message to the Channel', outcome: 'Choose a channel based on intent and write a message with a specific next step.',
      sections: [
        ['Match intent', 'A person searching for meeting catering may be ready to compare providers. A person browsing a neighbourhood newsletter may be discovering options. Use search or a local directory for intent you can name. Use awareness channels for discovery when the audience fits.'],
        ['Keep the message and destination aligned', 'If the offer is weekday breakfast for teams, the landing page should immediately show availability, serving sizes, and how to request a quote. Evidence of on-time delivery supports a reliability claim when you actually have it. Give the page one main call to action.'],
      ],
      diagram: ['Intent', 'Offer and proof', 'Aligned landing page'], mistake: 'Sending a specific promotion to a generic homepage.',
      hint: 'Choose the channel where the audience already expresses the relevant intent.',
      practice: { prompt: 'The bakery wants to reach people actively looking for office breakfast delivery. Which placement best matches that intent?',
        choices: ['An unrelated entertainment newsletter', 'Relevant local search results for office catering', 'A wide banner with no location targeting', 'A staff-only email'], correctChoice: 1 },
    },
    {
      slug: 'campaign-measurement', title: 'Measure a Campaign', outcome: 'Calculate cost per qualified action and document the attribution rule.',
      sections: [
        ['Label the traffic source', 'Consistent campaign tags let analytics group visits by source, medium, and campaign. Use a defined naming convention. Track a success event based on a confirmed action, such as a completed quote form. Keep personal information out of campaign URLs.'],
        ['Compare costs and actions', 'If one channel spends $180 for 12 qualified inquiries, its cost per qualified inquiry is $15. If a second costs $200 for 10 inquiries, the same metric is $20. Compare the same period, qualification rules, and attribution windows before acting.'],
      ],
      diagram: ['Tag traffic', 'Measure the action', 'Compare costs'], mistake: 'Using click counts as the denominator when measuring cost per qualified inquiry.',
      hint: 'Divide spend by the number of qualified actions.',
      practice: { prompt: 'A channel costs $240 and produces 16 qualified inquiries. What is its cost per qualified inquiry?',
        choices: ['$12', '$16', '$24', '$15'], correctChoice: 3 },
    },
    {
      slug: 'test-and-improve', title: 'Run a Useful Campaign Experiment', outcome: 'Write a hypothesis, select a primary metric, and set a guardrail before launching.',
      sections: [
        ['Turn an idea into a test', 'A useful hypothesis predicts a change for a defined group, such as “Showing delivery windows near the quote button increases qualified inquiry completion for mobile visitors.” Random assignment helps balance conditions between variants.'],
        ['Set the decision rule', 'Choose a primary measure and a guardrail, such as qualified inquiries per eligible visitor and cancellation rate. Decide in advance how much improvement is meaningful and how long to collect data. Review the full result and its uncertainty before changing spend.'],
      ],
      diagram: ['Hypothesis', 'Random assignment', 'Metric and guardrail'], mistake: 'Stopping early immediately after a favourable result appears.',
      hint: 'Find an outcome that could worsen even while qualified inquiry volume improves.',
      practice: { prompt: 'Inquiries are the primary measure for a new promotion. Which metric helps guard against poorer customer fit?',
        choices: ['The share of confirmed orders cancelled', 'The logo size', 'The number of deleted drafts', 'The number of design meetings'], correctChoice: 0 },
    },
  ], [
    ['Which is a measurable campaign objective?', ['Run ads', 'Send more emails', 'Generate 20 qualified inquiries in a month', 'Use a new colour'], 2, 'It defines the target action, quantity, and timeframe.'],
    ['Why validate an audience segment?', ['To replace tracking', 'To check that the need and audience are real', 'To avoid customer conversations', 'To reach everybody'], 1, 'Evidence confirms the people and needs the campaign is designed for.'],
    ['Which action best matches a search for office catering?', ['An unrelated awareness ad', 'An event recap', 'A generic biography', 'A catering page with a clear quote option'], 3, 'The page answers the expressed need and provides a relevant next step.'],
    ['Spend is $300 for 25 qualified inquiries. What did each inquiry cost?', ['$12', '$25', '$75', '$125'], 0, 'Divide $300 by 25 to obtain $12 per qualified inquiry.'],
    ['What is the purpose of a campaign tag?', ['To ensure a conversion', 'To verify a payment', 'To identify where traffic came from', 'To record private customer details'], 2, 'Source and campaign labels help group traffic for comparison.'],
    ['When should the experiment’s primary metric be chosen?', ['When the strongest result appears', 'Before launch', 'Only when the variants tie', 'After increasing the budget'], 1, 'Choosing it up front avoids selecting a favourable measure after seeing outcomes.'],
  ], { prices: { EUR: 11900, AED: 47500 } }),
];
