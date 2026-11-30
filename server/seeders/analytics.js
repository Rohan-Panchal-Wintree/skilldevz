export const course = {
  slug: 'business-analytics', title: 'Business Analytics Essentials', subtitle: 'From metrics to decisions',
  description: 'Choose useful metrics, compare results fairly, and turn your findings into a business recommendation someone can act on.',
  cover: '/analytics-course.png', level: 'Beginner', duration: '2–3 hours', prices: { EUR: 8900, AED: 35500 }, published: true,
  outcomes: ['Define a measurable business question.', 'Calculate and interpret conversion, margin, and retention.', 'Compare equivalent cohorts and explain uncertainty.', 'Write a short recommendation that links evidence to action.'],
  prerequisites: ['Basic arithmetic and a calculator or spreadsheet.'],
  skills: ['Business metrics', 'Cohort analysis', 'Data interpretation', 'Decision writing'],
  instructor: { name: 'SkillDevz Curriculum Team', role: 'Course authors', bio: 'The curriculum team develops practical scenarios, worked calculations, and decision-writing exercises.' },
};

export const modules = [
  { slug: 'business-metrics', title: 'Business Metrics', description: 'Define the measures that answer a business question.', kind: 'lessons' },
  { slug: 'analysis-and-decisions', title: 'Analysis and Decisions', description: 'Compare results and put the evidence to work.', kind: 'lessons' },
  { slug: 'final-assessment', title: 'Final Assessment', description: 'Apply the course concepts in a scenario-based exam.', kind: 'exam' },
];
export const lessonModuleIndexes = [0, 0, 1, 1];

function topic({ slug, title, description, objectives, sections, diagram, mistakes, hints, prompt, choices, correctChoice }) {
  return {
    slug, title, description, objectives, sections: sections.map(([heading, body]) => ({ heading, body })),
    diagram, minutes: 30, mistakes, tips: hints, takeaways: [objectives.at(-1)],
    exercise: { title: 'Apply what you learned', prompt, choices, correctChoice, hints, difficulty: 'Easy',
      type: 'scenario', tests: [], passingScore: 100, attemptLimit: 0 },
  };
}

export const lessons = [
  topic({
    slug: 'define-a-metric', title: 'Define a Useful Metric', description: 'Turn an open-ended business question into a measurement with a clear numerator and denominator.',
    objectives: ['Choose a metric that answers a specific question.', 'Write a metric definition someone else can reproduce.'],
    sections: [
      ['Start with a question', '“Is checkout improving?” is a useful starting point. Specify whose experience matters and what counts as success. For example, measure the share of visitors who started a checkout and placed an order during the same session.'],
      ['Give the metric a denominator', 'Last week, 400 sessions started checkout and 120 completed it. The checkout conversion rate is 120 ÷ 400 = 30%. If 2,000 sessions visited the site, using them as the denominator answers a different question: what share of site visits led to an order?'],
      ['Write down the rules', 'Specify the session window, the purchase event, and how duplicates are handled. Apply identical rules in each comparison. Include the event counts with the percentage so readers can see how much evidence the result represents.'],
    ],
    diagram: ['Business question', 'Event definition', 'Reproducible metric'],
    mistakes: ['Comparing conversion rates that use different denominators.', 'Counting multiple orders in a session when the measure is session-based.'],
    hints: ['Use the population eligible to take the action as the denominator.'],
    prompt: 'There were 300 checkout starts, 90 completed checkouts, and 1,200 site visits. What was the checkout completion rate?',
    choices: ['7.5%', '30%', '75%', '300%'], correctChoice: 1,
  }),
  topic({
    slug: 'revenue-and-margin', title: 'Revenue and Margin', description: 'Measure how much of your sales is available to cover other expenses.',
    objectives: ['Distinguish revenue from gross profit.', 'Calculate gross margin using revenue as the denominator.'],
    sections: [
      ['Follow the amounts through the sale', 'Revenue is the amount earned from sales. Subtract the direct cost of producing or acquiring what was sold to get gross profit. Sales worth $1,000 with $600 in direct costs produce $400 of gross profit.'],
      ['Calculate a percentage for comparison', 'Gross margin divides gross profit by revenue. In the example, $400 ÷ $1,000 = 40%. A second product can bring in more revenue and still have a lower gross margin if its direct costs grow faster than sales.'],
      ['Compare a discount scenario', 'A $100 product with a $60 direct unit cost earns $40 gross profit per unit. At $80 after a discount, it earns $20. With unchanged costs, the discounted price must sell twice as many units to maintain the same gross profit.'],
    ],
    diagram: ['Revenue', 'Subtract direct costs', 'Compare gross profit and margin'],
    mistakes: ['Dividing profit by direct cost, which measures markup.', 'Treating gross profit as the amount left after all overhead.'],
    hints: ['Gross margin equals gross profit divided by revenue.'],
    prompt: 'A product line earns $5,000 in revenue and has $3,500 in direct costs. What is its gross margin?',
    choices: ['15%', '70%', '43%', '30%'], correctChoice: 3,
  }),
  topic({
    slug: 'compare-cohorts', title: 'Compare Cohorts Fairly', description: 'Measure retention over the same observation window so that young and mature cohorts can be compared.',
    objectives: ['Group customers by a meaningful start date.', 'Compare groups at the same number of days since signup.'],
    sections: [
      ['Define a cohort and an event', 'A cohort is a group with a shared starting event, such as customers who first ordered in June. Define retention with an explicit action and window. For example, count customers placing another order within 30 days of the first.'],
      ['Give each group the same opportunity', 'Suppose 24 of 80 June customers purchased again within 30 days. The June retention rate is 30%. If the newest July customers have only had 12 days, their current repeat rate cannot be compared directly with June’s 30-day result.'],
      ['Look beyond the percentage', 'A change of three repeat buyers moves a cohort of 20 by 15 percentage points, but moves a cohort of 200 by only 1.5 points. Show the underlying counts and check whether an acquisition mix change could explain the result.'],
    ],
    diagram: ['Group by starting event', 'Wait for the same window', 'Compare counts and rates'],
    mistakes: ['Treating customers who lack a full observation window as unretained.', 'Interpreting a small sample as a stable trend.'],
    hints: ['First ask whether every group has had a full chance to complete the measured event.'],
    prompt: 'May has a complete 30-day result. June customers have only had 15 days. How should you compare the cohorts today?',
    choices: ['Compare completed 15-day results for both cohorts', 'Compare June at day 15 with May at day 30', 'Count all June customers as churned', 'Add the two retention rates'], correctChoice: 0,
  }),
  topic({
    slug: 'make-a-recommendation', title: 'Write a Decision Recommendation', description: 'Summarise evidence, propose a test, and define how to judge the result.',
    objectives: ['Separate an observed result from a causal claim.', 'Tie an action and a decision rule to the evidence.'],
    sections: [
      ['Lead with a decision', 'A useful recommendation states what to do. “Test a shorter checkout with a random share of mobile visitors” gives a team a decision to make. “Mobile conversion is low” identifies a symptom.'],
      ['Connect the recommendation to the evidence', 'Say what changed, the comparison window, and how confident you are. If mobile completion fell from 30% to 26%, report a drop of four percentage points and give the counts. Check traffic sources and outages before attributing the change to the checkout design.'],
      ['Choose a success metric and a guardrail', 'In the trial, track checkout completion as the primary metric. Monitor refund rate as a guardrail. Decide in advance how long to run the test and what improvement would justify a rollout.'],
    ],
    diagram: ['Evidence', 'Recommended action', 'Success measure and guardrail'],
    mistakes: ['Claiming a design caused a change from an observational comparison.', 'Choosing a winning metric after results are available.'],
    hints: ['Prefer a testable action followed by a stated success measure.'],
    prompt: 'Mobile completion fell after a redesign. Which recommendation makes the best use of that evidence?',
    choices: ['Roll back because the redesign definitely caused it', 'Ignore it until desktop changes too', 'Compare versions in a trial and monitor checkout completion and refunds', 'Report the percentage without an action'], correctChoice: 2,
  }),
];

export const exam = {
  title: 'Business Analytics Final Assessment', minutes: 15, passingScore: 70,
  questions: [
    ['What belongs in a reproducible conversion definition?', ['Colour and report title', 'Population, event, and measurement window', 'The target alone', 'Revenue without a time range'], 1, 'The population, qualifying event, and time window are needed to calculate the same rate again.'],
    ['Thirty of 150 trial accounts convert. What is the trial conversion rate?', ['20%', '30%', '45%', '80%'], 0, 'Divide 30 conversions by 150 trial accounts to get 0.20.'],
    ['Revenue is $2,000 and direct costs are $1,300. What is gross profit?', ['$300', '$1,300', '$700', '$3,300'], 2, 'Subtract the $1,300 direct cost from $2,000 in revenue.'],
    ['Gross profit is $600 on $2,400 in sales. What is gross margin?', ['40%', '60%', '75%', '25%'], 3, 'Gross margin is $600 ÷ $2,400, which is 25%.'],
    ['Which is a fair cohort comparison?', ['Each cohort in its first 30 days', 'The newest cohort at 7 days and the oldest at 30', 'Only the largest customers from one group', 'A rate from one group and a count from the other'], 0, 'Allow both groups the same time to take the measured action.'],
    ['A rate increased from 20% to 25%. What is the change in percentage points?', ['20 points', '25 points', '5 points', '1 point'], 2, 'Subtract the old rate from the new rate to get five percentage points.'],
    ['After a redesign, conversion increased. What can this comparison establish by itself?', ['The redesign caused the increase', 'Conversion was higher in the later period', 'Customer costs fell', 'The change will recur next month'], 1, 'A before-and-after comparison shows a change over time. Other factors may influence it.'],
    ['What is a useful guardrail for a campaign aimed at increasing orders?', ['Total slide count', 'Brand colour', 'Ad filename length', 'Refund rate'], 3, 'Refund rate helps detect a cost or quality trade-off while order volume changes.'],
  ].map(([prompt, options, answer, explanation], index) => ({ position: index + 1, prompt, options, answer, explanation })),
};
